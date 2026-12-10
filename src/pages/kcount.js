// ============================================================
// pages/kcount.js — นับสต๊อกครัวพระราม9 (ส่วนเนื้อหา ใช้ในแท็บ "เตรียมของ")
// รายการมาจาก config/kitchenCount.js · บันทึกผ่าน services/kitchenCountService.js
// พิมพ์ค้างไว้ไม่หาย (เก็บร่างในเครื่อง) · กรอกเฉพาะที่นับ ช่องว่าง = ไม่บันทึกรายการนั้น
// ไม่โชว์ "ยอดตามระบบ" ให้พนักงานเห็นโดยตั้งใจ — นับแบบไม่เห็นเฉลย ตัวเลขถึงจะเชื่อได้
// ============================================================

import { h } from "../utils/dom.js";
import { pi } from "../components/icons.js";
import { note } from "../components/components.js";
import { load, save } from "../utils/storage.js";
import { COUNT_GROUPS } from "../config/kitchenCount.js";
import { parseQty, saveRawCount, lastRawCount, pendingCount, flushOutbox, allCountItems } from "../services/kitchenCountService.js";
import { bangkokToday } from "../services/prepPlanService.js";

const DRAFT = "draft:kcount";
const st = { vals: load(DRAFT, {}), saving: false };
const fmt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 3 });

export function kcountBody(ctx) {
  const root = h("div", { class: "page stack", style: { paddingBottom: "20px" } });
  paint(root, ctx);
  if (pendingCount()) flushOutbox().then(() => { if (root.isConnected) paint(root, ctx); });
  return root;
}

function paint(root, ctx) {
  const filledCount = () => allCountItems().filter((it) => parseQty(st.vals[it.id]) != null).length;
  const total = allCountItems().length;

  const saveBtn = h("button", { type: "button", class: "btn btn-primary btn-block kc-save" });
  const setBtn = () => {
    const n = filledCount();
    saveBtn.disabled = st.saving || n === 0;
    saveBtn.style.opacity = saveBtn.disabled ? 0.5 : 1;
    saveBtn.replaceChildren(pi("check", 16), st.saving ? "กำลังบันทึก…" : n ? "บันทึกผลนับ " + n + " รายการ" : "กรอกจำนวนก่อน แล้วกดบันทึก");
  };
  saveBtn.addEventListener("click", async () => {
    if (st.saving || !filledCount()) return;
    st.saving = true; setBtn();
    let r;
    try { r = await saveRawCount(st.vals, ctx.user ? ctx.user.name : (ctx.role === "owner" ? "เจ้าของ" : "พนักงาน")); }
    catch (e) { console.error("[kcount] save", e); r = null; }
    st.saving = false;
    if (!r || !r.saved) { ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง"); setBtn(); return; }
    st.vals = {}; save(DRAFT, st.vals);
    ctx.toast && ctx.toast(r.sent ? "บันทึกผลนับแล้ว " + r.saved + " รายการ" : "เก็บไว้ในเครื่องแล้ว " + r.saved + " รายการ · จะส่งเองเมื่อต่อเน็ตได้");
    if (root.isConnected) paint(root, ctx);
  });

  const row = (it) => {
    const inp = h("input", {
      type: "text", inputMode: "decimal", class: "qty-in kc-in" + (st.vals[it.id] ? " filled" : ""),
      value: st.vals[it.id] || "", placeholder: "–", "aria-label": it.name + " (" + it.unit + ")",
    });
    inp.addEventListener("input", () => {
      const v = inp.value.replace(/[^0-9.]/g, "");
      if (v !== inp.value) inp.value = v;
      if (v) st.vals[it.id] = v; else delete st.vals[it.id];
      inp.classList.toggle("filled", Boolean(v));
      inp.classList.toggle("bad", Boolean(v) && parseQty(v) == null);
      save(DRAFT, st.vals); setBtn();
    });
    return h("label", { class: "kc-row" },
      h("span", { class: "kc-name" }, it.name), inp, h("span", { class: "kc-unit" }, it.unit));
  };

  const kids = [];
  const pend = pendingCount();
  if (pend) kids.push(note("มีผลนับ " + pend + " บรรทัดยังส่งไม่ถึงระบบ (เน็ตหลุด) · เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อเปิดหน้านี้ตอนมีเน็ต", { amber: true }));
  const last = lastRawCount();
  if (last && last.date === bangkokToday()) {
    kids.push(h("div", { class: "soft-card soft-green kc-done" },
      h("div", { class: "kc-done-t" }, "✅ วันนี้บันทึกแล้ว " + last.lines.length + " รายการ" + (last.by ? " · " + last.by : "")),
      h("div", { class: "kc-done-l" }, last.lines.map((l) => l.name + " " + fmt(l.qty) + " " + l.unit).join(" · ")),
      h("div", { class: "kc-done-s" }, "นับผิด? กรอกรายการนั้นใหม่แล้วกดบันทึกอีกครั้ง ระบบใช้ตัวเลขล่าสุด")));
  }
  kids.push(note("กรอกเฉพาะรายการที่นับ · ช่องที่เว้นว่างจะไม่ถูกบันทึก · ของหมดให้กรอก 0", { iconName: "scale" }));
  for (const g of COUNT_GROUPS) {
    kids.push(h("div", { class: "kc-card" },
      h("div", { class: "kc-head" }, h("span", { class: "kc-ic" }, g.icon), h("span", null, g.name),
        h("span", { class: "kc-n" }, g.items.length + " รายการ")),
      g.hint && h("div", { class: "kc-hint" }, g.hint),
      g.items.map(row)));
  }
  kids.push(saveBtn, h("div", { class: "prep-foot" }, "ทั้งหมด " + total + " รายการ · ตัวเลขที่พิมพ์ค้างไว้ไม่หายแม้ปิดแอป"));
  setBtn();
  root.replaceChildren(...kids);
}
