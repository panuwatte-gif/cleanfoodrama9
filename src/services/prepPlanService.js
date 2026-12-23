// ============================================================
// services/prepPlanService.js — "เตรียมของวันนี้" (อ่านอย่างเดียว)
//
// ตัวเลขคำนวณที่ Google Apps Script ของชีตพระราม9 ทุกคืนหลังปิดร้าน
// (สูตรและค่าที่ปรับได้อยู่ที่แท็บ เตรียมของ_ตั้งค่า ในชีต — ที่เดียว)
// แล้วเขียนลงตาราง prepPlan: 1 แถว = 1 วัน · id = YYYY-MM-DD
//   data = { date, cook:[{name,g}], thaw:[{name,g}], rice:[{name,raw,cooked,parts:[{name,g}]}], bills, stores:[..],
//            salesThrough, computedAt, thawTimes, cookPct, noCook:[..] }
//
// แอปไม่คิดเลขเอง และไม่เขียนกลับ → ห้ามใส่ collection นี้ใน data/backend.js
// (ตัว sync ที่นั่นจะดันข้อมูลในเครื่องขึ้นไปทับของที่สคริปต์เขียน)
//
// ออฟไลน์/ดึงไม่ได้ → ใช้ชุดล่าสุดที่เก็บไว้ในเครื่อง + บอกหน้าจอว่าเป็นของเก่า
// ============================================================

import * as api from "../api/apiClient.js";
import { load, save } from "../utils/storage.js";

const CACHE_KEY = "prepPlan";
const TZ = "Asia/Bangkok";

// วันที่ตามเวลาไทยเสมอ (ไม่ขึ้นกับเวลาเครื่องที่ตั้งผิดโซน)
export function bangkokToday(now = new Date()) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now); }
  catch { const d = new Date(now.getTime() + 7 * 3600 * 1000); return d.toISOString().slice(0, 10); }
}
export function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// ข้าวที่ต้องหุง: [{ name, raw, cooked, parts:[{name,g}] }] · raw/cooked = กรัมข้าวสาร/ข้าวสุก · ชุดเก่าที่ยังไม่มีข้าว = []
function riceList(a, list) {
  return (Array.isArray(a) ? a : [])
    .filter((x) => x && typeof x.name === "string" && Number(x.raw) > 0)
    .map((x) => ({ name: x.name, raw: Number(x.raw), cooked: Number(x.cooked) || 0, parts: list(x.parts) }))
    .filter((x) => x.parts.length > 0);
}

// แถวจากฐานข้อมูล → { "YYYY-MM-DD": data } (ทิ้งแถวที่รูปร่างผิด กันหน้าจอพัง)
export function toPlanMap(rows) {
  const out = {};
  for (const r of rows || []) {
    const d = r && r.data;
    if (!d || typeof d !== "object" || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.id || ""))) continue;
    const list = (a) => (Array.isArray(a) ? a : [])
      .filter((x) => x && typeof x.name === "string" && Number(x.g) > 0)
      .map((x) => ({ name: x.name, g: Number(x.g) }));
    out[r.id] = { ...d, date: r.id, cook: list(d.cook), thaw: list(d.thaw), rice: riceList(d.rice, list) };
  }
  return out;
}

// เลือกสิ่งที่หน้าจอต้องโชว์สำหรับ "วันนี้"
//   cookDay = แถวของวันนี้ (ผัดสุกเช้านี้)
//   thawDay = แถวของพรุ่งนี้ (ตอนปิดร้านเติมของละลายให้ครบของพรุ่งนี้) · ไม่มี = ใช้ของวันนี้
//   stale   = ตัวเลขไม่ได้มาจากยอดขายถึงเมื่อวาน (สคริปต์ไม่ได้รันเมื่อคืน)
export function pickForToday(map, today) {
  const cookDay = map[today] || null;
  const tomorrow = addDays(today, 1);
  const thawDay = map[tomorrow] || cookDay;
  const src = cookDay || thawDay;
  const stale = Boolean(src) && String(src.salesThrough || "") < addDays(today, -1);
  return { today, tomorrow, cookDay, thawDay, thawIsTomorrow: Boolean(map[tomorrow]), stale, src };
}

export function cachedPlan() { return load(CACHE_KEY, { map: {}, at: null }); }

// ดึงชุดล่าสุด · คืน { map, fresh } (fresh=false = ใช้ของที่เก็บไว้ในเครื่อง)
export async function fetchPlan() {
  let rows = [];
  try { rows = await api.select("prepPlan"); } catch { rows = []; }
  const map = toPlanMap(rows);
  if (Object.keys(map).length && api.isOnline()) {
    save(CACHE_KEY, { map, at: new Date().toISOString() });
    return { map, fresh: true };
  }
  return { map: cachedPlan().map || {}, fresh: false };
}
