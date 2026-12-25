// ============================================================
// pages/ops/bills.js — แท็บ "ค่าน้ำค่าไฟ" (ค่าน้ำ ค่าไฟ · ชนิดเพิ่มได้ที่ config/kitchenOps.js)
//   1 บิล = 1 แถวในสมุด (kind "utility") · แก้ได้ ลบได้ (ลบ = ซ่อน ย้อนดูได้ในฐานข้อมูล)
// ============================================================

import { h } from "../../utils/dom.js";
import { UTILITY_KINDS, utilityKind } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, monthLabel, monthShort, fmtBaht, fmtQty, who, statusNotes, banner, formBox, heading, groupHead, section, box, qty, field, textInput, dateInput, selectInput, editButton, confirmButton, primaryButton, textButton, foot, empty, loadingBox } from "./ui.js";

const MONTHS_BACK = 400;   // วันย้อนหลังที่ดึงมาแสดง (ประมาณ 13 เดือน)
const blank = () => ({ id: null, source: UTILITY_KINDS[0].id, period: svc.bangkokToday().slice(0, 7), amount: "", units: "", log_date: svc.bangkokToday(), note: "" });
const st = { rows: null, meta: { fresh: true }, form: blank(), saving: false, seq: 0 };

export function billsBody(ctx) {
  const root = h("div", { class: "o-page" });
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

  const saveText = () => (f.id ? "บันทึกการแก้ไข" : "บันทึก" + utilityKind(f.source).name + " " + monthShort(f.period, { withYear: true }));
  const save = primaryButton(st.saving ? "กำลังบันทึก…" : saveText(), async () => {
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

  // ป้ายหัว: เดือนนี้ยังไม่ได้จดอะไรบ้าง
  const ymNow = today.slice(0, 7), miss = UTILITY_KINDS.filter((k) => !(st.rows || []).some((r) => r.source === k.id && periodOf(r) === ymNow));
  kids.push(banner("bills", { title: st.rows == null ? "ค่าน้ำ ค่าไฟ" : miss.length ? monthShort(ymNow) + " ยังไม่ได้จด\n" + miss.map((k) => k.name).join(" ") : monthShort(ymNow) + " จดครบแล้ว", text: "ได้บิลมาแล้วจดทันที สิ้นเดือนจะได้เห็นว่าเดือนไหนพุ่ง" }));

  // เดือนของบิล: เดือนนี้ + ย้อนหลัง 12 เดือน + เดือนหน้าเมื่อใกล้สิ้นเดือน (+ เดือนของแถวที่กำลังแก้)
  const next = svc.addDays(today, 31).slice(0, 7), months = [...new Set([next, ...Array.from({ length: 13 }, (_, i) => svc.monthStart(today, i).slice(0, 7)), f.period])].sort().reverse();
  const formCard = formBox(f.id && h("h2", { class: "o-h2" }, "แก้บิลที่จดไว้"),
    h("div", { class: "o-kinds", role: "group", "aria-label": "ชนิดบิล" }, UTILITY_KINDS.map((k, i) => { const on = f.source === k.id;
      return h("button", { type: "button", class: (i % 2 ? "o-amber" : "o-blue") + (on ? " on" : ""), "aria-pressed": on ? "true" : "false", onClick: () => { f.source = k.id; f._dupOk = false; paint(root, ctx); } }, h("i", { "aria-hidden": "true" }, k.icon), k.name); })),
    field("จำนวนเงิน (บาท)", textInput({ value: f.amount, numeric: true, placeholder: "0", cls: "big", onInput: (v) => { f.amount = v; } })).node,
    h("div", { class: "o-two" },
      field("บิลของเดือน", selectInput({ value: f.period, options: months.map((m) => ({ v: m, t: monthShort(m, { withYear: true }) })), onChange: (v) => { f.period = v; f._dupOk = false; save.textContent = saveText(); } })).node,
      field("หน่วยที่ใช้", textInput({ value: f.units, numeric: true, placeholder: "ไม่รู้เว้นว่าง", onInput: (v) => { f.units = v; } })).node),
    field("วันที่จ่าย", dateInput({ value: f.log_date, max: today, onChange: (v) => { f.log_date = v; } })).node,
    field("หมายเหตุ", textInput({ value: f.note, placeholder: "เช่น เลขมิเตอร์ จ่ายผ่านแอป", onInput: (v) => { f.note = v; } })).node,
    save, f.id && textButton("ยกเลิกการแก้ไข", () => { st.form = blank(); paint(root, ctx); }));
  if (f.id) formCard.classList.add("edit");
  kids.push(formCard);

  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  const byMonth = new Map();
  for (const r of st.rows) { const k = periodOf(r); (byMonth.get(k) || byMonth.set(k, []).get(k)).push(r); }
  kids.push(section(heading("บิลที่จดไว้"), !st.rows.length && empty({ title: "ยังไม่มีบิล", sub: "จดบิลแรกจากด้านบน แล้วยอดรวมแต่ละเดือนจะขึ้นตรงนี้" }),
    [...byMonth.keys()].sort().reverse().map((ym) => { const rows = byMonth.get(ym), total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
      return h("div", null, groupHead(monthLabel(ym), "รวม " + fmtBaht(total) + " บาท"), box(rows.map((r) => {
        const k = utilityKind(r.source), name = k.name + " " + monthShort(ym, { withYear: true });
        return h("div", { class: "o-row o-hist" },
          h("div", { class: "o-main" }, h("b", null, k.icon + " " + k.name), h("span", { class: "o-s" }, ["จ่าย " + dayLabel(r.log_date, { short: true }), r.qty != null && "ใช้ " + fmtQty(r.qty) + " หน่วย", r.by_name, r.note].filter(Boolean).join(" · "))),
          qty(fmtBaht(r.amount), "บาท"),
          editButton("แก้ " + name, () => {
            st.form = { id: r.id, source: r.source, period: periodOf(r), amount: String(Number(r.amount)), units: r.qty == null ? "" : String(Number(r.qty)), log_date: r.log_date, note: r.note || "" };
            paint(root, ctx); window.scrollTo(0, 0);
          }),
          confirmButton({ aria: "ลบ " + name, onConfirm: async () => {
            await svc.voidLog({ ...r, by_name: who(ctx) });
            ctx.toast && ctx.toast("ลบแล้ว");
            if (st.form.id === r.id) st.form = blank();
            if (root.isConnected) reload(root, ctx);
          } }));
      }))); }),
    foot("แยกจากหน้าบัญชีเดิมของแอป · เพิ่มชนิดอื่น (ค่าเช่า ค่าเน็ต) แจ้งให้เพิ่มได้")));
  root.replaceChildren(...kids);
}
