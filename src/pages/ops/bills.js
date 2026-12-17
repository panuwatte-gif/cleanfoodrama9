// ============================================================
// pages/ops/bills.js — แท็บ "ค่าใช้จ่าย" (ค่าน้ำ ค่าไฟ · ชนิดเพิ่มได้ที่ config/kitchenOps.js)
//   1 บิล = 1 แถวในสมุด (kind "utility") · แก้ได้ ลบได้ (ลบ = ซ่อน ย้อนดูได้ในฐานข้อมูล)
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { emptyState } from "../../components/components.js";
import { UTILITY_KINDS, utilityKind } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, monthLabel, fmtBaht, fmtQty, who, statusNotes, card, field, textInput, dateInput, chips, confirmButton, primaryButton, foot, loadingBox } from "./ui.js";

const MONTHS_BACK = 400;   // วันย้อนหลังที่ดึงมาแสดง (ประมาณ 13 เดือน)
const blank = () => ({ id: null, source: UTILITY_KINDS[0].id, period: svc.bangkokToday().slice(0, 7), amount: "", units: "", log_date: svc.bangkokToday(), note: "" });
const st = { rows: null, meta: { fresh: true }, form: blank(), saving: false, seq: 0 };

export function billsBody(ctx) {
  const root = h("div", { class: "page stack ops-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}
async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday();
  if (svc.pendingCount()) await svc.flushOutbox();
  const r = await svc.fetchLogs("utility", svc.addDays(today, -MONTHS_BACK), svc.addDays(today, 31));
  if (my !== st.seq) return;
  st.rows = r.data; st.meta = { fresh: r.fresh, at: r.at };
  if (root.isConnected && !root.contains(document.activeElement)) paint(root, ctx);
}
const periodOf = (r) => (r.meta && r.meta.period) || String(r.log_date).slice(0, 7);

function paint(root, ctx) {
  const f = st.form, today = svc.bangkokToday();
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at, pending: svc.pendingCount(), rejected: svc.rejectedRows().length })];

  const save = primaryButton(st.saving ? "กำลังบันทึก…" : f.id ? "บันทึกการแก้ไข" : "บันทึกค่าใช้จ่าย", async () => {
    if (st.saving) return;
    const amount = svc.parseNum(f.amount), units = String(f.units).trim() === "" ? null : svc.parseNum(f.units);
    if (amount == null || amount <= 0) { ctx.toast && ctx.toast("กรอกจำนวนเงินเป็นตัวเลข", "err"); return; }
    if (String(f.units).trim() !== "" && units == null) { ctx.toast && ctx.toast("หน่วยที่ใช้ต้องเป็นตัวเลข หรือเว้นว่าง", "err"); return; }
    if (!/^\d{4}-\d{2}$/.test(f.period)) { ctx.toast && ctx.toast("เลือกเดือนของบิล", "err"); return; }
    // กันลงซ้ำ: เดือนเดียวกัน ชนิดเดียวกัน มีอยู่แล้ว (และไม่ใช่แถวที่กำลังแก้)
    const dup = (st.rows || []).find((r) => r.id !== f.id && r.source === f.source && periodOf(r) === f.period);
    if (dup && !f._dupOk) { f._dupOk = true; ctx.toast && ctx.toast(utilityKind(f.source).name + " " + monthLabel(f.period) + " มีอยู่แล้ว " + fmtBaht(dup.amount) + " บาท · ถ้าเป็นบิลเพิ่มจริง กดบันทึกอีกครั้ง", "err"); return; }
    st.saving = true; save.disabled = true;
    const row = { id: f.id || svc.newId("ut"), kind: "utility", log_date: f.log_date || today, source: f.source, title: utilityKind(f.source).name,
      amount, qty: units, unit: units == null ? null : "หน่วย", meta: { period: f.period }, note: String(f.note || "").trim() || null, by_name: who(ctx) };
    let r = null;
    try { r = await svc.saveLogs([row]); } catch (e) { console.error("[bills] save", e); }
    st.saving = false;
    if (!r || !r.saved) { save.disabled = false; ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); return; }
    ctx.toast && ctx.toast(r.rejected ? "ระบบไม่รับรายการนี้ แจ้งเจ้าของร้าน" : r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว · จะส่งเองเมื่อต่อเน็ตได้", r.rejected ? "err" : undefined);
    st.form = { ...blank(), source: f.source };
    if (root.isConnected) { paint(root, ctx); reload(root, ctx); }
  });

  kids.push(card({ icon: f.id ? "✏️" : "🧾", title: f.id ? "แก้ค่าใช้จ่าย" : "บันทึกค่าใช้จ่าย" },
    chips({ value: f.source, options: UTILITY_KINDS.map((k) => ({ v: k.id, t: k.icon + " " + k.name })), onChange: (v) => { f.source = v; f._dupOk = false; paint(root, ctx); } }),
    field("บิลของเดือน", dateInput({ type: "month", value: f.period, max: svc.addDays(today, 31).slice(0, 7), onChange: (v) => { f.period = v; f._dupOk = false; } })).node,
    field("จำนวนเงิน (บาท)", textInput({ value: f.amount, numeric: true, placeholder: "0", onInput: (v) => { f.amount = v; } })).node,
    field("หน่วยที่ใช้ (ไม่รู้เว้นว่างได้)", textInput({ value: f.units, numeric: true, placeholder: "–", onInput: (v) => { f.units = v; } })).node,
    field("วันที่จ่าย", dateInput({ value: f.log_date, max: today, onChange: (v) => { f.log_date = v; } })).node,
    field("หมายเหตุ", textInput({ value: f.note, placeholder: "เช่น เลขมิเตอร์ / จ่ายผ่านแอป", onInput: (v) => { f.note = v; } })).node,
    save,
    f.id && h("button", { type: "button", class: "btn btn-block prep-cancel", onClick: () => { st.form = blank(); paint(root, ctx); } }, "ยกเลิกการแก้ไข"),
  ));

  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (!st.rows.length) {
    kids.push(emptyState({ iconName: "doc", title: "ยังไม่มีค่าใช้จ่ายที่บันทึก", sub: "บันทึกบิลแรกจากฟอร์มด้านบน", compact: true }));
  } else {
    const byMonth = new Map();
    for (const r of st.rows) { const k = periodOf(r); (byMonth.get(k) || byMonth.set(k, []).get(k)).push(r); }
    for (const ym of [...byMonth.keys()].sort().reverse()) {
      const rows = byMonth.get(ym), total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
      kids.push(card({ icon: "📆", title: monthLabel(ym), right: "รวม " + fmtBaht(total) + " บาท" },
        rows.map((r) => {
          const k = utilityKind(r.source);
          return h("div", { class: "ops-line" },
            h("div", { class: "ops-line-main" },
              h("div", { class: "ops-line-t" }, k.icon + " " + k.name),
              h("div", { class: "ops-line-s" }, "จ่าย " + dayLabel(r.log_date, { short: true }) + (r.qty != null ? " · ใช้ " + fmtQty(r.qty) + " หน่วย" : "") + (r.by_name ? " · " + r.by_name : "") + (r.note ? " · " + r.note : ""))),
            h("div", { class: "ops-line-q tnum" }, fmtBaht(r.amount)),
            h("div", { class: "ops-line-u" }, "บาท"),
            h("div", { class: "ops-line-act" },
              h("button", { type: "button", class: "btn ops-mini", "aria-label": "แก้", onClick: () => {
                st.form = { id: r.id, source: r.source, period: periodOf(r), amount: String(Number(r.amount)), units: r.qty == null ? "" : String(Number(r.qty)), log_date: r.log_date, note: r.note || "" };
                paint(root, ctx); window.scrollTo(0, 0);
              } }, pi("edit", 15)),
              confirmButton({ label: "", confirm: "ลบ?", onConfirm: async () => {
                await svc.voidLog({ ...r, by_name: who(ctx) });
                ctx.toast && ctx.toast("ลบแล้ว");
                if (st.form.id === r.id) st.form = blank();
                if (root.isConnected) reload(root, ctx);
              } })));
        })));
    }
  }
  kids.push(foot("ค่าใช้จ่ายในแท็บนี้แยกจากหน้าบัญชีเดิมของแอป · เพิ่มชนิดอื่น (ค่าเช่า ค่าเน็ต) แจ้งให้เพิ่มได้"));
  root.replaceChildren(...kids);
}
