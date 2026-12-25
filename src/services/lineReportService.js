// ============================================================
// services/lineReportService.js — เตรียม "ข้อความรายงานเข้ากลุ่ม LINE" จากข้อมูลจริงของครัว
//   ทุกหัวข้ออ่านจากแหล่งเดียวกับแท็บเตรียมของ (kitchenService) — ไม่มีตัวเลขพิมพ์ตายตัว
//   หัวข้อไหนดึงไม่ได้ = ไม่มีหัวข้อนั้นให้เลือกส่ง (ไม่เดาตัวเลขแทน)
//   เพิ่ม/แก้หัวข้อ: แก้ TOPICS + ตัวสร้างข้อความใน BUILD ด้านล่าง
// ============================================================
import * as svc from "./kitchenService.js";
import { txnDaily } from "../data/grabStore.js";
import { MENU_SALES } from "../config/kitchenOps.js";

export const TOPICS = [
  { k: "sales", ic: "wallet", t: "ขายวันนี้ (จำนวนจาน)", s: "แยกร้าน + เมนูขายดี 3 อันดับ" },
  { k: "stock", ic: "alert", t: "ของหมด / ใกล้หมด", s: "จากแท็บสต๊อกรวม" },
  { k: "waste", ic: "scale", t: "ของเสีย + นับสต๊อกวันนี้", s: "จากที่พนักงานลงวันนี้" },
  { k: "money", ic: "lock", t: "เงิน Grab วันล่าสุด", s: "เฉพาะเจ้าของ · ยอดช้ากว่าวันจริง 2 วัน", owner: true },
];

const n0 = (v) => Math.round(Number(v) || 0).toLocaleString("en-US");
const q2 = (v) => (Number(v) || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const TH_DOW = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."], TH_MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export const dayText = (iso) => { const d = new Date(iso + "T12:00:00"); return TH_DOW[d.getDay()] + " " + d.getDate() + " " + TH_MON[d.getMonth()]; };
const cleanMenu = (m) => String(m || "").replace(/\[[^\]]*\]\s*/g, "").split("|")[0].replace(/\s*\d+\s*kcal.*$/i, "").trim().slice(0, 34);

const BUILD = {
  async sales(today) {
    const r = await svc.fetchMenuSales(today, today, 10, 13);
    const rows = r.data && Array.isArray(r.data.rows) ? r.data.rows.filter((x) => x.d === today && Number(x.q) > 0) : null;
    if (!rows) return null;
    if (!rows.length) return "🍛 ขายวันนี้\nระบบยังไม่มีออเดอร์ของวันนี้";
    const total = rows.reduce((s, x) => s + Number(x.q), 0);
    const by = MENU_SALES.stores.map((st) => [st.t, rows.filter((x) => String(x.s || "").includes(st.match)).reduce((s, x) => s + Number(x.q), 0)]).filter((x) => x[1] > 0);
    const sum = {}; for (const x of rows) sum[x.m] = (sum[x.m] || 0) + Number(x.q);
    const top = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return "🍛 ขายวันนี้ " + n0(total) + " จาน" + (by.length > 1 ? " (" + by.map((x) => x[0] + " " + n0(x[1])).join(" · ") + ")" : "") +
      "\nขายดี: " + top.map((x) => cleanMenu(x[0]) + " " + n0(x[1])).join(" · ") + "\n(นับถึงออเดอร์ล่าสุดที่ระบบเก็บได้)";
  },
  async stock(today) {
    const [a, s] = await Promise.all([svc.fetchAlerts(today), svc.fetchStock(today)]);
    if (!a.data || !s.data) return null;
    const row = Object.fromEntries(s.data.map((x) => [x.item_id, x]));
    const pick = (id) => a.data.filter((x) => x.alert === id && x.alert_off !== true && row[x.item_id]).map((x) => row[x.item_id]);
    const out = pick("out"), low = pick("low");
    if (!out.length && !low.length) return "✅ ของในครัว\nไม่มีรายการหมดหรือใกล้หมด";
    return "⚠ ของในครัว" + (out.length ? "\nหมด: " + out.map((x) => x.name).join(", ") : "") +
      (low.length ? "\nใกล้หมด: " + low.map((x) => x.name + " " + q2(Math.max(0, x.balance)) + " " + x.unit).join(", ") : "");
  },
  async waste(today) {
    const [w, c, it] = await Promise.all([svc.fetchLogs("waste", today, today), svc.fetchLogs("count", today, today), svc.fetchItems()]);
    if (!w.data || !c.data) return null;
    const name = Object.fromEntries((it.data || []).map((x) => [x.id, x.name]));
    const ws = w.data.filter((x) => Number(x.qty) > 0);
    return "🗑 ของเสียวันนี้\n" + (ws.length ? ws.map((x) => (name[x.item_id] || x.title || "ไม่ระบุ") + " " + q2(x.qty) + " " + (x.unit || "") + (x.note ? " (" + x.note + ")" : "")).join(", ") : "ไม่มีที่ลงไว้") +
      "\n🧮 นับสต๊อกวันนี้: " + (c.data.length ? "นับแล้ว " + c.data.length + " รายการ" : "ยังไม่ได้นับ");
  },
  async money() {
    const T = txnDaily(), days = Object.keys(T).filter((d) => T[d] && T[d].o > 0 && T[d].n != null).sort();
    const d = days[days.length - 1]; if (!d) return null;
    const t = T[d];
    return "💰 เงิน Grab " + dayText(d) + " (ยอดล่าสุดที่ระบบมี)\n" + n0(t.o) + " ออเดอร์ · ยอดขาย ฿" + n0(t.ns) + " · ค่าโฆษณา ฿" + n0(t.a) + " · เงินเข้า ฿" + n0(t.n);
  },
};

// คืน { today, parts: { sales: "ข้อความ" | null, ... } } — null = ดึงไม่ได้
export async function buildLineReport(role) {
  const today = svc.bangkokToday(), parts = {};
  await Promise.all(TOPICS.filter((t) => !t.owner || role === "owner").map(async (t) => {
    try { parts[t.k] = await BUILD[t.k](today); } catch (e) { console.error("[lineReport]", t.k, e); parts[t.k] = null; }
  }));
  return { today, parts };
}
