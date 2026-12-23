// ============================================================
// pages/ops/menuSales.js — แท็บ "ขายรายเมนู" (อ่านอย่างเดียว)
//   ดูว่าเมนูไหนออกบ่อย ทั้งช่วงเร่งด่วนและทั้งวัน เพื่อตัดสินใจว่าเมนูไหนควรทำไว้ล่วงหน้า
//   ทุกตัวเลข = "เฉลี่ยต่อวันที่เปิดขาย" ของช่วงที่เลือก (ไม่ใช่ยอดรวม) · จบที่เมื่อวาน
//   ตัดออเดอร์ของเจ้าของ/เพื่อน/พนักงานออกแล้วที่ฐานข้อมูล (รายชื่ออยู่ที่ rama9_kitchen_setting → sales_exclude)
//   ช่วงเร่งด่วนใช้ค่าเดียวกับแท็บเตรียมของ (เจ้าของตั้งได้) · ปุ่ม/จำนวนวัน แก้ที่ config/kitchenOps.js (MENU_SALES)
//   สูตรคำนวณทั้งหมดอยู่ที่ services/menuSalesService.js
// ============================================================

import { h } from "../../utils/dom.js";
import { emptyState } from "../../components/components.js";
import { stackBars } from "../../components/charts.js";
import { MENU_SALES } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { cachedPrepView } from "../../services/prepViewService.js";
import { buildMenuModel, menuSeries, storeList, DAY_TYPES } from "../../services/menuSalesService.js";
import { dayLabel, statusNotes, card, chips, foot, loadingBox, softButton } from "./ui.js";

const st = { raw: null, failed: false, meta: { fresh: true }, range: MENU_SALES.defaultRange, store: "all", dayType: "all", sort: "p", open: null, showAll: false, seq: 0, h1: 10, h2: 13 };
const f1 = (n) => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// ชื่อเมนูบน Grab บางร้านมีขีดคั่น "| |" ค้างอยู่ → แสดงเป็นจุดคั่นเดียว (ข้อมูลจริงไม่ถูกแก้)
const menuLabel = (m) => String(m || "").replace(/\s*\|[\s|]*/g, " · ").replace(/( · )+$/, "").replace(/^( · )+/, "").trim();
const storeShort = (name) => { const s = MENU_SALES.stores.find((x) => String(name).includes(x.match)); return s ? s.t : name; };

export function menuSalesBody(ctx) {
  const root = h("div", { class: "page stack ops-page" });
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

const legend = (peakLabel) => h("div", { class: "ms-legend" },
  h("span", null, h("i", { class: "ms-dot ms-a" }), peakLabel), h("span", null, h("i", { class: "ms-dot ms-b" }), "เวลาอื่นของวัน"), h("span", null, h("i", { class: "ms-dot ms-dim" }), "นอกช่วงที่เลือก"));

function trendNode(m) {
  if (m.diff == null) return h("span", { class: "ms-tr" }, "–");
  if (m.isNew) return h("span", { class: "ms-tr ms-new" }, "ใหม่");
  if (Math.abs(m.diff) < 0.3) return h("span", { class: "ms-tr" }, "เท่าเดิม");
  return h("span", { class: "ms-tr " + (m.diff > 0 ? "ms-up" : "ms-down") }, (m.diff > 0 ? "▲ +" : "▼ −") + f1(Math.abs(m.diff)));
}

function paint(root, ctx) {
  const set = (patch) => { Object.assign(st, patch); paint(root, ctx); };
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at })];
  if (st.raw == null && !st.failed) { root.replaceChildren(...kids, loadingBox()); return; }
  if (st.failed) { root.replaceChildren(...kids, emptyState({ iconName: "alert", title: "โหลดยอดขายไม่ได้", sub: "เช็กอินเทอร์เน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน", compact: true })); return; }

  const today = svc.bangkokToday();
  const stores = storeList(st.raw);
  if (st.store !== "all" && !stores.includes(st.store)) st.store = "all";
  const model = buildMenuModel(st.raw, { today, range: st.range, store: st.store, dayType: st.dayType, chartDays: MENU_SALES.chartDays, sort: st.sort });
  const s = model.summary, peakLabel = "ช่วง " + st.h1 + ".00–" + st.h2 + ".00", peakShort = st.h1 + "–" + st.h2 + " น.";
  const curSet = new Set(model.chart.filter((x) => !x.dim).map((x) => x.d));

  // --- ตัวเลือก ---
  kids.push(card({ icon: "🗓️", title: "เลือกช่วงที่ดู", hint: "ตัวเลขทุกช่อง = เฉลี่ยต่อวันที่เปิดขาย (ไม่ใช่ยอดรวม) · จบที่เมื่อวาน" },
    chips({ value: st.range, options: MENU_SALES.ranges.map((n) => ({ v: n, t: n + " วันล่าสุด" })), onChange: (v) => set({ range: Number(v), open: null }) }),
    chips({ value: st.store, options: [{ v: "all", t: "ทุกร้าน" }, ...stores.map((x) => ({ v: x, t: storeShort(x) }))], onChange: (v) => set({ store: v, open: null }) }),
    chips({ value: st.dayType, options: DAY_TYPES, onChange: (v) => set({ dayType: v, open: null }) }),
    h("div", { class: "ms-gap" })));

  if (!s.nd) {
    kids.push(emptyState({ iconName: "leaf", title: "ช่วงนี้ไม่มียอดขาย", sub: "ลองเลือกช่วงวันที่ยาวขึ้น หรือเปลี่ยนตัวเลือกร้าน/วัน", compact: true }));
    root.replaceChildren(...kids); return;
  }

  // --- ภาพรวม + กราฟแนวโน้ม ---
  const billTrend = s.billsPrev == null ? "" : " · ช่วงก่อนหน้า " + f1(s.billsPrev) + " บิล/วัน";
  kids.push(card({ icon: "📈", title: "แนวโน้มรายวัน (จำนวนจาน)", right: dayLabel(s.from, { short: true }) + " – " + dayLabel(s.to, { short: true }) },
    h("div", { class: "ms-kpis" },
      h("div", { class: "ms-kpi" }, h("b", null, f1(s.bills)), h("span", null, "บิล/วัน")),
      h("div", { class: "ms-kpi" }, h("b", null, f1(s.billsPeak)), h("span", null, "บิล " + peakShort)),
      h("div", { class: "ms-kpi" }, h("b", null, f1(s.dishes)), h("span", null, "จาน/วัน")),
      h("div", { class: "ms-kpi" }, h("b", null, f1(s.dishesPeak)), h("span", null, "จาน " + peakShort))),
    h("div", { class: "kc-hint" }, "เฉลี่ยจาก " + s.nd + " วันที่เปิดขาย" + billTrend),
    stackBars(model.chart.map((x) => ({ label: String(Number(x.d.slice(8))), a: x.a, b: x.b, dim: x.dim }))),
    legend(peakLabel)));

  // --- ตารางรายเมนู ---
  const shown = st.showAll ? model.list : model.list.slice(0, MENU_SALES.topN);
  const rowsEl = shown.map((m, i) => {
    const isOpen = st.open === m.key;
    const head = h("button", { type: "button", class: "ms-row" + (isOpen ? " on" : ""), "aria-expanded": isOpen ? "true" : "false", onClick: () => set({ open: isOpen ? null : m.key }) },
      h("span", { class: "ms-name" }, h("span", { class: "ms-rank" }, String(i + 1)), h("span", { class: "ms-nm" }, menuLabel(m.m), st.store === "all" && stores.length > 1 && h("em", { class: "ms-tag" }, storeShort(m.s)))),
      h("span", { class: "ms-num ms-p" }, f1(m.avgP)), h("span", { class: "ms-num" }, f1(m.avgQ)), trendNode(m),
      h("span", { class: "ms-bar" }, h("i", { class: "ms-bar-q", style: "width:" + Math.min(100, m.avgQ / model.maxAvg * 100).toFixed(1) + "%" }), h("i", { class: "ms-bar-p", style: "width:" + Math.min(100, m.avgP / model.maxAvg * 100).toFixed(1) + "%" })));
    if (!isOpen) return head;
    const detail = h("div", { class: "ms-detail" },
      h("div", { class: "ms-facts" },
        h("span", null, "ขายได้ " + m.soldDays + " จาก " + s.nd + " วัน"),
        h("span", null, "มากสุด " + peakShort + ": " + m.maxP + " จาน" + (m.maxPDay ? " (" + dayLabel(m.maxPDay, { short: true }) + ")" : "")),
        h("span", null, "มากสุดทั้งวัน: " + m.maxQ + " จาน" + (m.maxQDay ? " (" + dayLabel(m.maxQDay, { short: true }) + ")" : "")),
        m.prevQ != null && h("span", null, "ช่วงก่อนหน้า: " + f1(m.prevQ) + " จาน/วัน")),
      stackBars(menuSeries(m, model.chartDates, curSet).map((x) => ({ label: String(Number(x.d.slice(8))), a: x.a, b: x.b, dim: x.dim })), { h: 110 }),
      legend(peakLabel));
    return h("div", { class: "ms-open" }, head, detail);
  });
  kids.push(card({ icon: "🍽️", title: "รายเมนู (จานต่อวัน)", right: model.list.length + " เมนู", hint: "กดที่เมนูเพื่อดูกราฟรายวัน · แนวโน้ม = เทียบกับ " + st.range + " วันก่อนหน้า (ทั้งวัน)" },
    chips({ value: st.sort, options: [{ v: "p", t: "เรียงตาม " + peakShort }, { v: "q", t: "เรียงตามทั้งวัน" }], onChange: (v) => set({ sort: v }) }),
    h("div", { class: "ms-table" },
      h("div", { class: "ms-row ms-headrow" }, h("span", { class: "ms-name" }, "เมนู"), h("span", { class: "ms-num" }, peakShort), h("span", { class: "ms-num" }, "ทั้งวัน"), h("span", { class: "ms-tr" }, "แนวโน้ม")),
      rowsEl),
    model.list.length > MENU_SALES.topN && softButton(st.showAll ? "ย่อเหลือ " + MENU_SALES.topN + " อันดับแรก" : "ดูทั้งหมด " + model.list.length + " เมนู", () => set({ showAll: !st.showAll })),
    h("div", { class: "ms-gap" })));

  kids.push(foot("นับเฉพาะจานหลัก ไม่รวมของที่สั่งเพิ่ม · ตัดออเดอร์ของเจ้าของ เพื่อน และพนักงานออกแล้ว " + (Number(st.raw.excluded) || 0) + " บิล · ไม่นับออเดอร์ที่ยกเลิก"));
  root.replaceChildren(...kids);
}
