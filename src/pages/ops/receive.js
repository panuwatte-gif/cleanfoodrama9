// ============================================================
// pages/ops/receive.js — แท็บ "ทองหล่อส่ง"
//   ของที่ครัวทองหล่อส่งมา แยกเป็นรอบ · เห็นเฉพาะจำนวน (ไม่มีราคา)
//   ตัวเลข = ที่ครัวทองหล่อกรอกตอนส่ง · ถ้านับแล้วไม่ตรง กด "แก้" → แก้ที่บรรทัดเดียวกันของครัวทองหล่อ
//   (ตัวเลขเดียวทั้งสองฝั่ง · ระบบจำจำนวนเดิมที่ส่งไว้ให้ดูย้อนได้) · แก้ได้ภายใน FIX_DAYS วัน
//   รายการที่ผูกกับสต๊อกไว้ ระบบบวกเข้าสต๊อกให้เองตามวันที่ส่ง
// ============================================================

import { h } from "../../utils/dom.js";
import { HISTORY_DAYS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, fmtQty, who, statusNotes, banner, groupHead, box, qty, field, primaryButton, textButton, foot, empty, loadingBox, textInput } from "./ui.js";

const FIX_DAYS = 14;   // ต้องตรงกับกติกาในฐานข้อมูล (rama9_receive_fix)
const st = { rows: null, fixes: [], meta: { fresh: true }, seq: 0, failed: false, edit: null, saving: false };
const keyOf = (l) => l.round_id + "|" + l.r9_id;

export function receiveBody(ctx) {
  const root = h("div", { class: "o-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday(), from = svc.addDays(today, -HISTORY_DAYS);
  const [r, fx] = await Promise.all([svc.fetchDelivery(from, today), svc.fetchReceiveFixes(from, today)]);
  if (my !== st.seq) return;
  st.rows = r.data || []; st.failed = !r.data; st.fixes = fx.data || []; st.meta = { fresh: r.fresh, at: r.at };
  if (root.isConnected) paint(root, ctx);
}

function editor(l, root, ctx) {
  const e = st.edit;
  const inp = textInput({ value: e.val, numeric: true, cls: "strong o-recvinp", onInput: (v) => { e.val = v; } });
  const save = primaryButton(st.saving ? "กำลังบันทึก…" : "บันทึก", async () => {
    if (st.saving) return;
    const qty = svc.parseNum(e.val);
    if (qty == null) { ctx.toast && ctx.toast("กรอกจำนวนที่รับจริงเป็นตัวเลข (ไม่ได้รับเลย ใส่ 0)", "err"); return; }
    if (qty === Number(l.qty)) { st.edit = null; paint(root, ctx); return; }
    st.saving = true; save.disabled = true; save.textContent = "กำลังบันทึก…";
    const r = await svc.fixReceive(l.round_id, l.r9_id, qty, who(ctx));
    st.saving = false;
    if (!r.ok) { ctx.toast && ctx.toast(r.error, "err"); if (root.isConnected) paint(root, ctx); return; }
    st.edit = null;
    ctx.toast && ctx.toast("แก้จำนวนรับ " + l.r9_name + " เป็น " + fmtQty(qty) + " " + (l.unit || "") + " แล้ว");
    reload(root, ctx);
  });
  const cancel = textButton("ยกเลิก", () => { if (!st.saving) { st.edit = null; paint(root, ctx); } });
  save.classList.add("fit"); cancel.classList.add("fit");
  return h("div", { class: "o-fix" }, field("รับจริง" + (l.unit ? " (" + l.unit + ")" : ""), inp).node, save, cancel);
}

function paint(root, ctx) {
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at })];
  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (st.failed) { root.replaceChildren(...kids, empty({ title: "โหลดรายการรับของไม่ได้", sub: "เช็กสัญญาณเน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน" })); return; }
  if (!st.rows.length) {
    root.replaceChildren(...kids, empty({ title: "ยังไม่มีรอบส่งของใน " + HISTORY_DAYS + " วันล่าสุด", sub: "รอบส่งจะขึ้นเองเมื่อครัวทองหล่อบันทึกการส่ง" }));
    return;
  }
  const today = svc.bangkokToday(), canFixFrom = svc.addDays(today, -FIX_DAYS), online = st.meta.fresh !== false;
  const fixBy = new Map(st.fixes.map((f) => [f.round_id + "|" + f.r9_id, f]));
  // รายการเดียวกันซ้ำ 2 บรรทัดในรอบเดียว → แก้จากหน้านี้ไม่ได้ (ไม่รู้ว่าบรรทัดไหน)
  const seen = new Map();
  for (const r of st.rows) seen.set(keyOf(r), (seen.get(keyOf(r)) || 0) + 1);
  const rounds = new Map();
  for (const r of st.rows) { const k = r.d + "|" + r.round_id; (rounds.get(k) || rounds.set(k, []).get(k)).push(r); }
  const keys = [...rounds.keys()].sort().reverse();
  const newest = rounds.get(keys[0]);
  kids.push(banner("receive", { title: "รอบล่าสุด\nมา " + newest.length + " อย่าง", text: dayLabel(newest[0].d) + " นับแล้วไม่ตรง กดแก้ใส่จำนวนที่รับจริง" }));
  for (const k of keys) {
    const lines = rounds.get(k), first = lines[0];
    kids.push(h("section", null, groupHead(dayLabel(first.d), "รอบที่ " + (first.round_no == null ? "–" : first.round_no)), box(lines.map((l) => {
      const fx = fixBy.get(keyOf(l)), editing = st.edit && st.edit.key === keyOf(l);
      const canFix = online && l.d >= canFixFrom && seen.get(keyOf(l)) === 1;
      return h("div", { class: "o-recv" },
        h("div", { class: "o-row" },
          h("div", { class: "o-main" }, h("b", null, l.r9_name),
            h("span", { class: "o-s " + (l.item_id ? "ok" : "warn") }, l.item_id ? "เข้าสต๊อก " + l.item_name + " +" + fmtQty(l.item_qty) + " " + l.item_unit : "ยังไม่ผูกกับสต๊อก"),
            fx && h("span", { class: "o-s warn" }, "แก้แล้ว ครัวส่ง " + fmtQty(fx.qty_sent) + " รับจริง " + fmtQty(l.qty) + " " + (l.unit || "") + (fx.fix_by ? " โดย " + fx.fix_by : ""))),
          qty(fmtQty(l.qty), l.unit || "", "md"),
          canFix && !editing && h("button", { type: "button", class: "o-small", "aria-label": "แก้จำนวน " + l.r9_name, onClick: () => { if (st.saving) return; st.edit = { key: keyOf(l), val: String(l.qty) }; paint(root, ctx); const i = root.querySelector(".o-recvinp"); if (i) { i.focus(); i.select(); } } }, "แก้")),
        editing && editor(l, root, ctx));
    }))));
  }
  kids.push(foot("ของตรงแล้วไม่ต้องทำอะไร แก้จำนวนได้ภายใน " + FIX_DAYS + " วัน และครัวทองหล่อจะเห็นตัวเลขเดียวกัน · แสดง " + keys.length + " รอบใน " + HISTORY_DAYS + " วันล่าสุด" + (ctx.role === "owner" ? " · ผูกรายการกับสต๊อกได้ที่ นับสต๊อก → เพิ่มหรือแก้รายการ" : "")));
  root.replaceChildren(...kids);
}
