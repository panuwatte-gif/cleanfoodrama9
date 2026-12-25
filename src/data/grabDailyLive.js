// ============================================================
// data/grabDailyLive.js — ต่อท้ายข้อมูลรายวันของหน้าแรก / หน้าวิเคราะห์ยอดขาย ด้วยข้อมูลอัตโนมัติ
//   หน้าพวกนั้นอ่าน GRAB_DAILY (grabData.js) · PEAK_DAILY (peakhours.js) · MENU_TOTALS ซึ่งฝังในแอปถึง ก.ค. 69
//   ไฟล์นี้เติม "เฉพาะวันที่หลังชุดที่ฝังไว้" จาก grabStore (ข้อมูลอัตโนมัติ + ไฟล์ที่อัปเอง) — ตัวเลขเก่าไม่ถูกแตะ
//   เรียกซ้ำได้ ไม่นับซ้ำ (ตัดส่วนที่เคยเติมออกก่อนทุกครั้ง)
// ============================================================
import { GRAB_DAILY, MENU_TOTALS } from "./grabData.js";
import { PEAK_DAILY } from "./peakhours.js";
import { txnDaily, peakHours, menuDaily, menuItems } from "./grabStore.js";

const MENU_WINDOW_DAYS = 60;   // เมนูขายดี: นับย้อนหลังกี่วันจากวันล่าสุดที่มีข้อมูลเมนู
const base = { daily: GRAB_DAILY.length, peak: PEAK_DAILY.length, menu: MENU_TOTALS.slice() };
const lastDaily = base.daily ? GRAB_DAILY[base.daily - 1].d : "";
const lastPeak = base.peak ? PEAK_DAILY[base.peak - 1].d : "";
const R = (n) => Math.round(Number(n) || 0);

export function extendDaily() {
  // 1) ยอดขาย/เงินเข้า/ค่าโฆษณา รายวัน
  GRAB_DAILY.length = base.daily;
  const T = txnDaily();
  for (const d of Object.keys(T).sort()) {
    if (d <= lastDaily) continue;
    const t = T[d]; if (!t || !t.o) continue;
    GRAB_DAILY.push({ d, o: t.o, g: R(t.ns), n: R(t.n == null ? t.po : t.n), a: R(t.a) });
  }
  // 2) ออเดอร์รายชั่วโมง
  PEAK_DAILY.length = base.peak;
  const P = peakHours();
  for (const d of Object.keys(P).sort()) {
    if (d <= lastPeak) continue;
    const hrs = (P[d] || []).map((v) => Number(v) || 0); while (hrs.length < 24) hrs.push(0);
    const t = hrs.reduce((s, v) => s + v, 0);
    if (t) PEAK_DAILY.push({ d, t, h: hrs.slice(0, 24) });
  }
  // 3) เมนูขายดี: ถ้ามีข้อมูลเมนูใหม่กว่าชุดที่ฝังไว้ ใช้ช่วงล่าสุดแทน
  const M = menuDaily(), days = Object.keys(M).sort(), newest = days[days.length - 1] || "";
  let totals = base.menu;
  if (newest > lastDaily) {
    const from = new Date(newest + "T12:00:00"); from.setDate(from.getDate() - (MENU_WINDOW_DAYS - 1));
    const lo = from.toISOString().slice(0, 10), names = menuItems(), sum = {};
    for (const d of days) {
      if (d < lo) continue;
      for (const [i, u, g] of M[d]) { const k = names[i]; if (!k) continue; const x = sum[k] || (sum[k] = { name: k, u: 0, g: 0 }); x.u += Number(u) || 0; x.g += Number(g) || 0; }
    }
    const list = Object.values(sum).sort((a, b) => b.u - a.u);
    if (list.length) totals = list;
  }
  MENU_TOTALS.length = 0; for (const m of totals) MENU_TOTALS.push(m);
}
