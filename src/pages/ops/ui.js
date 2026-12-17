// ============================================================
// pages/ops/ui.js — ชิ้นส่วนหน้าจอที่ 6 แท็บงานครัวใช้ร่วมกัน (ไม่มีข้อมูล ไม่เรียกฐานข้อมูล)
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note } from "../../components/components.js";

const DOW = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์"];
const MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const MON_FULL = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

// "2026-12-11" → "วันศุกร์ 11 ธ.ค." · short → "11 ธ.ค."
export function dayLabel(iso, { short } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "–";
  const [y, m, d] = iso.split("-").map(Number);
  const s = d + " " + MON[m - 1];
  return short ? s : "วัน" + DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + " " + s;
}
// "2026-12" → "ธันวาคม 2569"
export function monthLabel(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ""));
  return m ? MON_FULL[Number(m[2]) - 1] + " " + (Number(m[1]) + 543) : String(ym || "–");
}
export const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

// ตัวเลขจำนวน: ไม่เกิน 3 ตำแหน่ง ตัดศูนย์ท้าย · null → "–"
export const fmtQty = (n, dp = 3) => (n == null || !Number.isFinite(Number(n)) ? "–" : Number(n).toLocaleString("en-US", { maximumFractionDigits: dp }));
export const fmtBaht = (n) => (n == null || !Number.isFinite(Number(n)) ? "–" : Number(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }));

export const who = (ctx) => (ctx.user && ctx.user.name ? ctx.user.name : ctx.role === "owner" ? "เจ้าของ" : "พนักงาน");

// แถบสถานะ: ออฟไลน์ / มีของค้างส่ง / มีแถวที่ระบบไม่รับ
export function statusNotes({ fresh, at, pending, rejected }) {
  const out = [];
  if (pending) out.push(note("มี " + pending + " รายการยังส่งไม่ถึงระบบ (เน็ตหลุด) · เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อเปิดหน้านี้ตอนมีเน็ต", { amber: true }));
  if (rejected) out.push(note("มี " + rejected + " รายการที่ระบบไม่รับ (ข้อมูลผิดรูปแบบ) · แจ้งเจ้าของร้าน", { amber: true }));
  if (fresh === false) out.push(note(at ? "ต่อเน็ตไม่ได้ · กำลังแสดงข้อมูลที่เก็บไว้ในเครื่อง (" + dayLabel(String(at).slice(0, 10), { short: true }) + ")" : "ต่อเน็ตไม่ได้ · ยังไม่มีข้อมูลในเครื่อง", { amber: true }));
  return out;
}

// การ์ดหัวข้อ
export function card({ icon, title, right, hint, cls }, ...kids) {
  return h("div", { class: "kc-card" + (cls ? " " + cls : "") },
    (title || icon) && h("div", { class: "kc-head" }, icon && h("span", { class: "kc-ic" }, icon), h("span", null, title), right != null && h("span", { class: "kc-n" }, right)),
    hint && h("div", { class: "kc-hint" }, hint),
    kids);
}

// ช่องกรอก (มีป้ายกำกับ) — คืน { node, input }
export function field(label, input, { hint } = {}) {
  const node = h("label", { class: "ops-field" }, h("span", { class: "ops-label" }, label), input, hint && h("span", { class: "ops-hint" }, hint));
  return { node, input };
}
export function textInput({ value = "", placeholder = "", onInput, numeric, cls } = {}) {
  const inp = h("input", { type: "text", class: "input ops-input" + (cls ? " " + cls : ""), value: value == null ? "" : String(value), placeholder, inputMode: numeric ? "decimal" : null });
  inp.addEventListener("input", () => {
    if (numeric) { const v = inp.value.replace(/[^0-9.]/g, ""); if (v !== inp.value) inp.value = v; }
    onInput && onInput(inp.value);
  });
  return inp;
}
export function dateInput({ value, max, onChange, type = "date" } = {}) {
  const inp = h("input", { type, class: "input ops-input", value: value || "" });
  if (max) inp.max = max;
  inp.addEventListener("change", () => { if (inp.value) onChange && onChange(inp.value); });
  return inp;
}
// options: [{ v, t, group? }]
export function selectInput({ value, options = [], onChange } = {}) {
  const sel = h("select", { class: "input ops-input" });
  const groups = {};
  for (const o of options) {
    const opt = h("option", { value: o.v }, o.t);
    if (String(o.v) === String(value == null ? "" : value)) opt.selected = true;
    if (o.group) { (groups[o.group] || (groups[o.group] = sel.appendChild(h("optgroup", { label: o.group })))).appendChild(opt); }
    else sel.appendChild(opt);
  }
  sel.addEventListener("change", () => onChange && onChange(sel.value));
  return sel;
}
// แถวปุ่มเลือก (เลือกได้ 1) options: [{ v, t }]
export function chips({ value, options = [], onChange, wrap = true } = {}) {
  return h("div", { class: wrap ? "ops-chips" : "chip-row" }, options.map((o) => h("button", {
    type: "button", class: "chip" + (String(value) === String(o.v) ? " active" : ""), onClick: () => onChange && onChange(o.v),
  }, o.t)));
}
// ปุ่มลบแบบกด 2 ครั้ง (กันลบพลาด · ไม่ใช้กล่องถามของเบราว์เซอร์)
export function confirmButton({ label = "ลบ", confirm = "กดอีกครั้งเพื่อลบ", onConfirm } = {}) {
  let armed = false, timer = null;
  const btn = h("button", { type: "button", class: "btn ops-del" }, pi("trash", 15), label);
  btn.addEventListener("click", () => {
    if (!armed) {
      armed = true; btn.classList.add("armed"); btn.replaceChildren(pi("alert", 15), confirm);
      timer = setTimeout(() => { armed = false; btn.classList.remove("armed"); btn.replaceChildren(pi("trash", 15), label); }, 3500);
      return;
    }
    clearTimeout(timer); btn.disabled = true; onConfirm && onConfirm();
  });
  return btn;
}
export function primaryButton(label, onClick, { icon = "check" } = {}) {
  return h("button", { type: "button", class: "btn btn-primary btn-block kc-save", onClick }, pi(icon, 16), label);
}
export function softButton(label, onClick, { icon } = {}) {
  return h("button", { type: "button", class: "btn btn-soft btn-block", onClick }, icon && pi(icon, 15), label);
}
export const foot = (text) => h("div", { class: "prep-foot" }, text);
export const loadingBox = (text = "กำลังโหลด…") => h("div", { class: "ops-loading" }, text);
