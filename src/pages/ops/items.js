// ============================================================
// pages/ops/items.js — เพิ่ม / แก้ / ซ่อน รายการสต๊อกครัว (เปิดจากแท็บ นับสต๊อก และ สต๊อกรวม)
//   • ทุกคนแก้ได้: ชื่อ · หน่วย · หมวด (เลือกจากหมวดที่กำหนด) · ซ่อน/แสดง · เพิ่มรายการใหม่
//   • เฉพาะเจ้าของ: สร้างหมวดใหม่ (กันหมวดเละ)
//   • เฉพาะเจ้าของ: ผูกการตัดสต๊อกอัตโนมัติ (ตามยอดขาย) + ผูกของที่ทองหล่อส่งมา
//   • ไม่มีปุ่มลบจริง — "ซ่อน" แทน ประวัติเดิมยังอยู่ครบ
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note, toggle } from "../../components/components.js";
import { groupIcon, STOCK_GROUPS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { who, card, field, textInput, selectInput, primaryButton, softButton, foot } from "./ui.js";

const NEW_GROUP = "__new__";
const st = { items: [], sources: null, edit: null, saving: false };

export function itemsBody(ctx, { onBack } = {}) {
  st.items = svc.cachedItems(); st.edit = null;
  const root = h("div", { class: "stack" });
  paint(root, ctx, onBack);
  svc.fetchItems().then((r) => { st.items = r.data; if (root.isConnected && !st.edit) paint(root, ctx, onBack); });
  if (ctx.role === "owner") svc.fetchSources().then((r) => { st.sources = r.data; if (root.isConnected && st.edit && !root.contains(document.activeElement)) paint(root, ctx, onBack); });
  return root;
}

function paint(root, ctx, onBack) {
  if (st.edit) { root.replaceChildren(form(root, ctx, onBack)); return; }
  const groups = svc.groupItems(st.items, { activeOnly: false });
  root.replaceChildren(
    softButton("กลับ", onBack, { icon: "arrowl" }),
    note("แตะรายการเพื่อแก้ชื่อ หน่วย หรือหมวด · ไม่ใช้แล้วให้กด ซ่อน (ประวัติเดิมยังอยู่) · รายการที่ซ่อนจะเป็นสีจาง", { iconName: "edit" }),
    primaryButton("เพิ่มรายการใหม่", () => { st.edit = { name: "", unit: "", grp: "", active: true, _new: true }; paint(root, ctx, onBack); }, { icon: "plus" }),
    ...groups.map((g) => card({ icon: groupIcon(g.name), title: g.name, right: g.items.length + " รายการ" },
      g.items.map((it) => h("button", { type: "button", class: "ops-rowbtn" + (it.active === false ? " ops-off" : ""), onClick: () => { st.edit = { ...it }; paint(root, ctx, onBack); } },
        h("span", { class: "ops-rowbtn-t" }, it.name),
        h("span", { class: "ops-rowbtn-s" }, it.unit + (it.active === false ? " · ซ่อนอยู่" : "")),
        pi("edit", 15))))),
    foot("ทั้งหมด " + st.items.length + " รายการ"),
  );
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

  const kids = [softButton("กลับไปหน้ารายการ", () => { st.edit = null; paint(root, ctx, onBack); }, { icon: "arrowl" })];
  kids.push(card({ icon: e._new ? "➕" : "✏️", title: e._new ? "เพิ่มรายการใหม่" : "แก้รายการ" },
    field("ชื่อรายการ", textInput({ value: e.name, placeholder: "เช่น อกไก่สับ", onInput: (v) => { e.name = v; } })).node,
    field("หน่วยที่นับ", textInput({ value: e.unit, placeholder: "เช่น kg, ถุง, ขวด, แพ็ค", onInput: (v) => { e.unit = v; } })).node,
    field("หมวด", selectInput({ value: e._pickNew ? NEW_GROUP : e.grp, options: [...(e.grp || e._pickNew ? [] : [{ v: "", t: "– เลือกหมวด –" }]), ...groupNames.map((g) => ({ v: g, t: groupIcon(g) + " " + g })), ...(owner ? [{ v: NEW_GROUP, t: "＋ สร้างหมวดใหม่ (เจ้าของ)" }] : [])],
      onChange: (v) => { if (v === NEW_GROUP) { e._pickNew = true; } else { e._pickNew = false; e.grp = v; } root.replaceChildren(form(root, ctx, onBack)); } })).node,
    owner && e._pickNew && field("ชื่อหมวดใหม่", textInput({ value: newGroup, placeholder: "เช่น ของแช่แข็ง", onInput: (v) => { newGroup = v; e._newGroup = v; } })).node,
    h("div", { class: "ops-toggle" }, h("span", null, "แสดงในหน้านับสต๊อก"), toggle(e.active !== false, (on) => { e.active = on; root.replaceChildren(form(root, ctx, onBack)); })),
  ));

  if (owner) {
    kids.push(card({ icon: "⚙️", title: "ตัดสต๊อกอัตโนมัติ (เจ้าของ)", hint: "ระบบหักยอดให้ทุกวันตามยอดขาย · เลือกว่ารายการนี้ตัดตามอะไร" },
      st.sources ? null : note("กำลังโหลดตัวเลือก… (ถ้าไม่ขึ้น แปลว่าต่อเน็ตไม่ได้ บันทึกส่วนบนได้ตามปกติ)", { amber: true }),
      field("ตัดตาม", selectInput({ value: useVal, options: useOpts, onChange: (v) => {
        if (v.startsWith("prep:")) e.prep_name = v.slice(5);
        else if (v.startsWith("ledger:")) { e.prep_name = null; e.ledger_id = v.slice(7); }
        else { e.prep_name = null; e.ledger_id = null; }
      } })).node,
      field("1 " + (e.unit || "หน่วย") + " = กี่ กก. / ขวด / แผง ของระบบ", textInput({ value: e.src_per == null ? "1" : String(e.src_per), numeric: true, onInput: (v) => { e.src_per = v; } }),
        { hint: "หน่วยเดียวกับระบบให้ใส่ 1 · เช่น ซอส 1 ถุง หนัก 1.5 กก. ให้ใส่ 1.5" }).node,
      h("div", { class: "ops-toggle" }, h("span", null, "แจ้งเตือนเมื่อหมด / ใกล้หมด"), toggle(e.alert_off !== true, (on) => { e.alert_off = !on; root.replaceChildren(form(root, ctx, onBack)); })),
      e.alert_off !== true && field("เตือนเมื่อเหลือไม่เกิน (" + (e.unit || "หน่วย") + ")", textInput({ value: e.min_qty == null ? "" : String(e.min_qty), numeric: true, placeholder: "เว้นว่าง = ระบบคิดให้", onInput: (v) => { e.min_qty = v; } }),
        { hint: "เว้นว่าง = ระบบเตือนเมื่อของเหลือพอใช้ไม่ถึง 2 วัน (คิดจากยอดขาย) · รายการที่ระบบตัดเองไม่ได้ เช่น ผัก ถุง กล่อง ให้ใส่ตัวเลขเอง ไม่อย่างนั้นจะเตือนเฉพาะตอนหมด" }).node,
      (src.r9 || []).length ? h("details", { class: "ops-details" },
        h("summary", null, "ของที่ทองหล่อส่งมา ตัวไหนเข้ารายการนี้ (" + (e.r9_ids || []).length + ")"),
        (src.r9 || []).map((x) => {
          const cb = h("input", { type: "checkbox" }); cb.checked = (e.r9_ids || []).includes(x.id);
          cb.addEventListener("change", () => { const s = new Set(e.r9_ids || []); if (cb.checked) s.add(x.id); else s.delete(x.id); e.r9_ids = [...s]; });
          return h("label", { class: "ops-check" }, cb, h("span", null, x.name + " (" + x.unit + ")"));
        })) : null,
    ));
  }

  const btn = primaryButton(st.saving ? "กำลังบันทึก…" : "บันทึกรายการ", async () => {
    if (st.saving) return;
    const grp = owner && e._pickNew ? String(newGroup || "").trim() : e.grp;
    const sameGroup = st.items.filter((x) => x.grp === grp && x.id !== e.id);
    const item = { ...e, grp };
    delete item._new; delete item._pickNew; delete item._newGroup;
    if (e._new || !Number.isFinite(Number(item.sort_order))) item.sort_order = (sameGroup.length ? Math.max(...sameGroup.map((x) => Number(x.sort_order) || 0)) : Math.max(0, ...st.items.map((x) => Number(x.sort_order) || 0))) + 5;
    if (st.items.some((x) => x.id !== e.id && x.active !== false && String(x.name).trim() === String(item.name || "").trim())) { ctx.toast && ctx.toast("มีรายการชื่อนี้อยู่แล้ว", "err"); return; }
    st.saving = true; btn.disabled = true;
    let r = null;
    try { r = await svc.saveItem(item, who(ctx)); } catch (err) { console.error("[items] save", err); }
    st.saving = false; btn.disabled = false;
    if (!r || !r.ok) { ctx.toast && ctx.toast((r && r.error) || "บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); return; }
    ctx.toast && ctx.toast(r.sent ? "บันทึกรายการแล้ว" : "เก็บไว้ในเครื่องแล้ว · จะส่งเองเมื่อต่อเน็ตได้");
    st.edit = null; st.items = svc.cachedItems();
    if (root.isConnected) paint(root, ctx, onBack);
    svc.fetchItems().then((x) => { st.items = x.data; if (root.isConnected && !st.edit) paint(root, ctx, onBack); });
  });
  kids.push(btn);
  return h("div", { class: "stack" }, kids);
}
