// ============================================================
// pages/ops/buy.js — แท็บ "พนักงานซื้อ"
//   ของที่พนักงานซื้อเข้าร้านเอง (ตลาด / ร้านใกล้ร้าน) → บวกเข้าสต๊อกให้เองตามวันที่เลือก
//   ส่วนบน: ฟอร์มบันทึก · ส่วนล่าง: ประวัติ (แก้ได้ ลบได้)
//   ของที่เจ้าของสั่งให้ ไม่ต้องกรอกที่นี่ — บิลเข้าระบบเอง ดูที่แท็บ "บิลร้านค้า"
// ============================================================

import { h } from "../../utils/dom.js";
import { buySource, HISTORY_DAYS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, fmtQty, fmtBaht, who, statusNotes, banner, formBox, groupHead, box, qty, seg, field, textInput, dateInput, selectInput, editButton, confirmButton, primaryButton, textButton, foot, empty, loadingBox } from "./ui.js";

const FREE = "__free__";   // ตัวเลือก "ของอื่นที่ไม่อยู่ในรายการสต๊อก"
const blank = () => ({ id: null, log_date: svc.bangkokToday(), source: "staff", item_id: "", title: "", qty: "", unit: "", amount: "", note: "" });
const st = { items: svc.cachedItems(), rows: null, meta: { fresh: true }, form: blank(), saving: false, seq: 0, other: false };

export function buyBody(ctx) {
  const root = h("div", { class: "o-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday(), from = svc.addDays(today, -HISTORY_DAYS);
  if (svc.pendingCount()) await svc.flushOutbox();
  const [it, lg] = await Promise.all([svc.fetchItems(), svc.fetchLogs("buy", from, today)]);
  if (my !== st.seq) return;
  st.items = it.data; st.rows = lg.data;
  st.meta = { fresh: it.fresh && lg.fresh, at: lg.at || it.at };
  if (root.isConnected && !root.contains(document.activeElement)) paint(root, ctx);
}

function paint(root, ctx) {
  const f = st.form, today = svc.bangkokToday();
  const itemById = new Map(st.items.map((x) => [x.id, x]));
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at, pending: svc.pendingCount(), rejected: svc.rejectedRows().length })];
  const free = f.item_id === FREE, item = itemById.get(f.item_id);

  // ---------- ฟอร์ม ----------
  const save = primaryButton(st.saving ? "กำลังบันทึก…" : f.id ? "บันทึกการแก้ไข" : "บันทึกของที่ซื้อ", async () => {
    if (st.saving) return;
    const qty = svc.parseNum(f.qty), amount = String(f.amount).trim() === "" ? null : svc.parseNum(f.amount);
    const title = String(f.title || "").trim(), unit = item ? item.unit : String(f.unit || "").trim();
    if (!item && !(free && title)) { ctx.toast && ctx.toast(free ? "พิมพ์ชื่อของที่ซื้อ" : "เลือกรายการที่ซื้อ", "err"); return; }
    if (qty == null || qty <= 0) { ctx.toast && ctx.toast("กรอกจำนวนเป็นตัวเลขมากกว่า 0", "err"); return; }
    if (free && !unit) { ctx.toast && ctx.toast("กรอกหน่วย เช่น กก. / ขวด / แพ็ค", "err"); return; }
    if (String(f.amount).trim() !== "" && amount == null) { ctx.toast && ctx.toast("ราคาต้องเป็นตัวเลข หรือเว้นว่าง", "err"); return; }
    st.saving = true; save.disabled = true;
    const row = { id: f.id || svc.newId("buy"), kind: "buy", log_date: f.log_date || today, source: f.source,
      item_id: item ? item.id : null, title: item ? item.name : title, qty, unit, amount,
      meta: f.meta || null, note: String(f.note || "").trim() || null, by_name: who(ctx) };
    let r = null;
    try { r = await svc.saveLogs([row]); } catch (e) { console.error("[buy] save", e); }
    st.saving = false;
    if (!r || !r.saved) { save.disabled = false; ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); return; }
    ctx.toast && ctx.toast(r.rejected ? "ระบบไม่รับรายการนี้ แจ้งเจ้าของร้าน" : (r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว · จะส่งเองเมื่อต่อเน็ตได้") + (item ? " · เข้าสต๊อก " + item.name + " +" + fmtQty(qty) + " " + unit : ""), r.rejected ? "err" : undefined);
    st.form = { ...blank(), log_date: f.log_date };
    if (root.isConnected) { paint(root, ctx); reload(root, ctx); }
  });

  const yest = svc.addDays(today, -1), date = f.log_date || today, day = !st.other && date === today ? "t" : !st.other && date === yest ? "y" : "o";
  const money = () => field("ราคารวม (บาท)", textInput({ value: f.amount, numeric: true, placeholder: "ไม่รู้เว้นว่าง", onInput: (v) => { f.amount = v; } })).node;
  const formCard = formBox(h("h2", { class: "o-h2" }, f.id ? "แก้รายการซื้อ" : "ของที่ซื้อเข้าร้าน"),
    field("ซื้ออะไร", selectInput({ value: f.item_id, onChange: (v) => { f.item_id = v; paint(root, ctx); },
      options: [{ v: "", t: "เลือกรายการ" },
        ...st.items.filter((x) => x.active !== false || x.id === f.item_id).map((x) => ({ v: x.id, t: x.name + " (" + x.unit + ")", group: x.grp })),
        { v: FREE, t: "ของอื่น ที่ไม่อยู่ในรายการสต๊อก" }] })).node,
    free && field("ชื่อของ", textInput({ value: f.title, placeholder: "เช่น ถุงขยะ น้ำยาล้างจาน", onInput: (v) => { f.title = v; } }), { hint: "ของอื่นจะไม่นับเข้าสต๊อก เก็บไว้เป็นประวัติการซื้อ" }).node,
    h("div", { class: "o-two" },
      field("จำนวน", h("span", { class: "o-unit" }, textInput({ value: f.qty, numeric: true, placeholder: "0", cls: "strong", label: "จำนวน", onInput: (v) => { f.qty = v; } }), item && h("i", null, item.unit))).node,
      free ? field("หน่วย", textInput({ value: f.unit, placeholder: "กก. ขวด แพ็ค", onInput: (v) => { f.unit = v; } })).node : money()),
    free && money(),
    h("div", { class: "o-field" }, h("span", null, "ซื้อวันไหน"),
      h("div", { class: "o-tight", style: { marginTop: "4px" } },
        seg({ value: day, label: "ซื้อวันไหน", options: [{ v: "t", t: "วันนี้" }, { v: "y", t: "เมื่อวาน" }, { v: "o", t: "วันอื่น" }], onChange: (v) => { st.other = v === "o"; if (v !== "o") f.log_date = v === "t" ? today : yest; paint(root, ctx); } }),
        day === "o" && dateInput({ value: date, max: today, label: "วันที่ซื้อ", onChange: (v) => { f.log_date = v > today ? today : v; } }))),
    field("หมายเหตุ", textInput({ value: f.note, placeholder: "เช่น ร้านที่ซื้อ เลขบิล", onInput: (v) => { f.note = v; } })).node,
    save,
    f.id && textButton("ยกเลิกการแก้ไข", () => { st.form = blank(); st.other = false; paint(root, ctx); }));
  if (f.id) formCard.classList.add("edit");
  kids.push(banner("buy", { title: "ซื้ออะไรมา\nจดตรงนี้เลย", text: "ระบบบวกเข้าสต๊อกให้เอง ของที่เจ้าของสั่งมาส่ง ไม่ต้องกรอก" }), formCard);

  // ---------- ประวัติที่บันทึก ----------
  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (!st.rows.length) kids.push(empty({ title: "ยังไม่มีรายการซื้อใน " + HISTORY_DAYS + " วันล่าสุด", sub: "ซื้อของเข้าร้านเมื่อไหร่ จดจากด้านบน" }));
  const byDate = new Map();
  for (const r of st.rows) (byDate.get(r.log_date) || byDate.set(r.log_date, []).get(r.log_date)).push(r);
  for (const d of [...byDate.keys()].sort().reverse()) {
    const rows = byDate.get(d), sum = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    kids.push(h("section", null, groupHead(dayLabel(d), rows.length + " รายการ" + (sum ? " · " + fmtBaht(sum) + " บาท" : "")), box(rows.map((r) => {
      const it = r.item_id ? itemById.get(r.item_id) : null, name = (it ? it.name : r.title) || "–";
      return h("div", { class: "o-row o-hist" },
        h("div", { class: "o-main" }, h("b", null, name),
          h("span", { class: "o-s" }, h("span", { class: r.item_id ? "ok" : "" }, r.item_id ? "เข้าสต๊อกแล้ว" : "ไม่นับเข้าสต๊อก"),
            [r.source && r.source !== "staff" ? buySource(r.source).name : "", r.amount != null ? fmtBaht(r.amount) + " บาท" : "", r.by_name, r.note].filter(Boolean).map((t) => " · " + t))),
        qty(fmtQty(r.qty), r.unit || ""),
        editButton("แก้ " + name, () => {
          st.form = { id: r.id, log_date: r.log_date, source: r.source || "other", item_id: r.item_id || FREE, title: r.item_id ? "" : (r.title || ""), qty: String(Number(r.qty)), unit: r.unit || "", amount: r.amount == null ? "" : String(Number(r.amount)), note: r.note || "", meta: r.meta || null };
          st.other = false; paint(root, ctx); window.scrollTo(0, 0);
        }),
        confirmButton({ aria: "ลบ " + name, onConfirm: async () => {
          await svc.voidLog({ ...r, by_name: who(ctx) });
          ctx.toast && ctx.toast("ลบแล้ว" + (r.item_id ? " · ยอดสต๊อกถูกหักคืนให้เอง" : ""));
          if (st.form.id === r.id) st.form = blank();
          if (root.isConnected) reload(root, ctx);
        } }));
    }))));
  }
  kids.push(foot("ของที่เจ้าของสั่งให้ (Makro, Freshket, Shopee ฯลฯ) เข้าระบบเอง ดูที่แท็บ บิลร้านค้า · ของเข้าทุกทางรวมกัน ดูที่แท็บ ของเข้ารายวัน"));
  root.replaceChildren(...kids);
}
