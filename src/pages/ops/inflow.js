// ============================================================
// pages/ops/inflow.js — แท็บ "ของเข้ารายวัน"
//   ของเข้าร้านทุกทาง รวมในที่เดียว แยกเป็นวัน: ครัวทองหล่อส่ง · ร้านที่เจ้าของสั่งให้ · พนักงานซื้อ
//   ทุกบรรทัดบอกว่ามาจากไหน และเข้าสต๊อกรายการไหนแล้ว (อ่านอย่างเดียว)
//   แก้จำนวนที่ทองหล่อส่ง = แท็บ "ทองหล่อส่ง" · แก้ของที่พนักงานซื้อ = แท็บ "พนักงานซื้อ"
// ============================================================

import { h } from "../../utils/dom.js";
import { buySource, billSourceId, INFLOW_MONTHS } from "../../config/kitchenOps.js";
import { INFLOW_LOOK } from "../../config/opsLook.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, monthLabel, fmtQty, statusNotes, banner, groupHead, box, seg, qty, pic, foot, empty, softButton, loadingBox } from "./ui.js";

const DAYS_FIRST = 7;   // แสดงกี่วันก่อนกด "ดูวันก่อนหน้า"

// ตัวกรองที่มา (kind มาจากฐานข้อมูล: delivery / bill / staff)
const KINDS = [
  { v: "all", t: "ทั้งหมด" },
  { v: "delivery", t: "ทองหล่อส่ง" },
  { v: "bill", t: "เจ้าของสั่ง" },
  { v: "staff", t: "พนักงานซื้อ" },
];
const st = { rows: null, failed: false, meta: { fresh: true }, ym: null, kind: "all", all: false, seq: 0 };

export function inflowBody(ctx) {
  const root = h("div", { class: "o-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

const srcName = (r) => r.kind === "delivery" ? "ครัวทองหล่อส่ง" : r.kind === "bill" ? buySource(billSourceId(r.src, "")).name === "อื่นๆ" ? (r.src || "อื่นๆ") : buySource(billSourceId(r.src, "")).name : buySource(r.src).name;

async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday();
  const r = await svc.fetchInflow(svc.monthStart(today, INFLOW_MONTHS - 1), today);
  if (my !== st.seq) return;
  st.rows = r.data || []; st.failed = !r.data; st.meta = { fresh: r.fresh, at: r.at };
  if (root.isConnected) paint(root, ctx);
}

function paint(root, ctx) {
  const today = svc.bangkokToday();
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at })];
  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (st.failed) { root.replaceChildren(...kids, empty({ title: "โหลดข้อมูลไม่ได้", sub: "เช็กอินเทอร์เน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน" })); return; }

  const months = []; for (let i = 0; i < INFLOW_MONTHS; i++) months.push(svc.monthStart(today, i).slice(0, 7));
  if (!st.ym || !months.includes(st.ym)) st.ym = months[0];
  // ป้ายหัว = ของเข้าวันล่าสุดของทุกทาง (ไม่ขึ้นกับตัวกรองด้านล่าง)
  const last = st.rows.map((r) => String(r.d)).filter((d) => d <= today).sort().pop(), lastRows = st.rows.filter((r) => r.d === last);
  kids.push(last ? banner("inflow", { title: (last === today ? "วันนี้" : dayLabel(last)) + "\nของเข้า " + lastRows.length + " อย่าง", text: "มาจาก " + [...new Set(lastRows.map(srcName))].join(" · ") })
    : banner("inflow", { title: "ยังไม่มีของเข้า", text: INFLOW_MONTHS + " เดือนล่าสุด" }));
  kids.push(h("section", { class: "o-tight" },
    seg({ value: st.ym, label: "เดือน", options: months.map((m) => ({ v: m, t: monthLabel(m).split(" ")[0] })), onChange: (v) => { st.ym = v; st.all = false; paint(root, ctx); } }),
    seg({ value: st.kind, label: "มาจากทางไหน", options: KINDS, onChange: (v) => { st.kind = v; st.all = false; paint(root, ctx); } })));

  const rows = st.rows.filter((r) => String(r.d).slice(0, 7) === st.ym && (st.kind === "all" || r.kind === st.kind));
  if (!rows.length) {
    kids.push(empty({ title: st.kind === "all" ? "ไม่มีของเข้าใน" + monthLabel(st.ym) : monthLabel(st.ym).split(" ")[0] + "ไม่มีของเข้าจากทางนี้" }));
    root.replaceChildren(...kids); return;
  }
  const byDate = new Map();
  for (const r of rows) (byDate.get(r.d) || byDate.set(r.d, []).get(r.d)).push(r);
  const dates = [...byDate.keys()].sort().reverse();
  for (const d of st.all ? dates : dates.slice(0, DAYS_FIRST)) {
    const list = byDate.get(d).sort((a, b) => srcName(a).localeCompare(srcName(b), "th"));
    kids.push(h("section", null, groupHead(dayLabel(d), list.length + " รายการ"), box(list.map((r) => {
      const [icon, tone] = INFLOW_LOOK[r.kind] || INFLOW_LOOK.bill;
      return h("div", { class: "o-row" }, h("span", { class: "o-icontile o-" + tone }, pic(icon, 30, 30)),
        h("div", { class: "o-main" }, h("b", { class: "sm" }, r.item_name && r.kind === "staff" ? r.item_name : (r.title || r.item_name || "–")),
          h("span", { class: "o-s" }, srcName(r) + " · ", r.item_id ? h("span", { class: "ok" }, "เข้าสต๊อก " + r.item_name + " +" + fmtQty(r.item_qty) + " " + (r.item_unit || "")) : r.no_stock ? h("span", null, "ไม่นับสต๊อก") : h("span", { class: "warn" }, "ยังไม่ผูกกับสต๊อก"))),
        qty(fmtQty(r.qty), r.unit || ""));
    }))));
  }
  if (!st.all && dates.length > DAYS_FIRST) kids.push(softButton("ดูวันก่อนหน้าอีก " + (dates.length - DAYS_FIRST) + " วัน", () => { st.all = true; paint(root, ctx); }));
  kids.push(foot("\"ไม่นับสต๊อก\" คือของที่ร้านไม่ได้นับ เช่น อาหารที่สั่งมากิน อุปกรณ์ ของที่ซื้อครั้งเดียว · \"ยังไม่ผูกกับสต๊อก\" คือของใหม่ที่ยังรอเจ้าของจัดเข้ารายการ ยอดสต๊อกจะไม่เปลี่ยนจนกว่าจะจัด"));
  root.replaceChildren(...kids);
}
