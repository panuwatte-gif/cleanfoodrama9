// ============================================================
// data/grabStore.js — ชั้นข้อมูล Grab 3 ชั้น (ชั้นหลังทับชั้นหน้าเมื่อวันเดียวกัน):
//   1. seed จริง (grabSeed.js)  2. ข้อมูลอัตโนมัติจากฐานข้อมูล (services/grabLiveService.js ดึงมาใส่ผ่าน setLive)
//   3. ไฟล์ที่ผู้ใช้อัปเอง — แม่นที่สุด จึงชนะเสมอ
// อัปโหลดใหม่ = upsert รายวัน (วันซ้ำ → แทนที่ด้วยข้อมูลล่าสุด ไม่นับซ้ำ)
// ชั้น 2 และ 3 เก็บสำเนาใน localStorage (เปิดแอปตอนไม่มีเน็ตยังเห็น) — ชั้น 3 ล้างได้จากหน้าอัปโหลด
// ============================================================
import { load, save } from "../utils/storage.js";
import { TXN_DAILY, FEE_MONTHLY, MENU_ITEMS, MENU_DAILY, TRANSFERS, ADS_DAILY, ADS_CAMPAIGNS, PEAK_HOURS } from "./grabSeed.js";
const KEY = "kk_grab_uploads_v1";

const emptyUploads = () => ({ txnDaily: {}, feeMonthly: {}, menuItems: [], menuDaily: {}, transfers: {}, adsDaily: {}, peakHours: {} });
let up = load(KEY, null) || emptyUploads();
if (!up.peakHours) up.peakHours = {}; // รองรับข้อมูลเก่าก่อนมี peak
function persist() { save(KEY, up); }

// ---------- ชั้นอัตโนมัติ (จากฐานข้อมูล) ----------
// live = { txnDaily, feeMonthly, peakHours, menuNames:[ชื่อ], menu:{iso:[[ลำดับในmenuNames,จำนวน,ยอด]]}, financeThrough, ordersThrough, at }
const LIVE_KEY = "kk_grab_live_v1";
const emptyLive = () => ({ txnDaily: {}, feeMonthly: {}, peakHours: {}, menuNames: [], menu: {}, byStore: {}, financeThrough: null, ordersThrough: null, at: null });
let live = { ...emptyLive(), ...(load(LIVE_KEY, null) || {}) };
let liveMenu = null;   // เมนูชั้นอัตโนมัติที่แปลงเป็นเลขลำดับรวมแล้ว (คิดครั้งเดียว ล้างเมื่อข้อมูลเปลี่ยน)
export function setLive(next) { live = { ...emptyLive(), ...next }; liveMenu = null; save(LIVE_KEY, live); }
export function liveInfo() { return { financeThrough: live.financeThrough, ordersThrough: live.ordersThrough, at: live.at, days: Object.keys(live.txnDaily).length }; }
// ชื่อเมนู: seed → ที่อัปเอง → ชื่อใหม่จากชั้นอัตโนมัติ (ต่อท้ายเสมอ เลขลำดับของ 2 ชั้นแรกจึงไม่เลื่อน)
const baseNames = () => MENU_ITEMS.concat(up.menuItems);
function liveMenuView() {
  if (liveMenu) return liveMenu;
  const names = baseNames(), idx = {}, extra = [], daily = {};
  names.forEach((n, i) => (idx[n] = i));
  const at = (name) => { if (!(name in idx)) { idx[name] = names.length + extra.length; extra.push(name); } return idx[name]; };
  for (const d in live.menu) daily[d] = live.menu[d].map(([i, u, g]) => [at(live.menuNames[i]), u, g]);
  return (liveMenu = { extra, daily });
}

/* ---------- getters (seed + อัปโหลดรวมกันแล้ว) ---------- */
// ยอดรายวันแยกร้าน (เฉพาะข้อมูลอัตโนมัติ): { "ชื่อร้าน": { "2026-12-01": { o, ns, n, a } } }
export function storeDaily() { return live.byStore || {}; }
export function txnDaily() { return { ...TXN_DAILY, ...live.txnDaily, ...up.txnDaily }; }
export function feeMonthly() {
  const out = {};
  for (const src of [FEE_MONTHLY, live.feeMonthly, up.feeMonthly]) for (const ym in src) out[ym] = { ...(out[ym] || {}), ...src[ym] };
  return out;
}
export function menuItems() { return baseNames().concat(liveMenuView().extra); }
export function menuDaily() { return { ...MENU_DAILY, ...liveMenuView().daily, ...up.menuDaily }; }
export function transfers() {
  // seed ไม่มีรหัสจ่ายรายได้ → กันซ้ำด้วย วันที่+ยอด
  const seen = {}; const out = [];
  for (const [d, v] of TRANSFERS) { seen[d + "|" + v] = 1; out.push([d, v]); }
  for (const pid in up.transfers) { const [d, v] = up.transfers[pid]; if (!seen[d + "|" + v]) { seen[d + "|" + v] = 1; out.push([d, v]); } }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
export function adsDaily() { return { ...ADS_DAILY, ...up.adsDaily }; }
export function adsCampaigns() { return ADS_CAMPAIGNS; }
export function peakHours() { return { ...PEAK_HOURS, ...live.peakHours, ...up.peakHours }; }

/* ---------- upsert จากไฟล์ที่ parse แล้ว (grabParseService) ---------- */
// คืนจำนวน {days ใหม่, days ทับ} เพื่อรายงานผลบนหน้าอัปโหลด
export function applyParsed(p) {
  let added = 0, replaced = 0;
  if (p.type === "txn") {
    const cur = txnDaily();
    for (const d in p.txnDaily) { cur[d] ? replaced++ : added++; up.txnDaily[d] = p.txnDaily[d]; }
    for (const ym in p.feeMonthly) up.feeMonthly[ym] = { ...(up.feeMonthly[ym] || FEE_MONTHLY[ym] || {}), ...p.feeMonthly[ym] };
  } else if (p.type === "menu") {
    // ชื่อเมนูใหม่ → ต่อท้าย index รวม
    const names = baseNames(); const nameIdx = {}; names.forEach((n, i) => (nameIdx[n] = i));   // ไม่รวมชื่อจากชั้นอัตโนมัติ (ดู baseNames)
    const cur = menuDaily();
    for (const d in p.menuByDate) {
      cur[d] ? replaced++ : added++;
      up.menuDaily[d] = p.menuByDate[d].map(([name, u, g]) => {
        if (!(name in nameIdx)) { nameIdx[name] = names.length; names.push(name); up.menuItems.push(name); }
        return [nameIdx[name], u, g];
      });
    }
  } else if (p.type === "transfer") {
    const seen = {}; for (const [d, v] of TRANSFERS) seen[d + "|" + v] = 1;
    for (const pid in p.transfers) {
      const [d, v] = p.transfers[pid];
      if (up.transfers[pid] || seen[d + "|" + v]) replaced++; else added++;
      up.transfers[pid] = p.transfers[pid];
    }
  } else if (p.type === "ads") {
    const cur = adsDaily();
    for (const d in p.adsDaily) { cur[d] ? replaced++ : added++; up.adsDaily[d] = p.adsDaily[d]; }
  } else if (p.type === "peak") {
    const cur = peakHours();
    for (const d in p.peakDaily) { cur[d] ? replaced++ : added++; up.peakHours[d] = p.peakDaily[d]; }
  }
  persist(); liveMenu = null;
  return { added, replaced };
}

// ล้างข้อมูลที่อัปเพิ่ม (เหลือ seed จริง)
export function clearUploads() { up = emptyUploads(); persist(); liveMenu = null; }
export function uploadCounts() {
  return { txn: Object.keys(up.txnDaily).length, menu: Object.keys(up.menuDaily).length, transfer: Object.keys(up.transfers).length, ads: Object.keys(up.adsDaily).length, peak: Object.keys(up.peakHours).length };
}
