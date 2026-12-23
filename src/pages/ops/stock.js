// ============================================================
// pages/ops/stock.js — แท็บ "สต๊อกรวม" (อ่านอย่างเดียว · ดูย้อนหลังได้)
//   ยอดตามระบบ = ยอดนับล่าสุด + ของเข้า (รับจากทองหล่อ + ซื้อ) − ของเสีย − ใช้ไป (ระบบหักจากยอดขาย × ตัวปรับ)
//   นับใหม่เมื่อไหร่ ยอดกลับไปเท่าที่นับ และระบบเก็บ "ส่วนต่าง" ไว้ปรับตัวหักของรอบต่อไป
//   ตัวเลขทั้งหมดคำนวณในฐานข้อมูล (ฟังก์ชัน rama9_kitchen_stock / rama9_kitchen_periods) — หน้านี้แค่แสดง
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note, emptyState } from "../../components/components.js";
import { groupIcon, COUNT_STALE_DAYS, HISTORY_DAYS, STOCK_ALERTS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, daysBetween, fmtQty, statusNotes, card, chips, dateInput, foot, loadingBox, who } from "./ui.js";

// ยอดติดลบไม่เกินค่านี้ = คลาดจากการตักจริง แสดงเป็น 0 "ใกล้หมด" · ลบมากกว่านี้ = ของเข้าลงไม่ครบ แสดง "?" (หน่วยเดียวกับรายการ)
const NEAR_ZERO = 0.15;
const st = { date: null, other: false, rows: null, periods: [], alerts: {}, items: [], busy: null, meta: { fresh: true }, open: null, seq: 0, loadedFor: null, failed: false };

export function stockBody(ctx) {
  if (!st.date) st.date = svc.bangkokToday();
  const root = h("div", { class: "page stack ops-page" });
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
  const owner = ctx.role === "owner";
  const lines = [];
  for (const k of STOCK_ALERTS.kinds) {
    const list = rows.filter((r) => alertOf(r).alert === k.id);
    if (!list.length) continue;
    lines.push(h("div", { class: "ops-sub" }, k.t + " " + list.length + " รายการ"));
    for (const r of list) {
      const a = alertOf(r), sub = leftText(a);
      lines.push(h("div", { class: "ops-alert" },
        h("span", { class: "ops-alert-name" }, h("span", { class: "ops-tag " + k.tag }, k.t), r.name, sub && h("small", null, sub)),
        k.id !== "out" && h("span", { class: "ops-alert-q tnum" }, fmtQty(Math.max(0, Number(r.balance)), 2) + " " + r.unit),
        owner && h("button", { type: "button", class: "ops-alert-off", disabled: st.busy === r.item_id, onClick: () => setAlertOff(root, ctx, r.item_id, true) }, "ปิดเตือน")));
    }
  }
  const muted = rows.filter((r) => alertOf(r).alert_off === true);
  if (!lines.length && !(owner && muted.length)) return null;
  return card({ icon: "🔔", title: "ของหมด / ใกล้หมด", hint: lines.length ? (owner ? "รายการที่เลิกใช้หรือไม่ต้องเตือนแล้ว กด ปิดเตือน ได้ · ข้อความ LINE จะไม่เตือนรายการนั้นด้วย" : null) : "ตอนนี้ไม่มีรายการที่ต้องเตือน" },
    lines,
    owner && muted.length ? h("details", { class: "ops-details" },
      h("summary", null, "ปิดแจ้งเตือนไว้ " + muted.length + " รายการ"),
      muted.map((r) => h("div", { class: "ops-alert" },
        h("span", { class: "ops-alert-name" }, r.name),
        h("button", { type: "button", class: "ops-alert-off on", disabled: st.busy === r.item_id, onClick: () => setAlertOff(root, ctx, r.item_id, false) }, "เปิดเตือน")))) : null);
}

function detail(r, periods) {
  const line = (k, v, cls) => h("div", { class: "ops-kv" + (cls ? " " + cls : "") }, h("span", null, k), h("b", { class: "tnum" }, v));
  const u = " " + r.unit;
  const out = [];
  if (r.count_date) {
    out.push(line("นับล่าสุด " + dayLabel(r.count_date, { short: true }), fmtQty(r.count_qty) + u));
    if (Number(r.in_delivery)) out.push(line("+ รับจากทองหล่อ", "+" + fmtQty(r.in_delivery) + u));
    if (Number(r.in_buy)) out.push(line("+ ซื้อเข้า", "+" + fmtQty(r.in_buy) + u));
    if (Number(r.waste)) out.push(line("− ของเสีย", "−" + fmtQty(r.waste) + u));
    if (r.has_use_src) out.push(line("− ใช้ไป (ระบบหักจากยอดขาย" + (Number(r.factor) !== 1 ? " × " + fmtQty(r.factor, 2) : "") + ")", "−" + fmtQty(r.use_adj) + u));
    else out.push(line("− ใช้ไป", "ระบบหักให้ไม่ได้", "muted"));
    out.push(line("= ยอดตามระบบ", fmtQty(r.balance) + u, "sum"));
    if (Number(r.balance) < -NEAR_ZERO) out.push(h("div", { class: "ops-hint" }, "ยอดติดลบไม่ได้แปลว่าของขาด · แปลว่าขายออกมากกว่าของที่มีบันทึกเข้า = มีของเข้าที่ยังไม่ได้ลง หรือรอบนับล่าสุดนับไม่ครบ · นับรายการนี้ใหม่ ยอดจะกลับมาตรง"));
    else if (Number(r.balance) < 0) out.push(h("div", { class: "ops-hint" }, "คลาดเล็กน้อยจากการตักจริง · ถือว่าใกล้หมด"));
  } else {
    out.push(h("div", { class: "ops-hint" }, "ยังไม่เคยนับ · ยอดจะเริ่มขึ้นหลังนับครั้งแรก"));
  }
  // ส่วนต่างของแต่ละรอบนับ (ระบบคิดว่าใช้ เทียบกับ ที่หายไปจริง)
  const ps = periods.filter((p) => p.item_id === r.item_id).sort((a, b) => (a.d1 < b.d1 ? 1 : -1)).slice(0, 4);
  if (ps.length) {
    out.push(h("div", { class: "ops-sub" }, "ส่วนต่างของรอบนับที่ผ่านมา"));
    for (const p of ps) {
      const actual = Number(p.actual), sys = Number(p.use_sys);
      out.push(h("div", { class: "ops-kv sm" },
        h("span", null, dayLabel(p.d0, { short: true }) + " → " + dayLabel(p.d1, { short: true }) + " · หายจริง " + fmtQty(actual) + (r.has_use_src ? " · ระบบคิด " + fmtQty(sys) : "")),
        h("b", { class: "tnum" }, !r.has_use_src || !(sys > 0) ? "–" : actual < 0 ? "ของเพิ่ม?" : (pct(actual / sys) > 0 ? "+" : "") + pct(actual / sys) + "%")));
    }
    if (r.has_use_src) {
      out.push(h("div", { class: "ops-hint" }, Number(r.factor_n) >= 2
        ? "ระบบปรับตัวหักให้แล้ว (× " + fmtQty(r.factor, 2) + ") จาก " + r.factor_n + " รอบนับล่าสุด"
        : "มีรอบนับ " + (r.factor_n || 0) + " รอบ · ระบบจะเริ่มปรับตัวหักเองเมื่อมีครบ 2 รอบ (กันปรับตามตัวเลขรอบเดียวที่อาจนับพลาด)"));
    }
  }
  return h("div", { class: "ops-detail" }, out);
}

function paint(root, ctx) {
  const today = svc.bangkokToday(), date = st.date;
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at, pending: svc.pendingCount(), rejected: svc.rejectedRows().length })];

  const pick = st.other ? "o" : date === today ? "t" : date === svc.addDays(today, -7) ? "w" : "o";
  const setDate = (d) => { st.date = d; st.rows = null; st.open = null; paint(root, ctx); reload(root, ctx); };
  kids.push(card({ icon: "📅", title: "ดูยอด ณ สิ้นวันไหน" },
    chips({ value: pick, options: [{ v: "t", t: "วันนี้" }, { v: "w", t: "7 วันก่อน" }, { v: "o", t: "เลือกวัน" }], onChange: (v) => {
      if (v === "o") { st.other = true; paint(root, ctx); return; }
      st.other = false; setDate(v === "t" ? today : svc.addDays(today, -7));
    } }),
    pick === "o" && h("div", { class: "ops-gap" }, dateInput({ value: date, max: today, onChange: (v) => setDate(v > today ? today : v) }))));

  if (st.rows == null || st.loadedFor !== date) { root.replaceChildren(...kids, loadingBox("กำลังคำนวณยอด…")); return; }
  if (st.failed) {
    root.replaceChildren(...kids, emptyState({ iconName: "alert", title: "โหลดยอดสต๊อกไม่ได้", sub: "เช็กสัญญาณเน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน",
      action: h("button", { type: "button", class: "btn btn-soft", onClick: () => { st.rows = null; paint(root, ctx); reload(root, ctx); } }, pi("refresh", 15), "ลองอีกครั้ง") }));
    return;
  }
  const rows = st.rows.filter((r) => r.active !== false);
  if (!rows.length) { root.replaceChildren(...kids, emptyState({ iconName: "box", title: "ยังไม่มีรายการสต๊อก", sub: "เพิ่มรายการได้ที่แท็บ นับสต๊อก" })); return; }

  // สรุป + คำเตือน
  const counted = rows.filter((r) => r.count_date);
  const lastCount = counted.map((r) => r.count_date).sort().pop();
  const neg = rows.filter((r) => r.count_date && Number(r.balance) < -NEAR_ZERO && alertOf(r).alert_off !== true);
  const never = rows.filter((r) => !r.count_date);
  if (lastCount) {
    const age = daysBetween(lastCount, date);
    if (age > COUNT_STALE_DAYS) kids.push(note("นับล่าสุด " + dayLabel(lastCount) + " (" + age + " วันก่อน) · ยอดในหน้านี้เริ่มคลาดจากของจริง ควรนับใหม่", { amber: true, iconName: "alert" }));
  }
  if (neg.length) kids.push(note("มี " + neg.length + " รายการที่ของเข้าลงไม่ครบ: " + neg.slice(0, 4).map((r) => r.name).join(", ") + (neg.length > 4 ? " …" : "") + " · ไม่ได้แปลว่าของขาด · ระบบรู้ว่าขายออก แต่ไม่รู้ว่าของเข้ามา · นับรายการเหล่านี้ใหม่ในแท็บนับสต๊อก", { amber: true, iconName: "alert" }));

  const ac = alertCard(root, ctx, rows);
  if (ac) kids.push(ac);

  const groups = [];
  for (const r of rows) { let g = groups.find((x) => x.name === r.grp); if (!g) { g = { name: r.grp, items: [] }; groups.push(g); } g.items.push(r); }
  for (const g of groups) {
    kids.push(card({ icon: groupIcon(g.name), title: g.name, right: g.items.length + " รายการ" },
      g.items.map((r) => {
        const open = st.open === r.item_id, bal = Number(r.balance), al = alertOf(r);
        const tag = !r.count_date ? h("span", { class: "ops-tag gray" }, "ยังไม่เคยนับ")
          : bal < -NEAR_ZERO ? h("span", { class: "ops-tag amber" }, "ของเข้าลงไม่ครบ · นับใหม่")
          : al.alert === "out" ? h("span", { class: "ops-tag red" }, "หมด")
          : al.alert === "low" ? h("span", { class: "ops-tag amber" }, "ใกล้หมด")
          : al.alert_off === true ? h("span", { class: "ops-tag gray" }, "ปิดเตือน")
          : bal <= 0 ? h("span", { class: "ops-tag gray" }, "หมด")
          : !r.has_use_src ? h("span", { class: "ops-tag gray" }, "ยอดนับ " + dayLabel(r.count_date, { short: true })) : null;
        return h("div", { class: "ops-stock" + (open ? " open" : "") },
          h("button", { type: "button", class: "ops-stock-row", onClick: () => { st.open = open ? null : r.item_id; paint(root, ctx); } },
            h("span", { class: "ops-stock-name" }, r.name, tag),
            h("span", { class: "ops-stock-q tnum" + (bal < -NEAR_ZERO ? " unknown" : "") }, !r.count_date ? "–" : bal < -NEAR_ZERO ? "?" : fmtQty(Math.max(0, bal), 2)),
            h("span", { class: "ops-line-u" }, r.unit),
            pi(open ? "chevd" : "chev", 14)),
          open && detail(r, st.periods));
      })));
  }
  kids.push(foot("แตะรายการเพื่อดูที่มาของตัวเลข · " + counted.length + " จาก " + rows.length + " รายการเคยนับแล้ว" + (never.length ? " · ยังไม่เคยนับ " + never.length : "") + " · ดูย้อนหลังได้ " + HISTORY_DAYS + " วันขึ้นไป (เลือกวัน)"));
  kids.push(foot("รายการที่มีป้ายเทา ยอดนับ + วันที่: ระบบหักการใช้ให้ไม่ได้ (ไม่รู้ว่าขายแล้วใช้เท่าไหร่) ตัวเลขคือยอดที่นับวันนั้น บวกของเข้า · จะลดก็ต่อเมื่อนับใหม่" + (ctx.role === "owner" ? " · ผูกตัวหักได้ที่ นับสต๊อก → เพิ่ม/แก้รายการ" : "")));
  root.replaceChildren(...kids);
}
