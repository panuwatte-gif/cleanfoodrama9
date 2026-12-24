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
import { applyCookedLeft, cachedCookedLeft, fetchCookedLeft, saveCookedLeft, cookedForDate, parseQty, cachedThawCounts, fetchThawCounts, saveThawLeft } from "../../services/kitchenCountService.js";
import { fetchPrepUse, fetchPrepPeak, fetchCookPlan, fetchKitchenSpeed } from "../../services/kitchenService.js";
import { cachedPrepView, fetchPrepView, savePrepView, normalizeView, thawByRule, cookByRule, cookByPlan, mixFinished, applyView, peakUse, USE_LOOKBACK_DAYS, THAW_LOOKBACK_DAYS, RULE_LIMITS, RULE_LABELS } from "../../services/prepViewService.js";
import { toggle } from "../../components/components.js";
import { splitHalves, thawState, thawRows, minOf } from "../../services/thawService.js";
import { THAW_HOURS, COOK_PLAN_MIN_G, RUSH_SETUP, COOK_MIX } from "../../config/kitchenOps.js";
import { dayLabel, who, foot, card, field, textInput, primaryButton, softButton } from "./ui.js";

const grams = (g) => Math.round(Number(g) || 0).toLocaleString("en-US");
const bangkokHour = (now = new Date()) => {
  try { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hour12: false }).format(now)) % 24; }
  catch { return (now.getUTCHours() + 7) % 24; }
};
const RICE_PER_DISH_G = 150;   // ข้าวสุกต่อ 1 จานมาตรฐาน (ใช้แปลงเป็น "ราวกี่จาน" ให้อ่านง่ายเท่านั้น)

// left = ของสุกที่เหลือของเช้าวันนี้ (null = ไม่มีใครกรอก → ใช้ตัวเลขเต็ม) · use = { "YYYY-MM-DD": { ชื่อ: กรัม } }
const pst = { map: {}, fresh: false, loading: false, seq: 0, left: null, leftOpen: false, leftVals: {}, leftSaving: false, use: {}, peak: {}, peakOrders: {}, peakKey: "",
  view: cachedPrepView(), setOpen: false, draft: null, setSaving: false,
  half: null, halfKey: "", thawCounts: cachedThawCounts(), thawOpen: null, thawVals: {}, thawSaving: false, plan: null, speed: null };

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
  const repaint = () => { if (root.isConnected && !pst.leftOpen && !pst.setOpen && !pst.thawOpen) paint(root, ctx); };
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
  // ทำสุกแบบครึ่งวัน: โหลดไม่ได้ = ใช้กติกาเดิม (ช่วงเร่งด่วน) ต่อไป
  // ความเร็วครัวเมื่อวาน (โชว์ในการ์ดตั้งโต๊ะ) · โหลดไม่ได้ = ไม่โชว์ตัวเลข
  fetchKitchenSpeed(RUSH_SETUP.location, addDays(today, -1)).then((r) => { if (my === pst.seq) { pst.speed = r.data && r.data.ok ? r.data : null; repaint(); } }).catch(() => {});
  fetchCookPlan(today).then((r) => { if (my === pst.seq) { pst.plan = r.data || null; repaint(); } }).catch(() => {});
  // ของละลายรอบครึ่งวัน: ยอดขายทั้งวัน + ก่อนรอบกลางวัน (รวมวันนี้ที่ขายไปแล้ว) → แบ่งเช้า/บ่าย
  const loadHalf = (rule) => {
    const key = String(rule.splitHour), from = addDays(today, -THAW_LOOKBACK_DAYS);
    Promise.all([fetchPrepUse(from, today), fetchPrepPeak(from, today, 0, rule.splitHour)]).then(([all, am]) => {
      if (my !== pst.seq) return;
      pst.half = splitHalves(all.data || [], am.data || []); pst.halfKey = key; repaint();
    }).catch(() => {});
  };
  loadHalf(pst.view.rule);
  fetchThawCounts(addDays(today, -9)).then((c) => { if (my === pst.seq) { pst.thawCounts = c; repaint(); } }).catch(() => {});
  fetchPrepView().then((r) => {
    if (my !== pst.seq) return;
    pst.view = r.view; repaint();
    if (r.view.rule.primeFrom + "-" + r.view.rule.primeTo !== pst.peakKey) loadPeak(r.view.rule);
    if (String(r.view.rule.splitHour) !== pst.halfKey) loadHalf(r.view.rule);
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

function listCard({ tone, icon, title, sub, items, emptyText, extra, planWord = "แผน", skipText = "ไม่ต้องทำ" }) {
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
            x.left != null && h("span", { class: "prep-calc" }, planWord + " " + grams(x.plan) + " − เหลือ " + grams(x.left)),
            x.cmp && h("span", { class: "prep-calc prep-cmp" }, x.cmp)),
          x.left != null && x.g === 0
            ? h("span", { class: "prep-skip" }, skipText)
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

// ฟอร์ม "ของละลายที่เหลือ" (ไม่บังคับ) — นับก่อนเติม · บันทึกแล้วระบบใช้ยอดนี้แทนที่คิดเอง
//   pst.thawOpen = { date, slot, names:[..], label }
function thawForm(root, ctx) {
  const o = pst.thawOpen;
  const btn = h("button", { type: "button", class: "btn btn-primary btn-block" }, pi("check", 16), "บันทึกของละลายที่เหลือ");
  const rows = o.names.map((name) => {
    const inp = h("input", { type: "text", inputMode: "numeric", class: "qty-in kc-in" + (pst.thawVals[name] ? " filled" : ""), value: pst.thawVals[name] || "", placeholder: "0", "aria-label": name + " เหลือ (กรัม)" });
    inp.addEventListener("input", () => {
      const v = inp.value.replace(/[^0-9]/g, "");
      if (v !== inp.value) inp.value = v;
      pst.thawVals[name] = v; inp.classList.toggle("filled", Boolean(v));
    });
    return h("label", { class: "kc-row" }, h("span", { class: "kc-name" }, name), inp, h("span", { class: "kc-unit" }, "กรัม"));
  });
  const close = () => { pst.thawOpen = null; pst.thawVals = {}; paint(root, ctx); };
  btn.addEventListener("click", async () => {
    if (pst.thawSaving) return;
    pst.thawSaving = true; btn.disabled = true; btn.style.opacity = 0.5;
    const g = {};
    for (const name of o.names) g[name] = parseQty(pst.thawVals[name]) || 0;
    let r = null;
    try { r = await saveThawLeft(g, who(ctx), o.date, o.slot); }
    catch (e) { console.error("[prep] saveThawLeft", e); }
    pst.thawSaving = false;
    if (!r || !r.saved) { btn.disabled = false; btn.style.opacity = 1; ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง"); return; }
    pst.thawCounts = { ...pst.thawCounts, [o.date]: { ...(pst.thawCounts[o.date] || {}), [o.slot]: g } };
    ctx.toast && ctx.toast((r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อต่อเน็ตได้") + " · ตัวเลขเอาออกเพิ่มคิดจากยอดที่นับแล้ว");
    if (root.isConnected) close();
  });
  return h("div", { class: "kc-card prep-left" },
    h("div", { class: "kc-head" }, h("span", { class: "kc-ic" }, "❄️"), h("span", null, "ของละลายที่เหลือ"), h("span", { class: "kc-n" }, o.label)),
    h("div", { class: "kc-hint" }, "นับเนื้อสัตว์ที่ละลายแล้วในตู้เย็นช่องธรรมดา ก่อนเอาของออกเพิ่ม · ไม่เหลือ ปล่อยว่างได้ · ไม่นับก็ได้ ระบบจะคิดจากยอดขายให้เอง แต่นับแล้วตัวเลขแม่นกว่า"),
    rows, btn,
    h("button", { type: "button", class: "btn btn-block prep-cancel", onClick: close }, "ยกเลิก"));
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
    card({ icon: "❄️", title: "กติกาของละลาย", hint: "ของละลายที่ต้องมีในตู้ = ยอดขายเฉลี่ย + เผื่อ · เลือกวิธีเติมด้านล่าง" },
      (() => {
        const sel = h("select", { class: "prep-select", "aria-label": "วิธีเติมของละลาย" },
          [["min", "ปิดร้านเติมครบ · ระหว่างวันเหลือไม่ถึงครึ่งค่อยเติม (แนะนำ)"], ["day", "เติม 2 รอบตายตัว (ปิดร้าน + รอบกลางวัน) ให้ครบทั้งวัน"], ["half", "เติม 2 รอบตายตัว ให้พอแค่ครึ่งวันถัดไป"]]
            .map(([v, t]) => h("option", { value: v, selected: d.rule.thawCover === v ? "selected" : null }, t)));
        sel.value = d.rule.thawCover;
        sel.addEventListener("change", () => { d.rule.thawCover = sel.value; });
        return sel;
      })(),
      foot("ทุกแบบ: ตัวเลข = ยอดขายเฉลี่ย + เผื่อ ปรับตามยอดล่าสุดเอง · แบบครึ่งวันของในตู้น้อยสุด แต่ควรเผื่อ 300 ขึ้นไป"),
      numField("ปัดขึ้นทีละกี่กรัม", "thawRoundTo", RULE_LIMITS.thawRoundTo, "100 = ปัดเป็นหลักร้อย · 500 หรือ 1000 = จัดของเป็นครึ่งกิโล/กิโล (ของในตู้จะมากขึ้น)"),
      numField("ดูย้อนหลังกี่วัน", "days", RULE_LIMITS.days, "เฉลี่ยจากวันเปิดร้านกี่วันล่าสุด"),
      numField("เผื่อกี่กรัมต่อรายการ", "thawBufferG", RULE_LIMITS.thawBufferG, "200 = เผื่อราว 2 จานต่ออย่าง · ของไม่พอบ่อยให้เพิ่ม · ของเหลือค้างเยอะให้ลด"),
      numField("รอบกลางวันกี่โมง", "splitHour", RULE_LIMITS.splitHour, "ใช้กับแบบเติม 2 รอบตายตัว · เช่น 13 = หลังช่วงเร่งด่วน")),
    card({ icon: "🍳", title: "กติกาทำสุกล่วงหน้า", hint: "ทำสุกไว้ = ปริมาณที่ขายในช่วงเร่งด่วนของวันปกติ (ค่ากลางของช่วงที่ดูย้อนหลัง) · นอกช่วงเร่งด่วนผัดทีละจาน" },
      numField("ช่วงเร่งด่วนเริ่มกี่โมง", "primeFrom", RULE_LIMITS.primeFrom, "เช่น 10 = 10:00"),
      numField("ช่วงเร่งด่วนจบกี่โมง", "primeTo", RULE_LIMITS.primeTo, "เช่น 13 = ถึง 13:00"),
      numField("ทำสุกกี่ % ของวันปกติ", "cookPct", RULE_LIMITS.cookPct, "100 = เท่าวันปกติ · ของเหลือบ่อยให้ลด · ไม่พอบ่อยให้เพิ่ม")),
    card({ icon: "🍳", title: "ทำสุกล่วงหน้า (เช้า)", hint }, rows("cook", sheetCook)),
    card({ icon: "❄️", title: "ของละลาย (ตัวเลขที่กำหนดเอง = ต้องมีในตู้ ใช้ทั้ง 2 รอบ)", hint }, rows("thaw", autoThaw)),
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
  const hour = bangkokHour();
  const mix = COOK_MIX.enabled ? COOK_MIX : null;   // แผนผสมจาก config มาก่อนตัวเลขที่ระบบคิดเอง
  const planR = mix ? null : cookByPlan(pst.plan, hour, rule, COOK_PLAN_MIN_G);
  const cookR = mix ? { items: mix.meat.map((x) => ({ name: x.name, g: x.g, why: x.why })), skipped: mix.skip, fromRule: true, fromMix: true }
    : planR || cookByRule(pst.peak, today, rule, p.cookDay ? p.cookDay.cook : [], addDays);
  const pm = Boolean(planR) && planR.half === "pm";
  const cookV = applyView(cookR.items, view.cook);
  const formItems = cookV.shown;
  const hasLeft = Boolean(pst.left) && cookV.shown.length > 0 && !pm;   // ของสุกที่เหลือกรอกไว้สำหรับรอบเช้า
  const cookMeta = new Map(cookV.shown.map((x) => [x.name, x]));
  const TN = mix ? "3. " : "2. ";   // เลขข้อของกล่องของละลาย (แผนผสมมี 2 กล่องนำหน้า)
  const mixR = mix ? mixFinished(mix, hasLeft ? pst.left : null) : null;
  const cookItems = applyCookedLeft(cookV.shown, hasLeft ? (mixR ? mixR.leftAfter : pst.left) : null).map((x) => {
    const m = cookMeta.get(x.name) || {};
    return { ...x, fixed: Boolean(m.fixed), auto: m.auto,
      cmp: mix ? (m.why || "") : planR ? "วันปกติขาย " + grams(m.typ) + " ทำเพิ่มทีละรอบตามออเดอร์" + (m.next ? " · รอบบ่าย " + (m.next.sure >= COOK_PLAN_MIN_G ? "ทำ " + grams(m.next.sure) : "ผัดตามออเดอร์") : "")
        : cookR.fromRule ? "ช่วง " + win + " วันปกติใช้ " + grams(m.typ) + " · วันที่มากสุด " + grams(m.max) + " · ประมาณ " + Math.round(x.g / 100) + " จาน" : compareText(last, "cook", x.name) };
  });
  // ของละลาย: กติกา "วันที่ขายสูงสุด + เผื่อ" → ทับด้วยที่เจ้าของตั้ง
  const thawR = thawByRule(pst.use, today, rule, p.thawDay ? p.thawDay.thaw : [], addDays);
  const thawV = applyView(thawR.items, view.thaw);
  const thawItems = thawV.shown.map((x) => ({ ...x, cmp: thawR.fromRule
    ? (last && last.sold[x.name] != null ? last.label + "ขายจริง " + grams(last.sold[x.name]) + " · " : "") + "สูงสุดใน " + rule.days + " วัน " + grams(x.peak)
    : compareText(last, "thaw", x.name) }));

  // ของละลายรอบครึ่งวัน (services/thawService.js) · ยังโหลดยอดครึ่งวันไม่ได้ → ใช้กล่องเดิมด้านบนเป็นตัวสำรอง
  const ts = pst.half ? thawState({ ...pst.half, today, hour, rule, hours: THAW_HOURS, counts: pst.thawCounts, addDays }) : null;
  const half = ts && ts.hasData && (Object.keys(ts.amTarget).length || Object.keys(ts.pmTarget).length) ? ts : null;
  const sheetOrder = (p.thawDay ? p.thawDay.thaw : []).map((x) => x.name);
  const halfAuto = half ? { items: [...new Set([...Object.keys(half.amTarget), ...Object.keys(half.pmTarget)])].map((name) => ({ name, g: Math.max(half.amTarget[name] || 0, half.pmTarget[name] || 0) })), fromRule: true } : thawR;

  if (pst.setOpen && ctx.role === "owner") { root.replaceChildren(settingsForm(root, ctx, p, halfAuto, cookR)); return; }
  if (pst.thawOpen) { root.replaceChildren(thawForm(root, ctx)); return; }
  if (pst.leftOpen && formItems.length) { root.replaceChildren(leftForm(root, ctx, formItems, forDate)); return; }

  // ทำไมต้องทำ: ตัวเลขจริงของรอบล่าสุด ให้เห็นว่าออเดอร์กระจุกช่วงไหน
  const pk = Object.keys(pst.peakOrders).filter((d) => d < today).sort().pop();
  // ตั้งโต๊ะช่วงเร่งด่วน (ข้อความจาก config) + ความเร็วเมื่อวานเทียบเป้า
  const sp = pst.speed;
  kids.push(h("div", { class: "prep-why prep-rush" },
    h("div", { class: "prep-why-t" }, "⏱ " + RUSH_SETUP.title),
    sp ? h("div", { class: "prep-rush-n " + (sp.avg <= RUSH_SETUP.targetMin ? "ok" : "slow") },
      h("b", null, String(sp.avg)), " นาที/ออเดอร์ เมื่อวาน · เป้า " + RUSH_SETUP.targetMin + " นาที"
      + (sp.max ? " · นานสุด " + sp.max.min + " นาที (" + sp.max.id + ")" : "")) : null,
    h("div", { class: "prep-why-b" }, RUSH_SETUP.why),
    h("div", { class: "prep-steps" }, RUSH_SETUP.steps.map(([a, b]) => h("div", null, h("b", null, a), " " + b)))));
  kids.push(h("div", { class: "prep-why" },
    h("div", { class: "prep-why-t" }, "ทำไมต้องทำสุกไว้ก่อน"),
    h("div", { class: "prep-why-b" },
      "ช่วง " + win + " ออเดอร์เข้าพร้อมกัน" + (pk ? " (" + (pk === addDays(today, -1) ? "เมื่อวาน" : dayLabel(pk, { short: true })) + "เข้า " + pst.peakOrders[pk] + " ออเดอร์ในช่วงนี้)" : "")
      + " · เนื้อดิบต้องรอสุกทีละจาน คิวจะค้าง ไรเดอร์รอ ร้านโดนนับว่าช้า"),
    h("div", { class: "prep-why-b" }, "เนื้อสุกไว้แล้ว = ออเดอร์มา ผัดกับซอส 1–2 นาทีจบ"),
    mix ? h("div", { class: "prep-steps" }, mix.routine.map(([a, b]) => h("div", null, h("b", null, a), " " + b))) : h("div", { class: "prep-steps" },
      h("div", null, h("b", null, "ก่อน " + rule.primeFrom + ":00"), " ทำเนื้อให้สุกตามตัวเลขข้อ 1"),
      h("div", null, h("b", null, win), " ใช้เนื้อสุกผัดกับซอสตามออเดอร์ · หมดแล้วผัดสดจากของละลาย"),
      h("div", null, h("b", null, "หลัง " + (planR ? rule.splitHour : rule.primeTo) + ":00"), planR ? " ใช้ของสุกที่เหลือให้หมดก่อน · ทำสุกเพิ่มเฉพาะตัวที่ขึ้นในข้อ 1 รอบบ่าย นอกนั้นผัดทีละจาน" : " ไม่ต้องทำสุกเพิ่ม ผัดทีละจาน · ของสุกที่เหลือใช้ให้หมดก่อน"),
      h("div", null, h("b", null, "ปิดร้าน"), " เอาของออกมาละลายตามข้อ 2 และชั่งของสุกที่เหลือ"))));

  if (mixR) kids.push(listCard({
    tone: "green", icon: "🥘",
    title: "1. ผัดให้เสร็จก่อน " + rule.primeFrom + ":00 · ออเดอร์มาตักเสิร์ฟ",
    sub: "ตัวเลข = กรัมเนื้อ · ทำเท่านี้พอ ไม่ทำเผื่อ เพราะต้องขายหมดในวัน" + (hasLeft ? " · ใช้เนื้อสุกของเมื่อวานทำก่อน" : ""),
    items: mixR.finished.map((f) => ({ name: f.name, g: f.g, cmp: f.fromOld > 0 ? "ใช้" + f.meat + "สุกของเมื่อวาน " + grams(f.fromOld) + " กรัมก่อน" + (f.fromOld < f.g ? " · ทำใหม่อีก " + grams(f.g - f.fromOld) : "") : "ใช้" + f.meat })),
    emptyText: "",
  }));
  kids.push(listCard({
    tone: "amber", icon: "🍳",
    planWord: mix ? "ต้องมี" : "แผน",
    title: mix ? "2. เนื้อสุกยังไม่ใส่ซอส · " + (hasLeft ? "ทำเพิ่มเท่านี้" : "ต้องมีเท่านี้ตอนเปิดร้าน") : planR ? (pm ? "1. ทำให้สุกรอบบ่าย (หลัง " + rule.splitHour + ":00)" : "1. ทำให้สุกก่อน " + rule.primeFrom + ":00 · ใช้ถึง " + rule.splitHour + ":00") + (hasLeft ? " · ทำเพิ่มเท่านี้" : "")
      : hasLeft ? "1. ทำให้สุกก่อน " + rule.primeFrom + ":00 · ทำเพิ่มเท่านี้" : "1. ทำให้สุกก่อน " + rule.primeFrom + ":00",
    sub: mix ? (hasLeft ? "หักของเมื่อวานที่เหลือให้แล้ว (หลังเอาไปทำเมนูข้อ 1)" : "ยังไม่ได้กรอกของสุกที่เหลือ ถ้ามีของเหลือให้หักออกเอง") + " · ที่มา: " + mix.basedOn
      : "เนื้อเปล่า ยังไม่ใส่ซอส · " + (planR ? "วัน" + planR.group + " · ตัวเลข = ที่ขายแน่ของครึ่งวันนี้ (3 ใน 4 วันขายได้อย่างน้อยเท่านี้)" + (planR.daysUsed && planR.daysUsed < 4 ? " · ข้อมูลวันแบบนี้ยังมีแค่ " + planR.daysUsed + " วัน" : "") : cookR.fromRule ? "ตัวเลข = ที่ขายช่วง " + win + " ของวันปกติ พอผ่านช่วงเร่งด่วน ไม่ได้ทำเผื่อทั้งวัน" : "ยังโหลดยอดช่วงเร่งด่วนไม่ได้ ใช้ตัวเลขสำรองไปก่อน")
      + (pm ? " · ถ้ามีของสุกเหลือจากรอบเช้าให้หักออกเอง" : hasLeft ? " · หักของสุกที่เหลือให้แล้ว" : " · ยังไม่ได้กรอกของสุกที่เหลือ ถ้ามีของเหลือให้หักออกเอง"),
    items: cookItems,
    emptyText: cookV.hidden.length || cookR.skipped.length ? "วันนี้ไม่มีรายการที่ต้องทำสุกไว้ก่อน · ทำตามออเดอร์" : "ยังไม่มีตัวเลขของวันนี้",
    extra: formItems.length ? h("button", { type: "button", class: "btn btn-soft btn-block prep-leftbtn", onClick: () => { pst.leftVals = {}; pst.leftOpen = true; paint(root, ctx); } },
      pi("scale", 15), (hasLeft && forDate === p.today ? "แก้ของสุกที่เหลือ" : "กรอกของสุกที่เหลือ") + (forDate === p.today ? "" : " (สำหรับเช้า" + dayLabel(forDate) + ")")) : null,
  }));
  const noCook = [...new Set([...cookR.skipped, ...cookV.hidden, ...(cookR.fromRule ? [] : (p.src.noCook || []).filter(Boolean))])];
  if (mix) kids.push(h("div", { class: "prep-why" }, h("div", { class: "prep-why-t" }, "ปรับตัวเลขทุกสัปดาห์"), h("div", { class: "prep-steps" }, mix.weekly.map((t) => h("div", null, t)))));
  if (noCook.length) kids.push(foot((mix ? "ไม่ทำล่วงหน้า ผัดตอนสั่ง: " : planR ? "ไม่ต้องทำสุกไว้ก่อน (ขายไม่แน่นอน ผัดตอนสั่ง): " : "ไม่ต้องทำสุกไว้ก่อน (ช่วงเร่งด่วนขายน้อย ผัดตอนสั่ง): ") + noCook.join(", ")));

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

  if (half && half.style === "min") {
    // แบบระดับต่ำสุด: ปิดร้านเติมให้ครบ · ระหว่างวันตัวไหนเหลือไม่ถึงครึ่ง เติมกลับให้ครบ
    const closing = half.round === "close" || half.round === "closeLate";
    const r = thawRows(half.amTarget, half.est, view.thaw, sheetOrder, rule);
    const basis = "ตัวเลข = ยอดขายเฉลี่ยทั้งวัน " + rule.days + " วันเปิดร้านล่าสุด + เผื่อ " + grams(rule.thawBufferG) + " กรัมต่ออย่าง ปัดขึ้นทีละ " + grams(rule.thawRoundTo);
    const src = half.counted ? "ของที่เหลือ = ยอดที่นับล่าสุด" : "ของที่เหลือ = ระบบคิดจากยอดขาย ของจริงไม่ตรงให้ยึดของจริง";
    const lastOpen = pst.half.days.filter((d) => d < today).pop();
    const cDate = half.round === "closeLate" ? lastOpen : today, slot = closing ? "close" : "mid";
    const cLabel = closing ? (half.round === "close" ? "ตอนปิดร้านวันนี้" : "ตอนปิดร้าน" + dayLabel(cDate)) : "ระหว่างวันนี้";
    const countBtn = r.shown.length && cDate ? h("button", { type: "button", class: "btn btn-soft btn-block prep-leftbtn", onClick: () => { pst.thawVals = {}; pst.thawOpen = { date: cDate, slot, names: r.shown.map((x) => x.name), label: cLabel }; paint(root, ctx); } },
      pi("scale", 15), half.counted ? "แก้ของละลายที่นับไว้" : "นับของละลายที่เหลือ (ไม่บังคับ)") : null;
    if (closing) {
      kids.push(listCard({
        tone: "blue", icon: "❄️", planWord: "ต้องมีในตู้", skipText: "ไม่ต้องเอาออก",
        title: TN + "ตอนนี้ (ปิดร้าน) · เติมของละลายให้ครบ",
        sub: "ตัวเลขใหญ่ = เอาออกจากช่องแข็งเพิ่ม รวม " + grams(r.shown.reduce((a, x) => a + x.g, 0)) + " กรัม · เอาออกแล้วของในตู้ต้องเท่ากับ \"ต้องมีในตู้\" · ใช้ถุงเก่าก่อน · " + src + " · " + basis,
        items: r.shown.map((x) => ({ name: x.name, plan: x.target, left: x.left, g: x.g, fixed: x.fixed, auto: x.auto })),
        emptyText: r.hidden.length ? "เจ้าของซ่อนรายการไว้ทั้งหมด" : "ยังไม่มียอดขายให้คิด", extra: countBtn,
      }));
    } else {
      const low = r.shown.filter((x) => x.low);
      if (low.length) kids.push(note("ระบบคิดว่าตอนนี้เหลือไม่ถึงครึ่งแล้ว: " + low.map((x) => x.name).join(", ") + " · ไปดูของจริง ถ้าใช่ให้เอาออกมาแช่น้ำเติมให้ครบ"));
      kids.push(listCard({
        tone: "blue", icon: "❄️",
        title: TN + "ระหว่างวัน · ตัวไหนเหลือไม่ถึงครึ่ง เอาออกมาเติมให้ครบ",
        sub: "ตัวเลขใหญ่ = ของละลายที่ต้องมีในตู้เมื่อเติมครบ รวม " + grams(r.shown.reduce((a, x) => a + x.target, 0)) + " กรัม · ตัวไหนเหลือไม่ถึงครึ่ง เอาออกจากช่องแข็งมาแช่น้ำ เติมกลับให้ครบตัวเลข · ปิดร้านเติมทุกอย่างให้ครบอีกครั้ง · " + src + " · " + basis,
        items: [...low, ...r.shown.filter((x) => !x.low)].map((x) => ({ name: x.name, g: x.target, fixed: x.fixed, auto: x.auto,
          cmp: (x.low ? "⚠️ น่าจะเหลือราว " + grams(x.left) + " · เอาออกเพิ่มราว " + grams(x.g) + " กรัม" : "เหลือไม่ถึง " + grams(x.min) + " ให้เติม" + (x.left != null ? " · ตอนนี้น่าจะเหลือราว " + grams(x.left) : "")) })),
        emptyText: r.hidden.length ? "เจ้าของซ่อนรายการไว้ทั้งหมด" : "ยังไม่มียอดขายให้คิด", extra: countBtn,
      }));
    }
    if (r.hidden.length) kids.push(foot("ไม่ต้องละลายไว้ก่อน (เจ้าของซ่อนไว้): " + r.hidden.join(", ")));
  } else if (half) {
    // รอบที่ต้องทำตอนนี้ขึ้นก่อน พร้อมตัวเลข "เอาออกเพิ่ม" · อีกรอบแสดงแค่เป้า (ต้องมีในตู้)
    const cur = half.round === "midday" ? "pm" : half.round === "wait" ? null : "am";
    const buf = "ตัวเลข = ยอดขายเฉลี่ย" + (half.byDay ? "ทั้งวัน " : " ") + rule.days + " วันเปิดร้านล่าสุด" + (half.byDay ? "" : "ของช่วงนั้น") + " + เผื่อ " + grams(rule.thawBufferG) + " กรัมต่ออย่าง";
    const roundName = { am: "รอบปิดร้าน", pm: "รอบกลางวัน (หลัง " + rule.splitHour + ":00)" };
    const mk = (side) => {
      const isCur = cur === side;
      const r = thawRows(side === "am" ? half.amTarget : half.pmTarget, isCur ? half.est : null, view.thaw, sheetOrder);
      const amDay = half.amDate === today ? "เช้าวันนี้" : "เช้า" + dayLabel(half.amDate);
      const what = half.byDay ? "ได้ราว 1 วัน" : side === "am" ? "ก่อน " + rule.splitHour + ":00 ของ" + amDay : "ตั้งแต่ " + rule.splitHour + ":00 ถึงปิดร้านวันนี้";
      const title = half.byDay
        ? (isCur ? TN + "ตอนนี้ (" + (side === "am" ? "รอบปิดร้าน" : "รอบกลางวัน") + ") · เติมของละลายให้ครบ 1 วัน" : "รอบถัดไป: " + roundName[side] + " · เติมของละลายให้ครบ 1 วัน")
        : side === "am"
          ? (isCur ? TN + "ตอนนี้ · เอาของออกมาละลายสำหรับ" + amDay : "รอบปิดร้าน · ของละลายสำหรับ" + amDay)
          : (isCur ? TN + "ตอนนี้ · เอาของออกมาละลายสำหรับช่วงบ่าย" : "รอบกลางวัน (หลัง " + rule.splitHour + ":00) · ของละลายสำหรับช่วงบ่าย");
      const items = r.shown.map((x) => isCur ? { name: x.name, plan: x.target, left: x.left, g: x.g, fixed: x.fixed, auto: x.auto } : { name: x.name, g: x.target, fixed: x.fixed, auto: x.auto });
      const total = r.shown.reduce((a, x) => a + (isCur ? x.g : x.target), 0);
      // นับของละลายที่เหลือ: เฉพาะรอบที่ทำอยู่ · รอบปิดร้านที่ทำตอนเช้า = นับของวันทำการก่อนหน้า
      const slot = side === "pm" ? "mid" : "close";
      const lastOpen = pst.half.days.filter((d) => d < today).pop();
      const cDate = side === "pm" || half.round === "close" ? today : lastOpen;
      const cLabel = side === "pm" ? "รอบกลางวันวันนี้" : half.round === "close" ? "รอบปิดร้านวันนี้" : "รอบปิดร้าน" + dayLabel(cDate);
      return listCard({
        tone: "blue", icon: "❄️", title, planWord: "ต้องมีในตู้", skipText: "ไม่ต้องเอาออก",
        sub: isCur
          ? "ตัวเลขใหญ่ = เอาออกจากช่องแข็งเพิ่ม รวม " + grams(total) + " กรัม · เอาออกแล้วของในตู้ต้องเท่ากับ \"ต้องมีในตู้\" (พอขาย" + what + ") · ใช้ถุงเก่าก่อน"
            + (half.counted ? " · ของที่เหลือ = ยอดที่นับ" : " · ของที่เหลือ = ระบบคิดจากยอดขาย ถ้าของจริงไม่ตรง ให้เติมจนครบ \"ต้องมีในตู้\"") + " · " + buf
          : "ยังไม่ถึงรอบ · ตัวเลข = ของละลายที่ต้องมีในตู้ รวม " + grams(total) + " กรัม (พอขาย" + what + ") · ถึงรอบแล้วระบบจะบอกว่าต้องเอาออกเพิ่มเท่าไหร่",
        items, emptyText: r.hidden.length ? "เจ้าของซ่อนรายการไว้ทั้งหมด" : "ช่วงนี้ยังไม่มียอดขายให้คิด",
        extra: isCur && r.shown.length && cDate ? h("button", { type: "button", class: "btn btn-soft btn-block prep-leftbtn", onClick: () => { pst.thawVals = {}; pst.thawOpen = { date: cDate, slot, names: r.shown.map((x) => x.name), label: cLabel }; paint(root, ctx); } },
          pi("scale", 15), half.counted ? "แก้ของละลายที่นับไว้" : "นับของละลายที่เหลือ (ไม่บังคับ)") : null,
      });
    };
    if (cur === null) kids.push(note("ช่วงเช้ายังไม่ต้องเอาของออกเพิ่ม · รอบถัดไปคือหลัง " + rule.splitHour + ":00 · ของไม่พอระหว่างนี้ แช่น้ำละลายเพิ่มทีละห่อ"));
    // แบบเติมให้ครบ 1 วัน: เป้าเดียวทั้ง 2 รอบ จึงแสดงกล่องเดียว (รอบที่ทำอยู่ หรือรอบถัดไป)
    for (const side of cur === "am" ? ["am"] : half.byDay ? ["pm"] : ["pm", "am"]) kids.push(mk(side));
    const hid = thawRows({ ...half.pmTarget, ...half.amTarget }, null, view.thaw, sheetOrder).hidden;
    if (hid.length) kids.push(foot("ไม่ต้องละลายไว้ก่อน (เจ้าของซ่อนไว้): " + hid.join(", ")));
  } else {
    kids.push(listCard({
      tone: "blue", icon: "❄️",
      title: TN + "ตอนปิดร้าน · เติมของละลายสำหรับพรุ่งนี้",
      sub: (p.thawIsTomorrow ? "ของละลายที่ต้องมีในตู้เย็นสำหรับ" + dayLabel(p.tomorrow) : "ของละลายที่ต้องมีในตู้เย็น") + " · ดูของที่เหลือ แล้วย้ายจากช่องแข็งลงมาเติมให้ครบ · ใช้ถุงเก่าก่อน"
        + " · ยังโหลดยอดขายรอบครึ่งวันไม่ได้ ใช้ตัวเลขสำรองทั้งวันไปก่อน (มากกว่าปกติ)",
      items: thawItems, emptyText: thawV.hidden.length ? "เจ้าของซ่อนรายการไว้ทั้งหมด" : "ยังไม่มีตัวเลข",
    }));
    if (thawV.hidden.length) kids.push(foot("ไม่ต้องละลายไว้ก่อน (เจ้าของซ่อนไว้): " + thawV.hidden.join(", ")));
  }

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
