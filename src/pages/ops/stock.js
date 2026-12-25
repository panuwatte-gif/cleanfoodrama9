// ============================================================
// pages/ops/stock.js — แท็บ "สต๊อกรวม" (อ่านอย่างเดียว · ดูย้อนหลังได้)
//   ยอดตามระบบ = ยอดนับล่าสุด + ของเข้า (รับจากทองหล่อ + ซื้อ) − ของเสีย − ใช้ไป (ระบบหักจากยอดขาย × ตัวปรับ)
//   นับใหม่เมื่อไหร่ ยอดกลับไปเท่าที่นับ และระบบเก็บ "ส่วนต่าง" ไว้ปรับตัวหักของรอบต่อไป
//   ตัวเลขทั้งหมดคำนวณในฐานข้อมูล (ฟังก์ชัน rama9_kitchen_stock / rama9_kitchen_periods) — หน้านี้แค่แสดง
// ============================================================

import { h } from "../../utils/dom.js";
import { COUNT_STALE_DAYS, HISTORY_DAYS, STOCK_ALERTS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { yieldSection, yieldOf, yieldChart } from "./yield.js";
import { dayLabel, daysBetween, fmtQty, statusNotes, banner, heading, section, box, seg, groupPicker, validGroup, ALL_GROUPS, dateInput, foldRow, qty, kv, foot, note, empty, pic, softButton, loadingBox, who } from "./ui.js";

// ยอดติดลบไม่เกินค่านี้ = คลาดจากการตักจริง แสดงเป็น 0 "ใกล้หมด" · ลบมากกว่านี้ = ของเข้าลงไม่ครบ แสดง "?" (หน่วยเดียวกับรายการ)
const NEAR_ZERO = 0.15;
const st = { date: null, other: false, rows: null, periods: [], alerts: {}, items: [], busy: null, meta: { fresh: true }, open: null, seq: 0, loadedFor: null, failed: false, grp: null, yOpen: null };

export function stockBody(ctx) {
  if (!st.date) st.date = svc.bangkokToday();
  const root = h("div", { class: "o-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

async function reload(root, ctx) {
  const my = ++st.seq, date = st.date;
  if (svc.pendingCount()) await svc.flushOutbox();
  const [s, p, a, it] = await Promise.all([svc.fetchStock(date), svc.fetchPeriods(date), svc.fetchAlerts(date), svc.fetchItems()]);
  if (my !== st.seq) return;
  st.rows = s.data || []; st.periods = p.data || []; st.loadedFor = date;
  st.alerts = Object.fromEntries((a.data || []).map((x) => [x.item_id, x]));
  st.items = it.data || [];
  // รายการที่เพิ่งปิด/เปิดเตือนแต่ยังส่งไม่ถึงฐานข้อมูล (ออฟไลน์) → ยึดค่าที่เก็บในเครื่อง
  for (const x of st.items) {
    const cur = st.alerts[x.id];
    if (x.alert_off === true && !(cur && cur.alert_off === true)) st.alerts[x.id] = { ...(cur || { item_id: x.id }), alert_off: true, alert: null };
  }
  st.failed = !s.data;                    // ดึงไม่ได้ และไม่มีชุดเก่าในเครื่อง
  st.meta = { fresh: s.fresh, at: s.at };
  if (root.isConnected) paint(root, ctx);
}

const pct = (r) => (r == null ? null : Math.round((Number(r) - 1) * 100));

// ---------- แจ้งเตือนหมด / ใกล้หมด ----------
const alertOf = (r) => st.alerts[r.item_id] || {};
const leftText = (a) => (a.alert === "low" && a.days_left != null ? "พอใช้อีกราว " + fmtQty(a.days_left, 1) + " วัน" : a.alert === "low" && a.min_qty != null ? "ต่ำกว่าที่ตั้งไว้ (" + fmtQty(a.min_qty, 2) + ")" : "");

// เจ้าของปิด/เปิดแจ้งเตือนของรายการ (เก็บที่ตัวรายการ → LINE กับแอปเห็นตรงกัน)
async function setAlertOff(root, ctx, itemId, off) {
  if (st.busy) return;
  const item = st.items.find((x) => x.id === itemId);
  if (!item) { ctx.toast && ctx.toast("ยังโหลดรายการไม่ครบ ลองกดโหลดใหม่", "err"); return; }
  st.busy = itemId; paint(root, ctx);
  let r = null;
  try { r = await svc.saveItem({ ...item, alert_off: off }, who(ctx)); } catch (e) { console.error("[stock] alert", e); }
  st.busy = null;
  if (!r || !r.ok) { ctx.toast && ctx.toast((r && r.error) || "บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); if (root.isConnected) paint(root, ctx); return; }
  st.alerts[itemId] = { ...(st.alerts[itemId] || { item_id: itemId }), alert_off: off, ...(off ? { alert: null } : {}) };
  st.items = st.items.map((x) => (x.id === itemId ? { ...x, alert_off: off } : x));
  ctx.toast && ctx.toast(off ? "ปิดแจ้งเตือนรายการนี้แล้ว" : "เปิดแจ้งเตือนรายการนี้แล้ว");
  if (root.isConnected) { paint(root, ctx); reload(root, ctx); }
}

function alertCard(root, ctx, rows) {
  const owner = ctx.role === "owner", lines = [];
  for (const k of STOCK_ALERTS.kinds) for (const r of rows.filter((x) => alertOf(x).alert === k.id)) {
    const sub = leftText(alertOf(r));
    lines.push(h("div", { class: "o-row" }, h("span", { class: "o-main" }, h("b", null, r.name), k.id !== "out" && h("span", { class: "o-s" }, "เหลือ " + fmtQty(Math.max(0, Number(r.balance)), 2) + " " + r.unit + (sub ? " · " + sub : ""))),
      h("span", { class: "o-pill" + (k.id === "low" ? " low" : "") }, k.t),
      owner && h("button", { type: "button", class: "o-link", "aria-label": "ปิดเตือน " + r.name, disabled: st.busy === r.item_id, onClick: () => setAlertOff(root, ctx, r.item_id, true) }, "ปิดเตือน")));
  }
  const muted = owner ? rows.filter((r) => alertOf(r).alert_off === true) : [];
  if (!lines.length && !muted.length) return null;
  return h("section", { class: "o-alerts" }, h("div", { class: "o-atitle" }, pic("ic-bell", 34, 36), lines.length ? "ของหมด เช็กแล้วสั่งเพิ่ม" : "ไม่มีรายการที่ต้องเตือน"), lines,
    muted.length > 0 && h("details", null, h("summary", null, "ปิดเตือนไว้ " + muted.length + " รายการ (LINE ไม่เตือนด้วย)"),
      muted.map((r) => h("div", { class: "o-row" }, h("span", { class: "o-main" }, h("b", null, r.name)), h("button", { type: "button", class: "o-link", "aria-label": "เปิดเตือน " + r.name, disabled: st.busy === r.item_id, onClick: () => setAlertOff(root, ctx, r.item_id, false) }, "เปิดเตือน")))));
}

function detail(r, periods) {
  const hint = (t) => h("div", { class: "o-hint" }, t);
  const u = " " + r.unit;
  const out = [];
  if (r.count_date) {
    out.push(kv("นับล่าสุด " + dayLabel(r.count_date, { short: true }), fmtQty(r.count_qty) + u));
    if (Number(r.in_delivery)) out.push(kv("รับจากทองหล่อ", "+" + fmtQty(r.in_delivery) + u));
    if (Number(r.in_buy)) out.push(kv("ซื้อเข้า", "+" + fmtQty(r.in_buy) + u));
    if (Number(r.waste)) out.push(kv("ของเสีย", "−" + fmtQty(r.waste) + u));
    if (r.has_use_src) out.push(kv("ใช้ไป คิดจากยอดขาย" + (Number(r.factor) !== 1 ? " × " + fmtQty(r.factor, 2) : ""), "−" + fmtQty(r.use_adj) + u));
    else out.push(kv("ใช้ไป", "ระบบหักให้ไม่ได้"));
    out.push(kv("เหลือตามระบบ", fmtQty(r.balance) + u, "sum"));
    if (Number(r.balance) < -NEAR_ZERO) out.push(hint("ยอดติดลบไม่ได้แปลว่าของขาด · แปลว่าขายออกมากกว่าของที่มีบันทึกเข้า = มีของเข้าที่ยังไม่ได้ลง หรือรอบนับล่าสุดนับไม่ครบ · นับรายการนี้ใหม่ ยอดจะกลับมาตรง"));
    else if (Number(r.balance) < 0) out.push(hint("คลาดเล็กน้อยจากการตักจริง · ถือว่าใกล้หมด"));
  } else {
    out.push(hint("ยังไม่เคยนับ · ยอดจะเริ่มขึ้นหลังนับครั้งแรก"));
  }
  // ส่วนต่างของแต่ละรอบนับ (ระบบคิดว่าใช้ เทียบกับ ที่หายไปจริง)
  const ps = periods.filter((p) => p.item_id === r.item_id).sort((a, b) => (a.d1 < b.d1 ? 1 : -1)).slice(0, 4);
  if (r.has_use_src) { const yc = yieldChart(yieldOf(r.item_id, periods), r.unit); if (yc) out.push(h("div", { class: "o-dsub" }, "ใช้จริงเทียบสูตร แต่ละรอบนับ"), yc); }
  if (ps.length) {
    out.push(h("div", { class: "o-dsub" }, "ส่วนต่างของรอบนับที่ผ่านมา"));
    for (const p of ps) {
      const actual = Number(p.actual), sys = Number(p.use_sys);
      out.push(kv(dayLabel(p.d0, { short: true }) + " → " + dayLabel(p.d1, { short: true }) + " · หายจริง " + fmtQty(actual) + (r.has_use_src ? " · ระบบคิด " + fmtQty(sys) : ""),
        !r.has_use_src || !(sys > 0) ? "–" : actual < 0 ? "ของเพิ่ม?" : (pct(actual / sys) > 0 ? "+" : "") + pct(actual / sys) + "%"));
    }
    if (r.has_use_src) {
      out.push(hint(Number(r.factor_n) >= 2
        ? "ระบบปรับตัวหักให้แล้ว (× " + fmtQty(r.factor, 2) + ") จาก " + r.factor_n + " รอบนับล่าสุด"
        : "มีรอบนับ " + (r.factor_n || 0) + " รอบ · ระบบจะเริ่มปรับตัวหักเองเมื่อมีครบ 2 รอบ (กันปรับตามตัวเลขรอบเดียวที่อาจนับพลาด)"));
    }
  }
  return out;
}

function paint(root, ctx) {
  const today = svc.bangkokToday(), date = st.date;
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at, pending: svc.pendingCount(), rejected: svc.rejectedRows().length })];

  const pick = st.other ? "o" : date === today ? "t" : date === svc.addDays(today, -7) ? "w" : "o";
  const setDate = (d) => { st.date = d; st.rows = null; st.open = null; paint(root, ctx); reload(root, ctx); };
  const picker = [
    seg({ value: pick, label: "ดูยอดสิ้นวันไหน", options: [{ v: "t", t: "วันนี้" }, { v: "w", t: "7 วันก่อน" }, { v: "o", t: "เลือกวัน" }], onChange: (v) => {
      if (v === "o") { st.other = true; paint(root, ctx); return; }
      st.other = false; setDate(v === "t" ? today : svc.addDays(today, -7));
    } }),
    pick === "o" && dateInput({ value: date, max: today, label: "ดูยอดสิ้นวันที่", onChange: (v) => setDate(v > today ? today : v) })];

  if (st.rows == null || st.loadedFor !== date) { root.replaceChildren(...kids, section(picker), loadingBox("กำลังคำนวณยอด…")); return; }
  if (st.failed) {
    root.replaceChildren(...kids, section(picker), empty({ title: "โหลดยอดสต๊อกไม่ได้", sub: "เช็กสัญญาณเน็ต แล้วลองใหม่", action: softButton("ลองอีกครั้ง", () => { st.rows = null; paint(root, ctx); reload(root, ctx); }) }));
    return;
  }
  const rows = st.rows.filter((r) => r.active !== false).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  if (!rows.length) { root.replaceChildren(...kids, section(picker), empty({ title: "ยังไม่มีรายการสต๊อก", sub: "เพิ่มรายการได้ที่แท็บ นับสต๊อก" })); return; }

  // ป้ายหัว + คำเตือน
  const counted = rows.filter((r) => r.count_date), lastCount = counted.map((r) => r.count_date).sort().pop();
  const neg = rows.filter((r) => r.count_date && Number(r.balance) < -NEAR_ZERO && alertOf(r).alert_off !== true);
  const nOf = (id) => rows.filter((r) => alertOf(r).alert === id).length, out = nOf("out"), low = nOf("low"), when = date === today ? "" : "สิ้นวัน " + dayLabel(date, { short: true }) + "\n";
  kids.push(banner("stock", { title: when + (out ? "หมดแล้ว " + out + " อย่าง" : low ? "ใกล้หมด " + low + " อย่าง" : "ของยังพอทุกอย่าง"), text: "ยอดนี้ระบบคิดจากที่นับ บวกของเข้า ลบที่ขาย" }));
  if (lastCount) {
    const age = daysBetween(lastCount, date);
    if (age > COUNT_STALE_DAYS) kids.push(note("นับล่าสุด " + dayLabel(lastCount) + " (" + age + " วันก่อน) ยอดในหน้านี้เริ่มคลาดจากของจริง ควรนับใหม่", { tone: "warn" }));
  }
  if (neg.length) kids.push(note(neg.length + " รายการของเข้าลงไม่ครบ: " + neg.slice(0, 4).map((r) => r.name).join(", ") + (neg.length > 4 ? " …" : "") + " · ไม่ได้แปลว่าของขาด ระบบรู้ว่าขายออก แต่ไม่รู้ว่าของเข้ามา นับรายการเหล่านี้ใหม่ ยอดจะกลับมาตรง", { tone: "warn" }));
  const ac = alertCard(root, ctx, rows);
  if (ac) kids.push(ac);

  // ยอดแยกหมวด
  const groups = [];
  for (const r of rows) { let g = groups.find((x) => x.name === r.grp); if (!g) { g = { name: r.grp, items: [] }; groups.push(g); } g.items.push(r); }
  st.grp = validGroup(st.grp, groups.map((g) => g.name));
  const rowOf = (r) => {
    const open = st.open === r.item_id, bal = Number(r.balance), al = alertOf(r), days = al.days_left;
    const [sub, cls] = !r.count_date ? ["ยังไม่เคยนับ"] : bal < -NEAR_ZERO ? ["ของเข้าลงไม่ครบ นับใหม่", "warn"] : al.alert === "out" ? ["หมดแล้ว", "bad"]
      : al.alert === "low" ? [leftText(al) || "ใกล้หมด", "warn"] : al.alert_off === true ? ["ปิดเตือนไว้"] : bal <= 0 ? ["หมด"]
      : !r.has_use_src ? ["ยอดนับ " + dayLabel(r.count_date, { short: true })] : days != null ? ["พอใช้อีกราว " + fmtQty(days, Number(days) < 10 ? 1 : 0) + " วัน"] : ["ช่วงนี้ยังไม่มีการใช้"];
    return foldRow({ open, onToggle: () => { st.open = open ? null : r.item_id; paint(root, ctx); }, title: r.name, sub, subCls: cls,
      right: qty(!r.count_date ? "–" : bal < -NEAR_ZERO ? "?" : fmtQty(Math.max(0, bal), 2), r.unit, "md"), detail: open && detail(r, st.periods) });
  };
  kids.push(section(heading("ของที่เหลือ", "แตะรายการเพื่อดูว่าตัวเลขมาจากไหน"), picker,
    groupPicker({ value: st.grp, groups: groups.map((g) => g.name), onChange: (g) => { st.grp = g; st.open = null; paint(root, ctx); } }),
    box(groups.filter((g) => st.grp === ALL_GROUPS || g.name === st.grp).map((g) => [st.grp === ALL_GROUPS && h("h3", { class: "o-inhead" }, g.name), g.items.map(rowOf)])),
    foot("ผัก ถุง กล่อง ระบบหักให้เองไม่ได้ ตัวเลขคือยอดที่นับวันนั้นบวกของเข้า จะลดก็ต่อเมื่อนับใหม่" + (ctx.role === "owner" ? " · ผูกตัวหักได้ที่ นับสต๊อก → เพิ่มหรือแก้รายการ" : "")),
    foot("เคยนับแล้ว " + counted.length + " จาก " + rows.length + " รายการ · เลือกวันย้อนหลังได้ " + HISTORY_DAYS + " วันขึ้นไป")));
  if (ctx.role === "owner") { const ys = yieldSection(rows, st.periods, st, () => paint(root, ctx)); if (ys) kids.push(ys); }
  root.replaceChildren(...kids);
}
