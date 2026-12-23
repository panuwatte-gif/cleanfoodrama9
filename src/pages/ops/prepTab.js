// ============================================================
// pages/ops/prepTab.js — แท็บ "เตรียมของ" (พนักงานอ่านอย่างเดียว + กรอกของสุกที่เหลือ)
//   กล่อง 1: เตรียมของสำหรับวันพรุ่งนี้ = ของละลายในตู้เย็นที่ต้องมี
//            = ยอดขายวันที่สูงสุดในช่วงล่าสุด + เผื่อ (กติกาอยู่ที่ services/prepViewService.js · เจ้าของปรับได้ในแอป)
//            ไม่มียอดขายให้คิด (ออฟไลน์) → ใช้ตัวเลขสำรองของชีต
//   กล่อง 2: ทำให้สุกล่วงหน้า = เนื้อเปล่าที่ใช้แน่ ทำสุกไว้ก่อน ออเดอร์มาค่อยผัดกับซอส
//   ทุกแถวมีบรรทัดเทียบ "รอบก่อนหน้า": แผนของวันนั้น กับ ที่ขายจริงทั้งวัน
//   เจ้าของ: ปุ่ม "ตั้งค่ารายการ" ท้ายหน้า → ซ่อนรายการ / กำหนดตัวเลขเอง แยกกล่อง 1 กับกล่อง 2
// ตัวเลขทำสุกมาจาก services/prepPlanService.js (สคริปต์ของชีตคำนวณทุกคืน)
// ตัวเลขขายจริงมาจากฟังก์ชัน rama9_prep_use ในฐานข้อมูล (สูตรกรัมเดียวกับสคริปต์)
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note, emptyState } from "../../components/components.js";
import { bangkokToday, addDays, cachedPlan, fetchPlan, pickForToday } from "../../services/prepPlanService.js";
import { applyCookedLeft, cachedCookedLeft, fetchCookedLeft, saveCookedLeft, cookedForDate, parseQty } from "../../services/kitchenCountService.js";
import { fetchPrepUse, fetchPrepPeak } from "../../services/kitchenService.js";
import { cachedPrepView, fetchPrepView, savePrepView, normalizeView, thawByRule, cookByRule, applyView, peakUse, USE_LOOKBACK_DAYS, RULE_LIMITS, RULE_LABELS } from "../../services/prepViewService.js";
import { toggle } from "../../components/components.js";
import { dayLabel, who, foot, card, field, textInput, primaryButton, softButton } from "./ui.js";

const grams = (g) => Math.round(Number(g) || 0).toLocaleString("en-US");
const RICE_PER_DISH_G = 150;   // ข้าวสุกต่อ 1 จานมาตรฐาน (ใช้แปลงเป็น "ราวกี่จาน" ให้อ่านง่ายเท่านั้น)

// left = ของสุกที่เหลือของเช้าวันนี้ (null = ไม่มีใครกรอก → ใช้ตัวเลขเต็ม) · use = { "YYYY-MM-DD": { ชื่อ: กรัม } }
const pst = { map: {}, fresh: false, loading: false, seq: 0, left: null, leftOpen: false, leftVals: {}, leftSaving: false, use: {}, peak: {}, peakOrders: {}, peakKey: "",
  view: cachedPrepView(), setOpen: false, draft: null, setSaving: false };

export function prepBody(ctx) {
  pst.map = cachedPlan().map || {};      // วาดทันทีจากชุดที่เก็บไว้ แล้วค่อยดึงของใหม่
  pst.left = cachedCookedLeft(bangkokToday());
  const root = h("div", { class: "page stack ops-page" });
  paint(root, ctx);
  refresh(root, ctx);
  return root;
}

function refresh(root, ctx) {
  const my = ++pst.seq, today = bangkokToday();
  pst.loading = true;
  const repaint = () => { if (root.isConnected && !pst.leftOpen && !pst.setOpen) paint(root, ctx); };
  // ยอดช่วงเร่งด่วน: ดึงตามช่วงเวลาที่ตั้งไว้ (ใช้ค่าที่เก็บในเครื่องก่อน · ถ้าเจ้าของเปลี่ยนช่วง ดึงใหม่)
  const loadPeak = (rule) => {
    const key = rule.primeFrom + "-" + rule.primeTo;
    fetchPrepPeak(addDays(today, -USE_LOOKBACK_DAYS), addDays(today, -1), rule.primeFrom, rule.primeTo).then((r) => {
      if (my !== pst.seq) return;
      const peak = {}, n = {};
      for (const x of r.data || []) { (peak[x.d] || (peak[x.d] = {}))[x.name] = Number(x.g) || 0; n[x.d] = Number(x.orders) || 0; }
      pst.peak = peak; pst.peakOrders = n; pst.peakKey = key; repaint();
    }).catch(() => {});
  };
  loadPeak(pst.view.rule);
  fetchPrepView().then((r) => {
    if (my !== pst.seq) return;
    pst.view = r.view; repaint();
    if (r.view.rule.primeFrom + "-" + r.view.rule.primeTo !== pst.peakKey) loadPeak(r.view.rule);
  }).catch(() => {});
  fetchCookedLeft(today).then((left) => { if (my === pst.seq) { pst.left = left; repaint(); } }).catch(() => {});
  fetchPrepUse(addDays(today, -USE_LOOKBACK_DAYS), addDays(today, -1)).then((r) => {
    if (my !== pst.seq) return;
    const use = {};
    for (const x of r.data || []) { (use[x.d] || (use[x.d] = {}))[x.name] = Number(x.g) || 0; }
    pst.use = use; repaint();
  }).catch(() => {});
  fetchPlan().then((r) => {
    if (my !== pst.seq) return;
    pst.map = r.map; pst.fresh = r.fresh; pst.loading = false; repaint();
  }).catch(() => { if (my === pst.seq) { pst.loading = false; repaint(); } });
}

// รอบก่อนหน้า = วันล่าสุดก่อนวันนี้ที่มียอดขายในระบบ · คืน { date, label, sold:{}, plan:{cook:{},thaw:{}} } หรือ null
function lastRound(today) {
  const d = Object.keys(pst.use).filter((x) => x < today).sort().pop();
  if (!d) return null;
  const day = pst.map[d] || null, toMap = (a) => Object.fromEntries((a || []).map((x) => [x.name, x.g]));
  return { date: d, label: d === addDays(today, -1) ? "เมื่อวาน" : dayLabel(d, { short: true }), sold: pst.use[d], cook: day ? toMap(day.cook) : null, thaw: day ? toMap(day.thaw) : null };
}
// บรรทัดเทียบใต้ชื่อ: "เมื่อวาน: แผน 1,200 · ขายจริง 1,575"
function compareText(last, kind, name) {
  if (!last) return null;
  const sold = last.sold[name], plan = last[kind] ? last[kind][name] : null;
  if (sold == null && plan == null) return null;
  return last.label + ": " + (plan != null ? "แผน " + grams(plan) + " · " : "") + "ขายจริง " + (sold == null ? "0" : grams(sold));
}

function listCard({ tone, icon, title, sub, items, emptyText, extra }) {
  return h("div", { class: "soft-card soft-" + tone + " prep-card" },
    h("div", { class: "prep-card-head" },
      h("span", { class: "prep-card-ic" }, icon),
      h("div", null,
        h("div", { class: "prep-card-title" }, title),
        sub && h("div", { class: "prep-card-sub" }, sub))),
    items.length
      ? h("div", { class: "prep-rows" }, items.map((x) => h("div", { class: "prep-row" + (x.left != null && x.g === 0 ? " done" : "") },
          h("span", { class: "prep-name" }, x.name,
            x.fixed && h("span", { class: "prep-calc prep-fixed" }, "เจ้าของกำหนด" + (x.auto != null && x.left == null ? " (ระบบคิดได้ " + grams(x.auto) + ")" : "")),
            x.left != null && h("span", { class: "prep-calc" }, "แผน " + grams(x.plan) + " − เหลือ " + grams(x.left)),
            x.cmp && h("span", { class: "prep-calc prep-cmp" }, x.cmp)),
          x.left != null && x.g === 0
            ? h("span", { class: "prep-skip" }, "ไม่ต้องทำ")
            : [h("span", { class: "prep-num tnum" }, grams(x.g)), h("span", { class: "prep-unit" }, "กรัม")])))
      : h("div", { class: "prep-none" }, emptyText),
    extra);
}

// ฟอร์ม "ของสุกที่เหลือ" — กรอกเป็นกรัม · ช่องว่าง = ไม่เหลือ
function leftForm(root, ctx, items, forDate) {
  const btn = h("button", { type: "button", class: "btn btn-primary btn-block" }, pi("check", 16), "บันทึกของสุกที่เหลือ");
  const rows = items.map((x) => {
    const inp = h("input", { type: "text", inputMode: "numeric", class: "qty-in kc-in" + (pst.leftVals[x.name] ? " filled" : ""), value: pst.leftVals[x.name] || "", placeholder: "0", "aria-label": x.name + " เหลือ (กรัม)" });
    inp.addEventListener("input", () => {
      const v = inp.value.replace(/[^0-9]/g, "");
      if (v !== inp.value) inp.value = v;
      pst.leftVals[x.name] = v; inp.classList.toggle("filled", Boolean(v));
    });
    return h("label", { class: "kc-row" }, h("span", { class: "kc-name" }, x.name), inp, h("span", { class: "kc-unit" }, "กรัม"));
  });
  btn.addEventListener("click", async () => {
    if (pst.leftSaving) return;
    pst.leftSaving = true; btn.disabled = true; btn.style.opacity = 0.5;
    const g = {};
    for (const x of items) g[x.name] = parseQty(pst.leftVals[x.name]) || 0;
    let r = null;
    try { r = await saveCookedLeft(g, who(ctx), forDate); }
    catch (e) { console.error("[prep] saveCookedLeft", e); }
    pst.leftSaving = false;
    if (!r || !r.saved) { btn.disabled = false; btn.style.opacity = 1; ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง"); return; }
    if (forDate === bangkokToday()) pst.left = g;
    pst.leftVals = {}; pst.leftOpen = false;
    ctx.toast && ctx.toast((r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อต่อเน็ตได้") + " · ใช้กับเช้า" + dayLabel(forDate));
    if (root.isConnected) paint(root, ctx);
  });
  return h("div", { class: "kc-card prep-left" },
    h("div", { class: "kc-head" }, h("span", { class: "kc-ic" }, "🍱"), h("span", null, "ของสุกที่เหลือ"), h("span", { class: "kc-n" }, "ใช้กับเช้า" + dayLabel(forDate))),
    h("div", { class: "kc-hint" }, "ชั่งเนื้อสัตว์ที่ทำสุกไว้แล้วยังเหลือ (เนื้อเปล่า ยังไม่ใส่ซอส) · ไม่เหลือ ปล่อยว่างได้ · ระบบหักออกจากตัวเลขทำสุกให้เอง"),
    rows, btn,
    h("button", { type: "button", class: "btn btn-block prep-cancel", onClick: () => { pst.leftOpen = false; paint(root, ctx); } }, "ยกเลิก"));
}

// ฟอร์มเจ้าของ: กติกาของละลาย + ซ่อน/กำหนดตัวเลขเอง ทีละรายการ แยก 2 กล่อง
function settingsForm(root, ctx, p, thawR, cookR) {
  const d = pst.draft, today = bangkokToday();
  const peak = peakUse(pst.use, today, USE_LOOKBACK_DAYS, addDays);
  const sheetCook = Object.fromEntries(cookR.items.map((x) => [x.name, x.g]));
  const autoThaw = Object.fromEntries(thawR.items.map((x) => [x.name, x.g]));
  const names = (side, auto) => [...new Set([...Object.keys(auto), ...Object.keys(peak), ...Object.keys(d[side])])];
  const close = () => { pst.setOpen = false; pst.draft = null; paint(root, ctx); };
  const rows = (side, auto) => names(side, auto).map((name) => {
    const s = d[side][name] || (d[side][name] = {});
    const inp = textInput({ value: s.g > 0 ? String(s.g) : "", placeholder: auto[name] != null ? "ระบบ " + grams(auto[name]) : "–", numeric: true, cls: "prep-set-inp", onInput: (v) => { const n = Math.round(Number(v)); if (v !== "" && n > 0) s.g = n; else delete s.g; } });
    const row = h("div", { class: "prep-set-row" + (s.hide ? " off" : "") },
      h("span", { class: "prep-set-name" }, name),
      inp, h("span", { class: "prep-unit" }, "กรัม"),
      toggle(!s.hide, (on) => { if (on) delete s.hide; else s.hide = true; root.replaceChildren(settingsForm(root, ctx, p, thawR, cookR)); }));
    return row;
  });
  const numField = (label, key, lim, hint) => field(label, textInput({ value: String(d.rule[key]), numeric: true, onInput: (v) => { d.rule[key] = v; } }), { hint: hint + " (" + lim[0] + "–" + lim[1] + ")" }).node;
  const btn = primaryButton(pst.setSaving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า", async () => {
    if (pst.setSaving) return;
    for (const [k, lim] of Object.entries(RULE_LIMITS)) {
      const n = Number(d.rule[k]);
      if (String(d.rule[k]).trim() === "" || !Number.isFinite(n) || n < lim[0] || n > lim[1]) { ctx.toast && ctx.toast(RULE_LABELS[k] + " ต้องเป็นตัวเลข " + lim[0] + " ถึง " + lim[1], "err"); return; }
    }
    if (Number(d.rule.primeTo) <= Number(d.rule.primeFrom)) { ctx.toast && ctx.toast("ช่วงเร่งด่วน: เวลาจบต้องมากกว่าเวลาเริ่ม", "err"); return; }
    pst.setSaving = true; btn.disabled = true;
    const r = await savePrepView(normalizeView(d));
    pst.setSaving = false;
    if (!r.ok) { btn.disabled = false; ctx.toast && ctx.toast(r.error, "err"); return; }
    pst.view = r.view; ctx.toast && ctx.toast("บันทึกการตั้งค่าแล้ว · พนักงานเห็นตามนี้ทันที");
    close();
  });
  const hint = "สวิตช์ปิด = ซ่อนจากพนักงาน · ช่องตัวเลขเว้นว่าง = ใช้ตัวเลขของระบบ · ใส่ตัวเลข = ใช้ตัวเลขนั้นทุกวันจนกว่าจะลบออก";
  return h("div", { class: "stack" },
    softButton("กลับ (ไม่บันทึก)", close, { icon: "arrowl" }),
    card({ icon: "❄️", title: "กติกาของละลาย", hint: "ของละลายที่ต้องมี = วันที่ขายมากสุดในช่วงที่ดูย้อนหลัง + เผื่อ" },
      numField("ดูย้อนหลังกี่วัน", "days", RULE_LIMITS.days, "วันมากขึ้น = ตัวเลขสูงขึ้น ปลอดภัยขึ้น แต่กินที่ตู้เย็น"),
      numField("เผื่อกี่ %", "bufferPct", RULE_LIMITS.bufferPct, "0 = เท่าวันที่ขายมากสุดพอดี")),
    card({ icon: "🍳", title: "กติกาทำสุกล่วงหน้า", hint: "ทำสุกไว้ = ปริมาณที่ขายในช่วงเร่งด่วนของวันปกติ (ค่ากลางของช่วงที่ดูย้อนหลัง) · นอกช่วงเร่งด่วนผัดทีละจาน" },
      numField("ช่วงเร่งด่วนเริ่มกี่โมง", "primeFrom", RULE_LIMITS.primeFrom, "เช่น 10 = 10:00"),
      numField("ช่วงเร่งด่วนจบกี่โมง", "primeTo", RULE_LIMITS.primeTo, "เช่น 13 = ถึง 13:00"),
      numField("ทำสุกกี่ % ของวันปกติ", "cookPct", RULE_LIMITS.cookPct, "100 = เท่าวันปกติ · ของเหลือบ่อยให้ลด · ไม่พอบ่อยให้เพิ่ม")),
    card({ icon: "🍳", title: "ทำสุกล่วงหน้า (เช้า)", hint }, rows("cook", sheetCook)),
    card({ icon: "❄️", title: "ของละลายสำหรับพรุ่งนี้ (ปิดร้าน)", hint }, rows("thaw", autoThaw)),
    btn);
}

function paint(root, ctx) {
  const today = bangkokToday();
  const p = pickForToday(pst.map, today);
  if (!p.src) {
    root.replaceChildren(emptyState({ iconName: "clipboard", title: pst.loading ? "กำลังโหลดตัวเลข…" : "ยังไม่มีตัวเลขของวันนี้", sub: pst.loading ? "" : "ระบบคำนวณให้ทุกคืนหลังปิดร้าน · ถ้ายังไม่ขึ้น แจ้งเจ้าของร้าน" }));
    return;
  }
  const kids = [];
  if (p.stale) kids.push(note("ตัวเลขชุดนี้ยังไม่ได้อัปเดตเมื่อคืน (ใช้ยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + ") · ใช้เป็นแนวทางได้ แต่แจ้งเจ้าของร้านด้วย", { amber: true }));
  else if (!pst.fresh && !pst.loading) kids.push(note("ต่อเน็ตไม่ได้ · กำลังแสดงตัวเลขที่เก็บไว้ในเครื่อง", { amber: true }));

  // ของสุกที่เหลือ: มีคนกรอกของเช้านี้ → หักให้ · ไม่มี → ตัวเลขเต็มตามแผน (ตัวสำรอง)
  const forDate = cookedForDate();
  const last = lastRound(today);
  const view = pst.view, rule = view.rule;
  const win = rule.primeFrom + ":00–" + rule.primeTo + ":00";
  // ทำสุก: กติกา "วันปกติของช่วงเร่งด่วน" (ไม่มียอดให้คิด → ตัวเลขสำรองของชีต) → ทับด้วยที่เจ้าของตั้ง → หักของสุกที่เหลือ
  const cookR = cookByRule(pst.peak, today, rule, p.cookDay ? p.cookDay.cook : [], addDays);
  const cookV = applyView(cookR.items, view.cook);
  const formItems = cookV.shown;
  const hasLeft = Boolean(pst.left) && cookV.shown.length > 0;
  const cookMeta = new Map(cookV.shown.map((x) => [x.name, x]));
  const cookItems = applyCookedLeft(cookV.shown, hasLeft ? pst.left : null).map((x) => {
    const m = cookMeta.get(x.name) || {};
    return { ...x, fixed: Boolean(m.fixed), auto: m.auto,
      cmp: cookR.fromRule ? "ช่วง " + win + " วันปกติใช้ " + grams(m.typ) + " · วันที่มากสุด " + grams(m.max) + " · ประมาณ " + Math.round(x.g / 100) + " จาน" : compareText(last, "cook", x.name) };
  });
  // ของละลาย: กติกา "วันที่ขายสูงสุด + เผื่อ" → ทับด้วยที่เจ้าของตั้ง
  const thawR = thawByRule(pst.use, today, rule, p.thawDay ? p.thawDay.thaw : [], addDays);
  const thawV = applyView(thawR.items, view.thaw);
  const thawItems = thawV.shown.map((x) => ({ ...x, cmp: thawR.fromRule
    ? (last && last.sold[x.name] != null ? last.label + "ขายจริง " + grams(last.sold[x.name]) + " · " : "") + "สูงสุดใน " + rule.days + " วัน " + grams(x.peak)
    : compareText(last, "thaw", x.name) }));

  if (pst.setOpen && ctx.role === "owner") { root.replaceChildren(settingsForm(root, ctx, p, thawR, cookR)); return; }
  if (pst.leftOpen && formItems.length) { root.replaceChildren(leftForm(root, ctx, formItems, forDate)); return; }

  // ทำไมต้องทำ: ตัวเลขจริงของรอบล่าสุด ให้เห็นว่าออเดอร์กระจุกช่วงไหน
  const pk = Object.keys(pst.peakOrders).filter((d) => d < today).sort().pop();
  kids.push(h("div", { class: "prep-why" },
    h("div", { class: "prep-why-t" }, "ทำไมต้องทำสุกไว้ก่อน"),
    h("div", { class: "prep-why-b" },
      "ช่วง " + win + " ออเดอร์เข้าพร้อมกัน" + (pk ? " (" + (pk === addDays(today, -1) ? "เมื่อวาน" : dayLabel(pk, { short: true })) + "เข้า " + pst.peakOrders[pk] + " ออเดอร์ในช่วงนี้)" : "")
      + " · เนื้อดิบต้องรอสุกทีละจาน คิวจะค้าง ไรเดอร์รอ ร้านโดนนับว่าช้า"),
    h("div", { class: "prep-why-b" }, "เนื้อสุกไว้แล้ว = ออเดอร์มา ผัดกับซอส 1–2 นาทีจบ"),
    h("div", { class: "prep-steps" },
      h("div", null, h("b", null, "ก่อน " + rule.primeFrom + ":00"), " ทำเนื้อให้สุกตามตัวเลขข้อ 1"),
      h("div", null, h("b", null, win), " ใช้เนื้อสุกผัดกับซอสตามออเดอร์ · หมดแล้วผัดสดจากของละลาย"),
      h("div", null, h("b", null, "หลัง " + rule.primeTo + ":00"), " ไม่ต้องทำสุกเพิ่ม ผัดทีละจาน · ของสุกที่เหลือใช้ให้หมดก่อน"),
      h("div", null, h("b", null, "ปิดร้าน"), " เติมของละลายตามข้อ 2 และชั่งของสุกที่เหลือ"))));

  kids.push(listCard({
    tone: "amber", icon: "🍳",
    title: hasLeft ? "1. ทำให้สุกก่อน " + rule.primeFrom + ":00 · ทำเพิ่มเท่านี้" : "1. ทำให้สุกก่อน " + rule.primeFrom + ":00",
    sub: "เนื้อเปล่า ยังไม่ใส่ซอส · " + (cookR.fromRule ? "ตัวเลข = ที่ขายช่วง " + win + " ของวันปกติ พอผ่านช่วงเร่งด่วน ไม่ได้ทำเผื่อทั้งวัน" : "ยังโหลดยอดช่วงเร่งด่วนไม่ได้ ใช้ตัวเลขสำรองไปก่อน")
      + (hasLeft ? " · หักของสุกที่เหลือให้แล้ว" : " · ยังไม่ได้กรอกของสุกที่เหลือ ถ้ามีของเหลือให้หักออกเอง"),
    items: cookItems,
    emptyText: cookV.hidden.length || cookR.skipped.length ? "วันนี้ไม่มีรายการที่ต้องทำสุกไว้ก่อน · ทำตามออเดอร์" : "ยังไม่มีตัวเลขของวันนี้",
    extra: formItems.length ? h("button", { type: "button", class: "btn btn-soft btn-block prep-leftbtn", onClick: () => { pst.leftVals = {}; pst.leftOpen = true; paint(root, ctx); } },
      pi("scale", 15), (hasLeft && forDate === p.today ? "แก้ของสุกที่เหลือ" : "กรอกของสุกที่เหลือ") + (forDate === p.today ? "" : " (สำหรับเช้า" + dayLabel(forDate) + ")")) : null,
  }));
  const noCook = [...new Set([...cookR.skipped, ...cookV.hidden, ...(cookR.fromRule ? [] : (p.src.noCook || []).filter(Boolean))])];
  if (noCook.length) kids.push(foot("ไม่ต้องทำสุกไว้ก่อน (ช่วงเร่งด่วนขายน้อย ผัดตอนสั่ง): " + noCook.join(", ")));

  // ข้าวที่ต้องหุงวันนี้: สคริปต์ของชีตคิดจากยอดที่คาดว่าขายทั้งวัน แล้วแตกเป็นข้าวสารตามสูตรผสม (แท็บ ตั้งค่า ในชีต)
  for (const r of (p.cookDay && p.cookDay.rice) || []) {
    const mix = r.parts.length > 1;
    kids.push(listCard({
      tone: "green", icon: "🍚",
      title: "หุง" + r.name + "วันนี้" + (mix ? " · สูตรผสม" : ""),
      sub: "ตวงข้าวสารตามนี้" + (mix ? " รวม " + grams(r.raw) + " กรัม" : "") + " · ได้ข้าวสุกประมาณ " + grams(r.cooked) + " กรัม (ราว " + Math.round(r.cooked / RICE_PER_DISH_G) + " จาน)"
        + " · ตัวเลข = ที่คาดว่าขายทั้งวัน แบ่งหุงเป็นรอบได้ หมดแล้วหุงเพิ่ม",
      items: r.parts.map((x) => ({ name: x.name + " (ข้าวสาร)", g: x.g })), emptyText: "",
    }));
  }

  kids.push(listCard({
    tone: "blue", icon: "❄️",
    title: "2. ตอนปิดร้าน · เติมของละลายสำหรับพรุ่งนี้",
    sub: (p.thawIsTomorrow ? "ของละลายที่ต้องมีในตู้เย็นสำหรับ" + dayLabel(p.tomorrow) : "ของละลายที่ต้องมีในตู้เย็น") + " · ดูของที่เหลือ แล้วย้ายจากช่องแข็งลงมาเติมให้ครบ · ใช้ถุงเก่าก่อน"
      + (thawR.fromRule ? " · ตัวเลข = วันที่ขายมากสุดใน " + rule.days + " วันล่าสุด" + (rule.bufferPct ? " + เผื่อ " + rule.bufferPct + "%" : "") + " เพื่อไม่ให้ของขาดทั้งวัน" : " · ยังโหลดยอดขายไม่ได้ ใช้ตัวเลขสำรองไปก่อน (อาจมากเกิน)"),
    items: thawItems, emptyText: thawV.hidden.length ? "เจ้าของซ่อนรายการไว้ทั้งหมด" : "ยังไม่มีตัวเลข",
  }));
  if (thawV.hidden.length) kids.push(foot("ไม่ต้องละลายไว้ก่อน (เจ้าของซ่อนไว้): " + thawV.hidden.join(", ")));

  kids.push(foot((last
    ? "ตัวเลขทำสุกน้อยกว่าที่ขายทั้งวันโดยตั้งใจ (พอแค่ช่วงเร่งด่วน ของสุกจะได้ไม่ค้างจนแห้ง) · ของละลายไม่พอระหว่างวัน เอาออกมาละลายเพิ่มได้"
    : "ยังไม่มียอดขายของรอบก่อนหน้าให้เทียบ")
    + " · น้ำหนักที่ตักขาย · คำนวณจากยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + (pst.loading ? " · กำลังโหลด…" : "")));
  if (ctx.role === "owner") {
    kids.push(softButton("ตั้งค่ารายการ: ซ่อน / แก้ตัวเลข (เจ้าของ)", () => { pst.draft = JSON.parse(JSON.stringify(pst.view)); pst.setOpen = true; paint(root, ctx); }, { icon: "edit" }));
  }
  if (ctx.role === "owner" && ctx.back) {
    kids.push(h("button", { type: "button", class: "btn btn-soft btn-block", onClick: () => ctx.go({ name: "forecast" }) }, pi("trend", 15), "หน้าพยากรณ์ 7 วันแบบเดิม (เจ้าของ)"));
  }
  root.replaceChildren(...kids);
}
