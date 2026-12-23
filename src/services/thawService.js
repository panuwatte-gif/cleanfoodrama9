// ============================================================
// services/thawService.js — ของละลาย "รอบครึ่งวัน" (ฟังก์ชันล้วน ไม่แตะฐานข้อมูล ไม่แตะหน้าจอ)
//
// ของละลายมี 3 แบบ เจ้าของเลือกในแอป (rule.thawCover) · ทุกแบบปัดขึ้นทีละ rule.thawRoundTo กรัม:
//   "min"  (ค่าตั้งต้น) ปิดร้านเติมให้ครบ = ยอดขายเฉลี่ยทั้งวัน + เผื่อ · ระหว่างวันตัวไหนเหลือไม่ถึงครึ่ง เติมกลับให้ครบ (ไม่มีรอบตายตัว)
//   "day"  เติม 2 รอบตายตัว (ปิดร้าน + รอบกลางวัน) ทุกรอบเติมให้ครบ = ยอดขายเฉลี่ยทั้งวัน + เผื่อ
//   "half" ทุกรอบเติมให้พอแค่ครึ่งวันถัดไป + เผื่อ (ด้านล่าง) · ของในตู้น้อยกว่า แต่ของที่เอาออกรอบกลางวันต้องใช้บ่ายนั้นเลย
// แบบ "half": ตู้เย็นช่องธรรมดาไม่ต้องมีของละลายสำหรับทั้งวัน · มีแค่พอ "ครึ่งวันถัดไป" + เผื่อ
//   รอบปิดร้าน   → เติมให้ครบ เป้าช่วงเช้า  = ยอดขายเฉลี่ยก่อน splitHour  + เผื่อ thawBufferG กรัมต่อรายการ
//   รอบกลางวัน  → เติมให้ครบ เป้าช่วงบ่าย = ยอดขายเฉลี่ยตั้งแต่ splitHour + เผื่อ thawBufferG กรัมต่อรายการ
//   เฉลี่ย = วันเปิดร้าน rule.days วันล่าสุด · เผื่อเป็น "กรัม" ไม่ใช่ % เพราะยอดต่อครึ่งวันเล็ก ออเดอร์เดียวก็ 100–300 กรัม
//
// "เอาออกเพิ่ม" = เป้า − ของที่ระบบคิดว่าเหลือ
//   ของที่เหลือ: ไล่จากยอดขายจริง โดยถือว่าแต่ละรอบพนักงานเติมครบเป้า (ไม่ต้องกดยืนยันอะไร)
//   พนักงานนับของละลายจริงเมื่อไหร่ → ใช้ยอดที่นับแทนที่ระบบคิดทันที (ตัวแก้ความคลาดเคลื่อนจากหน้างาน)
//   เป้า ("ต้องมีในตู้") คือตัวเลขหลักเสมอ: เอาออกแล้วของในตู้ต้องเท่าเป้า
//
// โครงข้อมูล: am/pm = { "YYYY-MM-DD": { ชื่อ: กรัม } } ยอดขายก่อน/ตั้งแต่ splitHour
//             counts = { "YYYY-MM-DD": { mid?: { ชื่อ: กรัม }, close?: { ชื่อ: กรัม } } } ยอดที่พนักงานนับ
// ============================================================

const ceilTo = (n, step) => Math.ceil(n / step - 1e-9) * step;
const SIM_DAYS = 7;          // ไล่ของที่เหลือย้อนหลังกี่วันเปิดร้าน (เกินนี้ไม่มีผล เพราะทุกรอบเติมถึงเป้า)

// แถวจากฐานข้อมูล → am/pm · all = ทั้งวัน [{d,name,g}] · amRows = ก่อน splitHour [{d,name,g}]
export function splitHalves(allRows, amRows) {
  const all = {}, am = {}, pm = {};
  for (const x of allRows || []) { if (x && x.d && x.name) (all[x.d] || (all[x.d] = {}))[x.name] = Number(x.g) || 0; }
  for (const x of amRows || []) { if (x && x.d && x.name && all[x.d]) (am[x.d] || (am[x.d] = {}))[x.name] = Number(x.g) || 0; }
  for (const [d, m] of Object.entries(all)) {
    am[d] = am[d] || {}; pm[d] = {};
    for (const [name, g] of Object.entries(m)) pm[d][name] = Math.max(0, g - (am[d][name] || 0));
  }
  return { am, pm, days: Object.keys(all).sort() };
}

// เป้าของครึ่งวัน: เฉลี่ยวันเปิดร้าน n วันล่าสุดที่ "ก่อน" (หรือ "ถึง" ถ้า inclusive) วัน day → { ชื่อ: กรัม }
export function halfTargets(half, days, day, rule, inclusive) {
  const hist = days.filter((d) => (inclusive ? d <= day : d < day)).slice(-rule.days);
  if (!hist.length) return {};
  const names = new Set(); for (const d of hist) for (const n of Object.keys(half[d] || {})) names.add(n);
  const out = {};
  for (const n of names) {
    let sum = 0, top = 0;
    for (const d of hist) { const g = Number((half[d] || {})[n]) || 0; sum += g; if (g > top) top = g; }
    if (top <= 0) continue;                                   // ครึ่งวันนี้ไม่เคยขายเลย → ไม่ต้องละลายไว้
    out[n] = ceilTo(sum / hist.length + rule.thawBufferG, stepOf(rule));
  }
  return out;
}

const stepOf = (rule) => rule.thawRoundTo || rule.roundTo;
// ระดับต่ำสุด (แบบ "min"): เหลือไม่ถึงเท่านี้ให้เติมกลับให้ครบ = ครึ่งของตัวเลขเต็ม ปัดขึ้น
export const minOf = (target, rule) => ceilTo(target / 2, stepOf(rule));
const topUpLow = (inv, target, rule) => { for (const [n, g] of Object.entries(target)) if (!(inv[n] >= minOf(g, rule))) inv[n] = g; };
const topUp = (inv, target) => { for (const [n, g] of Object.entries(target)) if (!(inv[n] >= g)) inv[n] = g; };
const sell = (inv, sold) => { for (const [n, g] of Object.entries(sold || {})) if (n in inv) inv[n] = Math.max(0, inv[n] - (Number(g) || 0)); };
const setCount = (inv, c) => { if (!c) return false; for (const [n, g] of Object.entries(c)) inv[n] = Math.max(0, Number(g) || 0); return true; };

// รอบที่ต้องทำตอนนี้ ตามเวลาไทย
//   close  = เติมสำหรับช่วงเช้า (หลัง closeFrom ของวันนี้ = เช้าพรุ่งนี้ · ก่อน closeUntil = เช้าวันนี้ กรณีทำตอนเช้าก่อนเปิด)
//   midday = เติมสำหรับช่วงบ่ายวันนี้ (ตั้งแต่ splitHour ถึงก่อน closeFrom)
//   wait   = ช่วงเช้าระหว่างขาย ยังไม่ต้องเอาของออก
export function roundNow(hour, rule, hours) {
  if (hour >= hours.closeFrom) return "close";
  if (hour < hours.closeUntil) return "closeLate";
  return hour >= rule.splitHour ? "midday" : "wait";
}

// สถานะของละลาย ณ ตอนนี้
//   คืน { round, amDate, amTarget, pmTarget, est, counted, hasData }
//   amDate  = วันที่ของช่วงเช้าที่รอบปิดร้านเตรียมให้ · est = ของที่ระบบคิดว่าเหลือก่อนเติมรอบปัจจุบัน (wait = null)
//   counted = true เมื่อ est มาจากยอดที่พนักงานนับในรอบนี้เอง
export function thawState({ am, pm, days, today, hour, rule, hours, counts, addDays }) {
  const round = roundNow(hour, rule, hours);
  const amDate = round === "closeLate" ? today : addDays(today, 1);     // รอบปิดร้านที่จะถึง (หรือที่ทำอยู่) เตรียมเช้าวันไหน
  const style = rule.thawCover === "half" ? "half" : rule.thawCover === "day" ? "day" : "min";
  const byDay = style !== "half";
  const midFill = style === "min" ? (inv, t) => topUpLow(inv, t, rule) : topUp;   // ระหว่างวัน: แบบ min เติมเฉพาะตัวที่ต่ำกว่าครึ่ง
  let amT = (day) => halfTargets(am, days, day, rule, false);          // เช้าวัน day: ดูวันก่อนหน้า
  let pmT = (day) => halfTargets(pm, days, day, rule, false);
  // เป้าเช้าพรุ่งนี้: ตั้งแต่รอบกลางวัน ช่วงเช้าของวันนี้จบแล้ว นับรวมได้
  let amTarget = round === "close" || round === "midday" ? halfTargets(am, days, today, rule, true) : amT(today);
  if (byDay) {                                                          // เป้าเดียวทั้ง 2 รอบ = เฉลี่ยทั้งวัน (เฉพาะวันที่ขายจบแล้ว)
    const all = {};
    for (const d of days) { all[d] = { ...am[d] }; for (const [n, g] of Object.entries(pm[d] || {})) all[d][n] = (all[d][n] || 0) + g; }
    amT = pmT = (day) => halfTargets(all, days, day, rule, false);
    amTarget = amT(today);
  }
  const pmTarget = pmT(today);
  const hasData = days.some((d) => d < today);
  if (!hasData) return { round, amDate, amTarget: {}, pmTarget: {}, est: null, counted: false, hasData };

  const c = counts || {};
  const past = days.filter((d) => d < today).slice(-SIM_DAYS);
  const inv = {};
  let counted = false;
  topUp(inv, amT(past[0]));                                             // จุดเริ่ม: ถือว่าเติมครบเป้าเช้าวันแรก
  for (const d of past) {
    topUp(inv, amT(d)); sell(inv, am[d]);
    setCount(inv, c[d] && c[d].mid); midFill(inv, pmT(d)); sell(inv, pm[d]);
    setCount(inv, c[d] && c[d].close);
  }
  // inv = ของที่เหลือหลังปิดร้านวันเปิดล่าสุด
  const lastClose = past[past.length - 1];
  let est = null;
  if (round === "closeLate") { est = inv; counted = Boolean(c[lastClose] && c[lastClose].close); }
  else if (style === "min") {
    // ระหว่างวัน: ของที่เหลือ = เติมครบเมื่อคืน − ที่ขายวันนี้ทั้งหมดถึงตอนนี้ · นับแล้วใช้ยอดที่นับ
    topUp(inv, amT(today)); sell(inv, am[today]);
    if (round === "close") { midFill(inv, pmTarget); sell(inv, pm[today]); counted = setCount(inv, c[today] && c[today].close); }
    else { sell(inv, pm[today]); counted = setCount(inv, c[today] && c[today].mid); }
    est = inv;
  }
  else if (round !== "wait") {
    topUp(inv, amT(today)); sell(inv, am[today]);
    counted = setCount(inv, c[today] && c[today].mid);
    if (round === "close") { topUp(inv, pmTarget); sell(inv, pm[today]); counted = setCount(inv, c[today] && c[today].close); }
    est = inv;
  }
  return { round, amDate, amTarget, pmTarget, est, counted, hasData, byDay, style };
}

// รายการสำหรับหน้าจอ: target = ต้องมีในตู้ · left = ที่ระบบคิดว่าเหลือ (null = ยังไม่ถึงรอบ) · g = เอาออกเพิ่ม
//   side = การตั้งค่าของเจ้าของ { ชื่อ: { hide?, g? } } (g = กำหนดเป้าเอง ใช้ทั้ง 2 รอบ) · order = ลำดับชื่อที่อยากให้ขึ้นก่อน
//   คืน { shown:[{name,target,left,g,fixed,auto,min,low}], hidden:[ชื่อ] } · low = ที่เหลือต่ำกว่าระดับต่ำสุดแล้ว
export function thawRows(target, est, side, order, rule) {
  const names = [...new Set([...(order || []), ...Object.keys(target).sort((a, b) => target[b] - target[a])])].filter((n) => target[n] > 0);
  const shown = [], hidden = [];
  for (const name of names) {
    const s = (side && side[name]) || {};
    if (s.hide) { hidden.push(name); continue; }
    const fixed = s.g > 0, t = fixed ? s.g : target[name];
    const left = est ? Math.round(Math.max(0, Number(est[name]) || 0)) : null;
    const min = rule ? minOf(t, rule) : null;                 // ส่ง rule มา = อยากได้ระดับต่ำสุดด้วย (แบบ "min")
    shown.push({ name, target: t, left, g: left == null ? t : Math.max(0, t - left), fixed, auto: target[name], min, low: min != null && left != null && left < min });
  }
  return { shown, hidden };
}
