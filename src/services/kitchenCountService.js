// ============================================================
// services/kitchenCountService.js — เนื้อสัตว์ทำสุกที่เหลือ (ใช้หักจากตัวเลข "ทำให้สุกล่วงหน้า")
//   (การนับสต๊อกวัตถุดิบย้ายไปอยู่ services/kitchenService.js แล้ว)
//
// กติกากันข้อมูลหาย/ซ้ำ:
//   • กดบันทึก → เก็บลง "คิวรอส่ง" ในเครื่องก่อนเสมอ แล้วค่อยส่ง
//   • ส่งไม่ถึง (เน็ตหลุด) → ค้างในคิว ส่งซ้ำเองตอนเปิดหน้านี้ครั้งถัดไป
//   • แต่ละบรรทัดมี id ตายตัว (รหัสชุด|รายการ) → ส่งซ้ำกี่รอบก็ไม่เกิดแถวซ้ำ
// ห้ามใส่ตารางนี้ใน data/backend.js (ตัว sync ที่นั่นลบแถวที่เครื่องไม่มี)
// ============================================================

import * as api from "../api/apiClient.js";
import { load, save } from "../utils/storage.js";
import { COOKED_LEFT_CUTOFF_HOUR } from "../config/kitchenOps.js";
import { bangkokToday, addDays } from "./prepPlanService.js";

const OUTBOX = "kcount:outbox";     // [{ id, kind, for_date, ... }] บรรทัดที่ยังส่งไม่ถึง
const COOKED = "kcount:cooked";     // { "YYYY-MM-DD": { name: grams } } สำเนาในเครื่อง (ใช้ตอนออฟไลน์)
const TABLE = "kitchenCount";

// "12", "12.5", "1,200" → number · ว่าง/ไม่ใช่ตัวเลข/ติดลบ → null
export function parseQty(v) {
  const s = String(v == null ? "" : v).replace(/,/g, "").trim();
  if (!s || !/^\d*\.?\d+$|^\d+\.?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function bangkokHour(now = new Date()) {
  try { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hour12: false }).format(now)) % 24; }
  catch { return (now.getUTCHours() + 7) % 24; }
}
// ของสุกที่เหลือที่กรอกตอนนี้ ใช้กับเช้าวันไหน
export function cookedForDate(now = new Date()) {
  const today = bangkokToday(now);
  return bangkokHour(now) < COOKED_LEFT_CUTOFF_HOUR ? today : addDays(today, 1);
}

const newBatch = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---- คิวรอส่ง ----
export const pendingCount = () => load(OUTBOX, []).length;
let _flushing = null;
export function flushOutbox() {
  if (_flushing) return _flushing;
  _flushing = (async () => {
    const rows = load(OUTBOX, []);
    if (!rows.length) return { sent: 0, left: 0 };
    try {
      await api.upsertManyStrict(TABLE, rows);
      // ลบเฉพาะบรรทัดที่ส่งไปแล้ว (ระหว่างส่งอาจมีชุดใหม่เข้าคิว)
      const sentIds = new Set(rows.map((r) => r.id));
      const left = load(OUTBOX, []).filter((r) => !sentIds.has(r.id));
      save(OUTBOX, left);
      return { sent: rows.length, left: left.length };
    } catch (e) {
      console.warn("[kcount] ส่งผลนับไม่ถึง เก็บไว้ในคิว:", e && e.message);
      return { sent: 0, left: rows.length };
    }
  })().finally(() => { _flushing = null; });
  return _flushing;
}
function enqueue(rows) { save(OUTBOX, [...load(OUTBOX, []), ...rows]); }

// ---- ของสุกที่เหลือ ----
// grams = { ชื่อรายการ: กรัม } (ครบทุกรายการในแผน · ช่องว่าง = 0)
export async function saveCookedLeft(grams, by, forDate = cookedForDate()) {
  const batch = newBatch();
  const rows = Object.entries(grams).map(([name, g]) => ({
    id: batch + "|" + name, kind: "cooked", for_date: forDate,
    item_id: name, item_name: name, qty: Number(g) || 0, unit: "กรัม",
    ledger_id: null, ledger_qty: null, counted_by: by || null,
  }));
  if (!rows.length) return { saved: 0, sent: false, forDate };
  const local = load(COOKED, {});
  const keep = {};                       // เก็บสำเนาแค่ไม่กี่วันล่าสุด กันบวมเครื่อง
  for (const d of Object.keys(local).sort().slice(-5)) keep[d] = local[d];
  keep[forDate] = Object.fromEntries(rows.map((r) => [r.item_name, r.qty]));
  save(COOKED, keep);
  enqueue(rows);
  const f = await flushOutbox();
  return { saved: rows.length, sent: f.left === 0, forDate };
}

// แถวจากฐานข้อมูล → { name: grams } โดยเอาค่าที่กรอกล่าสุดของแต่ละรายการ
export function latestCooked(rows) {
  const out = {}, at = {};
  for (const r of rows || []) {
    if (!r || r.kind !== "cooked" || typeof r.item_name !== "string") continue;
    const q = Number(r.qty), t = String(r.created_at || "");
    if (!Number.isFinite(q) || q < 0) continue;
    if (!(r.item_name in out) || t >= at[r.item_name]) { out[r.item_name] = q; at[r.item_name] = t; }
  }
  return out;
}

export const cachedCookedLeft = (date) => (load(COOKED, {})[date]) || null;

// ของสุกที่เหลือสำหรับเช้าวัน date · ไม่มีใครกรอก = null (หน้าจอใช้ตัวเลขเต็มตามแผน)
export async function fetchCookedLeft(date) {
  try {
    const rows = await api.selectStrict(TABLE, { where: { kind: "cooked", for_date: date } });
    const got = latestCooked(rows);
    const local = cachedCookedLeft(date);
    // ถ้ายังมีชุดค้างส่งจากเครื่องนี้ ของในเครื่องใหม่กว่า
    if (local && pendingCount()) return local;
    if (Object.keys(got).length) {
      const all = load(COOKED, {}); all[date] = got; save(COOKED, all);
      return got;
    }
    return local;
  } catch { return cachedCookedLeft(date); }
}

// หักของสุกที่เหลือออกจากแผน: คืน [{ name, plan, left, g }] · left = null เมื่อไม่มีข้อมูล (g = plan)
export function applyCookedLeft(cook, left) {
  return (cook || []).map((x) => {
    const has = left && Object.prototype.hasOwnProperty.call(left, x.name);
    const l = has ? Math.max(0, Number(left[x.name]) || 0) : null;
    return { name: x.name, plan: x.g, left: l, g: l == null ? x.g : Math.max(0, x.g - l) };
  });
}

// ---- ของละลายที่เหลือ (รอบครึ่งวัน) ----
//   slot = "mid" (นับตอนรอบกลางวัน ก่อนเติม) | "close" (นับตอนปิดร้าน ก่อนเติม) · date = วันทำการที่นับ
//   ไม่บังคับ: ไม่นับ = ระบบคิดของที่เหลือจากยอดขายเอง · นับ = ใช้ยอดที่นับแทนทันที
const THAW_KIND = { mid: "thaw_mid", close: "thaw_close" };
const THAW = "kcount:thaw";         // { "YYYY-MM-DD": { mid?: {name: g}, close?: {name: g} } } สำเนาในเครื่อง
export function cachedThawCounts() { return load(THAW, {}); }
export async function saveThawLeft(grams, by, date, slot) {
  const kind = THAW_KIND[slot];
  if (!kind || !date) return { saved: 0, sent: false };
  const batch = newBatch();
  const rows = Object.entries(grams).map(([name, g]) => ({
    id: batch + "|" + name, kind, for_date: date,
    item_id: name, item_name: name, qty: Number(g) || 0, unit: "กรัม",
    ledger_id: null, ledger_qty: null, counted_by: by || null,
  }));
  if (!rows.length) return { saved: 0, sent: false };
  const local = load(THAW, {}), keep = {};
  for (const d of Object.keys(local).sort().slice(-9)) keep[d] = local[d];
  keep[date] = { ...(keep[date] || {}), [slot]: Object.fromEntries(rows.map((r) => [r.item_name, r.qty])) };
  save(THAW, keep);
  enqueue(rows);
  const f = await flushOutbox();
  return { saved: rows.length, sent: f.left === 0 };
}
// แถวจากฐานข้อมูล → { date: { mid?, close? } } โดยเอาชุดที่กรอกล่าสุดของแต่ละรายการ
export function thawCountsFromRows(rows) {
  const out = {}, at = {};
  for (const r of rows || []) {
    const slot = r && (r.kind === THAW_KIND.mid ? "mid" : r.kind === THAW_KIND.close ? "close" : null);
    if (!slot || typeof r.item_name !== "string" || !r.for_date) continue;
    const q = Number(r.qty), t = String(r.created_at || ""), k = r.for_date + "|" + slot + "|" + r.item_name;
    if (!Number.isFinite(q) || q < 0 || (k in at && t < at[k])) continue;
    at[k] = t; ((out[r.for_date] || (out[r.for_date] = {}))[slot] || (out[r.for_date][slot] = {}))[r.item_name] = q;
  }
  return out;
}
// ยอดนับของละลายตั้งแต่วัน from · ดึงไม่ได้ = ใช้สำเนาในเครื่อง
export async function fetchThawCounts(from) {
  const local = cachedThawCounts();
  try {
    const rows = [...await api.selectStrict(TABLE, { where: { kind: THAW_KIND.mid } }), ...await api.selectStrict(TABLE, { where: { kind: THAW_KIND.close } })];
    const got = thawCountsFromRows(rows.filter((r) => String(r.for_date) >= from));
    if (pendingCount()) for (const [d, v] of Object.entries(local)) got[d] = { ...(got[d] || {}), ...v };   // ชุดค้างส่งในเครื่องใหม่กว่า
    save(THAW, Object.fromEntries(Object.keys(got).sort().slice(-9).map((d) => [d, got[d]])));
    return got;
  } catch { return local; }
}
