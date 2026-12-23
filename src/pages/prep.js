// ============================================================
// pages/prep.js — หน้า "เตรียมของ" = โครง 6 แท็บงานครัวพระราม 9
//   เตรียมของ · นับสต๊อก · รับของ · ซื้อของ · สต๊อกรวม · ค่าใช้จ่าย
// ไฟล์นี้มีแค่ "หัว + แถบแท็บ" — เนื้อหาแต่ละแท็บอยู่ที่ pages/ops/<แท็บ>.js (แยกกัน แก้แท็บหนึ่งไม่กระทบแท็บอื่น)
// เพิ่ม/ลบ/เรียงแท็บ: แก้ OPS_TABS ใน config/kitchenOps.js + ผูกไฟล์ใน BODIES ด้านล่าง
// เปิดได้ 2 ทาง: แท็บแรกในแถบล่าง (ไม่มี back) หรือ route "prep" (มี back)
// ctx = { back?, go, role, toast, user }
// ============================================================

import { h } from "../utils/dom.js";
import { pi } from "../components/icons.js";
import { hdr, emptyState } from "../components/components.js";
import { OPS_TABS } from "../config/kitchenOps.js";
import { bangkokToday } from "../services/prepPlanService.js";
import { dayLabel } from "./ops/ui.js";
import { prepBody } from "./ops/prepTab.js";
import { countBody } from "./ops/count.js";
import { receiveBody } from "./ops/receive.js";
import { buyBody } from "./ops/buy.js";
import { stockBody } from "./ops/stock.js";
import { billsBody } from "./ops/bills.js";
import { shopBody } from "./ops/shop.js";
import { inflowBody } from "./ops/inflow.js";
import { menuSalesBody } from "./ops/menuSales.js";

const BODIES = { prep: prepBody, count: countBody, receive: receiveBody, buy: buyBody, stock: stockBody, bills: billsBody, shop: shopBody, inflow: inflowBody, menu: menuSalesBody };
const sh = { tab: OPS_TABS[0].id };   // แท็บที่เปิดอยู่ (จำไว้ตลอดที่แอปเปิด)

export function prepScreen(ctx) {
  // เปิดมาจากปุ่มอื่นพร้อมระบุแท็บ (เช่น ปุ่ม "ตรวจนับสินค้าคงเหลือ" หน้าแรก → แท็บ นับสต๊อก)
  if (ctx && ctx.tab && BODIES[ctx.tab]) sh.tab = ctx.tab;
  const root = h("div", { class: "page-wrap", "data-screen-label": "prep" });
  paint(root, ctx);
  return root;
}

function paint(root, ctx) {
  const tab = OPS_TABS.find((t) => t.id === sh.tab) || OPS_TABS[0];
  const refreshBtn = h("button", { type: "button", class: "hdr-icon", "aria-label": "โหลดใหม่", onClick: () => paint(root, ctx) }, pi("refresh", 18));
  const tabs = h("div", { class: "ops-tabs", role: "tablist" }, OPS_TABS.map((t) => h("button", {
    type: "button", role: "tab", class: "ops-tab" + (t.id === tab.id ? " on" : ""), "aria-selected": t.id === tab.id ? "true" : "false",
    onClick: () => { if (sh.tab !== t.id) { sh.tab = t.id; paint(root, ctx); window.scrollTo(0, 0); } },
  }, h("span", { class: "ops-tab-ic" }, t.ic), h("span", { class: "ops-tab-t" }, t.t))));

  let body;
  try {
    const make = BODIES[tab.id];
    body = make ? make(ctx) : emptyState({ iconName: "alert", title: "แท็บนี้ยังไม่พร้อมใช้" });
  } catch (e) {
    // แท็บหนึ่งพัง ต้องไม่ทำให้ทั้งหน้าพัง — แท็บอื่นยังกดได้
    console.error("[prep] tab " + tab.id, e);
    body = h("div", { class: "page stack" }, emptyState({ iconName: "alert", title: "แท็บนี้เปิดไม่ได้ชั่วคราว", sub: "แท็บอื่นยังใช้ได้ตามปกติ · แจ้งเจ้าของร้าน" }));
  }
  root.replaceChildren(
    hdr({ title: tab.t, sub: dayLabel(bangkokToday()) + " · ครัวพระราม 9", onBack: ctx.back, right: refreshBtn }),
    tabs, body);
}
