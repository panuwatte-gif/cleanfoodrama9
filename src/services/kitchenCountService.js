// ============================================================
// services/kitchenCountService.js — ผลนับของครัวพระราม9
//   kind "raw"    = นับวัตถุดิบ (หน้า "นับสต๊อก")
//   kind "cooked" = เนื้อสัตว์ทำสุกที่เหลือ (ใช้หักจากตัวเลข "ผัดสุกเช้านี้")
//
// กติกากันข้อมูลหาย/ซ้ำ:
//   • กดบันทึก → เก็บลง "คิวรอส่ง" ในเครื่องก่อนเสมอ แล้วค่อยส่ง
//   • ส่งไม่ถึง (เน็ตหลุด) → ค้างในคิว ส่งซ้ำเองตอนเปิดหน้านี้ครั้งถัดไป
//   • แต่ละบรรทัดมี id ตายตัว (รหัสชุด|รายการ) → ส่งซ้ำกี่รอบก็ไม่เกิดแถวซ้ำ
//   • รายการที่ผูกกับสมุดสต๊อกกลาง ฐานข้อมูลส่งต่อให้เองในคำสั่งเดียวกัน
// ห้ามใส่ตารางนี้ใน data/backend.js (ตัว sync ที่นั่นลบแถวที่เครื่องไม่มี)
// ============================================================

import * as api from "../api/apiClient.js";
import { load, save } from "../utils/storage.js";
import { COUNT_GROUPS, COOKED_LEFT_CUTOFF_HOUR } from "../config/kitchenCount.js";
import { bangkokToday, addDays } from "./prepPlanService.js";

const OUTBOX = "kcount:outbox";     // [{ id, kind, for_date, ... }] บรรทัดที่ยังส่งไม่ถึง
const LAST_RAW = "kcount:lastRaw";  // { date, by, lines:[{name,qty,unit}] } ชุดล่าสุดที่บันทึกจากเครื่องนี้
const COOKED = "kcount:cooked";     // { "YYYY-MM-DD": { name: grams } } สำเนาในเครื่อง (ใช้ตอนออฟไลน์)
const TABLE = "kitchenCount";

export const allCountItems = () => COUNT_GROUPS.flatMap((g) => g.items);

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
const round3 = (n) => Math.round(n * 1000) / 1000;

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

// ---- นับวัตถุดิบ ----
// vals = { itemId: "ข้อความที่พิมพ์" } · บันทึกเฉพาะช่องที่กรอกเป็นตัวเลขได้
export async function saveRawCount(vals, by) {
  const date = bangkokToday(), batch = newBatch();
  const rows = [];
  for (const it of allCountItems()) {
    const q = parseQty(vals[it.id]);
    if (q == null) continue;
    rows.push({
      id: batch + "|" + it.id, kind: "raw", for_date: date,
      item_id: it.id, item_name: it.name, qty: q, unit: it.unit,
      ledger_id: it.ledger || null,
      ledger_qty: it.ledger ? round3(q / (Number(it.per) > 0 ? Number(it.per) : 1)) : null,
      counted_by: by || null,
    });
  }
  if (!rows.length) return { saved: 0, sent: false };
  enqueue(rows);
  save(LAST_RAW, { date, by: by || null, at: new Date().toISOString(), lines: rows.map((r) => ({ name: r.item_name, qty: r.qty, unit: r.unit })) });
  const f = await flushOutbox();
  return { saved: rows.length, sent: f.left === 0 };
}
export const lastRawCount = () => load(LAST_RAW, null);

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
