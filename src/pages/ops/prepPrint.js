// ============================================================
// pages/ops/prepPrint.js — "ตารางติดผนัง" A4 หน้าเดียว ขาวดำ ของหน้าเตรียมของ
//   วาดจากข้อมูลชุดเดียวกับที่โชว์บนจอ (prepTab.js ส่งมาให้) → ตัวเลขบนกระดาษตรงกับแอปเสมอ ณ วันที่พิมพ์
//   ไฟล์นี้มีแค่การจัดหน้า + สั่งพิมพ์ · ไม่มีสูตร ไม่ดึงข้อมูลเอง · หน้าตาอยู่ที่ css/ops.css (ส่วน .o-print)
//   d = { printed, finished:[{name,g,meat}], meat:[{name,g}], thaw:[{name,target,min}], steps:[[หัว,ข้อความ]], skip:[ชื่อ] }
// ============================================================

import { h } from "../../utils/dom.js";

const grams = (g) => Math.round(Number(g) || 0).toLocaleString("en-US");
const sum = (a, f) => a.reduce((t, x) => t + (Number(f(x)) || 0), 0);
// "อกไก่อบ (เทอริยากิ/แจ่ว)" → ["อกไก่อบ", "เทอริยากิ / แจ่ว"]
const splitName = (name) => { const m = /^(.+?)\s*\((.+)\)$/.exec(name); return m ? [m[1], m[2].replace(/\//g, " / ")] : [name, ""]; };

const big = (g) => h("td", { class: "p-g" }, grams(g), h("small", null, "กรัม"));
const nameCell = (name, small, keepFull) => { const [main, extra] = keepFull ? [name, ""] : splitName(name);
  return h("td", null, h("div", { class: "p-nm" }, main), [extra, small].filter(Boolean).map((t) => h("div", { class: "p-nt" }, t))); };

// กล่อง 1 ส่วน: เลขข้อ หัวข้อ บรรทัดอธิบาย แล้วตาราง
function part(no, title, sub, note, heads, rows, total) {
  return h("div", { class: "p-sec" },
    h("div", { class: "p-sh" }, h("span", { class: "p-no" }, String(no)), h("span", { class: "p-st" }, title, sub && h("span", null, sub))),
    note && h("div", { class: "p-sn" }, note),
    h("table", null,
      h("tr", null, heads.map((t, i) => h("th", { class: i ? "p-r" : "" }, t))),
      rows,
      h("tr", { class: "p-tot" }, h("td", null, "รวม"), h("td", { class: "p-r" }, grams(total) + " กรัม"), heads.slice(2).map(() => h("td", null)))));
}

export function prepSheet(d) {
  const kids = [], hasMin = d.thaw.some((x) => x.min != null);
  let no = 1;
  kids.push(h("div", { class: "p-head" }, h("h1", null, "ครัวพระราม9 · เตรียมของประจำวัน"),
    h("div", { class: "p-sub" }, "ตัวเลขทั้งหมดเป็น ", h("b", null, "กรัมเนื้อ"), " · ชั่งทุกครั้ง · ของเก่าวางหน้า ใช้ก่อน · ตัวเลขในแอปไม่ตรงกับแผ่นนี้ ให้ยึดแอป")));

  const cols = [];
  if (d.finished.length) cols.push(part(no++, "ผัดให้เสร็จก่อน " + d.by, "ออเดอร์มา ตักเสิร์ฟได้เลย", "ทำเท่านี้พอ ไม่ทำเผื่อ · ต้องขายหมดในวัน ไม่เก็บข้ามคืน", ["เมนู", "กรัมเนื้อ"],
    d.finished.map((f) => h("tr", null, nameCell(f.name, "ใช้" + f.meat + "สุก", true), big(f.g))), sum(d.finished, (f) => f.g)));
  if (d.meat.length) cols.push(part(no++, "เนื้อสุก ยังไม่ใส่ซอส", "ต้องมีเท่านี้ตอนเปิดร้าน", "มีของสุกเหลือจากเมื่อวาน = ทำเพิ่มแค่ส่วนที่ขาด", ["เนื้อ", "ต้องมี"],
    d.meat.map((x) => h("tr", null, nameCell(x.name), big(x.g))), sum(d.meat, (x) => x.g)));
  if (cols.length) kids.push(h("div", { class: "p-row" }, cols.map((c) => h("div", { class: "p-col" }, c))));

  if (d.thaw.length) kids.push(part(no++, "ของละลายในตู้เย็น", hasMin ? "ปิดร้านเติมให้ครบ · ระหว่างวันตัวไหนเหลือไม่ถึงครึ่ง เอาออกมาเติมให้ครบ" : "ปิดร้านเติมให้ครบตามตัวเลข",
    "เอาออกจากช่องแข็งเท่าที่ขาด ให้ของในตู้ครบตามตัวเลข · ใช้ถุงเก่าก่อน", hasMin ? ["เนื้อ", "ต้องมีในตู้", "เหลือไม่ถึงเท่านี้ = เติม"] : ["เนื้อ", "ต้องมีในตู้"],
    d.thaw.map((x) => h("tr", null, nameCell(x.name), big(x.target), hasMin && h("td", { class: "p-half" }, x.min != null ? grams(x.min) + " กรัม" : ""))), sum(d.thaw, (x) => x.target)));

  if (d.steps.length) kids.push(h("div", { class: "p-steps" }, d.steps.map(([a, b]) => h("div", { class: "p-step" }, h("b", null, a), String(b).split(" · ").map((t) => h("div", null, t))))));
  kids.push(h("div", { class: "p-foot" },
    d.skip.length > 0 && h("div", null, h("b", null, "ไม่ทำล่วงหน้า ผัดตอนสั่ง: "), d.skip.join(" · ")),
    h("div", null, h("b", null, "ข้าว: "), "ดูจำนวนที่ต้องหุงของวันนี้ในแอป หน้าเตรียมของ", h("br"), "ตัวเลขชุดนี้พิมพ์จากแอป" + d.printed + (d.basedOn ? " · " + d.basedOn : ""))));
  return h("div", { class: "o-print" }, h("div", { class: "p-page" }, kids));
}

// สั่งพิมพ์: วางแผ่นไว้ใต้ body (บนจอมองไม่เห็น) → หน้าต่างพิมพ์ของเครื่องเห็นเฉพาะแผ่นนี้ → พิมพ์เสร็จ/ยกเลิก เก็บออก
export function printPrepSheet(d) {
  document.querySelectorAll("body > .o-print").forEach((x) => x.remove());
  const el = prepSheet(d);
  document.body.appendChild(el);
  document.body.classList.add("o-printing");
  const done = () => { window.removeEventListener("afterprint", done); document.body.classList.remove("o-printing"); el.remove(); };
  window.addEventListener("afterprint", done);
  window.print();
}
