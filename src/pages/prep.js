// ============================================================
// pages/prep.js — หน้า "เตรียมของ" = โครง 9 แท็บงานครัวพระราม 9
// ไฟล์นี้มีแค่ "หัว + แถบแท็บ" — เนื้อหาแต่ละแท็บอยู่ที่ pages/ops/<แท็บ>.js (แยกกัน แก้แท็บหนึ่งไม่กระทบแท็บอื่น)
// เพิ่ม/ลบ/เรียงแท็บ: แก้ OPS_TABS ใน config/kitchenOps.js + ผูกไฟล์ใน BODIES ด้านล่าง · รูปและสีของแท็บ: config/opsLook.js · หน้าตา: css/ops.css
// เปิดได้ 2 ทาง: แท็บแรกในแถบล่าง (ไม่มี back) หรือ route "prep" (มี back)
// ctx = { back?, go, role, toast, user }
// ============================================================

import { h } from "../utils/dom.js";
import { pi } from "../components/icons.js";
import { OPS_TABS } from "../config/kitchenOps.js";
import { tabLook } from "../config/opsLook.js";
import { bangkokToday } from "../services/prepPlanService.js";
import { dayLabel, pic, empty } from "./ops/ui.js";
import { prepBody } from "./ops/prepTab.js";
import { countBody } from "./ops/count.js";
import { receiveBody } from "./ops/receive.js";
import { buyBody } from "./ops/buy.js";
import { stockBody } from "./ops/stock.js";
import { billsBody } from "./ops/bills.js";
import { shopBody } from "./ops/shop.js";
import { inflowBody } from "./ops/inflow.js";
import { menuSalesBody } from "./ops/menuSales.js";
import { restockBody } from "./ops/restock.js";

const BODIES = { prep: prepBody, count: countBody, receive: receiveBody, buy: buyBody, stock: stockBody, bills: billsBody, shop: shopBody, inflow: inflowBody, menu: menuSalesBody, restock: restockBody };
const sh = { tab: OPS_TABS[0].id };   // แท็บที่เปิดอยู่ (จำไว้ตลอดที่แอปเปิด)

export function prepScreen(ctx) {
  // เปิดมาจากปุ่มอื่นพร้อมระบุแท็บ (เช่น ปุ่ม "ตรวจนับสินค้าคงเหลือ" หน้าแรก → แท็บ นับสต๊อก)
  if (ctx && ctx.tab && BODIES[ctx.tab]) sh.tab = ctx.tab;
  const root = h("div", { class: "page-wrap ops2", "data-screen-label": "prep" });
  paint(root, ctx);
  return root;
}

function paint(root, ctx) {
  const tab = OPS_TABS.find((t) => t.id === sh.tab) || OPS_TABS[0];
  const open = (t) => { if (sh.tab !== t.id) { sh.tab = t.id; paint(root, ctx); window.scrollTo(0, 0); } };
  const tabBtn = (t) => {
    const look = tabLook(t), on = t.id === tab.id, big = look.row === "main";
    return h("button", { type: "button", class: (on ? "on" : big ? "o-" + look.bg : ""), "aria-current": on ? "page" : null, onClick: () => open(t) },
      pic(look.img, big ? 40 : 28, big ? 40 : 28), h("span", null, look.t));
  };
  const row = (id) => OPS_TABS.filter((t) => tabLook(t).row === id).map(tabBtn);
  const top = h("div", { class: "o-top" },
    h("div", { class: "o-topline" },
      ctx.back && h("button", { type: "button", class: "o-round", "aria-label": "ย้อนกลับ", onClick: ctx.back }, pi("arrowl", 20, 2.2)),
      h("div", null, dayLabel(bangkokToday()) + " · ครัวพระราม 9"),
      h("button", { type: "button", class: "o-round", "aria-label": "โหลดใหม่", onClick: () => paint(root, ctx) }, pi("refresh", 20, 2.2))),
    h("nav", { class: "o-nav", "aria-label": "แท็บงานครัว" }, h("div", { class: "o-nav-main" }, row("main")), h("div", { class: "o-nav-more" }, row("more"))));

  let body;
  try {
    const make = BODIES[tab.id];
    body = make ? make(ctx) : empty({ title: "แท็บนี้ยังไม่พร้อมใช้" });
  } catch (e) {
    // แท็บหนึ่งพัง ต้องไม่ทำให้ทั้งหน้าพัง — แท็บอื่นยังกดได้
    console.error("[prep] tab " + tab.id, e);
    body = h("div", { class: "o-page" }, empty({ title: "แท็บนี้เปิดไม่ได้ชั่วคราว", sub: "แท็บอื่นยังใช้ได้ตามปกติ · แจ้งเจ้าของร้าน" }));
  }
  root.classList.toggle("in-sub", body.dataset.sub === "1");   // หน้าย่อย (ชั่งของ / ตั้งค่า) ซ่อนแถบแท็บ
  root.replaceChildren(top, body);
}
