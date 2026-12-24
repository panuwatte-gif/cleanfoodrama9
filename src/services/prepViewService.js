// ============================================================
// services/prepViewService.js — การตั้งค่าหน้า "เตรียมของ" ที่เจ้าของแก้ได้จากแอป
//   เก็บที่ตาราง kitchenSetting แถว key = "prep_view" (แถวเดียว):
//     { rule: { days, bufferPct, roundTo }, thaw: { ชื่อ: { hide?, g? } }, cook: { ชื่อ: { hide?, g? } } }
//   rule  = กติกาของละลาย: ยอดขายวันที่สูงสุดใน days วันล่าสุด + เผื่อ bufferPct % ปัดขึ้นทีละ roundTo กรัม
//   hide  = ซ่อนรายการนั้นจากพนักงาน (ทำตามออเดอร์แทน) · g = ตัวเลขที่เจ้าของกำหนดเอง (ทับของระบบ)
//   แยก thaw (ของละลาย) กับ cook (ทำสุกล่วงหน้า) — ซ่อน/แก้ทีละกล่องได้
// อ่าน: ทุกคน · เขียน: เฉพาะเจ้าของ (ฐานข้อมูลตรวจซ้ำอีกชั้น)
// ส่วนคำนวณเป็นฟังก์ชันล้วน ไม่แตะฐานข้อมูล → แก้กติกาที่นี่ที่เดียว
// ============================================================

import * as api from "../api/apiClient.js";
import { load, save } from "../utils/storage.js";

const CACHE_KEY = "kops:prepView";
// primeFrom/primeTo = ช่วงเร่งด่วน (ชั่วโมง เวลาไทย: ตั้งแต่ primeFrom ถึงก่อน primeTo) · cookPct = ทำสุกกี่ % ของวันปกติช่วงเร่งด่วน
// cookMin = ต่ำกว่านี้ไม่ต้องทำสุกไว้ (ผัดตามออเดอร์)
// thawCover = ของละลาย "min" เติมเมื่อเหลือไม่ถึงครึ่ง | "day" 2 รอบเติมครบทั้งวัน | "half" 2 รอบพอครึ่งวันถัดไป · thawRoundTo = ปัดขึ้นทีละกี่กรัม · thawBufferG = เผื่อกี่กรัมต่อรายการ · splitHour = รอบกลางวันกี่โมง (แบ่งเช้า/บ่าย) — ดู services/thawService.js
export const DEFAULT_RULE = { days: 7, bufferPct: 10, roundTo: 50, primeFrom: 10, primeTo: 13, cookPct: 100, cookMin: 100, thawBufferG: 200, splitHour: 13, thawCover: "min", thawRoundTo: 100 };
export const RULE_LIMITS = { days: [1, 14], thawBufferG: [0, 1000], thawRoundTo: [50, 1000], splitHour: [11, 16], primeFrom: [5, 20], primeTo: [6, 23], cookPct: [30, 200] };
export const RULE_LABELS = { days: "ดูย้อนหลังกี่วัน", thawBufferG: "เผื่อกี่กรัมต่อรายการ", thawRoundTo: "ปัดขึ้นทีละกี่กรัม", splitHour: "รอบกลางวันกี่โมง", primeFrom: "ช่วงเร่งด่วนเริ่มกี่โมง", primeTo: "ช่วงเร่งด่วนจบกี่โมง", cookPct: "ทำสุกกี่ % ของวันปกติ" };
export const USE_LOOKBACK_DAYS = 14;
export const THAW_LOOKBACK_DAYS = 28;                                  // ของละลายรอบครึ่งวัน: ต้องพอสำหรับเฉลี่ย days วันเปิดร้าน + ไล่ของที่เหลือย้อนหลัง 7 วัน
                                   // ดึงยอดขายย้อนหลังกี่วัน (ต้อง ≥ days สูงสุด)

const clamp = (n, [lo, hi], dflt) => { const v = Number(n); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt; };
const cleanSide = (o) => {
  const out = {};
  for (const [name, v] of Object.entries(o && typeof o === "object" ? o : {})) {
    if (!v || typeof v !== "object") continue;
    const row = {};
    if (v.hide === true) row.hide = true;
    if (Number(v.g) > 0) row.g = Math.round(Number(v.g));
    if (Object.keys(row).length) out[name] = row;
  }
  return out;
};
// รูปร่างที่ใช้ได้เสมอ (ข้อมูลผิดรูป/ไม่มี → ค่าตั้งต้น · กันหน้าจอพัง)
export function normalizeView(v) {
  const r = (v && v.rule) || {};
  const primeFrom = Math.round(clamp(r.primeFrom, RULE_LIMITS.primeFrom, DEFAULT_RULE.primeFrom));
  let primeTo = Math.round(clamp(r.primeTo, RULE_LIMITS.primeTo, DEFAULT_RULE.primeTo));
  if (primeTo <= primeFrom) primeTo = primeFrom + 1;
  return {
    rule: { days: Math.round(clamp(r.days, RULE_LIMITS.days, DEFAULT_RULE.days)), bufferPct: clamp(r.bufferPct, [0, 100], DEFAULT_RULE.bufferPct),
      thawCover: ["min", "day", "half"].includes(r.thawCover) ? r.thawCover : DEFAULT_RULE.thawCover, thawRoundTo: Math.round(clamp(r.thawRoundTo, RULE_LIMITS.thawRoundTo, DEFAULT_RULE.thawRoundTo)), thawBufferG: Math.round(clamp(r.thawBufferG, RULE_LIMITS.thawBufferG, DEFAULT_RULE.thawBufferG)), splitHour: Math.round(clamp(r.splitHour, RULE_LIMITS.splitHour, DEFAULT_RULE.splitHour)), roundTo: Number(r.roundTo) > 0 ? Number(r.roundTo) : DEFAULT_RULE.roundTo,
      primeFrom, primeTo, cookPct: clamp(r.cookPct, RULE_LIMITS.cookPct, DEFAULT_RULE.cookPct), cookMin: Number(r.cookMin) >= 0 && r.cookMin != null ? Number(r.cookMin) : DEFAULT_RULE.cookMin },
    thaw: cleanSide(v && v.thaw), cook: cleanSide(v && v.cook),
  };
}

export function cachedPrepView() { return normalizeView(load(CACHE_KEY, null)); }
export async function fetchPrepView() {
  try {
    const rows = await api.selectStrict("kitchenSetting", { where: { key: "prep_view" } });
    const v = normalizeView(rows && rows[0] && rows[0].value);
    save(CACHE_KEY, v);
    return { view: v, fresh: true };
  } catch { return { view: cachedPrepView(), fresh: false }; }
}
// คืน { ok, error } — ต้องมีเน็ต (ไม่เข้าคิว: การตั้งค่าต้องรู้ผลทันที)
export async function savePrepView(view) {
  const v = normalizeView(view);
  try { await api.rpcStrict("prepViewSave", { p_value: v }); save(CACHE_KEY, v); return { ok: true, view: v }; }
  catch (e) { return { ok: false, error: e && e.dbCode ? String(e.message || "ระบบไม่รับ") : "ต่อเน็ตไม่ได้ ลองใหม่ตอนมีสัญญาณ" }; }
}

// ---------- คำนวณ (ฟังก์ชันล้วน) ----------
const ceilTo = (n, step) => Math.ceil(n / step - 1e-9) * step;
// ยอดขายสูงสุดต่อรายการ ใน days วันล่าสุด (ก่อน today) · use = { "YYYY-MM-DD": { ชื่อ: กรัม } } → { ชื่อ: กรัม }
export function peakUse(use, today, days, addDays) {
  const from = addDays(today, -days), out = {};
  for (const [d, m] of Object.entries(use || {})) {
    if (d < from || d >= today) continue;
    for (const [name, g] of Object.entries(m)) if (Number(g) > (out[name] || 0)) out[name] = Number(g);
  }
  return out;
}
// ของละลายตามกติกา · sheetList = ตัวเลขสำรองจากชีต [{name,g}] (ใช้เรียงลำดับ + ใช้แทนเมื่อไม่มียอดขายให้คิด)
//   คืน { items:[{name,g,peak}], fromRule } — fromRule=false แปลว่าใช้ตัวเลขสำรองของชีต
export function thawByRule(use, today, rule, sheetList, addDays) {
  const peak = peakUse(use, today, rule.days, addDays);
  if (!Object.keys(peak).length) return { items: (sheetList || []).map((x) => ({ ...x })), fromRule: false };
  const order = [...new Set([...(sheetList || []).map((x) => x.name), ...Object.keys(peak).sort((a, b) => peak[b] - peak[a])])];
  const items = order.filter((n) => peak[n] > 0).map((name) => ({ name, peak: peak[name], g: ceilTo(peak[name] * (1 + rule.bufferPct / 100), rule.roundTo) }));
  return { items, fromRule: true };
}
// ทำสุกล่วงหน้าตามกติกา = "วันปกติ" ของช่วงเร่งด่วน (ค่ากลางของ days วันล่าสุด · วันที่ไม่มีขาย = 0) × cookPct
//   ใช้ค่ากลาง ไม่ใช่ค่าสูงสุด: ของที่ทำสุกต้องขายหมดในวันนั้นแน่ ส่วนที่เกินวันปกติค่อยผัดสด
//   peak = { "YYYY-MM-DD": { ชื่อ: กรัม } } เฉพาะช่วงเร่งด่วน · dates = วันที่มีออเดอร์ช่วงนั้น
//   คืน { items:[{name,g,typ,max}], skipped:[ชื่อ], fromRule }
export function cookByRule(peak, today, rule, sheetList, addDays) {
  const from = addDays(today, -rule.days);
  const days = Object.keys(peak || {}).filter((d) => d >= from && d < today).sort();
  if (!days.length) return { items: (sheetList || []).map((x) => ({ ...x })), skipped: [], fromRule: false };
  const names = [...new Set(days.flatMap((d) => Object.keys(peak[d])))];
  const stat = {};
  for (const n of names) {
    const v = days.map((d) => Number(peak[d][n]) || 0).sort((a, b) => a - b);
    const mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    stat[n] = { typ: mid, max: v[v.length - 1] };
  }
  const order = [...new Set([...(sheetList || []).map((x) => x.name), ...names.sort((a, b) => stat[b].typ - stat[a].typ)])].filter((n) => stat[n]);
  const items = [], skipped = [];
  for (const name of order) {
    const g = ceilTo(stat[name].typ * rule.cookPct / 100, rule.roundTo);
    if (stat[name].typ <= 0 || g < rule.cookMin) skipped.push(name); else items.push({ name, g, typ: stat[name].typ, max: stat[name].max });
  }
  return { items, skipped, fromRule: true };
}
// ทำสุกแบบครึ่งวัน (ตัวเลขจากฐาน kk_cook_plan_r9): เลือกครึ่งวันตามชั่วโมงตอนนี้
//   g = "ขายแน่" ของครึ่งวันนั้น (ทำรอบแรก) · typ = วันปกติ (ทำเพิ่มได้ถึงเท่านี้) · ขายแน่ต่ำกว่า minG = ผัดตามออเดอร์
//   ใช้ไม่ได้ (ไม่มีแผน/ไม่มีรายการ) → คืน null ให้ผู้เรียกใช้กติกาเดิม
export function cookByPlan(plan, hour, rule, minG) {
  if (!plan || !plan.ok || !Array.isArray(plan.items) || !plan.items.length) return null;
  const half = hour >= rule.splitHour ? "pm" : "am";
  const items = [], skipped = [];
  for (const r of plan.items) {
    const sure = Number(r[half + "_sure"]) || 0, typ = Number(r[half]) || 0;
    if (!r.name || typ <= 0) continue;
    if (sure < minG) skipped.push(r.name);
    else items.push({ name: r.name, g: sure, typ, next: half === "am" ? { sure: Number(r.pm_sure) || 0, typ: Number(r.pm) || 0 } : null });
  }
  return { items, skipped, fromRule: true, fromPlan: true, half, group: plan.group || "", daysUsed: Number(plan.days_used) || 0 };
}
// แผนเช้าแบบผสม (config/kitchenOps.js COOK_MIX): เมนูทำเสร็จใช้เนื้อสุกของเมื่อวานก่อน · ที่เหลือจากนั้นค่อยหักออกจากระดับเนื้อสุก
//   left = { ชื่อเนื้อ: กรัมที่เหลือ } หรือ null (ยังไม่มีคนกรอก) → คืน { finished:[{name,g,meat,fromOld}], leftAfter:{ชื่อเนื้อ: กรัม} | null }
export function mixFinished(mix, left) {
  const rest = left ? { ...left } : null;
  const finished = (mix.finished || []).map((f) => {
    const have = rest ? Math.max(0, Number(rest[f.meat]) || 0) : 0;
    const fromOld = Math.min(have, f.g);
    if (rest && fromOld > 0) rest[f.meat] = have - fromOld;
    return { name: f.name, g: f.g, meat: f.meat, fromOld };
  });
  return { finished, leftAfter: rest };
}
// ใส่การตั้งค่าของเจ้าของทับ: ซ่อน → ย้ายไป hidden · กำหนดเอง → ใช้ตัวเลขนั้น (จำตัวเลขระบบไว้ที่ auto)
export function applyView(items, side) {
  const shown = [], hidden = [];
  for (const x of items || []) {
    const s = (side && side[x.name]) || {};
    if (s.hide) { hidden.push(x.name); continue; }
    shown.push(s.g > 0 ? { ...x, auto: x.g, g: s.g, fixed: true } : x);
  }
  return { shown, hidden };
}
