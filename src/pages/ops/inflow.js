// ============================================================
// pages/ops/inflow.js — แท็บ "ของเข้ารายวัน"
//   ของเข้าร้านทุกทาง รวมในที่เดียว แยกเป็นวัน: ครัวทองหล่อส่ง · ร้านที่เจ้าของสั่งให้ · พนักงานซื้อ
//   ทุกบรรทัดบอกว่ามาจากไหน และเข้าสต๊อกรายการไหนแล้ว (อ่านอย่างเดียว)
//   แก้จำนวนที่ทองหล่อส่ง = แท็บ "ทองหล่อส่ง" · แก้ของที่พนักงานซื้อ = แท็บ "พนักงานซื้อ"
// ============================================================

import { h } from "../../utils/dom.js";
import { emptyState } from "../../components/components.js";
import { buySource, billSourceId, INFLOW_MONTHS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, monthLabel, fmtQty, statusNotes, card, chips, foot, loadingBox } from "./ui.js";

// ตัวกรองที่มา (kind มาจากฐานข้อมูล: delivery / bill / staff)
const KINDS = [
  { v: "all", t: "ทั้งหมด" },
  { v: "delivery", t: "ทองหล่อส่ง" },
  { v: "bill", t: "เจ้าของสั่งให้" },
  { v: "staff", t: "พนักงานซื้อ" },
];
const st = { rows: null, failed: false, meta: { fresh: true }, ym: null, kind: "all", seq: 0 };

export function inflowBody(ctx) {
  const root = h("div", { class: "page stack ops-page" });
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
  if (st.failed) { root.replaceChildren(...kids, emptyState({ iconName: "alert", title: "โหลดข้อมูลไม่ได้", sub: "เช็กอินเทอร์เน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน", compact: true })); return; }

  const months = []; for (let i = 0; i < INFLOW_MONTHS; i++) months.push(svc.monthStart(today, i).slice(0, 7));
  if (!st.ym || !months.includes(st.ym)) st.ym = months[0];
  kids.push(card({ icon: "📅", title: "ดูเดือนไหน" },
    chips({ value: st.ym, options: months.map((m) => ({ v: m, t: monthLabel(m) })), onChange: (v) => { st.ym = v; paint(root, ctx); } }),
    chips({ value: st.kind, options: KINDS, onChange: (v) => { st.kind = v; paint(root, ctx); } })));

  const rows = st.rows.filter((r) => String(r.d).slice(0, 7) === st.ym && (st.kind === "all" || r.kind === st.kind));
  if (!rows.length) {
    kids.push(emptyState({ iconName: "cart", title: "ไม่มีของเข้าใน" + monthLabel(st.ym), compact: true }));
    root.replaceChildren(...kids); return;
  }
  const byDate = new Map();
  for (const r of rows) (byDate.get(r.d) || byDate.set(r.d, []).get(r.d)).push(r);
  for (const d of [...byDate.keys()].sort().reverse()) {
    const list = byDate.get(d).sort((a, b) => srcName(a).localeCompare(srcName(b), "th"));
    const from = [...new Set(list.map(srcName))];
    kids.push(card({ icon: "📥", title: dayLabel(d), right: list.length + " รายการ", hint: "มาจาก: " + from.join(" · ") },
      list.map((r) => h("div", { class: "ops-line" },
        h("div", { class: "ops-line-main" },
          h("div", { class: "ops-line-t sm" }, r.item_name && r.kind === "staff" ? r.item_name : (r.title || r.item_name || "–")),
          h("div", { class: "ops-line-s" + (r.item_id ? " ok" : "") },
            h("span", { class: "ops-tag " + (r.kind === "delivery" ? "blue" : r.kind === "bill" ? "amber" : "gray") }, srcName(r)),
            r.item_id ? " เข้าสต๊อก " + r.item_name + " +" + fmtQty(r.item_qty) + " " + (r.item_unit || "") : " ไม่ได้ผูกกับสต๊อก")),
        h("div", { class: "ops-line-q tnum sm" }, fmtQty(r.qty)),
        h("div", { class: "ops-line-u" }, r.unit || "")))));
  }
  kids.push(foot("\"ไม่ได้ผูกกับสต๊อก\" = ของนั้นไม่มีในรายการที่ร้านนับ หรือชื่อในบิลยังจับคู่ไม่ได้ ยอดสต๊อกจะไม่เปลี่ยนจนกว่าจะนับ · อยากให้ผูก แจ้งเจ้าของ"));
  root.replaceChildren(...kids);
}
