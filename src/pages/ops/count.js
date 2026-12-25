// ============================================================
// pages/ops/count.js — แท็บ "นับสต๊อก"
//   • รายการมาจากฐานข้อมูล (ตามที่พนักงานนับจริง) · เลือกหมวดจากรูป แล้วกรอก · ปุ่มบันทึกส่งทุกหมวดที่กรอกไว้พร้อมกัน
//   • เลือกวัน → ถ้าวันนั้นเคยนับแล้ว ตัวเลขเดิมขึ้นให้แก้ได้เลย (ดูย้อนหลัง + แก้ไข = หน้าเดียวกัน)
//   • พิมพ์ค้างไว้ไม่หาย (เก็บร่างในเครื่องแยกตามวัน) · บันทึกเฉพาะช่องที่เปลี่ยน
//   • ไม่โชว์ "ยอดตามระบบ" ในหน้านี้โดยตั้งใจ — นับแบบไม่เห็นเฉลย ตัวเลขถึงจะเชื่อได้
// ============================================================

import { h } from "../../utils/dom.js";
import { load, save } from "../../utils/storage.js";
import { COUNT_YESTERDAY_BEFORE_HOUR, HISTORY_DAYS } from "../../config/kitchenOps.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, daysBetween, who, statusNotes, banner, nb, heading, section, box, seg, groupPicker, validGroup, ALL_GROUPS, qtyInput, dateInput, primaryButton, softButton, foot, empty, loadingBox, setSub } from "./ui.js";
import { itemsBody } from "./items.js";

const DRAFT = "kops:countDraft";   // { "YYYY-MM-DD": { itemId: "ข้อความที่พิมพ์" } }
const st = { date: null, other: false, items: svc.cachedItems(), logs: [], meta: { fresh: true }, loaded: false, saving: false, sub: null, seq: 0, grp: null };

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
  const root = h("div", { class: "o-page" });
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
  setSub(root, st.sub === "items");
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

  const saveBtn = primaryButton("");
  const setBtn = () => {
    const c = changes(), n = c.up.length + c.del.length;
    saveBtn.disabled = st.saving || (n === 0 && !c.bad.length);
    saveBtn.textContent = st.saving ? "กำลังบันทึก…" : c.bad.length ? "มี " + c.bad.length + " ช่องที่ไม่ใช่ตัวเลข" : n ? "บันทึก " + n + " รายการ" : savedMap.size ? "ยังไม่ได้แก้อะไร" : "กรอกก่อน แล้วบันทึก";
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
    const old = savedMap.get(it.id);
    const inp = qtyInput({ value: cur(it), label: it.name + " (" + it.unit + ")", clean: (v) => v.replace(/[^0-9.]/g, ""), isBad: (v) => svc.parseNum(v) == null, onInput: (v) => {
      const same = old ? v !== "" && svc.parseNum(v) === Number(old.qty) : v === "";
      setDraft(date, it.id, same ? undefined : v);
      setBtn();
    } });
    return h("label", { class: "o-row" + (it.active === false ? " o-off" : "") }, h("span", { class: "o-main" }, h("b", null, it.name)), inp, h("span", { class: "o-u" }, it.unit));
  };
  const openItems = () => { st.sub = "items"; paint(root, ctx); window.scrollTo(0, 0); };
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at, pending: svc.pendingCount(), rejected: svc.rejectedRows().length })];

  // ป้ายหัว: วันที่เลือกนับไว้แล้วหรือยัง · ยังไม่นับ = บอกว่านับล่าสุดเมื่อไหร่
  const hist = new Map();
  for (const r of st.logs) { const x = hist.get(r.log_date) || { n: 0, by: new Set() }; x.n++; if (r.by_name) x.by.add(r.by_name); hist.set(r.log_date, x); }
  const dates = [...hist.keys()].sort().reverse(), lastDate = dates[0], age = lastDate ? daysBetween(lastDate, today) : null;
  if (savedMap.size) {
    const by = [...hist.get(date).by];
    kids.push(banner("count", { title: dayLabel(date, { short: true }) + "\nนับไว้แล้ว " + savedMap.size + " รายการ", text: (by.length ? "โดย " + by.join(", ") + " · " : "") + "นับผิดแก้ตัวเลขแล้วกดบันทึก ลบช่องให้ว่างคือยกเลิกรายการนั้น" }));
  } else {
    kids.push(banner("count", { title: !st.loaded || age == null ? "นับสต๊อก" : age <= 0 ? "นับล่าสุดวันนี้" : "นับล่าสุด " + age + " วันก่อน",
      text: [lastDate ? "วันที่ " + dayLabel(lastDate, { short: true }) + " นับไป " + hist.get(lastDate).n + " รายการ " : "", "รอบนี้กรอกเฉพาะที่นับ ", nb("ของหมดใส่ 0")] }));
  }

  // เลือกวัน
  const pick = !st.other && date === yest ? "y" : !st.other && date === today ? "t" : "o";
  kids.push(section(heading("ยอดนี้เป็นของสิ้นวันไหน", "นับตอนเช้าก่อนเปิดร้าน เลือกเมื่อวาน · นับหลังปิดร้าน เลือกวันนี้"),
    seg({ value: pick, label: "วันที่นับ", onChange: (v) => {
      if (v === "o") { st.other = true; } else { st.other = false; st.date = v === "y" ? yest : today; }
      paint(root, ctx);
    }, options: [{ v: "y", t: "เมื่อวาน " + dayLabel(yest, { short: true }) }, { v: "t", t: "วันนี้ " + dayLabel(today, { short: true }) }, { v: "o", t: "วันอื่น" }] }),
    pick === "o" && dateInput({ value: date, max: today, label: "เลือกวันที่นับ", onChange: (v) => { st.date = v > today ? today : v; paint(root, ctx); } })));

  // เลือกหมวด + กรอก
  if (!shown.length) kids.push(st.loaded ? empty({ title: "ยังไม่มีรายการให้นับ", sub: "กดเพิ่มรายการด้านล่าง" }) : loadingBox());
  else {
    const all = svc.groupItems(shown, { activeOnly: false }), names = all.map((g) => g.name);
    st.grp = validGroup(st.grp, names);
    const list = st.grp === ALL_GROUPS ? all : all.filter((g) => g.name === st.grp);
    const filled = (g) => all.find((x) => x.name === g).items.filter((it) => cur(it) !== "").length;
    const go = (g) => { st.grp = g; paint(root, ctx); };
    const next = names[(names.indexOf(st.grp) + 1) % names.length];
    kids.push(section(heading("เลือกหมวด แล้วกรอกตัวเลข", "ตัวเลขเขียวบนรูป คือกรอกไปแล้วกี่รายการ"),
      groupPicker({ value: st.grp, groups: names, onChange: go, badge: filled }),
      box(list.map((g) => [st.grp === ALL_GROUPS && h("h3", { class: "o-inhead" }, g.name), g.items.map(row)])),
      st.grp === ALL_GROUPS ? saveBtn : h("div", { class: "o-save" }, saveBtn, (() => { const b = softButton("หมวดถัดไป", () => { go(next); const el = root.querySelector(".o-groups"); if (el) el.scrollIntoView({ block: "start" }); }); b.classList.add("fit"); return b; })()),
      foot("กดบันทึกครั้งเดียว ได้ทุกหมวดที่กรอกไว้ · พิมพ์ค้างไว้ไม่หาย แม้ปิดแอป")));
  }
  kids.push(softButton("หารายการไม่เจอ? เพิ่มหรือแก้รายการ", openItems));

  // ประวัติ
  if (dates.length) {
    kids.push(section(heading("ที่เคยนับไว้", "แตะวันที่เพื่อดูหรือแก้ตัวเลขของวันนั้น"),
      box(dates.slice(0, 12).map((d) => h("button", { type: "button", class: "o-row o-tap", "aria-current": d === date ? "true" : null, onClick: () => { st.date = d; st.other = d !== today && d !== yest; paint(root, ctx); window.scrollTo(0, 0); } },
        h("span", { class: "o-main" }, h("b", null, dayLabel(d)), hist.get(d).by.size > 0 && h("span", { class: "o-s" }, [...hist.get(d).by].join(", "))),
        h("span", { class: "o-s" }, hist.get(d).n + " รายการ"))))));
  }
  setBtn();
  root.replaceChildren(...kids);
}
