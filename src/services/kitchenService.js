// ============================================================
// services/kitchenService.js — ข้อมูลของ "งานครัวพระราม9" ทั้งหมด (ที่เดียว)
//   รายการสต๊อก · สมุดบันทึก (นับ / ซื้อ-ของเข้า / ค่าน้ำค่าไฟ) · ยอดคงเหลือ · รับของ · บิลที่เจ้าของซื้อให้
//
// หลักการ (กันข้อมูลหาย / กันแก้แล้วพัง):
//   1) ยอดคงเหลือ "ไม่ได้คิดในแอป" — ฐานข้อมูลคิดจากสมุดบันทึกทุกครั้งที่เปิด แอปแค่แสดง
//   2) เขียน = เก็บลง "คิวรอส่ง" ในเครื่องก่อนเสมอ แล้วค่อยส่ง · ส่งไม่ถึงก็ค้างไว้ส่งซ้ำเอง
//   3) ทุกแถวมี id ตายตัว → ส่งซ้ำกี่รอบก็ไม่เกิดแถวซ้ำ · แก้ = ส่ง id เดิมด้วยค่าใหม่ (ฐานข้อมูลเก็บค่าเก่าไว้ให้เอง)
//   4) ลบ = ติดธง void (ไม่ลบจริง ย้อนดูได้)
//   5) อ่านไม่ได้ (ออฟไลน์) → ใช้ชุดล่าสุดที่เก็บไว้ในเครื่อง แล้วบอกหน้าจอว่าเป็นของเก่า
// ห้ามใส่ตาราง kitchenItem / kitchenLog ใน data/backend.js (ตัว sync ที่นั่นลบแถวที่เครื่องไม่มี)
// ============================================================

import * as api from "../api/apiClient.js";
import { load, save, remove } from "../utils/storage.js";
import { bangkokToday, addDays } from "./prepPlanService.js";

export { bangkokToday, addDays };

const OUTBOX = "kops:outbox";       // [{ t: "item"|"log", row }] ยังส่งไม่ถึง
const REJECTED = "kops:rejected";   // [{ t, row, why, at }] ฐานข้อมูลปฏิเสธ (เก็บไว้ให้เจ้าของดู ไม่ทิ้ง)
const CACHE = "kops:cache:";        // + ชื่อชุด → { at, data }
const TABLE = { item: "kitchenItem", log: "kitchenLog" };

// คอลัมน์ครบชุดเสมอ (ส่งหลายแถวพร้อมกัน ทุกแถวต้องมีคอลัมน์เท่ากัน)
const LOG_COLS = ["id", "kind", "log_date", "item_id", "title", "qty", "unit", "source", "amount", "meta", "note", "by_name", "void"];
const ITEM_COLS = ["id", "name", "unit", "grp", "sort_order", "active", "r9_ids", "ledger_id", "prep_name", "src_per", "note", "updated_by", "alert_off", "min_qty"];
const shape = (cols, row, defaults) => Object.fromEntries(cols.map((c) => [c, row[c] === undefined ? (defaults[c] === undefined ? null : defaults[c]) : row[c]]));
const logRow = (r) => shape(LOG_COLS, r, { void: false });
const itemRow = (r) => shape(ITEM_COLS, r, { active: true, r9_ids: [], src_per: 1, sort_order: 1000, alert_off: false });

export const newId = (prefix) => prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// "12", "12.5", "1,200" → number · ว่าง/ไม่ใช่ตัวเลข/ติดลบ → null
export function parseNum(v) {
  const s = String(v == null ? "" : v).replace(/,/g, "").trim();
  if (!s || !/^\d*\.?\d+$|^\d+\.?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function bangkokHour(now = new Date()) {
  try { return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hour12: false }).format(now)) % 24; }
  catch { return (now.getUTCHours() + 7) % 24; }
}

// ---------- แคชอ่าน ----------
const cacheGet = (name) => load(CACHE + name, null);
const CACHE_INDEX = "kops:cacheIndex", CACHE_MAX = 40;   // เก็บแค่ชุดที่ใช้ล่าสุด กันเครื่องบวม
function cachePut(name, data) {
  save(CACHE + name, { at: new Date().toISOString(), data });
  const idx = [name, ...load(CACHE_INDEX, []).filter((n) => n !== name)];
  for (const old of idx.slice(CACHE_MAX)) remove(CACHE + old);
  save(CACHE_INDEX, idx.slice(0, CACHE_MAX));
}
// คืน { data, fresh, at } · ดึงไม่ได้ = ใช้ของที่เก็บไว้ (data อาจเป็น null ถ้าไม่เคยดึงได้เลย)
async function cached(name, loader) {
  try {
    const data = await loader();
    cachePut(name, data);
    return { data, fresh: true, at: new Date().toISOString() };
  } catch (e) {
    const c = cacheGet(name);
    console.warn("[kops] อ่าน " + name + " ไม่ได้ ใช้ของในเครื่อง:", e && e.message);
    return { data: c ? c.data : null, fresh: false, at: c ? c.at : null, error: e };
  }
}

// ---------- คิวรอส่ง ----------
const outbox = () => load(OUTBOX, []);
export const pendingCount = () => outbox().length;
export const rejectedRows = () => load(REJECTED, []);
export function clearRejected() { save(REJECTED, []); }

function enqueue(t, rows) {
  // แถวใหม่ที่ id เดียวกันกับที่ค้างอยู่ = ใช้ค่าล่าสุด (กันส่งค่าเก่าทับค่าใหม่)
  const ids = new Set(rows.map((r) => r.id));
  const rest = outbox().filter((x) => !(x.t === t && ids.has(x.row.id)));
  save(OUTBOX, [...rest, ...rows.map((row) => ({ t, row }))]);
}
function dropSent(t, sentRows) {
  // ลบเฉพาะแถวที่ "เนื้อหาเดียวกับที่ส่งไป" (ระหว่างส่งอาจมีคนแก้ค่าใหม่เข้าคิว)
  const sent = new Map(sentRows.map((r) => [r.id, JSON.stringify(r)]));
  save(OUTBOX, outbox().filter((x) => !(x.t === t && sent.get(x.row.id) === JSON.stringify(x.row))));
}
function reject(t, row, e) {
  save(REJECTED, [...rejectedRows(), { t, row, why: String((e && e.message) || e), at: new Date().toISOString() }].slice(-50));
  dropSent(t, [row]);
}
async function sendBatch(t, rows) {
  if (!rows.length) return true;
  try { await api.upsertManyStrict(TABLE[t], rows); dropSent(t, rows); return true; }
  catch (e) {
    if (!e || !e.dbCode) return false;            // ส่งไม่ถึง → ค้างไว้ทั้งชุด
    // ฐานข้อมูลปฏิเสธ → แยกส่งทีละแถว แถวที่ผิดกติกาย้ายออกจากคิว (ไม่ให้ทั้งคิวตัน)
    for (const row of rows) {
      try { await api.upsertManyStrict(TABLE[t], [row]); dropSent(t, [row]); }
      catch (e2) { if (e2 && e2.dbCode) reject(t, row, e2); else return false; }
    }
    return true;
  }
}
let _flushing = null;
export function flushOutbox() {
  if (_flushing) return _flushing;
  _flushing = (async () => {
    const q = outbox();
    if (!q.length) return { left: 0, rejected: 0 };
    const before = rejectedRows().length;
    // รายการ (item) ต้องไปก่อนสมุด (log) เพราะสมุดอ้างถึงรายการ
    const okItems = await sendBatch("item", q.filter((x) => x.t === "item").map((x) => x.row));
    if (okItems) await sendBatch("log", q.filter((x) => x.t === "log").map((x) => x.row));
    return { left: pendingCount(), rejected: rejectedRows().length - before };
  })().finally(() => { _flushing = null; });
  return _flushing;
}
// แถวที่ยังค้างส่ง ซ้อนทับบนของที่อ่านได้ → เพิ่งกดบันทึกตอนออฟไลน์ก็เห็นทันที
function overlay(t, rows, keep) {
  const map = new Map((rows || []).map((r) => [r.id, r]));
  for (const x of outbox()) if (x.t === t && (!keep || keep(x.row))) map.set(x.row.id, { ...(map.get(x.row.id) || {}), ...x.row });
  return [...map.values()];
}

// ---------- รายการสต๊อก ----------
const sortItems = (a) => a.slice().sort((x, y) => (x.sort_order - y.sort_order) || String(x.name).localeCompare(String(y.name), "th"));
export function cachedItems() { const c = cacheGet("items"); return sortItems(overlay("item", c ? c.data : [])); }
export async function fetchItems() {
  const r = await cached("items", () => api.selectStrict(TABLE.item, { order: { col: "sort_order" } }));
  return { ...r, data: sortItems(overlay("item", r.data || [])) };
}
// หมวด เรียงตามลำดับรายการแรกของหมวด → [{ name, items }] (activeOnly = ไม่เอารายการที่ซ่อน)
export function groupItems(items, { activeOnly = true } = {}) {
  const out = [];
  for (const it of sortItems(items || [])) {
    if (activeOnly && it.active === false) continue;
    let g = out.find((x) => x.name === it.grp);
    if (!g) { g = { name: it.grp, items: [] }; out.push(g); }
    g.items.push(it);
  }
  return out;
}
// เพิ่ม/แก้รายการ · คืน { ok, sent, error }
export async function saveItem(item, by) {
  const name = String(item.name || "").trim(), unit = String(item.unit || "").trim(), grp = String(item.grp || "").trim();
  if (!name || !unit || !grp) return { ok: false, error: "กรอกชื่อ หน่วย และหมวดให้ครบ" };
  const per = item.src_per == null || item.src_per === "" ? 1 : Number(item.src_per);
  if (!(per > 0)) return { ok: false, error: "ช่อง 1 หน่วย = กี่หน่วยของระบบ ต้องมากกว่า 0" };
  const minQty = item.min_qty == null || item.min_qty === "" ? null : Number(item.min_qty);
  if (minQty !== null && !(minQty >= 0)) return { ok: false, error: "ช่อง เตือนเมื่อเหลือไม่เกิน ต้องเป็นตัวเลข 0 ขึ้นไป (หรือเว้นว่าง)" };
  const row = itemRow({ ...item, id: item.id || newId("ki"), name, unit, grp, src_per: per, updated_by: by || null, alert_off: item.alert_off === true, min_qty: minQty,
    r9_ids: Array.isArray(item.r9_ids) ? item.r9_ids : [], prep_name: item.prep_name || null, ledger_id: item.ledger_id || null });
  enqueue("item", [row]);
  const f = await flushOutbox();
  // ใส่ลงชุดที่เก็บไว้ในเครื่องด้วย → หน้าจอเห็นทันที ไม่ต้องรอดึงใหม่
  const c = cacheGet("items");
  cachePut("items", [...((c && c.data) || []).filter((x) => x.id !== row.id), row]);
  return { ok: true, sent: f.left === 0, id: row.id };
}

// ---------- สมุดบันทึก ----------
// rows: [{ id, kind, log_date, ... }] · คืน { saved, sent, rejected }
export async function saveLogs(rows) {
  const clean = (rows || []).filter((r) => r && r.id && r.kind && /^\d{4}-\d{2}-\d{2}$/.test(String(r.log_date || ""))).map(logRow);
  if (!clean.length) return { saved: 0, sent: false, rejected: 0 };
  enqueue("log", clean);
  const f = await flushOutbox();
  return { saved: clean.length, sent: f.left === 0, rejected: f.rejected };
}
export const countId = (date, itemId) => "count|" + date + "|" + itemId;
// อ่านสมุดตามชนิด + ช่วงวัน (รวมที่ยังค้างส่ง · ไม่เอาแถวที่ลบแล้ว)
export async function fetchLogs(kind, from, to) {
  const name = "log:" + kind + ":" + from + ":" + to;
  const r = await cached(name, () => api.selectStrict(TABLE.log, { where: { kind }, gte: { log_date: from }, lte: { log_date: to }, order: { col: "log_date", asc: false }, limit: 5000 }));
  const rows = overlay("log", r.data || [], (x) => x.kind === kind && x.log_date >= from && x.log_date <= to)
    .filter((x) => !x.void)
    .sort((a, b) => (a.log_date < b.log_date ? 1 : a.log_date > b.log_date ? -1 : String(b.created_at || "~").localeCompare(String(a.created_at || "~"))));
  return { ...r, data: rows };
}
export const voidLog = (row) => saveLogs([{ ...row, void: true }]);

// ---------- อ่านจากฟังก์ชันคำนวณในฐานข้อมูล ----------
export const fetchStock = (date) => cached("stock:" + date, () => api.rpcStrict("kitchenStock", { p_date: date }));
export const fetchAlerts = (date) => cached("alerts:" + date, () => api.rpcStrict("kitchenAlerts", { p_date: date }));
export const fetchPeriods = (date) => cached("periods:" + date, () => api.rpcStrict("kitchenPeriods", { p_date: date }));
export const fetchDelivery = (from, to) => cached("delivery:" + from + ":" + to, () => api.rpcStrict("kitchenDelivery", { p_from: from, p_to: to }));
export const fetchReceiveFixes = (from, to) => cached("recvfix:" + from + ":" + to, () => api.rpcStrict("receiveFixes", { p_from: from, p_to: to }));
// แก้จำนวนที่รับจริง (ต้องมีเน็ต · ไม่เข้าคิวรอส่ง เพราะแก้ข้อมูลของครัวทองหล่อโดยตรง) · คืน { ok, error }
export async function fixReceive(roundId, r9Id, qty, by) {
  try { await api.rpcStrict("receiveFix", { p_round: roundId, p_r9_id: r9Id, p_qty: qty, p_by: by }); return { ok: true }; }
  catch (e) { return { ok: false, error: e && e.dbCode ? String(e.message || "ระบบไม่รับ") : "ต่อเน็ตไม่ได้ ลองใหม่ตอนมีสัญญาณ" }; }
}
export const fetchSources = () => cached("sources", () => api.rpcStrict("kitchenSources", {}));
export const fetchOwnerPurchases = (from, to) => cached("ownerbuy:" + from + ":" + to, () => api.rpcStrict("ownerPurchases", { p_from: from, p_to: to }));
export const fetchInflow = (from, to) => cached("inflow:" + from + ":" + to, () => api.rpcStrict("kitchenInflow", { p_from: from, p_to: to }));
export const fetchRestock = (branch) => cached("restock:" + branch, () => api.rpcStrict("restock", { p_branch: branch }));
// วันแรกของเดือน เมื่อย้อนไป n เดือน (0 = เดือนนี้)
export function monthStart(today, back = 0) {
  const [y, m] = today.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 - back, 1));
  return d.toISOString().slice(0, 10);
}
export const fetchPrepPeak = (from, to, h1, h2) => cached("preppeak:" + from + ":" + to + ":" + h1 + ":" + h2, () => api.rpcStrict("prepPeak", { p_from: from, p_to: to, p_h1: h1, p_h2: h2 }));
// ยอดขายรายเมนู → { from, to, h1, h2, excluded, days:[{d,s,n,np}], rows:[{d,s,m,q,p}] } (q = ทั้งวัน · p = ช่วงเร่งด่วน)
export const fetchMenuSales = (from, to, h1, h2) => cached("menusales:" + from + ":" + to + ":" + h1 + ":" + h2, () => api.rpcStrict("menuSales", { p_from: from, p_to: to, p_h1: h1, p_h2: h2 }));
// ทำสุกแบบครึ่งวันของวันที่เลือก → { ok, group, days_used, from, through, items:[{name, am, am_sure, pm, pm_sure}] }
export const fetchCookPlan = (date) => cached("cookplan:" + date, () => api.rpcStrict("cookPlan", { p_date: date }));
// ความเร็วครัวของวันที่เลือก → { ok, n, avg, slow, set_avg, max:{min,id,items,ahead}, fastest:{...}, prev }
export const fetchKitchenSpeed = (location, date) => cached("kspeed:" + location + ":" + date, () => api.rpcStrict("kitchenSpeed", { p_location: location, p_date: date }));
export const fetchPrepUse = (from, to) => cached("prepuse:" + from + ":" + to, () => api.rpcStrict("prepUse", { p_from: from, p_to: to }));
