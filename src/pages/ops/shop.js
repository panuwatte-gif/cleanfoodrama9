// ============================================================
// pages/ops/shop.js — แท็บ "บิลร้านค้า"
//   บิลที่เจ้าของสั่งของให้สาขา (Makro / Freshket / Shopee ฯลฯ) — เข้าระบบเองทุกคืน อ่านอย่างเดียว ไม่ต้องกดอะไร
//   เลือกร้าน → เห็นเป็นเดือน (ยอดรวมต่อเดือน) → กดบิลเพื่อดูรายการสินค้า
//   ร้านและลำดับปุ่ม แก้ที่ config/kitchenOps.js (BUY_SOURCES) · ราคาเห็นเฉพาะเจ้าของ
// ============================================================

import { h } from "../../utils/dom.js";
import { BUY_SOURCES, billSourceId, BILL_MONTHS } from "../../config/kitchenOps.js";
import { SHOP_TONE } from "../../config/opsLook.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, monthLabel, monthShort, fmtQty, fmtBaht, statusNotes, banner, heading, groupHead, section, box, foldRow, kv, softButton, foot, empty, loadingBox } from "./ui.js";

const SHOPS = BUY_SOURCES.filter((s) => s.who === "owner");
const st = { bills: null, failed: false, meta: { fresh: true }, shop: null, openMonth: null, openBill: null, seq: 0 };

export function shopBody(ctx) {
  const root = h("div", { class: "o-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday();
  const r = await svc.fetchOwnerPurchases(svc.monthStart(today, BILL_MONTHS - 1), today);
  if (my !== st.seq) return;
  st.bills = (r.data || []).map((b) => ({ ...b, shop: billSourceId(b.source, b.seller), ym: String(b.d).slice(0, 7), items: Array.isArray(b.items) ? b.items : [] }));
  st.failed = !r.data; st.meta = { fresh: r.fresh, at: r.at };
  if (root.isConnected) paint(root, ctx);
}

function paint(root, ctx) {
  const isOwner = ctx.role === "owner";
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at })];
  if (st.bills == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (st.failed) { root.replaceChildren(...kids, empty({ title: "โหลดบิลไม่ได้", sub: "เช็กอินเทอร์เน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน" })); return; }

  const count = (id) => st.bills.filter((b) => b.shop === id).length;
  if (!st.shop || !SHOPS.some((s) => s.id === st.shop)) st.shop = (SHOPS.find((s) => count(s.id)) || SHOPS[0]).id;
  const thisYm = svc.bangkokToday().slice(0, 7), n0 = st.bills.filter((b) => b.ym === thisYm).length;
  kids.push(banner("shop", { title: monthShort(thisYm) + (n0 ? " มาแล้ว " + n0 + " บิล" : " ยังไม่มีบิล"), text: "บิลที่เจ้าของสั่งให้ เข้าระบบเองทุกคืน ไม่ต้องกรอก" }));
  kids.push(section(heading("เลือกร้าน", "ตัวเลขคือจำนวนบิล " + BILL_MONTHS + " เดือนล่าสุด"),
    h("div", { class: "o-shops", role: "group", "aria-label": "ร้าน" }, SHOPS.map((s) => { const n = count(s.id), on = s.id === st.shop;
      return h("button", { type: "button", class: "t-" + (SHOP_TONE[s.id] || "gray") + (on ? " on" : ""), "aria-pressed": on ? "true" : "false", onClick: () => { st.shop = s.id; st.openMonth = null; st.openBill = null; paint(root, ctx); } }, h("b", null, s.name), h("span", null, n ? n + " บิล" : "ไม่มีบิล")); }))));

  const shop = SHOPS.find((s) => s.id === st.shop), list = st.bills.filter((b) => b.shop === st.shop);
  if (!list.length) {
    kids.push(empty({ title: BILL_MONTHS + " เดือนนี้ไม่มีบิลจาก " + shop.name }));
    root.replaceChildren(...kids); return;
  }
  const months = [...new Set(list.map((b) => b.ym))].sort().reverse();
  if (!st.openMonth || !months.includes(st.openMonth)) st.openMonth = months[0];
  for (const ym of months) {
    const rows = list.filter((b) => b.ym === ym).sort((a, b) => (a.d < b.d ? 1 : -1));
    const total = rows.reduce((s, b) => s + (Number(b.paid) || 0), 0);
    kids.push(h("section", null, groupHead(monthLabel(ym), rows.length + " บิล" + (isOwner ? " · " + fmtBaht(total) + " บาท" : "")),
      st.openMonth !== ym ? softButton("ดูบิลเดือนนี้", () => { st.openMonth = ym; st.openBill = null; paint(root, ctx); })
        : box(rows.map((b) => {
          const open = st.openBill === b.bill_id, names = b.items.map((x) => String(x.name || "").slice(0, 22));
          return foldRow({ open, onToggle: () => { st.openBill = open ? null : b.bill_id; paint(root, ctx); }, title: dayLabel(b.d),
            sub: (shop.id === "other" && (b.seller || b.source) ? (b.seller || b.source) + " · " : "") + (names.length ? names.length + " รายการ: " + names.slice(0, 2).join(", ") + (names.length > 2 ? " …" : "") : "มีแต่ยอดรวม ไม่มีรายการสินค้า"),
            right: isOwner && b.paid != null && h("span", { class: "o-qty" }, h("b", null, fmtBaht(b.paid)), " ", h("small", null, "บาท")),
            detail: open && (b.items.length ? b.items.map((x) => kv(x.name || "–", fmtQty(x.qty) + " " + (x.unit || ""))) : "บิลนี้ไม่มีรายการสินค้า") });
        }))));
  }
  kids.push(foot("ของในบิลที่ตรงกับรายการสต๊อก ระบบบวกเข้ายอดให้เอง ดูว่าอะไรเข้าแล้วที่แท็บ ของเข้ารายวัน" + (isOwner ? "" : " · ราคาเห็นเฉพาะเจ้าของ")));
  root.replaceChildren(...kids);
}
