// ============================================================
// pages/ops/items.js — เพิ่ม / แก้ / ซ่อน รายการสต๊อกครัว (เปิดจากแท็บ นับสต๊อก)
//   • ทุกคนแก้ได้: ชื่อ · หน่วย · หมวด (เลือกจากหมวดที่กำหนด) · ซ่อน/แสดง · เพิ่มรายการใหม่
//   • เฉพาะเจ้าของ: สร้างหมวดใหม่ (กันหมวดเละ)
//   • เฉพาะเจ้าของ: ผูกการตัดสต๊อกอัตโนมัติ (ตามยอดขาย) + ผูกของที่ทองหล่อส่งมา
//   • ไม่มีปุ่มลบจริง — "ซ่อน" แทน ประวัติเดิมยังอยู่ครบ
// ============================================================

import { h } from "../../utils/dom.js";
import { STOCK_GROUPS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { who, field, textInput, selectInput, primaryButton, textButton, foot, note, section, box, formBox, groupPicker, validGroup, ALL_GROUPS, more, switchBtn, subHead } from "./ui.js";
import { pi } from "../../components/icons.js";

const NEW_GROUP = "__new__";
const st = { items: [], sources: null, edit: null, saving: false, grp: null };

export function itemsBody(ctx, { onBack } = {}) {
  st.items = svc.cachedItems(); st.edit = null;
  const root = h("div", { class: "o-page", style: { padding: 0 } });
  paint(root, ctx, onBack);
  svc.fetchItems().then((r) => { st.items = r.data; if (root.isConnected && !st.edit) paint(root, ctx, onBack); });
  if (ctx.role === "owner") svc.fetchSources().then((r) => { st.sources = r.data; if (root.isConnected && st.edit && !root.contains(document.activeElement)) paint(root, ctx, onBack); });
  return root;
}

function paint(root, ctx, onBack) {
  if (st.edit) { root.replaceChildren(form(root, ctx, onBack)); return; }
  const all = svc.groupItems(st.items, { activeOnly: false }), names = all.map((g) => g.name);
  st.grp = validGroup(st.grp, names);
  root.replaceChildren(
    subHead("นับสต๊อก", onBack, "รายการที่นับ", "แตะรายการเพื่อแก้ ไม่ใช้แล้วให้ซ่อน ประวัติเดิมยังอยู่"),
    primaryButton("เพิ่มรายการใหม่", () => { st.edit = { name: "", unit: "", grp: st.grp === ALL_GROUPS ? "" : st.grp, active: true, _new: true }; paint(root, ctx, onBack); window.scrollTo(0, 0); }),
    section(groupPicker({ value: st.grp, groups: names, onChange: (g) => { st.grp = g; paint(root, ctx, onBack); } }),
      box(all.filter((g) => st.grp === ALL_GROUPS || g.name === st.grp).map((g) => [st.grp === ALL_GROUPS && h("h3", { class: "o-inhead" }, g.name), g.items.map((it) => {
        const edit = pi("edit", 18); edit.style.color = "var(--o-blue-ink)"; edit.style.flex = "none";
        return h("button", { type: "button", class: "o-row o-tap" + (it.active === false ? " o-off" : ""), onClick: () => { st.edit = { ...it }; paint(root, ctx, onBack); window.scrollTo(0, 0); } },
          h("span", { class: "o-main" }, h("b", null, it.name)), h("span", { class: "o-s" }, it.unit + (it.active === false ? " · ซ่อนอยู่" : "")), edit);
      })])),
      foot("ทั้งหมด " + st.items.length + " รายการ")));
}

function form(root, ctx, onBack) {
  const e = st.edit, owner = ctx.role === "owner";
  const groupNames = [...new Set([...STOCK_GROUPS, ...st.items.map((x) => x.grp)])].filter(Boolean);
  let newGroup = e._newGroup || "";
  const useVal = e.prep_name ? "prep:" + e.prep_name : e.ledger_id ? "ledger:" + e.ledger_id : "";
  const src = st.sources || { prep: [], ledger: [], r9: [] };
  const useOpts = [{ v: "", t: "ไม่ตัดอัตโนมัติ (ยอดเปลี่ยนเมื่อนับหรือมีของเข้าเท่านั้น)" },
    ...(src.prep || []).map((n) => ({ v: "prep:" + n, t: n, group: "ตามยอดขายเนื้อสัตว์ (กรัม)" })),
    ...(src.ledger || []).map((x) => ({ v: "ledger:" + x.id, t: x.name + " (" + x.unit + ")", group: "ตามสูตรอาหารของระบบกลาง" }))];
  if (useVal && !useOpts.some((o) => o.v === useVal)) useOpts.push({ v: useVal, t: useVal.replace(/^(prep|ledger):/, "") });

  const redraw = () => root.replaceChildren(form(root, ctx, onBack));
  const back = () => { st.edit = null; paint(root, ctx, onBack); window.scrollTo(0, 0); };
  const sw = (label, on, set) => h("div", { class: "o-switchrow" }, h("span", null, label), switchBtn(on, label, (v) => { set(v); redraw(); }));
  const kids = [
    field("ชื่อรายการ", textInput({ value: e.name, placeholder: "เช่น อกไก่สับ", onInput: (v) => { e.name = v; } })).node,
    h("div", { class: "o-two" },
      field("หน่วยที่นับ", textInput({ value: e.unit, placeholder: "kg ถุง ขวด", onInput: (v) => { e.unit = v; } })).node,
      field("หมวด", selectInput({ value: e._pickNew ? NEW_GROUP : e.grp, options: [...(e.grp || e._pickNew ? [] : [{ v: "", t: "เลือกหมวด" }]), ...groupNames.map((g) => ({ v: g, t: g })), ...(owner ? [{ v: NEW_GROUP, t: "＋ สร้างหมวดใหม่" }] : [])],
        onChange: (v) => { if (v === NEW_GROUP) { e._pickNew = true; } else { e._pickNew = false; e.grp = v; } redraw(); } })).node),
    owner && e._pickNew && field("ชื่อหมวดใหม่", textInput({ value: newGroup, placeholder: "เช่น ของแช่แข็ง", onInput: (v) => { newGroup = v; e._newGroup = v; } })).node,
    sw("แสดงในหน้านับสต๊อก", e.active !== false, (on) => { e.active = on; })];

  if (owner) {
    const box2 = more("ตัดสต๊อกและแจ้งเตือน (เจ้าของ)",
      st.sources ? null : note("กำลังโหลดตัวเลือก… ถ้าไม่ขึ้น แปลว่าต่อเน็ตไม่ได้ บันทึกส่วนบนได้ตามปกติ", { tone: "warn" }),
      field("ตัดตาม", selectInput({ value: useVal, options: useOpts, onChange: (v) => {
        if (v.startsWith("prep:")) e.prep_name = v.slice(5);
        else if (v.startsWith("ledger:")) { e.prep_name = null; e.ledger_id = v.slice(7); }
        else { e.prep_name = null; e.ledger_id = null; }
      } }), { hint: "ระบบหักยอดให้ทุกวันตามยอดขาย" }).node,
      field("1 " + (e.unit || "หน่วย") + " เท่ากับกี่ กก. / ขวด / แผง ของระบบ", textInput({ value: e.src_per == null ? "1" : String(e.src_per), numeric: true, onInput: (v) => { e.src_per = v; } }), { hint: "หน่วยเดียวกันใส่ 1 · เช่น ซอส 1 ถุง หนัก 1.5 กก. ใส่ 1.5" }).node,
      sw("แจ้งเตือนเมื่อหมด / ใกล้หมด", e.alert_off !== true, (on) => { e.alert_off = !on; }),
      e.alert_off !== true && field("เตือนเมื่อเหลือไม่เกิน (" + (e.unit || "หน่วย") + ")", textInput({ value: e.min_qty == null ? "" : String(e.min_qty), numeric: true, placeholder: "เว้นว่าง ระบบคิดให้", onInput: (v) => { e.min_qty = v; } }),
        { hint: "เว้นว่าง = เตือนเมื่อเหลือพอใช้ไม่ถึง 2 วัน · ของที่ระบบตัดเองไม่ได้ เช่น ผัก ถุง กล่อง ให้ใส่ตัวเลขเอง ไม่อย่างนั้นจะเตือนเฉพาะตอนหมด" }).node,
      (src.r9 || []).length > 0 && h("details", { class: "o-r9" }, h("summary", null, "ของที่ทองหล่อส่งมา ตัวไหนเข้ารายการนี้ (" + (e.r9_ids || []).length + ")"),
        (src.r9 || []).map((x) => {
          const cb = h("input", { type: "checkbox" }); cb.checked = (e.r9_ids || []).includes(x.id);
          cb.addEventListener("change", () => { const s = new Set(e.r9_ids || []); if (cb.checked) s.add(x.id); else s.delete(x.id); e.r9_ids = [...s]; });
          return h("label", { class: "o-check" }, cb, h("span", null, x.name + " (" + x.unit + ")"));
        })));
    box2.classList.add("tint"); box2.open = e._more === true; box2.addEventListener("toggle", () => { e._more = box2.open; });
    kids.push(box2);
  }

  const btn = primaryButton(st.saving ? "กำลังบันทึก…" : "บันทึกรายการ", async () => {
    if (st.saving) return;
    const grp = owner && e._pickNew ? String(newGroup || "").trim() : e.grp;
    const sameGroup = st.items.filter((x) => x.grp === grp && x.id !== e.id);
    const item = { ...e, grp };
    delete item._new; delete item._pickNew; delete item._newGroup; delete item._more;
    if (e._new || !Number.isFinite(Number(item.sort_order))) item.sort_order = (sameGroup.length ? Math.max(...sameGroup.map((x) => Number(x.sort_order) || 0)) : Math.max(0, ...st.items.map((x) => Number(x.sort_order) || 0))) + 5;
    if (st.items.some((x) => x.id !== e.id && x.active !== false && String(x.name).trim() === String(item.name || "").trim())) { ctx.toast && ctx.toast("มีรายการชื่อนี้อยู่แล้ว", "err"); return; }
    st.saving = true; btn.disabled = true;
    let r = null;
    try { r = await svc.saveItem(item, who(ctx)); } catch (err) { console.error("[items] save", err); }
    st.saving = false; btn.disabled = false;
    if (!r || !r.ok) { ctx.toast && ctx.toast((r && r.error) || "บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); return; }
    ctx.toast && ctx.toast(r.sent ? "บันทึกรายการแล้ว" : "เก็บไว้ในเครื่องแล้ว · จะส่งเองเมื่อต่อเน็ตได้");
    st.edit = null; st.grp = grp; st.items = svc.cachedItems();
    if (root.isConnected) paint(root, ctx, onBack);
    svc.fetchItems().then((x) => { st.items = x.data; if (root.isConnected && !st.edit) paint(root, ctx, onBack); });
  });
  const card = formBox(kids, btn, textButton("ยกเลิก", back)); card.classList.add("edit");
  return h("div", { class: "o-page", style: { padding: 0 } }, subHead("รายการที่นับ", back, e._new ? "เพิ่มรายการใหม่" : "แก้รายการ"), card);
}
