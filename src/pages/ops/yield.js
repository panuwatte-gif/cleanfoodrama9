// ============================================================
// pages/ops/yield.js — "ใช้จริงเทียบสูตร" (ของหายเกินสูตร / yield loss) แยกรายวัตถุดิบ
//   ใช้ตัวเลขชุดเดียวกับที่ระบบใช้ปรับตัวหัก (ฐานข้อมูล: rama9_kitchen_periods) — ไฟล์นี้แค่แสดง
//   1 แท่ง = 1 ช่วงระหว่างการนับสองครั้ง · สูงเท่าเส้นประ = ใช้เท่าสูตรพอดี
//   ช่วงที่ "ของหายจริง" ติดลบ = มีของเข้าที่ไม่ได้บันทึก → ไม่เอามาคิด (แสดงเป็นแท่งจาง มีเครื่องหมาย ?)
// ============================================================
import { h } from "../../utils/dom.js";
import { YIELD_VIEW } from "../../config/kitchenOps.js";
import { dayLabel, fmtQty, heading, section, box, foldRow, kv, foot } from "./ui.js";

const BAR_H = 84, LABEL_H = 18;   // ความสูงแท่ง / แถบวันที่ใต้แท่ง (px) — ต้องตรงกับ css/ops.css (.o-ytrack, .o-ybar small)
const num = (v) => Number(v) || 0;
const pctOf = (ratio) => Math.round((ratio - 1) * 100);
const signed = (p) => (p > 0 ? "+" : "") + p + "%";
const toneOf = (p) => (Math.abs(p) <= YIELD_VIEW.okPct ? "ok" : p > 0 ? "over" : "under");

// สรุปของวัตถุดิบ 1 ตัวจากรอบนับทั้งหมด (เรียงเก่า→ใหม่ ตัดเหลือ maxPeriods รอบล่าสุด)
export function yieldOf(itemId, periods) {
  const ps = periods.filter((p) => p.item_id === itemId && num(p.use_sys) > 0).sort((a, b) => (a.d1 < b.d1 ? -1 : 1)).slice(-YIELD_VIEW.maxPeriods);
  const good = ps.filter((p) => num(p.actual) >= 0);
  const sys = good.reduce((s, p) => s + num(p.use_sys), 0), act = good.reduce((s, p) => s + num(p.actual), 0);
  return { ps, good: good.length, bad: ps.length - good.length, ratio: good.length && sys > 0 ? act / sys : null, sys, act };
}

// กราฟแท่งของวัตถุดิบ 1 ตัว
export function yieldChart(y, unit) {
  if (!y.ps.length) return null;
  const top = Math.max(YIELD_VIEW.minScale, ...y.ps.map((p) => (num(p.actual) >= 0 ? num(p.actual) / num(p.use_sys) : 0)));
  const bars = y.ps.map((p) => {
    const ok = num(p.actual) >= 0, r = ok ? num(p.actual) / num(p.use_sys) : 0, pc = pctOf(r);
    return h("div", { class: "o-ybar" + (ok ? " " + toneOf(pc) : " bad"), title: dayLabel(p.d0, { short: true }) + " → " + dayLabel(p.d1, { short: true }) },
      h("span", null, ok ? signed(pc) : "?"),
      h("div", { class: "o-ytrack", style: { height: BAR_H + "px" } }, h("i", { style: { height: (ok ? Math.max(3, (r / top) * 100) : 30) + "%" } })),
      h("small", null, dayLabel(p.d1, { short: true })));
  });
  return h("div", { class: "o-yield" },
    h("div", { class: "o-ybars" }, h("em", { style: { bottom: (LABEL_H + BAR_H / top) + "px" } }), ...bars),
    y.ratio != null && kv("รวม " + y.good + " รอบ · หายจริง " + fmtQty(y.act, 2) + " " + unit + " · สูตรคิด " + fmtQty(y.sys, 2) + " " + unit, signed(pctOf(y.ratio))),
    y.bad > 0 && h("p", { class: "o-hint" }, y.bad + " รอบมีของเข้าที่ไม่ได้บันทึก (แท่ง ?) ไม่ได้เอามาคิด"));
}

// การ์ดสรุปทุกวัตถุดิบ (เจ้าของ) — เรียงจากคลาดมากสุด
export function yieldSection(rows, periods, state, repaint) {
  const list = rows.filter((r) => r.has_use_src).map((r) => ({ r, y: yieldOf(r.item_id, periods) })).filter((x) => x.y.ps.length)
    .sort((a, b) => Math.abs((b.y.ratio ?? 1) - 1) - Math.abs((a.y.ratio ?? 1) - 1));
  if (!list.length) return null;
  return section(heading("ใช้จริงเทียบสูตร", "ของที่หายไประหว่างนับสองครั้ง เทียบกับที่สูตรคิดจากยอดขาย · +20% = ใช้จริงมากกว่าสูตร 20%"),
    box(list.map(({ r, y }) => {
      const open = state.yOpen === r.item_id, pc = y.ratio == null ? null : pctOf(y.ratio);
      return foldRow({ open, onToggle: () => { state.yOpen = open ? null : r.item_id; repaint(); }, title: r.name,
        sub: y.ratio == null ? "ของเข้าลงไม่ครบทุกรอบ ยังคิดไม่ได้" : y.good + " รอบนับ" + (y.bad ? " · อีก " + y.bad + " รอบของเข้าไม่ครบ" : ""),
        subCls: y.ratio == null ? "warn" : null,
        right: h("span", { class: "o-qty md o-ypct " + (pc == null ? "" : toneOf(pc)) }, h("b", null, pc == null ? "?" : signed(pc))),
        detail: open && yieldChart(y, r.unit) });
    })),
    foot("ตัวเลขนี้รวมทุกสาเหตุ: ตักเกิน ของเสียที่ไม่ได้ลง ตัดแต่งทิ้ง และของเข้าที่ไม่ได้ลง · ลงของเข้าให้ครบ ตัวเลขถึงจะเชื่อได้ · ดูย้อนหลังได้ " + YIELD_VIEW.lookbackNote));
}
