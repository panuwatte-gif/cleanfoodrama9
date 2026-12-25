// ============================================================
// pages/ops/menuSales.js — แท็บ "ขายรายเมนู" (อ่านอย่างเดียว)
//   ดูว่าเมนูไหนออกบ่อย ทั้งช่วงเร่งด่วนและทั้งวัน เพื่อตัดสินใจว่าเมนูไหนควรทำไว้ล่วงหน้า
//   ทุกตัวเลข = "เฉลี่ยต่อวันที่เปิดขาย" ของช่วงที่เลือก (ไม่ใช่ยอดรวม) · จบที่เมื่อวาน
//   ตัดออเดอร์ของเจ้าของ/เพื่อน/พนักงานออกแล้วที่ฐานข้อมูล (รายชื่ออยู่ที่ rama9_kitchen_setting → sales_exclude)
//   ช่วงเร่งด่วนใช้ค่าเดียวกับแท็บเตรียมของ (เจ้าของตั้งได้) · ปุ่ม/จำนวนวัน แก้ที่ config/kitchenOps.js (MENU_SALES)
//   สูตรคำนวณทั้งหมดอยู่ที่ services/menuSalesService.js
// ============================================================

import { h } from "../../utils/dom.js";
import { MENU_SALES } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { cachedPrepView } from "../../services/prepViewService.js";
import { buildMenuModel, menuSeries, storeList, DAY_TYPES } from "../../services/menuSalesService.js";
import { dayLabel, statusNotes, banner, heading, section, box, seg, selectInput, field, foot, empty, loadingBox, softButton } from "./ui.js";

const st = { raw: null, failed: false, meta: { fresh: true }, range: MENU_SALES.defaultRange, store: "all", dayType: "all", sort: "p", open: null, showAll: false, seq: 0, h1: 10, h2: 13 };
const f1 = (n) => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// ชื่อเมนูบน Grab บางร้านมีขีดคั่น "| |" ค้างอยู่ → แสดงเป็นจุดคั่นเดียว (ข้อมูลจริงไม่ถูกแก้)
const menuLabel = (m) => String(m || "").replace(/\s*\|[\s|]*/g, " · ").replace(/( · )+$/, "").replace(/^( · )+/, "").trim();
const storeShort = (name) => { const s = MENU_SALES.stores.find((x) => String(name).includes(x.match)); return s ? s.t : name; };

export function menuSalesBody(ctx) {
  const root = h("div", { class: "o-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday();
  const rule = cachedPrepView().rule || {};
  st.h1 = Number(rule.primeFrom) || 10; st.h2 = Number(rule.primeTo) || 13;
  const back = Math.max(...MENU_SALES.ranges) * 2;               // ช่วงที่เลือก + ช่วงก่อนหน้าไว้เทียบ
  const r = await svc.fetchMenuSales(svc.addDays(today, -back), svc.addDays(today, -1), st.h1, st.h2);
  if (my !== st.seq) return;
  st.raw = r.data && Array.isArray(r.data.rows) ? r.data : null;
  st.failed = !st.raw; st.meta = { fresh: r.fresh, at: r.at };
  if (root.isConnected) paint(root, ctx);
}

// กราฟแท่งรายวัน: เข้ม = ช่วงเร่งด่วน · อ่อน = เวลาอื่น · จาง = นอกช่วงที่เลือก
function bars(data, small) {
  const top = Math.max(1, ...data.map((x) => x.a + x.b)), pc = (n) => (n / top * 100).toFixed(1) + "%";
  return h("div", { class: "o-bars" + (small ? " sm" : ""), role: "img", "aria-label": "กราฟจำนวนจานรายวัน " + data.length + " วันล่าสุด มากสุดวันละ " + top + " จาน" },
    data.map((x) => h("div", { class: x.dim ? "dim" : "", title: dayLabel(x.d, { short: true }) + ": " + (x.a + x.b) + " จาน" }, h("i", { style: { height: pc(x.b) } }), h("i", { style: { height: pc(x.a) } }))));
}
const axis = (dates) => h("div", { class: "o-axis" }, [dates[0], dates[Math.floor(dates.length / 2)], dates[dates.length - 1]].map((d) => h("span", null, dayLabel(d, { short: true }))));
function trend(m) {
  if (m.diff == null) return ["", ""];
  if (m.isNew) return ["เพิ่งขาย", "new"];
  return Math.abs(m.diff) < 0.3 ? ["เท่าเดิม", ""] : m.diff > 0 ? ["ทั้งวันขึ้น " + f1(m.diff), "up"] : ["ทั้งวันลง " + f1(-m.diff), "down"];
}
// "[L-Jumbo] ข้าวไรซ์ฯกะเพรา · High Protein" → "ไรซ์ฯกะเพรา" (ใช้ในป้ายหัวเท่านั้น)
const shortMenu = (name) => menuLabel(name).replace(/^\[.*?\]\s*/, "").replace(/^ข้าว/, "").split(" · ")[0];

function paint(root, ctx) {
  const set = (patch) => { Object.assign(st, patch); paint(root, ctx); };
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at })];
  if (st.raw == null && !st.failed) { root.replaceChildren(...kids, loadingBox()); return; }
  if (st.failed) { root.replaceChildren(...kids, empty({ title: "โหลดยอดขายไม่ได้", sub: "เช็กอินเทอร์เน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน" })); return; }

  const today = svc.bangkokToday(), stores = storeList(st.raw);
  if (st.store !== "all" && !stores.includes(st.store)) st.store = "all";
  const model = buildMenuModel(st.raw, { today, range: st.range, store: st.store, dayType: st.dayType, chartDays: MENU_SALES.chartDays, sort: st.sort });
  const s = model.summary, win = st.h1 + ":00–" + st.h2 + ":00", curSet = new Set(model.chart.filter((x) => !x.dim).map((x) => x.d));

  // ป้ายหัว: เมนูที่ขึ้นแรงที่สุดเทียบช่วงก่อนหน้า
  const up = model.list.filter((m) => m.diff != null && m.diff >= 0.3).sort((a, b) => b.diff - a.diff)[0];
  kids.push(banner("menu", { small: true, title: up ? "มาแรง\n" + shortMenu(up.m) : s.nd ? "ช่วงนี้ขายนิ่ง" : "ช่วงนี้ไม่มียอดขาย",
    text: up ? (up.isNew ? "เพิ่งเริ่มขายได้ วันละ " + f1(up.avgQ) + " จาน" : "วันละ " + f1(up.avgQ) + " จาน จากเดิม " + f1(up.prevQ)) : s.nd ? "ไม่มีเมนูไหนขึ้นชัดเจน" : "ลองเลือกช่วงที่ยาวขึ้น" }));
  kids.push(h("section", { class: "o-tight" },
    seg({ value: st.range, label: "ช่วงที่ดู", options: MENU_SALES.ranges.map((n, i) => ({ v: n, t: n + (i ? " วัน" : " วันล่าสุด") })), onChange: (v) => set({ range: Number(v), open: null }) }),
    h("div", { class: "o-two" },
      field("ร้าน", selectInput({ value: st.store, options: [{ v: "all", t: "ทุกร้าน" }, ...stores.map((x) => ({ v: x, t: storeShort(x) }))], onChange: (v) => set({ store: v, open: null }) })).node,
      field("วัน", selectInput({ value: st.dayType, options: DAY_TYPES, onChange: (v) => set({ dayType: v, open: null }) })).node)));
  if (!s.nd) { kids.push(empty({ title: "ช่วงนี้ไม่มียอดขาย", sub: "ลองเลือกช่วงวันที่ยาวขึ้น หรือเปลี่ยนร้าน/วัน" })); root.replaceChildren(...kids); return; }

  // ภาพรวม + กราฟ
  kids.push(h("section", { class: "o-box o-chartbox" }, h("h2", { class: "o-h2" }, "วันละ " + f1(s.dishes) + " จาน จาก " + f1(s.bills) + " บิล"),
    h("p", { class: "o-sub", style: { marginBottom: "14px" } }, "ในช่วง " + win + " น. ขายได้ " + f1(s.dishesPeak) + " จาน จาก " + f1(s.billsPeak) + " บิล · เฉลี่ยจาก " + s.nd + " วันที่เปิดขาย" + (s.billsPrev == null ? "" : " · ช่วงก่อนหน้าวันละ " + f1(s.billsPrev) + " บิล")),
    bars(model.chart), axis(model.chartDates),
    h("div", { class: "o-legend" }, h("span", null, h("i", { class: "a" }), win), h("span", null, h("i", null), "เวลาอื่น"), h("span", null, "แท่งจาง = นอกช่วงที่เลือก"))));

  // รายเมนู
  const key = st.sort === "p" ? "avgP" : "avgQ", many = st.store === "all" && stores.length > 1;
  const rows = (st.showAll ? model.list : model.list.slice(0, MENU_SALES.topN)).map((m, i) => {
    const open = st.open === m.key, [tt, tc] = trend(m), w = (n) => ({ width: Math.min(100, n / model.maxAvg * 100).toFixed(1) + "%" }), at = (d) => (d ? " (" + dayLabel(d, { short: true }) + ")" : "");
    return h("div", { class: "o-row o-fold o-menu" },
      h("button", { type: "button", "aria-expanded": open ? "true" : "false", onClick: () => set({ open: open ? null : m.key }) },
        h("span", null, h("span", { class: "o-rank" + (i < 3 ? " top" : "") }, String(i + 1)), h("span", { class: "o-main" }, h("b", null, menuLabel(m.m)), many && h("span", { class: "o-s" }, storeShort(m.s))),
          h("span", { class: "o-qty" }, h("b", null, f1(m[key])), " ", h("small", null, "จาน"), h("span", { class: "o-trend " + tc }, tt))),
        h("span", { class: "o-mbar" }, h("i", { style: w(m.avgQ) }), h("i", { style: w(m.avgP) }))),
      open && h("div", { class: "o-detail" },
        h("div", null, win + " เฉลี่ย ", h("b", null, f1(m.avgP)), " จาน · ทั้งวัน ", h("b", null, f1(m.avgQ)), " จาน"),
        h("div", null, "ขายได้ " + m.soldDays + " จาก " + s.nd + " วัน"), h("div", null, "มากสุด " + win + ": " + m.maxP + " จาน" + at(m.maxPDay)), h("div", null, "มากสุดทั้งวัน: " + m.maxQ + " จาน" + at(m.maxQDay)),
        m.prevQ != null && h("div", null, "ช่วงก่อนหน้า วันละ " + f1(m.prevQ) + " จาน"),
        bars(menuSeries(m, model.chartDates, curSet), true)));
  });
  kids.push(section(heading("เมนูไหนขายดี", "จานเฉลี่ยต่อวัน แตะเมนูเพื่อดูรายละเอียด · ขึ้น/ลง เทียบ " + st.range + " วันก่อนหน้า"),
    seg({ value: st.sort, label: "เรียงตาม", options: [{ v: "p", t: "ช่วง " + win }, { v: "q", t: "ทั้งวัน" }], onChange: (v) => set({ sort: v }) }),
    box(rows),
    model.list.length > MENU_SALES.topN && softButton(st.showAll ? "ย่อเหลือ " + MENU_SALES.topN + " อันดับแรก" : "ดูทั้งหมด " + model.list.length + " เมนู", () => set({ showAll: !st.showAll })),
    foot("นับเฉพาะจานหลัก ไม่รวมของที่สั่งเพิ่ม ตัดออเดอร์ของเจ้าของ เพื่อน พนักงาน (" + (Number(st.raw.excluded) || 0) + " บิล) และออเดอร์ที่ยกเลิกออกแล้ว")));
  root.replaceChildren(...kids);
}
