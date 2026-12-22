// ============================================================
// pages/ops/count.js — แท็บ "นับสต๊อก"
//   • รายการมาจากฐานข้อมูล (ตามที่พนักงานนับจริง) แยกเป็นหมวด
//   • เลือกวัน → ถ้าวันนั้นเคยนับแล้ว ตัวเลขเดิมขึ้นให้แก้ได้เลย (ดูย้อนหลัง + แก้ไข = หน้าเดียวกัน)
//   • พิมพ์ค้างไว้ไม่หาย (เก็บร่างในเครื่องแยกตามวัน) · บันทึกเฉพาะช่องที่เปลี่ยน
//   • ไม่โชว์ "ยอดตามระบบ" ในหน้านี้โดยตั้งใจ — นับแบบไม่เห็นเฉลย ตัวเลขถึงจะเชื่อได้
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note } from "../../components/components.js";
import { load, save } from "../../utils/storage.js";
import { groupIcon, COUNT_YESTERDAY_BEFORE_HOUR, HISTORY_DAYS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, fmtQty, who, statusNotes, card, chips, dateInput, softButton, foot, loadingBox } from "./ui.js";
import { itemsBody } from "./items.js";

const DRAFT = "kops:countDraft";   // { "YYYY-MM-DD": { itemId: "ข้อความที่พิมพ์" } }
const st = { date: null, other: false, items: svc.cachedItems(), logs: [], meta: { fresh: true }, loaded: false, saving: false, sub: null, seq: 0 };

const drafts = () => load(DRAFT, {});
const draftOf = (date) => drafts()[date] || {};
function setDraft(date, itemId, v) {
  const all = drafts(); const d = { ...(all[date] || {}) };
  if (v === undefined) delete d[itemId]; else d[itemId] = v;
  const keep = {};                       // เก็บร่างแค่ไม่กี่วันล่าสุด กันบวมเครื่อง
  for (const k of Object.keys({ ...all, [date]: d }).sort().slice(-6)) keep[k] = k === date ? d : all[k];
  if (!Object.keys(d).length) delete keep[date];
  save(DRAFT, keep);
}
function clearDraft(date) { const all = drafts(); delete all[date]; save(DRAFT, all); }

const defaultDate = () => { const t = svc.bangkokToday(); return svc.bangkokHour() < COUNT_YESTERDAY_BEFORE_HOUR ? svc.addDays(t, -1) : t; };

export function countBody(ctx) {
  if (!st.date) st.date = defaultDate();
  const root = h("div", { class: "page stack ops-page" });
  paint(root, ctx);
  reload(root, ctx);
  return root;
}

async function reload(root, ctx) {
  const my = ++st.seq, today = svc.bangkokToday();
  if (svc.pendingCount()) await svc.flushOutbox();
  const [it, lg] = await Promise.all([svc.fetchItems(), svc.fetchLogs("count", svc.addDays(today, -HISTORY_DAYS), today)]);
  if (my !== st.seq) return;
  st.items = it.data; st.logs = lg.data;
  st.meta = { fresh: it.fresh && lg.fresh, at: lg.at || it.at };
  st.loaded = true;
  // ระหว่างพิมพ์อยู่ไม่วาดใหม่ (กันช่องที่กำลังพิมพ์หลุดโฟกัส)
  if (root.isConnected && !root.contains(document.activeElement)) paint(root, ctx);
}

function paint(root, ctx) {
  if (st.sub === "items") {
    root.replaceChildren(itemsBody(ctx, { onBack: () => { st.sub = null; st.items = svc.cachedItems(); paint(root, ctx); reload(root, ctx); } }));
    return;
  }
  const today = svc.bangkokToday(), yest = svc.addDays(today, -1), date = st.date;
  const savedMap = new Map(st.logs.filter((r) => r.log_date === date).map((r) => [r.item_id, r]));
  const draft = draftOf(date);
  const cur = (it) => (Object.prototype.hasOwnProperty.call(draft, it.id) ? draft[it.id] : savedMap.has(it.id) ? String(Number(savedMap.get(it.id).qty)) : "");
  const shown = st.items.filter((it) => it.active !== false || savedMap.has(it.id));

  // สิ่งที่จะบันทึก = ช่องที่ต่างจากของเดิม
  const changes = () => {
    const d = draftOf(date), up = [], del = [], bad = [];
    for (const it of shown) {
      if (!Object.prototype.hasOwnProperty.call(d, it.id)) continue;
      const v = String(d[it.id]).trim(), old = savedMap.get(it.id);
      if (v === "") { if (old) del.push(old); continue; }
      const n = svc.parseNum(v);
      if (n == null) { bad.push(it); continue; }
      if (!old || Number(old.qty) !== n) up.push({ it, n });
    }
    return { up, del, bad };
  };

  const saveBtn = h("button", { type: "button", class: "btn btn-primary btn-block kc-save" });
  const setBtn = () => {
    const c = changes(), n = c.up.length + c.del.length;
    saveBtn.disabled = st.saving || (n === 0 && !c.bad.length);
    saveBtn.style.opacity = saveBtn.disabled ? 0.5 : 1;
    saveBtn.replaceChildren(pi("check", 16), st.saving ? "กำลังบันทึก…" : c.bad.length ? "มี " + c.bad.length + " ช่องที่ไม่ใช่ตัวเลข" : n ? "บันทึกผลนับ " + n + " รายการ" : savedMap.size ? "ยังไม่ได้แก้อะไร" : "กรอกจำนวนก่อน แล้วกดบันทึก");
  };
  saveBtn.addEventListener("click", async () => {
    const c = changes();
    if (st.saving) return;
    if (c.bad.length) { ctx.toast && ctx.toast("แก้ช่องที่ขึ้นสีแดงก่อน: " + c.bad.map((x) => x.name).slice(0, 3).join(", "), "err"); return; }
    if (!c.up.length && !c.del.length) return;
    st.saving = true; setBtn();
    const by = who(ctx);
    const rows = [
      ...c.up.map(({ it, n }) => ({ id: svc.countId(date, it.id), kind: "count", log_date: date, item_id: it.id, qty: n, unit: it.unit, by_name: by })),
      ...c.del.map((old) => ({ ...old, void: true, by_name: by })),
    ];
    let r = null;
    try { r = await svc.saveLogs(rows); } catch (e) { console.error("[count] save", e); }
    st.saving = false;
    if (!r || !r.saved) { ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง", "err"); setBtn(); return; }
    clearDraft(date);
    ctx.toast && ctx.toast(r.rejected ? "มีบางรายการที่ระบบไม่รับ แจ้งเจ้าของร้าน" : r.sent ? "บันทึกผลนับแล้ว " + r.saved + " รายการ" : "เก็บไว้ในเครื่องแล้ว " + r.saved + " รายการ · จะส่งเองเมื่อต่อเน็ตได้", r.rejected ? "err" : undefined);
    if (root.isConnected) { paint(root, ctx); reload(root, ctx); }
  });

  const row = (it) => {
    const old = savedMap.get(it.id), v0 = cur(it);
    const inp = h("input", { type: "text", inputMode: "decimal", class: "qty-in kc-in" + (v0 ? " filled" : ""), value: v0, placeholder: "–", "aria-label": it.name + " (" + it.unit + ")" });
    inp.addEventListener("input", () => {
      const v = inp.value.replace(/[^0-9.]/g, "");
      if (v !== inp.value) inp.value = v;
      const same = old ? v !== "" && svc.parseNum(v) === Number(old.qty) : v === "";
      setDraft(date, it.id, same ? undefined : v);
      inp.classList.toggle("filled", Boolean(v));
      inp.classList.toggle("bad", Boolean(v) && svc.parseNum(v) == null);
      setBtn();
    });
    return h("label", { class: "kc-row" + (it.active === false ? " ops-off" : "") }, h("span", { class: "kc-name" }, it.name), inp, h("span", { class: "kc-unit" }, it.unit));
  };

  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at, pending: svc.pendingCount(), rejected: svc.rejectedRows().length })];

  // เลือกวัน
  const pick = !st.other && date === yest ? "y" : !st.other && date === today ? "t" : "o";
  kids.push(card({ icon: "📅", title: "ยอดที่นับ เป็นของสิ้นวันไหน", hint: "นับตอนเช้าก่อนเปิดร้าน = เลือกเมื่อวาน · นับหลังปิดร้าน = เลือกวันนี้" },
    chips({ value: pick, onChange: (v) => {
      if (v === "o") { st.other = true; } else { st.other = false; st.date = v === "y" ? yest : today; }
      paint(root, ctx);
    }, options: [{ v: "y", t: "เมื่อวาน · " + dayLabel(yest, { short: true }) }, { v: "t", t: "วันนี้ · " + dayLabel(today, { short: true }) }, { v: "o", t: "วันอื่น" }] }),
    pick === "o" && h("div", { class: "ops-gap" }, dateInput({ value: date, max: today, onChange: (v) => { st.date = v > today ? today : v; paint(root, ctx); } })),
  ));

  if (savedMap.size) {
    const by = [...new Set([...savedMap.values()].map((r) => r.by_name).filter(Boolean))];
    kids.push(h("div", { class: "soft-card soft-green kc-done" },
      h("div", { class: "kc-done-t" }, "✅ " + dayLabel(date) + " นับไว้แล้ว " + savedMap.size + " รายการ" + (by.length ? " · " + by.join(", ") : "")),
      h("div", { class: "kc-done-s" }, "ตัวเลขเดิมขึ้นในช่องให้แล้ว · นับผิดแก้ตัวเลขแล้วกดบันทึก · ลบช่องให้ว่าง = ยกเลิกรายการนั้น")));
  } else {
    kids.push(note("กรอกเฉพาะรายการที่นับ · ช่องที่เว้นว่างจะไม่ถูกบันทึก · ของหมดให้กรอก 0", { iconName: "scale" }));
  }

  // ปุ่มเพิ่ม/แก้รายการ อยู่บนสุดของรายการด้วย (เดิมอยู่ล่างสุดใต้ประวัติ พนักงานหาไม่เจอ)
  if (shown.length) kids.push(softButton("ไม่มีรายการที่จะนับ? เพิ่ม / แก้รายการ", () => { st.sub = "items"; paint(root, ctx); window.scrollTo(0, 0); }, { icon: "edit" }));
  if (!shown.length) kids.push(st.loaded ? note("ยังไม่มีรายการให้นับ · กด เพิ่ม/แก้รายการ ด้านล่าง", { amber: true }) : loadingBox());
  for (const g of svc.groupItems(shown, { activeOnly: false })) {
    kids.push(card({ icon: groupIcon(g.name), title: g.name, right: g.items.length + " รายการ" }, g.items.map(row)));
  }
  if (shown.length) kids.push(saveBtn);

  // ประวัติ
  const hist = new Map();
  for (const r of st.logs) { const x = hist.get(r.log_date) || { n: 0, by: new Set() }; x.n++; if (r.by_name) x.by.add(r.by_name); hist.set(r.log_date, x); }
  const dates = [...hist.keys()].sort().reverse();
  if (dates.length) {
    kids.push(card({ icon: "🗂️", title: "ประวัติการนับ", right: dates.length + " ครั้ง", hint: "แตะวันที่เพื่อดูหรือแก้ตัวเลขของวันนั้น" },
      dates.slice(0, 12).map((d) => h("button", { type: "button", class: "ops-rowbtn" + (d === date ? " on" : ""), onClick: () => { st.date = d; st.other = d !== today && d !== yest; paint(root, ctx); root.scrollIntoView && window.scrollTo(0, 0); } },
        h("span", { class: "ops-rowbtn-t" }, dayLabel(d)),
        h("span", { class: "ops-rowbtn-s" }, hist.get(d).n + " รายการ" + (hist.get(d).by.size ? " · " + [...hist.get(d).by].join(", ") : "")),
        pi("chev", 15)))));
  }
  kids.push(softButton("เพิ่ม / แก้รายการที่นับ", () => { st.sub = "items"; paint(root, ctx); }, { icon: "edit" }));
  kids.push(foot("ทั้งหมด " + fmtQty(shown.length) + " รายการ · ตัวเลขที่พิมพ์ค้างไว้ไม่หายแม้ปิดแอป"));
  setBtn();
  root.replaceChildren(...kids);
}
