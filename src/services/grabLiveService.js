// ============================================================
// services/grabLiveService.js — ดึงข้อมูล Grab ที่ระบบเก็บเองทุกวัน มาใส่รายงาน Grab ในแอป (ไม่ต้องอัปไฟล์เอง)
//   ที่มา: ฟังก์ชัน rama9_grab_feed ในฐานข้อมูล (เฉพาะเจ้าของที่ล็อกอิน)
//     การเงินรายวัน = งานเช็กเมลทุกคืน · ชั่วโมง/เมนู = ส่วนขยาย Chrome
//   ไฟล์นี้แค่ "ดึง + แปลงรูป" แล้วส่งให้ data/grabStore.js (setLive) — สูตรรายงานอยู่ที่ grabReportService.js เหมือนเดิม
//   ดึงไม่ได้ / ไม่ใช่เจ้าของ = ไม่ทำอะไร รายงานใช้ข้อมูลชุดที่เก็บไว้ในเครื่องต่อไป
// ============================================================
import { rpcStrict } from "../api/apiClient.js";
import { setLive, liveInfo } from "../data/grabStore.js";
import { extendDaily } from "../data/grabDailyLive.js";

const MIN_GAP_MS = 10 * 60 * 1000;   // ดึงซ้ำไม่ถี่กว่านี้
let last = 0, running = null;

// แปลงคำตอบจากฐานข้อมูลเป็นรูปที่ grabStore ใช้
export function shapeFeed(f) {
  const txnDaily = {}, peakHours = {};
  for (const t of f.txn || []) txnDaily[t.d] = { o: Number(t.o) || 0, ns: Number(t.ns) || 0, po: Number(t.po) || 0, a: Number(t.a) || 0, n: t.n == null ? null : Number(t.n), hr: t.hr || {} };
  for (const d in f.hours || {}) { const a = new Array(24).fill(0); for (const hh in f.hours[d]) if (hh >= 0 && hh < 24) a[Number(hh)] = Number(f.hours[d][hh]) || 0; peakHours[d] = a; }
  return { txnDaily, feeMonthly: f.fee || {}, peakHours, menuNames: f.menuNames || [], menu: f.menu || {}, byStore: f.byStore || {}, financeThrough: f.financeThrough || null, ordersThrough: f.ordersThrough || null, at: new Date().toISOString() };
}

// คืน true = มีข้อมูลใหม่เข้ามา (หน้าที่เปิดอยู่ควรวาดใหม่) · force = ไม่สนช่วงพัก
export function syncGrabLive({ force } = {}) {
  if (running) return running;
  if (!force && Date.now() - last < MIN_GAP_MS) return Promise.resolve(false);
  running = rpcStrict("grabFeed").then((f) => {
    last = Date.now();
    if (!f || f.denied || !Array.isArray(f.txn)) return false;
    const before = liveInfo();
    setLive(shapeFeed(f));
    extendDaily();
    const after = liveInfo();
    return before.financeThrough !== after.financeThrough || before.ordersThrough !== after.ordersThrough || before.days !== after.days;
  }).catch(() => false).finally(() => { running = null; });
  return running;
}
export { liveInfo };

extendDaily();   // เปิดแอปตอนไม่มีเน็ต: ใช้สำเนาที่ดึงไว้ครั้งก่อน

