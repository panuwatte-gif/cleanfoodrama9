// ============================================================
// pages/ops/prepTab.js — แท็บ "เตรียมของ" แบ่งตามช่วงของวัน: เช้า · เร่งด่วน · บ่าย · ปิดร้าน
//   เปิดมาเจอช่วงของเวลาตอนนี้เอง กดดูช่วงอื่นได้ · แต่ละช่วงเห็นเฉพาะงานของช่วงนั้น
//   เช้า      = เมนูที่ผัดให้เสร็จ + เนื้อสุกที่ต้องมี (แผนใน config COOK_MIX) + หุงข้าว
//   เร่งด่วน  = ความเร็วครัวเมื่อวานเทียบเป้า + วิธีตั้งโต๊ะ (config RUSH_SETUP)
//   บ่าย      = ของละลายในตู้ ตัวไหนน่าจะเหลือไม่ถึงครึ่ง (services/thawService.js)
//   ปิดร้าน   = เอาออกจากช่องแข็งเพิ่มเท่าไหร่ + ชั่งเนื้อสุกที่เหลือ
//   หน้าย่อย: ชั่งของที่เหลือ (ทุกคน) · ตั้งค่ารายการ ซ่อน/กำหนดตัวเลขเอง (เจ้าของ)
//   พิมพ์ตารางติดผนัง A4 = ส่งตัวเลขชุดที่อยู่บนจอไปให้ pages/ops/prepPrint.js จัดหน้า
// ไฟล์นี้มีแค่การแสดงผล + ปุ่มบันทึก · สูตรทั้งหมดอยู่ใน services/ · หน้าตาอยู่ที่ css/ops.css
// ============================================================

import { h } from "../../utils/dom.js";
import { bangkokToday, addDays, cachedPlan, fetchPlan, pickForToday } from "../../services/prepPlanService.js";
import { applyCookedLeft, cachedCookedLeft, fetchCookedLeft, saveCookedLeft, cookedForDate, parseQty, cachedThawCounts, fetchThawCounts, saveThawLeft } from "../../services/kitchenCountService.js";
import { fetchPrepUse, fetchPrepPeak, fetchCookPlan, fetchKitchenSpeed, bangkokHour } from "../../services/kitchenService.js";
import { cachedPrepView, fetchPrepView, savePrepView, normalizeView, thawByRule, cookByRule, cookByPlan, mixFinished, applyView, peakUse, USE_LOOKBACK_DAYS, THAW_LOOKBACK_DAYS, RULE_LIMITS } from "../../services/prepViewService.js";
import { splitHalves, thawState, thawRows } from "../../services/thawService.js";
import { THAW_HOURS, COOK_PLAN_MIN_G, RUSH_SETUP, COOK_MIX } from "../../config/kitchenOps.js";
import { img, meatImg, dishImg, riceImg } from "../../config/opsLook.js";
import { printPrepSheet } from "./prepPrint.js";
import { dayLabel, who, foot, textInput, primaryButton, softButton, textButton, banner, heading, section, box, seg, qty, qtyInput, note, empty, loadingBox, more, pic, nb, switchBtn, setSub, subHead } from "./ui.js";

const grams = (g) => Math.round(Number(g) || 0).toLocaleString("en-US");
const RICE_PER_DISH_G = 150;   // ข้าวสุกต่อ 1 จานมาตรฐาน (ใช้แปลงเป็น "ราวกี่จาน" ให้อ่านง่ายเท่านั้น)

// left = ของสุกที่เหลือของเช้าวันนี้ (null = ไม่มีใครกรอก → ใช้ตัวเลขเต็ม) · use = { "YYYY-MM-DD": { ชื่อ: กรัม } }
const pst = { map: {}, fresh: false, loading: false, seq: 0, left: null, leftOpen: false, leftVals: {}, leftSaving: false, use: {}, peak: {}, peakOrders: {}, peakKey: "",
  view: cachedPrepView(), setOpen: false, draft: null, setSaving: false,
  half: null, halfKey: "", thawCounts: cachedThawCounts(), thawOpen: null, thawVals: {}, thawSaving: false, plan: null, speed: null,
  stage: null, shown: null, side: "cook" };   // stage = ช่วงที่กดเลือกเอง (null = ตามเวลา) · shown = ช่วงที่วาดอยู่

export function prepBody(ctx) {
  pst.map = cachedPlan().map || {};      // วาดทันทีจากชุดที่เก็บไว้ แล้วค่อยดึงของใหม่
  pst.left = cachedCookedLeft(bangkokToday());
  pst.stage = null;                      // เปิดหน้าใหม่ / กดโหลดใหม่ = กลับไปช่วงตามเวลา
  const root = h("div", { class: "o-page" });
  paint(root, ctx);
  refresh(root, ctx);
  watchClock(root, ctx);
  return root;
}
const formOpen = () => Boolean(pst.leftOpen || pst.setOpen || pst.thawOpen);

// เปิดจอทิ้งไว้ข้ามช่วง (เช่น เช้า → เร่งด่วน) ให้เปลี่ยนช่วงเอง · กดเลือกช่วงเองไว้ หรือกำลังกรอก = ไม่เปลี่ยน
function watchClock(root, ctx) {
  const t = setInterval(() => {
    if (!root.isConnected) { clearInterval(t); return; }
    if (formOpen() || pst.stage || stageNow(pst.view.rule) === pst.shown) return;
    paint(root, ctx); refresh(root, ctx);
  }, 60000);
}
function stageNow(rule, hour = bangkokHour()) {
  return hour >= THAW_HOURS.closeFrom ? "close" : hour >= rule.primeTo ? "pm" : hour >= rule.primeFrom ? "rush" : "am";
}

function refresh(root, ctx) {
  const my = ++pst.seq, today = bangkokToday();
  pst.loading = true;
  const repaint = () => { if (root.isConnected && !formOpen()) paint(root, ctx); };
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

// ---------- ชิ้นส่วนของแท็บนี้ ----------
// แถวเนื้อ: รูป ชื่อ บรรทัดเล็ก ตัวเลขใหญ่ · done = ไม่ต้องทำแล้ว (โชว์ป้ายเขียวแทนตัวเลข)
const meatRow = ({ name, subs = [], g, done }) => {
  const [main, extra] = splitName(name);
  return h("div", { class: "o-row" }, pic(meatImg(name), 60, 42),
    h("div", { class: "o-main" }, h("b", { class: "lg" }, main), [extra, ...subs].filter(Boolean).map((t) => h("span", { class: "o-s" }, t))),
    done ? h("span", { class: "o-pill ok" }, done) : qty(grams(g), "กรัม", "lg"));
};
// "อกไก่อบ (เทอริยากิ/แจ่ว)" → ["อกไก่อบ", "เทอริยากิ/แจ่ว"]
const splitName = (name) => { const m = /^(.+?)\s*\((.+)\)$/.exec(name); return m ? [m[1], m[2]] : [name, ""]; };
const fixedText = (x) => (x.fixed ? "เจ้าของกำหนด" + (x.auto != null ? " (ระบบคิดได้ " + grams(x.auto) + ")" : "") : "");
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

// การ์ดเมนูที่ผัดให้เสร็จ: 2 อันแรกใหญ่ ที่เหลือแถวละ 3
function dishGrid(list) {
  const cardOf = (f) => h("div", { class: "o-dish" }, h("img", { src: img(dishImg(f.name)), alt: "" }), h("b", null, f.name),
    h("span", { class: "o-s" }, "ใช้" + f.meat), f.fromOld > 0 && h("span", { class: "o-s ok" }, "ของเมื่อวาน " + grams(f.fromOld) + (f.fromOld < f.g ? " ทำใหม่ " + grams(f.g - f.fromOld) : "")), qty(grams(f.g), "กรัม"));
  return [h("div", { class: "o-dish2" }, list.slice(0, 2).map(cardOf)), list.length > 2 && h("div", { class: "o-dish3" }, list.slice(2).map(cardOf))];
}
function riceCard(r) {
  const many = r.parts.length > 1, line = (name, g, strong) => h("div", { class: "o-ricerow" }, strong ? h("b", { style: { fontSize: "17px" } }, name) : h("span", null, name), h("span", { class: "o-nb" }, h("b", null, grams(g)), " ", h("small", null, "กรัม")));
  return h("div", { class: "o-rice " + (many ? "o-violet" : "o-rose") }, pic(riceImg(r.name), many ? 86 : 68, many ? 82 : 62),
    h("div", { class: "o-main" }, many && h("b", null, r.name + " สูตรผสม"), many ? r.parts.map((x) => line(x.name, x.g)) : line(r.name, r.parts[0].g, true),
      h("span", { class: "o-s" }, "ได้ข้าวสุกราว " + grams(r.cooked) + " กรัม หรือ " + Math.round(r.cooked / RICE_PER_DISH_G) + " จาน")));
}

// ---------- หน้าย่อย: ชั่งของที่เหลือ (เนื้อสุก / ของละลาย) ----------
//   pst.leftOpen = กำลังกรอกเนื้อสุก · pst.thawOpen = { date, slot, names, label } กำลังกรอกของละลาย
//   ช่องว่าง = ไม่เหลือ (บันทึกเป็น 0)
function leftScreen(root, ctx, m) {
  const cook = !pst.thawOpen, vals = cook ? pst.leftVals : pst.thawVals;
  const names = cook ? m.formItems.map((x) => x.name) : pst.thawOpen.names;
  const need = cook ? m.needCook : m.needThaw;
  const redraw = () => root.replaceChildren(...leftScreen(root, ctx, m));
  const close = () => { pst.leftOpen = false; pst.thawOpen = null; pst.leftVals = {}; pst.thawVals = {}; paint(root, ctx); window.scrollTo(0, 0); };
  const btn = primaryButton("", save);
  const label = () => { const n = names.filter((x) => vals[x]).length; btn.textContent = n ? "บันทึก " + n + " รายการ" : "บันทึกว่าไม่มีของเหลือ"; };
  const rows = names.map((name) => {
    const todo = h("span", { class: "o-s act" }), [main, extra] = splitName(name);
    const calc = () => {
      const v = vals[name], full = need[name];
      if (!v || full == null) { todo.textContent = ""; return; }
      const add = Math.max(0, full - (parseQty(v) || 0));
      todo.textContent = add ? (cook ? "ทำใหม่อีก " : "เอาออกเพิ่ม ") + grams(add) : "พอแล้ว"; todo.className = "o-s " + (add ? "act" : "ok");
    };
    calc();
    return h("label", { class: "o-row" }, pic(meatImg(name), 54, 40),
      h("span", { class: "o-main" }, h("b", { class: "lg" }, main), extra && h("span", { class: "o-s" }, extra), need[name] != null && h("span", { class: "o-s" }, (cook ? "ใช้ทั้งหมด " : "ต้องมีในตู้ ") + grams(need[name])), todo),
      qtyInput({ value: vals[name], placeholder: "0", whole: true, label: name + " เหลือ (กรัม)", clean: (v) => v.replace(/[^0-9]/g, ""), onInput: (v) => { vals[name] = v; calc(); label(); } }),
      h("span", { class: "o-u" }, "กรัม"));
  });
  async function save() {
    if (pst.leftSaving || pst.thawSaving) return;
    const key = cook ? "leftSaving" : "thawSaving", o = pst.thawOpen, g = {};
    for (const name of names) g[name] = parseQty(vals[name]) || 0;
    pst[key] = true; btn.disabled = true; btn.textContent = "กำลังบันทึก…";
    let r = null;
    try { r = cook ? await saveCookedLeft(g, who(ctx), m.forDate) : await saveThawLeft(g, who(ctx), o.date, o.slot); }
    catch (e) { console.error("[prep] save left", e); }
    pst[key] = false;
    if (!r || !r.saved) { btn.disabled = false; label(); ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); return; }
    if (cook) { if (m.forDate === bangkokToday()) pst.left = g; }
    else pst.thawCounts = { ...pst.thawCounts, [o.date]: { ...(pst.thawCounts[o.date] || {}), [o.slot]: g } };
    ctx.toast && ctx.toast((r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อต่อเน็ตได้") + (cook ? " · ใช้กับเช้า" + dayLabel(m.forDate) : " · ตัวเลขเอาออกเพิ่มคิดจากยอดที่นับแล้ว"));
    if (root.isConnected) close();
  }
  label();
  const both = m.formItems.length && m.thawCount;
  return [
    subHead("เตรียมของ", close, "ชั่งของที่เหลือ", "กรอกเป็นกรัม ไม่เหลือปล่อยว่างได้"),
    both && seg({ value: cook ? "cook" : "thaw", label: "ชั่งอะไร", options: [{ v: "cook", t: "เนื้อสุกที่เหลือ" }, { v: "thaw", t: "ของละลายที่เหลือ" }],
      onChange: (v) => { if (pst.leftSaving || pst.thawSaving) return; pst.leftOpen = v === "cook"; pst.thawOpen = v === "thaw" ? m.thawCount : null; redraw(); } }),
    h("section", { class: "o-banner o-" + (cook ? "amber" : "blue"), style: { padding: "16px 108px 16px 18px", minHeight: "98px" } },
      h("p", { style: { marginTop: 0 } }, cook ? "ใช้กับเช้า" + dayLabel(m.forDate) + " ชั่งเฉพาะเนื้อเปล่า ยังไม่ใส่ซอส" : "นับในตู้เย็นช่องธรรมดา ก่อนเอาของออกเพิ่ม · " + pst.thawOpen.label),
      h("img", { src: img((cook ? "chick-eat" : "ic-fridge")), alt: "", style: { width: "88px", height: "86px", right: "12px", bottom: "6px" } })),
    box(rows),
    section(btn, textButton("ยกเลิก", close),
      foot(cook ? "ของเหลือจะถูกใช้กับเมนูที่ผัดให้เสร็จก่อน แล้วค่อยหักจากเนื้อสุกที่ต้องทำ" : "ไม่นับก็ได้ ระบบคิดจากยอดขายให้ แต่นับแล้วตัวเลขแม่นกว่า")),
  ].filter(Boolean);
}

// ---------- หน้าย่อย: ตั้งค่ารายการ (เจ้าของ) ----------
const COVERS = [["min", "ปิดร้านเติมครบ (แนะนำ)", "ระหว่างวันตัวไหนเหลือไม่ถึงครึ่ง ค่อยเติม"], ["day", "เติม 2 รอบ ให้พอทั้งวัน", "ตอนปิดร้านกับรอบกลางวัน"], ["half", "เติม 2 รอบ ให้พอครึ่งวันถัดไป", "ของในตู้น้อยสุด แต่ควรเผื่อ 300 ขึ้นไป"]];
const clock = (n) => n + ":00";
// [ค่าในกติกา, ชื่อ, คำอธิบาย, เพิ่ม/ลดทีละ, วิธีแสดง]
const RULES_THAW = [["days", "ดูย้อนหลังกี่วัน", "เฉลี่ยจากวันเปิดร้านล่าสุด", 1], ["thawBufferG", "เผื่อกี่กรัมต่ออย่าง", "ของไม่พอบ่อยให้เพิ่ม เหลือค้างเยอะให้ลด", 50], ["thawRoundTo", "ปัดขึ้นทีละกี่กรัม", "500 คือจัดเป็นครึ่งกิโล", 50], ["splitHour", "รอบกลางวันกี่โมง", "ใช้กับแบบเติม 2 รอบ", 1, clock]];
const RULES_RUSH = [["primeFrom", "เริ่มกี่โมง", "ก่อนเวลานี้ต้องเตรียมเสร็จ", 1, clock], ["primeTo", "จบกี่โมง", "หลังจากนี้ผัดทีละจาน", 1, clock], ["cookPct", "ทำสุกกี่ %", "100 คือเท่าวันปกติ", 10]];

function settingsScreen(root, ctx, autoCook, autoThaw) {
  const d = pst.draft, today = bangkokToday(), peak = peakUse(pst.use, today, USE_LOOKBACK_DAYS, addDays);
  const redraw = () => root.replaceChildren(...settingsScreen(root, ctx, autoCook, autoThaw));
  const close = () => { pst.setOpen = false; pst.draft = null; paint(root, ctx); window.scrollTo(0, 0); };
  const step = ([key, name, hint, by, show]) => {
    const [lo, hi] = RULE_LIMITS[key], v = Number(d.rule[key]), set = (n) => { d.rule[key] = Math.min(hi, Math.max(lo, n)); redraw(); };
    return h("div", { class: "o-row" }, h("div", { class: "o-main" }, h("b", { style: { fontSize: "15px" } }, name), h("span", { class: "o-s" }, hint)),
      h("div", { class: "o-stepper" }, h("button", { type: "button", "aria-label": "ลด " + name, disabled: v <= lo, onClick: () => set(v - by) }, "−"), h("span", { "aria-live": "polite" }, show ? show(v) : v.toLocaleString("en-US")), h("button", { type: "button", "aria-label": "เพิ่ม " + name, disabled: v >= hi, onClick: () => set(v + by) }, "+")));
  };
  const side = pst.side, auto = Object.fromEntries((side === "cook" ? autoCook : autoThaw).map((x) => [x.name, x.g]));
  const names = [...new Set([...Object.keys(auto), ...Object.keys(peak), ...Object.keys(d[side])])];
  const rows = names.map((name) => {
    const s = d[side][name] || (d[side][name] = {});
    const inp = textInput({ value: s.g > 0 ? String(s.g) : "", placeholder: auto[name] != null ? grams(auto[name]) : "–", numeric: true, cls: "o-num", label: name + " กำหนดเอง (กรัม)", onInput: (v) => { const n = Math.round(Number(v)); if (v !== "" && n > 0) s.g = n; else delete s.g; } });
    return h("div", { class: "o-row" }, h("img", { src: img(meatImg(name)), alt: "", class: s.hide ? "o-off" : "", style: { width: "46px", height: "34px", objectFit: "contain", flex: "none" } }),
      h("div", { class: "o-main" + (s.hide ? " o-off" : "") }, h("b", null, name)), inp,
      switchBtn(!s.hide, "แสดง " + name, (on) => { if (on) delete s.hide; else s.hide = true; redraw(); }));
  });
  const btn = primaryButton(pst.setSaving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า", async () => {
    if (pst.setSaving) return;
    if (Number(d.rule.primeTo) <= Number(d.rule.primeFrom)) { ctx.toast && ctx.toast("ช่วงเร่งด่วน: เวลาจบต้องมากกว่าเวลาเริ่ม", "err"); return; }
    pst.setSaving = true; btn.disabled = true; btn.textContent = "กำลังบันทึก…";
    const r = await savePrepView(normalizeView(d));
    pst.setSaving = false;
    if (!r.ok) { btn.disabled = false; btn.textContent = "บันทึกการตั้งค่า"; ctx.toast && ctx.toast(r.error, "err"); return; }
    pst.view = r.view; ctx.toast && ctx.toast("บันทึกการตั้งค่าแล้ว · พนักงานเห็นตามนี้ทันที");
    close(); refresh(root, ctx);
  });
  return [
    subHead("เตรียมของ", close, "ตั้งค่ารายการ", "เฉพาะเจ้าของ บันทึกแล้วพนักงานเห็นตามนี้ทันที"),
    section(heading("เติมของละลายแบบไหน"), COVERS.map(([v, name, sub]) => { const on = d.rule.thawCover === v; return h("button", { type: "button", class: "o-choice" + (on ? " on" : ""), "aria-pressed": on ? "true" : "false", onClick: () => { d.rule.thawCover = v; redraw(); } }, h("b", null, name), h("span", null, sub)); })),
    section(heading("ตัวเลขที่ใช้คิด", "ของละลายที่ต้องมี = ยอดขายเฉลี่ย + เผื่อ"), box(RULES_THAW.map(step))),
    section(heading("ช่วงเร่งด่วน", COOK_MIX.enabled ? "ใช้แบ่งช่วงของวัน และตัวเลขช่วงเร่งด่วนในแท็บขายรายเมนู" : "ทำสุกไว้เท่าที่ขายในช่วงนี้ของวันปกติ"), box(RULES_RUSH.filter(([k]) => k !== "cookPct" || !COOK_MIX.enabled).map(step))),
    section(heading("รายการที่พนักงานเห็น", "ปิดสวิตช์คือซ่อน · ช่องว่างใช้ตัวเลขระบบ ใส่ตัวเลขคือใช้เลขนั้นทุกวัน"),
      seg({ value: side, label: "รายการของ", options: [{ v: "cook", t: "ทำสุกล่วงหน้า" }, { v: "thaw", t: "ของละลาย" }], onChange: (v) => { pst.side = v; redraw(); } }), box(rows)),
    section(btn, textButton("ยกเลิก", close)),
  ];
}

// ---------- รวมตัวเลขทั้งหมดของหน้า (สูตรอยู่ใน services ทุกตัว) ----------
function buildModel(p, today, hour) {
  const view = pst.view, rule = view.rule, mix = COOK_MIX.enabled ? COOK_MIX : null, forDate = cookedForDate(), last = lastRound(today);
  const win = rule.primeFrom + ":00–" + rule.primeTo + ":00";
  // ทำสุก: แผนผสมจาก config → แผนครึ่งวัน → กติกา "วันปกติของช่วงเร่งด่วน" → ตัวเลขสำรองของชีต แล้วทับด้วยที่เจ้าของตั้ง
  const cookOf = (half) => {
    const planR = mix ? null : cookByPlan(pst.plan, half === "pm" ? rule.splitHour : rule.splitHour - 1, rule, COOK_PLAN_MIN_G);
    const r = mix ? { items: mix.meat.map((x) => ({ name: x.name, g: x.g, why: x.why })), skipped: mix.skip, fromRule: true }
      : planR || cookByRule(pst.peak, today, rule, p.cookDay ? p.cookDay.cook : [], addDays);
    return { r, planR, v: applyView(r.items, view.cook) };
  };
  const am = cookOf("am"), formItems = am.v.shown;
  const hasLeft = Boolean(pst.left) && formItems.length > 0;
  const mixR = mix ? mixFinished(mix, hasLeft ? pst.left : null) : null;
  const why = (c, x) => {
    const m = c.v.shown.find((y) => y.name === x.name) || {};
    return mix ? m.why || "" : c.planR ? "วันปกติขาย " + grams(m.typ) + (m.next ? " · รอบบ่าย " + (m.next.sure >= COOK_PLAN_MIN_G ? "ทำ " + grams(m.next.sure) : "ผัดตามออเดอร์") : "")
      : c.r.fromRule ? "ช่วง " + win + " วันปกติใช้ " + grams(m.typ) + " มากสุด " + grams(m.max) : compareText(last, "cook", x.name);
  };
  const rowsOf = (c, left) => applyCookedLeft(c.v.shown, left).map((x) => { const m = c.v.shown.find((y) => y.name === x.name) || {};
    return { ...x, subs: [x.left != null ? "ต้องมี " + grams(x.plan) + " มีของเมื่อวาน " + grams(x.left) : why(c, x), fixedText(m)], done: x.left != null && x.g === 0 ? "มีพอแล้ว" : null }; });
  const cookItems = rowsOf(am, hasLeft ? (mixR ? mixR.leftAfter : pst.left) : null);
  const pm = !mix && am.planR ? cookOf("pm") : null;
  const noCook = [...new Set([...am.r.skipped, ...am.v.hidden, ...(am.r.fromRule ? [] : (p.src.noCook || []).filter(Boolean))])];

  // ของละลาย: ยังโหลดยอดครึ่งวันไม่ได้ → ใช้ตัวเลขสำรองทั้งวัน
  const thawR = thawByRule(pst.use, today, rule, p.thawDay ? p.thawDay.thaw : [], addDays), backup = applyView(thawR.items, view.thaw);
  const ts = pst.half ? thawState({ ...pst.half, today, hour, rule, hours: THAW_HOURS, counts: pst.thawCounts, addDays }) : null;
  const half = ts && ts.hasData && (Object.keys(ts.amTarget).length || Object.keys(ts.pmTarget).length) ? ts : null;
  const order = (p.thawDay ? p.thawDay.thaw : []).map((x) => x.name);
  const closing = Boolean(half) && (half.round === "close" || half.round === "closeLate");
  // rows ของรอบปิดร้าน / ระหว่างวัน (แบบ min ใช้เป้าเดียวกันทั้งวัน · แบบ 2 รอบ แยกเป้าเช้า/บ่าย)
  const isMin = Boolean(half) && half.style === "min";
  const closeRows = half ? thawRows(half.amTarget, closing || isMin ? half.est : null, view.thaw, order, rule) : null;
  const midRows = half ? (isMin ? closeRows : thawRows(half.pmTarget, half.round === "midday" ? half.est : null, view.thaw, order, rule)) : null;
  const autoThaw = half ? [...new Set([...Object.keys(half.amTarget), ...Object.keys(half.pmTarget)])].map((name) => ({ name, g: Math.max(half.amTarget[name] || 0, half.pmTarget[name] || 0) })) : thawR.items;

  // นับของละลาย: วัน + รอบ ที่จะบันทึก ขึ้นกับเวลาตอนนี้ (ไม่ใช่ช่วงที่กดดู) · รอบปิดร้านที่ทำตอนเช้า = นับของวันเปิดร้านก่อนหน้า
  let thawCount = null;
  if (half && closeRows.shown.length && (isMin || half.round !== "wait")) {
    const late = half.round === "closeLate", date = late ? pst.half.days.filter((x) => x < today).pop() : today;
    const names = (closing || isMin ? closeRows : midRows).shown.map((x) => x.name);
    if (date && names.length) thawCount = { date, slot: closing ? "close" : "mid", names, label: closing ? (late ? "ตอนปิดร้าน" + dayLabel(date) : "ตอนปิดร้านวันนี้") : "ระหว่างวันนี้" };
  }
  const needCook = Object.fromEntries(formItems.map((x) => [x.name, x.g + (mix ? sum(mix.finished.filter((f) => f.meat === x.name), (f) => f.g) : 0)]));
  const needThaw = Object.fromEntries(((closing || isMin ? closeRows : midRows) || { shown: [] }).shown.map((x) => [x.name, x.target]));
  return { p, today, hour, rule, mix, win, last, forDate, am, pm, pmItems: pm ? rowsOf(pm, null) : [], formItems, hasLeft, mixR, cookItems, noCook, half, isMin, closing, closeRows, midRows, backup, autoThaw, thawCount, needCook, needThaw };
}

// ข้อมูลของตารางติดผนัง: ตัวเลขชุดเดียวกับบนจอ (รวมที่เจ้าของซ่อน/กำหนดเอง) · เนื้อสุก = ระดับเต็ม ไม่หักของเหลือของวันนี้
function sheetData(m) {
  const { mix, rule } = m, thaw = m.half ? m.closeRows.shown : m.backup.shown.map((x) => ({ name: x.name, target: x.g, min: null }));
  return {
    printed: dayLabel(m.today), by: clock(rule.primeFrom), basedOn: mix ? "ที่มา: " + mix.basedOn : "",
    finished: mix ? mix.finished : [], meat: m.formItems.map((x) => ({ name: x.name, g: x.g })),
    thaw: thaw.map((x) => ({ name: x.name, target: x.target, min: m.isMin ? x.min : null })),
    steps: mix ? [["เช้า", mix.routine.am], ["ออเดอร์เข้า", RUSH_SETUP.pick.map(([a, b]) => a + " = " + b).join(" · ")], ["หลัง " + clock(rule.primeTo), mix.routine.pm.join(" · ")], ["ปิดร้าน", mix.routine.close]].filter((x) => x[1]) : [],
    skip: m.noCook,
  };
}

// ---------- ช่วงของวัน ----------
const openLeft = (root, ctx) => () => { pst.leftVals = {}; pst.leftOpen = true; paint(root, ctx); window.scrollTo(0, 0); };
const openThaw = (root, ctx, m) => () => { pst.thawVals = {}; pst.thawOpen = m.thawCount; paint(root, ctx); window.scrollTo(0, 0); };
const leftLabel = (m) => (m.forDate === m.today ? (m.hasLeft ? "แก้เนื้อสุกที่เหลือเมื่อวาน" : "กรอกเนื้อสุกที่เหลือเมื่อวาน") : "กรอกเนื้อสุกที่เหลือ");
const thawButton = (root, ctx, m, primary) => m.thawCount && (primary ? primaryButton : softButton)(m.half.counted ? "แก้ของละลายที่นับไว้" : "นับของละลายที่เหลือ (ไม่บังคับ)", openThaw(root, ctx, m));
const thawBasis = (m) => (m.half.counted ? "ของที่เหลือ = ยอดที่นับล่าสุด" : "ของที่เหลือ ระบบคิดจากยอดขาย ถ้าของจริงไม่ตรงให้ยึดของจริง")
  + " · ต้องมี = ยอดขายเฉลี่ย" + (m.half.byDay ? "ทั้งวัน " : " ") + m.rule.days + " วันเปิดร้านล่าสุด" + (m.half.byDay ? "" : "ของครึ่งวันนั้น") + " + เผื่อ " + grams(m.rule.thawBufferG) + " กรัม";
const hiddenThaw = (r) => r.hidden.length > 0 && foot(h("b", null, "ไม่ต้องละลายไว้ก่อน:"), " " + r.hidden.join(", "));

// ของละลายน่าจะเหลือไม่ถึงครึ่ง ระหว่างที่ดูช่วงเช้า/เร่งด่วนอยู่ → บอกไว้ แล้วพาไปช่วงบ่าย
function lowNote(root, ctx, m) {
  const low = m.isMin && !m.closing ? m.midRows.shown.filter((x) => x.low) : [];
  return low.length > 0 && note("ของละลายน่าจะเหลือไม่ถึงครึ่ง: " + low.map((x) => x.name).join(", "), { tone: "warn", action: softButton("ดูว่าต้องเติมเท่าไหร่", () => { pst.stage = "pm"; paint(root, ctx); window.scrollTo(0, 0); }) });
}

function amStage(root, ctx, m) {
  const { rule, mix, mixR, cookItems, hasLeft, p } = m, todo = cookItems.filter((x) => !x.done), total = sum(todo, (x) => x.g), by = rule.primeFrom + ":00 น.";
  const n = mix ? "2. " : "1. ", kids = [];
  kids.push(mix
    ? banner("am", { title: "เช้านี้\nผัดให้เสร็จ " + mixR.finished.length + " เมนู", text: total ? ["แล้วเตรียมเนื้อสุกอีก ", nb(h("b", null, grams(total) + " กรัม")), " ให้ทันก่อน ", nb(h("b", null, by))] : ["เนื้อสุกมีพอแล้ว ผัดเมนูให้ทันก่อน ", nb(h("b", null, by))] })
    : banner("am", { title: todo.length ? "เช้านี้\nทำเนื้อสุก " + todo.length + " อย่าง" : "เช้านี้\nผัดตามออเดอร์", text: total ? ["รวม ", nb(h("b", null, grams(total) + " กรัม")), " ให้ทันก่อน ", nb(h("b", null, by))] : "ไม่มีรายการที่ต้องทำสุกไว้ก่อน" }));
  kids.push(lowNote(root, ctx, m));
  if (mix) kids.push(section(heading("1. ผัดให้เสร็จ รอตักเสิร์ฟ", "ตัวเลขคือกรัมเนื้อ ทำเท่านี้พอ ต้องขายหมดในวัน"), dishGrid(mixR.finished)));
  kids.push(section(
    mix ? heading(n + "เนื้อสุก ยังไม่ใส่ซอส", hasLeft ? "ทำเพิ่มเท่านี้ หักของเมื่อวานให้แล้ว" : "ต้องมีเท่านี้ตอนเปิดร้าน · มีของเมื่อวานเหลือ กรอกไว้ ระบบหักให้")
      : heading(n + "ทำให้สุก ยังไม่ใส่ซอส", (m.am.planR ? "พอขายแน่ถึง " + rule.splitHour + ":00 ของวัน" + m.am.planR.group + (m.am.planR.daysUsed && m.am.planR.daysUsed < 4 ? " (มีข้อมูลแค่ " + m.am.planR.daysUsed + " วัน)" : "") : m.am.r.fromRule ? "เท่าที่ขายช่วง " + m.win + " ของวันปกติ" : "ยังโหลดยอดช่วงเร่งด่วนไม่ได้ ใช้ตัวเลขสำรองไปก่อน") + (hasLeft ? " · หักของที่เหลือให้แล้ว" : " · มีของเหลือ กรอกไว้ ระบบหักให้")),
    cookItems.length ? box(cookItems.map(meatRow)) : empty({ title: m.am.v.hidden.length || m.am.r.skipped.length ? "วันนี้ไม่ต้องทำสุกไว้ก่อน ทำตามออเดอร์" : "ยังไม่มีตัวเลขของวันนี้" }),
    m.formItems.length > 0 && primaryButton(leftLabel(m), openLeft(root, ctx)),
    mix && mix.routine.am && foot(mix.routine.am),
    m.noCook.length > 0 && foot(h("b", null, "ไม่ต้องทำล่วงหน้า ผัดตอนสั่ง:"), " " + m.noCook.join(", "))));
  const rice = (p.cookDay && p.cookDay.rice) || [];
  let k = mix ? 3 : 2;
  if (rice.length) kids.push(section(heading(k++ + ". หุงข้าววันนี้", "ตวงข้าวสารตามนี้ แบ่งหุงเป็นรอบได้ หมดแล้วหุงเพิ่ม"), rice.map(riceCard)));
  // ก่อน closeUntil โมง ยังนับเป็นรอบปิดร้านของเมื่อคืน: เช็กว่าของละลายครบก่อนเปิดร้าน
  if (m.half && m.half.round === "closeLate" && m.closeRows.shown.length) kids.push(section(heading(k++ + ". เช็กของละลายในตู้ ก่อนเปิดร้าน", "ตัวเลขใหญ่คือที่ต้องมี ถ้าเมื่อคืนเติมครบแล้ว ข้ามได้"),
    box(m.closeRows.shown.map((x) => meatRow({ name: x.name, g: x.target, subs: [x.g > 0 ? "ยังไม่ได้เติม เอาออก " + grams(x.g) : "น่าจะมีพอแล้ว", fixedText(x)] }))), thawButton(root, ctx, m), foot(thawBasis(m)), hiddenThaw(m.closeRows)));

  const pk = Object.keys(pst.peakOrders).filter((d) => d < m.today).sort().pop();
  kids.push(section(
    more("ทำไมต้องทำสุกไว้ก่อน", "ช่วง " + m.win + " ออเดอร์เข้าพร้อมกัน" + (pk ? " " + (pk === addDays(m.today, -1) ? "เมื่อวาน" : dayLabel(pk, { short: true }) + " ") + "เข้า " + pst.peakOrders[pk] + " ออเดอร์ในช่วงนี้" : "") + " เนื้อดิบต้องรอสุกทีละจาน คิวจะค้าง ไรเดอร์รอ ร้านโดนนับว่าช้า ถ้าเนื้อสุกไว้แล้ว ผัดกับซอส 1–2 นาทีก็จบ"),
    mix && more("กติกาปรับตัวเลขทุกสัปดาห์", h("ul", null, mix.weekly.map((t) => h("li", null, t)))),
    softButton("พิมพ์ตารางติดผนัง (A4)", () => printPrepSheet(sheetData(m))),
    ctx.role === "owner" && softButton("ตั้งค่ารายการ (เจ้าของ)", () => { pst.draft = JSON.parse(JSON.stringify(pst.view)); pst.setOpen = true; paint(root, ctx); window.scrollTo(0, 0); }),
    ctx.role === "owner" && ctx.back && textButton("หน้าพยากรณ์ 7 วันแบบเดิม (เจ้าของ)", () => ctx.go({ name: "forecast" })),
    foot((mix ? "ที่มาของตัวเลข: " + mix.basedOn : "คำนวณจากยอดขายถึง" + dayLabel(p.src.salesThrough || p.today)) + " · น้ำหนักที่ตักขาย" + (pst.loading ? " · กำลังโหลด…" : ""))));
  return kids;
}

function rushStage(root, ctx, m) {
  const sp = pst.speed, goal = RUSH_SETUP.targetMin, ok = Boolean(sp) && sp.avg <= goal, kids = [];
  kids.push(banner("rush", { title: ok ? "เมื่อวานทำได้ดี\nวันนี้เอาอีก" : "วันนี้เอาให้\nต่ำกว่า " + goal + " นาที", text: RUSH_SETUP.short.map((t) => [nb(t), " "]) }));
  kids.push(lowNote(root, ctx, m));
  if (sp) {
    const top = Math.max(goal * 1.6, sp.avg * 1.15), pct = (n) => Math.min(100, n / top * 100).toFixed(1) + "%", prev = Number(sp.prev && typeof sp.prev === "object" ? sp.prev.avg : sp.prev), diff = prev > 0 ? Math.round((sp.avg - prev) * 10) / 10 : null;
    kids.push(h("section", { class: "o-box o-speed" + (ok ? " ok" : "") },
      h("div", { class: "o-ghead" }, h("b", null, "ความเร็วครัวเมื่อวาน"), sp.n != null && h("span", null, sp.n + " ออเดอร์")),
      h("div", null, h("span", { class: "big" }, String(sp.avg)), " นาทีต่อออเดอร์"),
      h("div", { class: "o-sbar" }, h("i", { style: { width: pct(sp.avg) } }), h("u", { style: { left: pct(goal) } })), h("div", { class: "o-goal" }, h("span", { style: { left: pct(goal) } }, "เป้า " + goal + " นาที")),
      h("p", { class: "o-sub" }, [diff != null && (diff < 0 ? "เร็วขึ้นจากวันก่อน " + Math.abs(diff) + " นาที" : diff > 0 ? "ช้าลงจากวันก่อน " + diff + " นาที" : "เท่ากับวันก่อน"), sp.max && "นานสุด " + sp.max.min + " นาที (" + sp.max.id + ")"].filter(Boolean).join(" · "))));
  }
  kids.push(section(heading(RUSH_SETUP.title), box(RUSH_SETUP.steps.map(([a, b]) => h("div", { class: "o-step" }, h("b", null, a), h("div", null, b)))), foot(RUSH_SETUP.why)));
  if (m.mix) kids.push(section(heading("ออเดอร์เข้า หยิบอะไรก่อน"), h("div", { class: "o-tight" }, RUSH_SETUP.pick.map(([a, b, c]) => h("div", { class: "o-pick o-" + c }, h("span", null, a), h("b", null, b))))));
  return kids;
}

// แถบของละลาย: เหลือ / ต้องมี + เส้นครึ่งหนึ่ง
const thawBar = (x) => { const [main] = splitName(x.name), pct = (n) => Math.min(100, x.target ? n / x.target * 100 : 0).toFixed(1) + "%";
  return h("div", { class: "o-row" }, pic(meatImg(x.name), 56, 40), h("div", { class: "o-main" },
    h("div", { class: "o-thawtop" }, h("b", null, main), h("span", null, "เหลือ ", h("b", null, grams(x.left)), " จาก " + grams(x.target))),
    h("div", { class: "o-bar" }, h("i", { class: x.low ? "low" : "", style: { width: pct(x.left) } }), h("u", { style: { left: pct(x.min) } })),
    x.low && h("span", { class: "o-s bad", style: { fontSize: "14px" } }, "เอาออกเพิ่ม " + grams(x.g) + " กรัม"), x.fixed && h("span", { class: "o-s" }, fixedText(x)))); };

function pmStage(root, ctx, m) {
  const kids = [], done = m.mix && m.mix.routine.pm && h("section", { class: "o-tip o-amber" }, h("b", null, m.mix.routine.pm[0]), h("div", null, m.mix.routine.pm[1]));
  const pmCook = m.pmItems.length > 0 && section(heading("ทำสุกเพิ่มรอบบ่าย", "หักของที่เหลือจากรอบเช้าออกเอง · ใช้ของเดิมให้หมดก่อน"), box(m.pmItems.map(meatRow)));
  if (!m.half) return [banner("pm", { title: "ใช้ของสุก\nให้หมดก่อน", text: "ยังโหลดยอดของละลายไม่ได้ ดูของจริงในตู้ไปก่อน" }), pmCook, done];
  const r = m.midRows;
  if (m.isMin) {
    const low = r.shown.filter((x) => x.low), rows = [...low, ...r.shown.filter((x) => !x.low)];
    kids.push(low.length ? banner("pm", { title: "เปิดตู้ดูก่อน\n" + (low.length <= 2 ? low.map((x) => splitName(x.name)[0]).join(" กับ ") : low.length + " อย่าง"), text: "น่าจะเหลือไม่ถึงครึ่ง ถ้าจริงให้เอาออกมาแช่น้ำเติม" })
      : banner("pm", { title: "ของละลาย\nยังพอทุกอย่าง", text: "ตัวไหนเหลือไม่ถึงครึ่ง ค่อยเอาออกมาเติม" }));
    kids.push(section(heading("ของละลายในตู้เย็น", "แถบคือของที่น่าจะเหลือ เส้นตั้งคือครึ่งหนึ่ง ต่ำกว่าเส้นให้เติมจนเต็ม"),
      rows.length ? box(rows.map(thawBar)) : empty({ title: r.hidden.length ? "เจ้าของซ่อนรายการไว้ทั้งหมด" : "ยังไม่มียอดขายให้คิด" }), thawButton(root, ctx, m, true), foot(thawBasis(m)), hiddenThaw(r)));
  } else {
    const now = m.half.round === "midday", total = sum(r.shown, (x) => x.g);
    kids.push(banner("pm", { title: now ? "รอบกลางวัน\nเติมของละลาย" : "รอบกลางวัน\nหลัง " + m.rule.splitHour + ":00", text: now ? ["เอาออกเพิ่มรวม ", nb(h("b", null, grams(total) + " กรัม"))] : "ถึงรอบแล้วระบบจะบอกว่าต้องเอาออกเพิ่มเท่าไหร่" }));
    kids.push(section(heading("ของละลายช่วงบ่าย", now ? "ตัวเลขใหญ่คือเอาออกเพิ่ม · เติมแล้วของในตู้ต้องครบตามที่เขียนใต้ชื่อ" : "ตัวเลขคือที่ต้องมีในตู้"), topUpList(r, now), now && thawButton(root, ctx, m, true), foot(thawBasis(m)), hiddenThaw(r)));
  }
  kids.push(pmCook, done);
  return kids;
}
// รายการเติม: now = โชว์ "เอาออกเพิ่ม" · ยังไม่ถึงรอบ = โชว์ "ต้องมี"
const topUpList = (r, now) => (r.shown.length ? box(r.shown.map((x) => meatRow(now
  ? { name: x.name, g: x.g, done: x.g === 0 ? "ครบแล้ว" : null, subs: ["ต้องมีในตู้ " + grams(x.target), "น่าจะเหลือ " + grams(x.left), fixedText(x)] }
  : { name: x.name, g: x.target, subs: [x.left != null ? "ตอนนี้น่าจะเหลือราว " + grams(x.left) : "", fixedText(x)] }))) : empty({ title: r.hidden.length ? "เจ้าของซ่อนรายการไว้ทั้งหมด" : "ยังไม่มียอดขายให้คิด" }));

function closeStage(root, ctx, m) {
  const now = Boolean(m.half) && m.half.round === "close", r = m.closeRows, total = r ? sum(r.shown, (x) => x.g) : 0, kids = [];
  kids.push(banner("close", { title: "ก่อนกลับบ้าน เหลือ 2 อย่าง", text: now && total ? ["เติมของละลาย ", nb(h("b", null, grams(total) + " กรัม")), " แล้วชั่งเนื้อสุกที่เหลือ"] : "เติมของละลายให้ครบ แล้วชั่งเนื้อสุกที่เหลือ" }));
  kids.push(m.half
    ? section(now ? heading("1. เอาออกจากช่องแข็งเพิ่ม", "เติมแล้วของในตู้ต้องครบตามที่เขียนใต้ชื่อ ใช้ถุงเก่าก่อน") : heading("1. เติมของละลายให้ครบ", "ตัวเลขคือที่ต้องมีในตู้ · หลัง " + THAW_HOURS.closeFrom + ":00 ระบบบอกว่าต้องเอาออกเพิ่มเท่าไหร่"),
      topUpList(r, now), now && thawButton(root, ctx, m), foot(thawBasis(m)), hiddenThaw(r))
    : section(heading("1. เติมของละลายให้ครบ", "ยังโหลดยอดล่าสุดไม่ได้ ใช้ตัวเลขสำรองทั้งวันไปก่อน (มากกว่าปกติ) · ใช้ถุงเก่าก่อน"),
      m.backup.shown.length ? box(m.backup.shown.map((x) => meatRow({ name: x.name, g: x.g, subs: [compareText(m.last, "thaw", x.name), fixedText(x)] }))) : empty({ title: "ยังไม่มีตัวเลข" }), hiddenThaw(m.backup)));
  if (m.formItems.length) kids.push(section(heading("2. ชั่งเนื้อสุกที่เหลือ", m.mix && m.mix.routine.close ? m.mix.routine.close : "ชั่งเนื้อเปล่าที่ยังไม่ใส่ซอส แล้วกรอกในแอป"), primaryButton(leftLabel(m), openLeft(root, ctx)), foot("ใช้กับเช้า" + dayLabel(m.forDate))));
  return kids;
}

const STAGES = { am: amStage, rush: rushStage, pm: pmStage, close: closeStage };

function paint(root, ctx) {
  const today = bangkokToday(), p = pickForToday(pst.map, today);
  if (!p.src) {
    setSub(root, false);
    root.replaceChildren(pst.loading ? loadingBox("กำลังโหลดตัวเลข…") : empty({ title: "ยังไม่มีตัวเลขของวันนี้", sub: "ระบบคำนวณให้ทุกคืนหลังปิดร้าน ถ้ายังไม่ขึ้น แจ้งเจ้าของร้าน" }));
    return;
  }
  const hour = bangkokHour(), m = buildModel(p, today, hour), rule = m.rule;
  if (pst.setOpen && ctx.role === "owner") { setSub(root, true); root.replaceChildren(...settingsScreen(root, ctx, m.am.r.items, m.autoThaw)); return; }
  if (pst.thawOpen || (pst.leftOpen && m.formItems.length)) { setSub(root, true); root.replaceChildren(...leftScreen(root, ctx, m)); return; }
  setSub(root, false);

  const cur = pst.shown = pst.stage || stageNow(rule, hour), kids = [];
  if (p.stale) kids.push(note("ตัวเลขชุดนี้ยังไม่ได้อัปเดตเมื่อคืน (ใช้ยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + ") ใช้เป็นแนวทางได้ แต่แจ้งเจ้าของร้านด้วย", { tone: "warn" }));
  else if (!pst.fresh && !pst.loading) kids.push(note("ต่อเน็ตไม่ได้ · กำลังแสดงตัวเลขที่เก็บไว้ในเครื่อง", { tone: "warn" }));
  kids.push(seg({ value: cur, label: "ช่วงของวัน", onChange: (v) => { pst.stage = v === stageNow(rule) ? null : v; paint(root, ctx); },
    options: [{ v: "am", t: "เช้า", s: "ก่อน " + clock(rule.primeFrom) }, { v: "rush", t: "เร่งด่วน", s: m.win }, { v: "pm", t: "บ่าย", s: "หลัง " + clock(rule.primeTo) }, { v: "close", t: "ปิดร้าน", s: "หลัง " + clock(THAW_HOURS.closeFrom) }] }));
  kids.push(...STAGES[cur](root, ctx, m));
  root.replaceChildren(...kids.filter(Boolean));
}
