// ============================================================
// pages/ops/buy.js — แท็บ "ซื้อของ"
//   ส่วนบน  : บันทึกของที่ซื้อเข้าร้าน (พนักงานซื้อเอง หรือของที่เจ้าของสั่งมาส่ง) → บวกเข้าสต๊อกให้เอง
//   ส่วนกลาง: ประวัติที่บันทึก (แก้ได้ ลบได้)
//   ส่วนล่าง: บิลที่เจ้าของสั่งให้ (มาจากระบบบัญชี อ่านอย่างเดียว) — กด "รับเข้า" เพื่อดึงมาใส่ฟอร์ม
//   แหล่งที่ซื้อ แก้ที่ config/kitchenOps.js (BUY_SOURCES)
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note, emptyState } from "../../components/components.js";
import { BUY_SOURCES, buySource, HISTORY_DAYS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, fmtQty, fmtBaht, who, statusNotes, card, field, textInput, dateInput, selectInput, chips, confirmButton, primaryButton, foot, loadingBox } from "./ui.js";

const FREE = "__free__";   // ตัวเลือก "ของอื่นที่ไม่อยู่ในรายการสต๊อก"
const blank = () => ({ id: null, log_date: svc.bangkokToday(), source: "staff", item_id: "", title: "", qty: "", unit: "", amount: "", note: "" });
const st = { items: svc.cachedItems(), rows: null, bills: null, billsErr: false, meta: { fresh: true }, form: blank(), saving: false, seq: 0, openBill: null };

export function buyBody(ctx) {
  const root = h("div", { class: "page stack ops-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday(), from = svc.addDays(today, -HISTORY_DAYS);
  if (svc.pendingCount()) await svc.flushOutbox();
  const [it, lg, ob] = await Promise.all([svc.fetchItems(), svc.fetchLogs("buy", from, today), svc.fetchOwnerPurchases(from, today)]);
  if (my !== st.seq) return;
  st.items = it.data; st.rows = lg.data; st.bills = ob.data || []; st.billsErr = !ob.fresh && !ob.data;
  st.meta = { fresh: it.fresh && lg.fresh, at: lg.at || it.at };
  if (root.isConnected && !root.contains(document.activeElement)) paint(root, ctx);
}

// บิลจากระบบบัญชี → แหล่งที่ซื้อ (ดูจากคำใน match ของ BUY_SOURCES)
function billSource(b) {
  const s = (String(b.source || "") + " " + String(b.seller || "")).toLowerCase();
  const hit = BUY_SOURCES.find((x) => x.match.some((m) => s.includes(m)));
  return hit ? hit.id : "other";
}

function paint(root, ctx) {
  const f = st.form, today = svc.bangkokToday(), isOwner = ctx.role === "owner";
  const itemById = new Map(st.items.map((x) => [x.id, x]));
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at, pending: svc.pendingCount(), rejected: svc.rejectedRows().length })];
  const free = f.item_id === FREE, item = itemById.get(f.item_id);

  // ---------- ฟอร์ม ----------
  const save = primaryButton(st.saving ? "กำลังบันทึก…" : f.id ? "บันทึกการแก้ไข" : "บันทึกของเข้า", async () => {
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
      meta: f.bill ? { bill_id: f.bill } : (f.meta || null), note: String(f.note || "").trim() || null, by_name: who(ctx) };
    let r = null;
    try { r = await svc.saveLogs([row]); } catch (e) { console.error("[buy] save", e); }
    st.saving = false;
    if (!r || !r.saved) { save.disabled = false; ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); return; }
    ctx.toast && ctx.toast(r.rejected ? "ระบบไม่รับรายการนี้ แจ้งเจ้าของร้าน" : (r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว · จะส่งเองเมื่อต่อเน็ตได้") + (item ? " · เข้าสต๊อก " + item.name + " +" + fmtQty(qty) + " " + unit : ""), r.rejected ? "err" : undefined);
    st.form = { ...blank(), log_date: f.log_date, source: f.source };
    if (root.isConnected) { paint(root, ctx); reload(root, ctx); }
  });

  const groupOf = (who) => BUY_SOURCES.filter((s) => s.who === who).map((s) => ({ v: s.id, t: s.name }));
  const pickSource = (v) => { f.source = v; paint(root, ctx); };
  kids.push(card({ icon: f.id ? "✏️" : "🛒", title: f.id ? "แก้รายการซื้อ" : "บันทึกของที่ซื้อเข้าร้าน", hint: "ของเข้าร้านเมื่อไหร่ บันทึกตรงนี้ · ระบบบวกเข้าสต๊อกให้เอง ตามวันที่ที่เลือก" },
    f.bill && note("กำลังรับของจากบิลของเจ้าของ · เลือกให้ตรงกับรายการสต๊อก แล้วกดบันทึก", { iconName: "truck" }),
    field("ของเข้าวันไหน", dateInput({ value: f.log_date, max: today, onChange: (v) => { f.log_date = v > today ? today : v; } })).node,
    h("div", { class: "ops-field" }, h("span", { class: "ops-label" }, "พนักงานซื้อเอง"), chips({ value: f.source, options: groupOf("staff"), onChange: pickSource })),
    h("div", { class: "ops-field" }, h("span", { class: "ops-label" }, "เจ้าของซื้อให้ (ของมาส่ง)"), chips({ value: f.source, options: groupOf("owner"), onChange: pickSource })),
    field("ซื้ออะไร", selectInput({ value: f.item_id, onChange: (v) => { f.item_id = v; paint(root, ctx); },
      options: [{ v: "", t: "– เลือกรายการ –" },
        ...st.items.filter((x) => x.active !== false || x.id === f.item_id).map((x) => ({ v: x.id, t: x.name + " (" + x.unit + ")", group: x.grp })),
        { v: FREE, t: "ของอื่น ที่ไม่อยู่ในรายการสต๊อก" }] })).node,
    free && field("ชื่อของ", textInput({ value: f.title, placeholder: "เช่น ถุงขยะ / น้ำยาล้างจาน", onInput: (v) => { f.title = v; } }), { hint: "ของอื่นจะไม่ถูกนับเข้าสต๊อก (เก็บไว้เป็นประวัติการซื้อ)" }).node,
    h("div", { class: "ops-two" },
      field("จำนวน" + (item ? " (" + item.unit + ")" : ""), textInput({ value: f.qty, numeric: true, placeholder: "0", onInput: (v) => { f.qty = v; } })).node,
      free ? field("หน่วย", textInput({ value: f.unit, placeholder: "กก. / ขวด", onInput: (v) => { f.unit = v; } })).node
        : field("ราคารวม (บาท)", textInput({ value: f.amount, numeric: true, placeholder: "ไม่รู้เว้นว่าง", onInput: (v) => { f.amount = v; } })).node),
    free && field("ราคารวม (บาท)", textInput({ value: f.amount, numeric: true, placeholder: "ไม่รู้เว้นว่าง", onInput: (v) => { f.amount = v; } })).node,
    field("หมายเหตุ", textInput({ value: f.note, placeholder: "เช่น ร้านที่ซื้อ / เลขบิล", onInput: (v) => { f.note = v; } })).node,
    save,
    (f.id || f.bill) && h("button", { type: "button", class: "btn btn-block prep-cancel", onClick: () => { st.form = blank(); paint(root, ctx); } }, "ยกเลิก"),
  ));

  // ---------- ประวัติที่บันทึก ----------
  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (!st.rows.length) {
    kids.push(emptyState({ iconName: "cart", title: "ยังไม่มีรายการซื้อใน " + HISTORY_DAYS + " วันล่าสุด", sub: "บันทึกรายการแรกจากฟอร์มด้านบน", compact: true }));
  } else {
    const byDate = new Map();
    for (const r of st.rows) (byDate.get(r.log_date) || byDate.set(r.log_date, []).get(r.log_date)).push(r);
    for (const d of [...byDate.keys()].sort().reverse()) {
      const rows = byDate.get(d), sum = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
      kids.push(card({ icon: "🧺", title: dayLabel(d), right: rows.length + " รายการ" + (sum ? " · " + fmtBaht(sum) + " บาท" : "") },
        rows.map((r) => {
          const it = r.item_id ? itemById.get(r.item_id) : null;
          return h("div", { class: "ops-line" },
            h("div", { class: "ops-line-main" },
              h("div", { class: "ops-line-t" }, (it ? it.name : r.title) || "–"),
              h("div", { class: "ops-line-s" + (r.item_id ? " ok" : "") }, buySource(r.source).name + (r.item_id ? " · เข้าสต๊อกแล้ว" : " · ไม่นับเข้าสต๊อก") + (r.amount != null ? " · " + fmtBaht(r.amount) + " บาท" : "") + (r.by_name ? " · " + r.by_name : "") + (r.note ? " · " + r.note : ""))),
            h("div", { class: "ops-line-q tnum" }, fmtQty(r.qty)),
            h("div", { class: "ops-line-u" }, r.unit || ""),
            h("div", { class: "ops-line-act" },
              h("button", { type: "button", class: "btn ops-mini", "aria-label": "แก้", onClick: () => {
                st.form = { id: r.id, log_date: r.log_date, source: r.source || "other", item_id: r.item_id || FREE, title: r.item_id ? "" : (r.title || ""), qty: String(Number(r.qty)), unit: r.unit || "", amount: r.amount == null ? "" : String(Number(r.amount)), note: r.note || "", meta: r.meta || null };
                paint(root, ctx); window.scrollTo(0, 0);
              } }, pi("edit", 15)),
              confirmButton({ label: "", confirm: "ลบ?", onConfirm: async () => {
                await svc.voidLog({ ...r, by_name: who(ctx) });
                ctx.toast && ctx.toast("ลบแล้ว" + (r.item_id ? " · ยอดสต๊อกถูกหักคืนให้เอง" : ""));
                if (st.form.id === r.id) st.form = blank();
                if (root.isConnected) reload(root, ctx);
              } })));
        })));
    }
  }

  // ---------- บิลที่เจ้าของสั่งให้ (จากระบบบัญชี) ----------
  const bills = st.bills || [];
  const received = new Set((st.rows || []).map((r) => r.meta && r.meta.bill_id).filter(Boolean));
  if (bills.length) {
    kids.push(note("ด้านล่างคือบิลที่เจ้าของสั่งให้สาขา (ดึงมาจากระบบบัญชีทุกคืน) · ของมาถึงร้านแล้ว กด รับเข้า ที่รายการนั้น เพื่อบวกเข้าสต๊อก", { iconName: "truck" }));
    for (const src of BUY_SOURCES.filter((s) => s.who === "owner")) {
      const list = bills.filter((b) => billSource(b) === src.id).sort((a, b) => (a.d < b.d ? 1 : -1));
      if (!list.length) continue;
      const total = list.reduce((s, b) => s + (Number(b.paid) || 0), 0);
      kids.push(card({ icon: "🧾", title: src.name, right: list.length + " บิล" + (isOwner && total ? " · " + fmtBaht(total) + " บาท" : "") },
        list.map((b) => {
          const open = st.openBill === b.bill_id, items = Array.isArray(b.items) ? b.items : [];
          return h("div", { class: "ops-bill" },
            h("button", { type: "button", class: "ops-rowbtn" + (open ? " on" : ""), onClick: () => { st.openBill = open ? null : b.bill_id; paint(root, ctx); } },
              h("span", { class: "ops-rowbtn-t" }, dayLabel(b.d, { short: true }) + (b.seller ? " · " + b.seller : "")),
              h("span", { class: "ops-rowbtn-s" }, items.length + " รายการ" + (isOwner && b.paid != null ? " · " + fmtBaht(b.paid) + " บาท" : "") + (received.has(b.bill_id) ? " · รับเข้าแล้วบางส่วน" : "")),
              pi(open ? "chevd" : "chev", 15)),
            open && h("div", { class: "ops-bill-items" }, items.length ? items.map((x) => h("div", { class: "ops-line" },
              h("div", { class: "ops-line-main" }, h("div", { class: "ops-line-t sm" }, x.name || "–")),
              h("div", { class: "ops-line-q tnum sm" }, fmtQty(x.qty)),
              h("div", { class: "ops-line-u" }, x.unit || ""),
              h("div", { class: "ops-line-act" }, h("button", { type: "button", class: "btn btn-soft ops-mini wide", onClick: () => {
                st.form = { ...blank(), log_date: today, source: src.id, item_id: "", title: String(x.name || "").slice(0, 80), qty: x.qty == null ? "" : String(Number(x.qty)), unit: x.unit || "", note: "จากบิล " + dayLabel(b.d, { short: true }) + " · " + String(x.name || "").slice(0, 60), bill: b.bill_id };
                paint(root, ctx); window.scrollTo(0, 0);
              } }, "รับเข้า")))) : h("div", { class: "ops-hint" }, "บิลนี้ไม่มีรายละเอียดรายการ")));
        })));
    }
  } else if (st.bills && !st.billsErr) {
    kids.push(foot("ไม่มีบิลที่เจ้าของสั่งให้สาขาใน " + HISTORY_DAYS + " วันล่าสุด"));
  }
  kids.push(foot("บิลของเจ้าของ: หน้านี้ไม่บวกเข้าสต๊อกให้เอง เพราะชื่อสินค้าในบิลไม่ตรงกับชื่อที่ร้านนับ · ต้องกด รับเข้า ทีละรายการ" + (isOwner ? "" : " · ราคาเห็นเฉพาะเจ้าของ")));
  root.replaceChildren(...kids);
}
