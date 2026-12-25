// ============================================================
// pages/ops/ui.js — ชิ้นส่วนหน้าจอที่ทุกแท็บงานครัวใช้ร่วมกัน (ไม่มีข้อมูล ไม่เรียกฐานข้อมูล)
//   หน้าตาอยู่ที่ css/ops.css (คลาสขึ้นต้น o-) · รูปและสีป้ายหัวอยู่ที่ config/opsLook.js
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { img, BANNER, ALL_GROUPS, groupImg } from "../../config/opsLook.js";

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
// "2026-12" → "ธ.ค." · withYear → "ธ.ค. 2569"
export function monthShort(ym, { withYear } = {}) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ""));
  return m ? MON[Number(m[2]) - 1] + (withYear ? " " + (Number(m[1]) + 543) : "") : String(ym || "–");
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

// ---------- รูป / ป้ายหัว / หัวข้อ ----------
export const pic = (name, w, hh, cls) => h("img", { src: img(name), alt: "", class: cls || "", style: { width: w + "px", height: hh + "px", objectFit: "contain", flex: "none" } });

// ป้ายหัวหน้าจอ: key = ชื่อใน BANNER (config/opsLook.js) · title ใส่ \n เพื่อขึ้นบรรทัดใหม่
export function banner(key, { title, text, small } = {}) {
  const b = BANNER[key];
  return h("section", { class: "o-banner o-" + b.tone, style: { paddingRight: b.pad + "px" } },
    h("h1", { class: "o-h1" + (small ? " sm" : "") }, title),
    text && h("p", null, text),
    h("img", { src: img(b.img), alt: "", style: { width: b.w + "px", height: b.h + "px", right: b.right + "px", bottom: (b.bottom || 0) + "px" } }));
}
export const nb = (...kids) => h("span", { class: "o-nb" }, ...kids);   // ข้อความที่ห้ามตัดกลางบรรทัด

// หัวข้อใหญ่ของแต่ละส่วน
export const heading = (title, sub) => h("div", null, h("h2", { class: "o-h2" }, title), sub && h("p", { class: "o-sub" }, sub));
// หัวกลุ่มเล็ก: ชื่อซ้าย ตัวเลขขวา (ใช้กับวันที่ / เดือน)
export const groupHead = (title, right) => h("div", { class: "o-ghead" }, h("h2", { class: "o-h3" }, title), right != null && h("span", null, right));
export const section = (...kids) => h("section", { class: "o-sec" }, ...kids);
// กล่องขาว: box = รายการเรียงกันมีเส้นคั่น · formBox = ฟอร์ม
export const box = (...kids) => h("div", { class: "o-box" }, ...kids);
export const formBox = (...kids) => h("section", { class: "o-box o-form" }, ...kids);
export const foot = (...text) => h("p", { class: "o-foot" }, ...text);
export const loadingBox = (text = "กำลังโหลด…") => h("div", { class: "o-loading", role: "status" }, pic("sprout-happy", 64, 86), text);
export const empty = ({ title, sub, action } = {}) => h("div", { class: "o-empty" }, pic("sprout-happy", 64, 86), h("div", null, h("b", null, title), sub && h("div", null, sub), action));
// แถบข้อความ: tone = info | warn
export const note = (text, { tone = "info", action } = {}) => h("div", { class: "o-note " + tone }, h("div", null, text), action);

// แถบสถานะ: ออฟไลน์ / มีของค้างส่ง / มีแถวที่ระบบไม่รับ
export function statusNotes({ fresh, at, pending, rejected }) {
  const out = [], warn = (t) => out.push(note(t, { tone: "warn" }));
  if (pending) warn("มี " + pending + " รายการยังส่งไม่ถึงระบบ (เน็ตหลุด) · เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อเปิดหน้านี้ตอนมีเน็ต");
  if (rejected) warn("มี " + rejected + " รายการที่ระบบไม่รับ (ข้อมูลผิดรูปแบบ) · แจ้งเจ้าของร้าน");
  if (fresh === false) warn(at ? "ต่อเน็ตไม่ได้ · กำลังแสดงข้อมูลที่เก็บไว้ในเครื่อง (" + dayLabel(String(at).slice(0, 10), { short: true }) + ")" : "ต่อเน็ตไม่ได้ · ยังไม่มีข้อมูลในเครื่อง");
  return out;
}

// ---------- ตัวเลือก ----------
// แถบเลือก 1 อย่าง · options: [{ v, t, s? }] (s = บรรทัดเล็กใต้ชื่อ)
export function seg({ value, options = [], onChange, label } = {}) {
  const two = options.some((o) => o.s);
  return h("div", { class: "o-seg" + (two ? " two" : ""), role: "group", "aria-label": label, style: { gridTemplateColumns: "repeat(" + options.length + ", minmax(0, 1fr))" } },
    options.map((o) => { const on = String(value) === String(o.v); return h("button", { type: "button", class: on ? "on" : "", "aria-pressed": on ? "true" : "false", onClick: () => onChange && onChange(o.v) }, h("span", null, o.t), o.s && h("small", null, o.s)); }));
}
// เลือกหมวดจากรูป · groups = ชื่อหมวดตามลำดับ (เติม "ทุกหมวด" ให้เอง) · badge(ชื่อ) = ตัวเลขมุมรูป (ไม่มี = ไม่โชว์)
export function groupPicker({ value, groups = [], onChange, badge } = {}) {
  return h("div", { class: "o-box o-groups", role: "group", "aria-label": "เลือกหมวด" }, [...groups, ALL_GROUPS].map((g) => {
    const on = g === value, n = badge && g !== ALL_GROUPS ? badge(g) : 0;
    return h("button", { type: "button", class: on ? "on" : "", "aria-pressed": on ? "true" : "false", onClick: () => onChange && onChange(g) }, pic(groupImg(g), 40, 34), h("span", null, g), n ? h("i", { class: "o-badge", "aria-label": "กรอกแล้ว " + n }, String(n)) : null);
  }));
}
// หมวดที่เลือกไว้ยังมีอยู่ไหม · ไม่มี = หมวดแรก
export const validGroup = (cur, groups) => (cur === ALL_GROUPS || groups.includes(cur) ? cur : groups[0] || ALL_GROUPS);
export { ALL_GROUPS };

// ---------- แถว ----------
export const chev = (open) => { const s = pi("chevd", 18, 2.4); s.classList.add("o-chev"); if (open) s.classList.add("open"); return s; };
export const qty = (n, unit, cls) => h("span", { class: "o-qty" + (cls ? " " + cls : "") }, h("b", null, n), unit && " ", unit && h("small", null, unit));
// แถวที่กดแล้วกางรายละเอียด
export function foldRow({ open, onToggle, title, sub, subCls, right, detail }) {
  return h("div", { class: "o-row o-fold" },
    h("button", { type: "button", "aria-expanded": open ? "true" : "false", onClick: onToggle }, h("span", { class: "o-main" }, h("b", null, title), sub && h("span", { class: "o-s " + (subCls || "") }, sub)), right, chev(open)),
    open && h("div", { class: "o-detail" }, detail));
}
export const kv = (k, v, cls) => h("div", { class: "o-kv" + (cls ? " " + cls : "") }, h("span", null, k), v != null && h("b", null, v));
// กล่องพับ (ปิดไว้ก่อน)
export const more = (title, ...kids) => h("details", { class: "o-more" }, h("summary", null, title, chev(false)), h("div", null, ...kids));

// ---------- ช่องกรอก ----------
export function field(label, input, { hint } = {}) {
  return { node: h("label", { class: "o-field" }, h("span", null, label), input, hint && h("small", null, hint)), input };
}
export function textInput({ value = "", placeholder = "", onInput, numeric, cls, label } = {}) {
  const inp = h("input", { type: "text", class: "o-input" + (cls ? " " + cls : ""), value: value == null ? "" : String(value), placeholder, inputMode: numeric ? "decimal" : null, "aria-label": label });
  inp.addEventListener("input", () => {
    if (numeric) { const v = inp.value.replace(/[^0-9.]/g, ""); if (v !== inp.value) inp.value = v; }
    onInput && onInput(inp.value);
  });
  return inp;
}
export function dateInput({ value, max, onChange, label } = {}) {
  const inp = h("input", { type: "date", class: "o-input", value: value || "", "aria-label": label });
  if (max) inp.max = max;
  inp.addEventListener("change", () => { if (inp.value) onChange && onChange(inp.value); });
  return inp;
}
// options: [{ v, t, group? }]
export function selectInput({ value, options = [], onChange } = {}) {
  const sel = h("select", { class: "o-input" });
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
// ช่องกรอกจำนวนในแถว (นับสต๊อก / ชั่งของที่เหลือ) · clean = ตัวกรองตัวอักษร
export function qtyInput({ value, placeholder = "–", label, clean, isBad, onInput, whole }) {
  const inp = h("input", { type: "text", inputMode: whole ? "numeric" : "decimal", class: "o-input o-num", value: value || "", placeholder, "aria-label": label });
  const mark = () => { inp.classList.toggle("filled", Boolean(inp.value)); inp.classList.toggle("bad", Boolean(inp.value) && Boolean(isBad && isBad(inp.value))); };
  inp.addEventListener("input", () => { const v = clean(inp.value); if (v !== inp.value) inp.value = v; mark(); onInput(v); });
  mark();
  return inp;
}
export const switchBtn = (on, label, onChange) => h("button", { type: "button", role: "switch", class: "o-switch" + (on ? " on" : ""), "aria-checked": on ? "true" : "false", "aria-label": label, onClick: () => onChange(!on) }, h("i", null));

// ---------- ปุ่ม ----------
export const primaryButton = (label, onClick) => h("button", { type: "button", class: "o-btn", onClick }, label);
export const softButton = (label, onClick) => h("button", { type: "button", class: "o-btn soft", onClick }, label);
export const textButton = (label, onClick) => h("button", { type: "button", class: "o-btn text", onClick }, label);
export const editButton = (label, onClick) => h("button", { type: "button", class: "o-icon", "aria-label": label, onClick }, pi("edit", 19));
// ปุ่มลบแบบกด 2 ครั้ง (กันลบพลาด · ไม่ใช้กล่องถามของเบราว์เซอร์)
export function confirmButton({ label = "ลบ", confirm = "กดลบ", aria, onConfirm } = {}) {
  let armed = false, timer = null;
  const btn = h("button", { type: "button", class: "o-del", "aria-label": aria }, label);
  btn.addEventListener("click", () => {
    if (!armed) {
      armed = true; btn.classList.add("armed"); btn.textContent = confirm; if (aria) btn.setAttribute("aria-label", aria + " กดอีกครั้งเพื่อยืนยัน");
      timer = setTimeout(() => { armed = false; btn.classList.remove("armed"); btn.textContent = label; if (aria) btn.setAttribute("aria-label", aria); }, 3500);
      return;
    }
    clearTimeout(timer); btn.disabled = true; onConfirm && onConfirm();
  });
  return btn;
}

// ---------- หน้าย่อย (ชั่งของ / ตั้งค่า / แก้รายการ) ----------
// ซ่อน/แสดงแถบแท็บด้านบน: เรียกทุกครั้งที่วาดเนื้อหาแท็บ (หน้า pages/prep.js อ่านค่าเดียวกันตอนวาดครั้งแรก)
export function setSub(root, on) {
  root.dataset.sub = on ? "1" : "";
  const page = root.closest(".ops2"); if (page) page.classList.toggle("in-sub", on);
}
export const subHead = (backText, onBack, title, text) => h("header", { class: "o-subhead" },
  h("button", { type: "button", onClick: onBack }, pi("arrowl", 20, 2.4), backText), h("h1", { class: "o-h1" }, title), text && h("p", null, text));
