// ============================================================
// pages/ops/receive.js — แท็บ "รับของ" (อ่านอย่างเดียว)
//   ของที่ครัวทองหล่อส่งมา แยกเป็นรอบ · เห็นเฉพาะจำนวน (ไม่มีราคา)
//   รายการที่ผูกกับสต๊อกไว้ ระบบบวกเข้าสต๊อกให้เองตามวันที่ส่ง
// ============================================================

import { h } from "../../utils/dom.js";
import { note, emptyState } from "../../components/components.js";
import { HISTORY_DAYS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, fmtQty, statusNotes, card, foot, loadingBox } from "./ui.js";

const st = { rows: null, meta: { fresh: true }, seq: 0, failed: false };

export function receiveBody(ctx) {
  const root = h("div", { class: "page stack ops-page" });
  paint(root, ctx);
  const my = ++st.seq, today = svc.bangkokToday();
  svc.fetchDelivery(svc.addDays(today, -HISTORY_DAYS), today).then((r) => {
    if (my !== st.seq) return;
    st.rows = r.data || []; st.failed = !r.data; st.meta = { fresh: r.fresh, at: r.at };
    if (root.isConnected) paint(root, ctx);
  });
  return root;
}

function paint(root, ctx) {
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at })];
  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (st.failed) { root.replaceChildren(...kids, emptyState({ iconName: "alert", title: "โหลดรายการรับของไม่ได้", sub: "เช็กสัญญาณเน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน" })); return; }
  if (!st.rows.length) {
    root.replaceChildren(...kids, emptyState({ iconName: "truck", title: "ยังไม่มีรอบส่งของใน " + HISTORY_DAYS + " วันล่าสุด", sub: "รอบส่งจะขึ้นเองเมื่อครัวทองหล่อบันทึกการส่ง" }));
    return;
  }
  kids.push(note("ตัวเลขมาจากที่ครัวทองหล่อบันทึกตอนส่ง · ของที่ได้รับไม่ตรงกับในนี้ แจ้งเจ้าของร้าน", { iconName: "truck" }));
  const rounds = new Map();
  for (const r of st.rows) { const k = r.d + "|" + r.round_id; (rounds.get(k) || rounds.set(k, []).get(k)).push(r); }
  const keys = [...rounds.keys()].sort().reverse();
  for (const k of keys) {
    const lines = rounds.get(k), first = lines[0];
    kids.push(card({ icon: "🚚", title: dayLabel(first.d), right: "รอบที่ " + (first.round_no == null ? "–" : first.round_no) + " · " + lines.length + " รายการ" },
      lines.map((l) => h("div", { class: "ops-line" },
        h("div", { class: "ops-line-main" },
          h("div", { class: "ops-line-t" }, l.r9_name),
          h("div", { class: "ops-line-s" + (l.item_id ? " ok" : "") }, l.item_id ? "เข้าสต๊อก: " + l.item_name + " +" + fmtQty(l.item_qty) + " " + l.item_unit : "ไม่ได้ผูกกับรายการสต๊อก (ไม่นับเข้ายอด)")),
        h("div", { class: "ops-line-q tnum" }, fmtQty(l.qty)),
        h("div", { class: "ops-line-u" }, l.unit || "")))));
  }
  kids.push(foot("แสดง " + keys.length + " รอบใน " + HISTORY_DAYS + " วันล่าสุด" + (ctx.role === "owner" ? " · ผูกรายการกับสต๊อกได้ที่ นับสต๊อก → เพิ่ม/แก้รายการ" : "")));
  root.replaceChildren(...kids);
}
