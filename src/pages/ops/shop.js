// ============================================================
// pages/ops/shop.js — แท็บ "บิลร้านค้า"
//   บิลที่เจ้าของสั่งของให้สาขา (Makro / Freshket / Shopee ฯลฯ) — เข้าระบบเองทุกคืน อ่านอย่างเดียว ไม่ต้องกดอะไร
//   เลือกร้าน → เห็นเป็นเดือน (ยอดรวมต่อเดือน) → กดบิลเพื่อดูรายการสินค้า
//   ร้านและลำดับปุ่ม แก้ที่ config/kitchenOps.js (BUY_SOURCES) · ราคาเห็นเฉพาะเจ้าของ
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note, emptyState } from "../../components/components.js";
import { BUY_SOURCES, billSourceId, BILL_MONTHS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, monthLabel, fmtQty, fmtBaht, statusNotes, card, chips, foot, loadingBox } from "./ui.js";

const SHOPS = BUY_SOURCES.filter((s) => s.who === "owner");
const st = { bills: null, failed: false, meta: { fresh: true }, shop: null, openMonth: null, openBill: null, seq: 0 };

export function shopBody(ctx) {
  const root = h("div", { class: "page stack ops-page" });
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
  if (st.failed) { root.replaceChildren(...kids, emptyState({ iconName: "alert", title: "โหลดบิลไม่ได้", sub: "เช็กอินเทอร์เน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน", compact: true })); return; }

  const count = (id) => st.bills.filter((b) => b.shop === id).length;
  if (!st.shop || !SHOPS.some((s) => s.id === st.shop)) st.shop = (SHOPS.find((s) => count(s.id)) || SHOPS[0]).id;
  kids.push(note("ของที่เจ้าของสั่งให้ร้าน · บิลเข้าระบบเองทุกคืน ไม่ต้องกดรับ ไม่ต้องกรอก", { iconName: "truck" }));
  kids.push(card({ icon: "🏬", title: "เลือกร้าน" },
    chips({ value: st.shop, options: SHOPS.map((s) => ({ v: s.id, t: s.name + (count(s.id) ? " " + count(s.id) : "") })), onChange: (v) => { st.shop = v; st.openMonth = null; st.openBill = null; paint(root, ctx); } })));

  const shop = SHOPS.find((s) => s.id === st.shop), list = st.bills.filter((b) => b.shop === st.shop);
  if (!list.length) {
    kids.push(emptyState({ iconName: "cart", title: "ไม่มีบิล " + shop.name + " ใน " + BILL_MONTHS + " เดือนล่าสุด", compact: true }));
    root.replaceChildren(...kids); return;
  }
  const months = [...new Set(list.map((b) => b.ym))].sort().reverse();
  if (!st.openMonth || !months.includes(st.openMonth)) st.openMonth = months[0];
  for (const ym of months) {
    const rows = list.filter((b) => b.ym === ym).sort((a, b) => (a.d < b.d ? 1 : -1));
    const total = rows.reduce((s, b) => s + (Number(b.paid) || 0), 0), open = st.openMonth === ym;
    kids.push(card({ icon: "🗓️", title: monthLabel(ym), right: rows.length + " บิล" + (isOwner ? " · " + fmtBaht(total) + " บาท" : "") },
      !open ? h("button", { type: "button", class: "btn btn-soft btn-block", onClick: () => { st.openMonth = ym; st.openBill = null; paint(root, ctx); } }, "ดูบิลเดือนนี้")
        : rows.map((b) => {
          const bo = st.openBill === b.bill_id;
          return h("div", { class: "ops-bill" },
            h("button", { type: "button", class: "ops-rowbtn" + (bo ? " on" : ""), onClick: () => { st.openBill = bo ? null : b.bill_id; paint(root, ctx); } },
              h("span", { class: "ops-rowbtn-t" }, dayLabel(b.d, { short: true }) + (shop.id === "other" && b.seller ? " · " + b.seller : "")),
              h("span", { class: "ops-rowbtn-s" }, (b.items.length ? b.items.length + " รายการ" : "ไม่มีรายละเอียด") + (isOwner && b.paid != null ? " · " + fmtBaht(b.paid) + " บาท" : "")),
              pi(bo ? "chevd" : "chev", 15)),
            bo && h("div", { class: "ops-bill-items" }, b.items.length ? b.items.map((x) => h("div", { class: "ops-line" },
              h("div", { class: "ops-line-main" }, h("div", { class: "ops-line-t sm" }, x.name || "–")),
              h("div", { class: "ops-line-q tnum sm" }, fmtQty(x.qty)),
              h("div", { class: "ops-line-u" }, x.unit || ""))) : h("div", { class: "ops-hint" }, "บิลนี้มีแต่ยอดรวม ไม่มีรายการสินค้า")));
        })));
  }
  kids.push(foot("รายการในบิลที่ตรงกับของในสต๊อก (เช่น หมูบด ไข่ไก่ เต้าหู้ไข่) ระบบบวกเข้าสต๊อกให้เอง · รายการอื่นยอดสต๊อกจะปรับตอนนับ · ดูว่าอะไรเข้าสต๊อกแล้วที่แท็บ ของเข้ารายวัน" + (isOwner ? "" : " · ราคาเห็นเฉพาะเจ้าของ")));
  root.replaceChildren(...kids);
}
