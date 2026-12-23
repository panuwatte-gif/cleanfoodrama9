// ============================================================
// services/menuSalesService.js — คำนวณตัวเลขของแท็บ "ขายรายเมนู" (ไม่มีหน้าจอ ไม่เรียกฐานข้อมูล)
//   รับข้อมูลดิบจากฟังก์ชัน rama9_menu_sales แล้วสรุปเป็น "เฉลี่ยต่อวันที่เปิดขาย" — ไม่ใช้ยอดรวมทั้งช่วง
//   raw = { days:[{d,s,n,np}], rows:[{d,s,m,q,p}] }   q = จานทั้งวัน · p = จานช่วงเร่งด่วน · n/np = จำนวนบิล
// ============================================================

import { addDays } from "./prepPlanService.js";

const dow = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();          // 0 = อาทิตย์
export const DAY_TYPES = [{ v: "all", t: "ทุกวัน" }, { v: "wk", t: "จ.–ศ." }, { v: "we", t: "ส.–อา." }];
const dayOk = (iso, type) => { const w = dow(iso); return type === "wk" ? w >= 1 && w <= 5 : type === "we" ? w === 0 || w === 6 : true; };
const span = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));   // n วัน จบที่ end
const round1 = (x) => Math.round(x * 10) / 10;

// ชื่อร้านทั้งหมดที่มีในข้อมูล (เรียงตามจำนวนบิล มาก → น้อย)
export function storeList(raw) {
  const n = {};
  for (const x of (raw && raw.days) || []) n[x.s] = (n[x.s] || 0) + (Number(x.n) || 0);
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}

// opts = { today, range, store ("all" หรือชื่อร้านเต็ม), dayType, chartDays, sort ("p" | "q") }
export function buildMenuModel(raw, { today, range = 7, store = "all", dayType = "all", chartDays = 28, sort = "p" } = {}) {
  const end = addDays(today, -1);                                    // จบที่เมื่อวาน (วันนี้ยังขายไม่ครบวัน)
  const cur = span(end, range).filter((d) => dayOk(d, dayType));
  const prev = span(addDays(end, -range), range).filter((d) => dayOk(d, dayType));
  const sOk = (s) => store === "all" || s === store;
  const days = ((raw && raw.days) || []).filter((x) => sOk(x.s));
  const rows = ((raw && raw.rows) || []).filter((x) => sOk(x.s));

  // บิลต่อวัน (รวมร้านที่เลือก) → วันไหนมีบิล = วันที่เปิดขาย
  const bills = {};
  for (const x of days) { const b = bills[x.d] || (bills[x.d] = { n: 0, np: 0 }); b.n += Number(x.n) || 0; b.np += Number(x.np) || 0; }
  const open = (list) => list.filter((d) => bills[d] && bills[d].n > 0);
  const curOpen = open(cur), prevOpen = open(prev);
  const inCur = new Set(curOpen), inPrev = new Set(prevOpen);
  const nd = curOpen.length, ndPrev = prevOpen.length;

  const menus = {}, tot = {};
  for (const x of rows) {
    const q = Number(x.q) || 0, p = Number(x.p) || 0;
    const t = tot[x.d] || (tot[x.d] = { q: 0, p: 0 }); t.q += q; t.p += p;
    const k = x.s + "|" + x.m;
    const m = menus[k] || (menus[k] = { key: k, s: x.s, m: x.m, q: 0, p: 0, qPrev: 0, pPrev: 0, maxP: 0, maxPDay: null, maxQ: 0, maxQDay: null, soldDays: 0, byDay: {} });
    m.byDay[x.d] = { q, p };
    if (inCur.has(x.d)) {
      m.q += q; m.p += p; m.soldDays += 1;
      if (p > m.maxP) { m.maxP = p; m.maxPDay = x.d; }
      if (q > m.maxQ) { m.maxQ = q; m.maxQDay = x.d; }
    } else if (inPrev.has(x.d)) { m.qPrev += q; m.pPrev += p; }
  }
  const list = Object.values(menus).filter((m) => m.q > 0).map((m) => {
    const avgQ = nd ? m.q / nd : 0, avgP = nd ? m.p / nd : 0;
    const prevQ = ndPrev ? m.qPrev / ndPrev : null;
    return { ...m, avgQ: round1(avgQ), avgP: round1(avgP), prevQ: prevQ == null ? null : round1(prevQ),
      diff: prevQ == null ? null : round1(avgQ - prevQ), isNew: ndPrev > 0 && m.qPrev === 0 };
  });
  const by = sort === "q" ? "avgQ" : "avgP", other = sort === "q" ? "avgP" : "avgQ";
  list.sort((a, b) => b[by] - a[by] || b[other] - a[other] || a.m.localeCompare(b.m, "th"));

  const sum = (ds, f) => ds.reduce((a, d) => a + f(d), 0);
  const perDay = (ds, f) => (ds.length ? round1(sum(ds, f) / ds.length) : 0);
  const summary = {
    nd, ndPrev, from: cur[0] || null, to: cur[cur.length - 1] || null,
    bills: perDay(curOpen, (d) => bills[d].n), billsPeak: perDay(curOpen, (d) => bills[d].np),
    dishes: perDay(curOpen, (d) => (tot[d] ? tot[d].q : 0)), dishesPeak: perDay(curOpen, (d) => (tot[d] ? tot[d].p : 0)),
    billsPrev: ndPrev ? perDay(prevOpen, (d) => bills[d].n) : null,
  };
  // กราฟแนวโน้ม: ทุกวันย้อนหลัง chartDays · วันนอกช่วงที่เลือก = จาง
  const chartDates = span(end, chartDays);
  const chart = chartDates.map((d) => ({ d, a: tot[d] ? tot[d].p : 0, b: tot[d] ? tot[d].q - tot[d].p : 0, dim: !inCur.has(d) }));
  return { list, summary, chart, chartDates, maxAvg: Math.max(1, ...list.map((m) => Math.max(m.avgQ, m.avgP))) };
}

// อนุกรมรายวันของเมนูเดียว (ไว้วาดกราฟตอนกดดูรายละเอียด)
export function menuSeries(menu, chartDates, curSet) {
  return chartDates.map((d) => { const x = menu.byDay[d] || { q: 0, p: 0 }; return { d, a: x.p, b: x.q - x.p, dim: curSet ? !curSet.has(d) : false }; });
}
