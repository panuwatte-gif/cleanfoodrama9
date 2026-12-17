// ============================================================
// pages/ops/prepTab.js — แท็บ "เตรียมของ" (พนักงานอ่านอย่างเดียว + กรอกของสุกที่เหลือ)
//   กล่อง 1: เตรียมของสำหรับวันพรุ่งนี้ = ของละลายในตู้เย็นที่ต้องมี (ต้องมีพร้อม ไม่ได้แปลว่าใช้หมด)
//   กล่อง 2: ทำให้สุกล่วงหน้า = เนื้อเปล่าที่ใช้แน่ ทำสุกไว้ก่อน ออเดอร์มาค่อยผัดกับซอส
//   ทุกแถวมีบรรทัดเทียบ "รอบก่อนหน้า": แผนของวันนั้น กับ ที่ขายจริงทั้งวัน
// ตัวเลขแผนมาจาก services/prepPlanService.js (สคริปต์ของชีตคำนวณทุกคืน)
// ตัวเลขขายจริงมาจากฟังก์ชัน rama9_prep_use ในฐานข้อมูล (สูตรกรัมเดียวกับสคริปต์)
// ============================================================

import { h } from "../../utils/dom.js";
import { pi } from "../../components/icons.js";
import { note, emptyState } from "../../components/components.js";
import { bangkokToday, addDays, cachedPlan, fetchPlan, pickForToday } from "../../services/prepPlanService.js";
import { applyCookedLeft, cachedCookedLeft, fetchCookedLeft, saveCookedLeft, cookedForDate, parseQty } from "../../services/kitchenCountService.js";
import { fetchPrepUse } from "../../services/kitchenService.js";
import { dayLabel, who, foot } from "./ui.js";

const COMPARE_LOOKBACK_DAYS = 7;   // หา "รอบก่อนหน้า" ย้อนได้ไม่เกินกี่วัน (ปกติคือเมื่อวาน)
const grams = (g) => Math.round(Number(g) || 0).toLocaleString("en-US");

// left = ของสุกที่เหลือของเช้าวันนี้ (null = ไม่มีใครกรอก → ใช้ตัวเลขเต็ม) · use = { "YYYY-MM-DD": { ชื่อ: กรัม } }
const pst = { map: {}, fresh: false, loading: false, seq: 0, left: null, leftOpen: false, leftVals: {}, leftSaving: false, use: {} };

export function prepBody(ctx) {
  pst.map = cachedPlan().map || {};      // วาดทันทีจากชุดที่เก็บไว้ แล้วค่อยดึงของใหม่
  pst.left = cachedCookedLeft(bangkokToday());
  const root = h("div", { class: "page stack ops-page" });
  paint(root, ctx);
  refresh(root, ctx);
  return root;
}

function refresh(root, ctx) {
  const my = ++pst.seq, today = bangkokToday();
  pst.loading = true;
  const repaint = () => { if (root.isConnected && !pst.leftOpen) paint(root, ctx); };
  fetchCookedLeft(today).then((left) => { if (my === pst.seq) { pst.left = left; repaint(); } }).catch(() => {});
  fetchPrepUse(addDays(today, -COMPARE_LOOKBACK_DAYS), addDays(today, -1)).then((r) => {
    if (my !== pst.seq) return;
    const use = {};
    for (const x of r.data || []) { (use[x.d] || (use[x.d] = {}))[x.name] = Number(x.g) || 0; }
    pst.use = use; repaint();
  }).catch(() => {});
  fetchPlan().then((r) => {
    if (my !== pst.seq) return;
    pst.map = r.map; pst.fresh = r.fresh; pst.loading = false; repaint();
  }).catch(() => { if (my === pst.seq) { pst.loading = false; repaint(); } });
}

// รอบก่อนหน้า = วันล่าสุดก่อนวันนี้ที่มียอดขายในระบบ · คืน { date, label, sold:{}, plan:{cook:{},thaw:{}} } หรือ null
function lastRound(today) {
  const d = Object.keys(pst.use).filter((x) => x < today).sort().pop();
  if (!d) return null;
  const day = pst.map[d] || null, toMap = (a) => Object.fromEntries((a || []).map((x) => [x.name, x.g]));
  return { date: d, label: d === addDays(today, -1) ? "เมื่อวาน" : dayLabel(d, { short: true }), sold: pst.use[d], cook: day ? toMap(day.cook) : null, thaw: day ? toMap(day.thaw) : null };
}
// บรรทัดเทียบใต้ชื่อ: "เมื่อวาน: แผน 1,200 · ขายจริง 1,575"
function compareText(last, kind, name) {
  if (!last) return null;
  const sold = last.sold[name], plan = last[kind] ? last[kind][name] : null;
  if (sold == null && plan == null) return null;
  return last.label + ": " + (plan != null ? "แผน " + grams(plan) + " · " : "") + "ขายจริง " + (sold == null ? "0" : grams(sold));
}

function listCard({ tone, icon, title, sub, items, emptyText, extra }) {
  return h("div", { class: "soft-card soft-" + tone + " prep-card" },
    h("div", { class: "prep-card-head" },
      h("span", { class: "prep-card-ic" }, icon),
      h("div", null,
        h("div", { class: "prep-card-title" }, title),
        sub && h("div", { class: "prep-card-sub" }, sub))),
    items.length
      ? h("div", { class: "prep-rows" }, items.map((x) => h("div", { class: "prep-row" + (x.left != null && x.g === 0 ? " done" : "") },
          h("span", { class: "prep-name" }, x.name,
            x.left != null && h("span", { class: "prep-calc" }, "แผน " + grams(x.plan) + " − เหลือ " + grams(x.left)),
            x.cmp && h("span", { class: "prep-calc prep-cmp" }, x.cmp)),
          x.left != null && x.g === 0
            ? h("span", { class: "prep-skip" }, "ไม่ต้องทำ")
            : [h("span", { class: "prep-num tnum" }, grams(x.g)), h("span", { class: "prep-unit" }, "กรัม")])))
      : h("div", { class: "prep-none" }, emptyText),
    extra);
}

// ฟอร์ม "ของสุกที่เหลือ" — กรอกเป็นกรัม · ช่องว่าง = ไม่เหลือ
function leftForm(root, ctx, items, forDate) {
  const btn = h("button", { type: "button", class: "btn btn-primary btn-block" }, pi("check", 16), "บันทึกของสุกที่เหลือ");
  const rows = items.map((x) => {
    const inp = h("input", { type: "text", inputMode: "numeric", class: "qty-in kc-in" + (pst.leftVals[x.name] ? " filled" : ""), value: pst.leftVals[x.name] || "", placeholder: "0", "aria-label": x.name + " เหลือ (กรัม)" });
    inp.addEventListener("input", () => {
      const v = inp.value.replace(/[^0-9]/g, "");
      if (v !== inp.value) inp.value = v;
      pst.leftVals[x.name] = v; inp.classList.toggle("filled", Boolean(v));
    });
    return h("label", { class: "kc-row" }, h("span", { class: "kc-name" }, x.name), inp, h("span", { class: "kc-unit" }, "กรัม"));
  });
  btn.addEventListener("click", async () => {
    if (pst.leftSaving) return;
    pst.leftSaving = true; btn.disabled = true; btn.style.opacity = 0.5;
    const g = {};
    for (const x of items) g[x.name] = parseQty(pst.leftVals[x.name]) || 0;
    let r = null;
    try { r = await saveCookedLeft(g, who(ctx), forDate); }
    catch (e) { console.error("[prep] saveCookedLeft", e); }
    pst.leftSaving = false;
    if (!r || !r.saved) { btn.disabled = false; btn.style.opacity = 1; ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง"); return; }
    if (forDate === bangkokToday()) pst.left = g;
    pst.leftVals = {}; pst.leftOpen = false;
    ctx.toast && ctx.toast((r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อต่อเน็ตได้") + " · ใช้กับเช้า" + dayLabel(forDate));
    if (root.isConnected) paint(root, ctx);
  });
  return h("div", { class: "kc-card prep-left" },
    h("div", { class: "kc-head" }, h("span", { class: "kc-ic" }, "🍱"), h("span", null, "ของสุกที่เหลือ"), h("span", { class: "kc-n" }, "ใช้กับเช้า" + dayLabel(forDate))),
    h("div", { class: "kc-hint" }, "ชั่งเนื้อสัตว์ที่ทำสุกไว้แล้วยังเหลือ (เนื้อเปล่า ยังไม่ใส่ซอส) · ไม่เหลือ ปล่อยว่างได้ · ระบบหักออกจากตัวเลขทำสุกให้เอง"),
    rows, btn,
    h("button", { type: "button", class: "btn btn-block prep-cancel", onClick: () => { pst.leftOpen = false; paint(root, ctx); } }, "ยกเลิก"));
}

function paint(root, ctx) {
  const today = bangkokToday();
  const p = pickForToday(pst.map, today);
  if (!p.src) {
    root.replaceChildren(emptyState({ iconName: "clipboard", title: pst.loading ? "กำลังโหลดตัวเลข…" : "ยังไม่มีตัวเลขของวันนี้", sub: pst.loading ? "" : "ระบบคำนวณให้ทุกคืนหลังปิดร้าน · ถ้ายังไม่ขึ้น แจ้งเจ้าของร้าน" }));
    return;
  }
  const kids = [];
  if (p.stale) kids.push(note("ตัวเลขชุดนี้ยังไม่ได้อัปเดตเมื่อคืน (ใช้ยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + ") · ใช้เป็นแนวทางได้ แต่แจ้งเจ้าของร้านด้วย", { amber: true }));
  else if (!pst.fresh && !pst.loading) kids.push(note("ต่อเน็ตไม่ได้ · กำลังแสดงตัวเลขที่เก็บไว้ในเครื่อง", { amber: true }));

  // ของสุกที่เหลือ: มีคนกรอกของเช้านี้ → หักให้ · ไม่มี → ตัวเลขเต็มตามแผน (ตัวสำรอง)
  const forDate = cookedForDate();
  const formDay = pst.map[forDate] || p.cookDay;
  const formItems = formDay ? formDay.cook : [];
  const hasLeft = Boolean(pst.left) && Boolean(p.cookDay);
  const last = lastRound(today);
  const cookItems = (p.cookDay ? applyCookedLeft(p.cookDay.cook, hasLeft ? pst.left : null) : []).map((x) => ({ ...x, cmp: compareText(last, "cook", x.name) }));
  const thawItems = (p.thawDay ? p.thawDay.thaw : []).map((x) => ({ ...x, cmp: compareText(last, "thaw", x.name) }));

  if (pst.leftOpen && formItems.length) { root.replaceChildren(leftForm(root, ctx, formItems, forDate)); return; }

  kids.push(listCard({
    tone: "blue", icon: "❄️",
    title: "1. เตรียมของสำหรับวันพรุ่งนี้",
    sub: "ทำตอนปิดร้าน · " + (p.thawIsTomorrow ? "ของละลายที่ต้องมีสำหรับ" + dayLabel(p.tomorrow) : "ยังไม่มีตัวเลขของพรุ่งนี้ ใช้ของวันนี้ไปก่อน") + " · ดูของละลายที่เหลือในตู้เย็น แล้วย้ายจากช่องแข็งลงมาเติมให้ครบ · ใช้ถุงเก่าก่อน",
    items: thawItems, emptyText: "ยังไม่มีตัวเลข",
  }));

  kids.push(listCard({
    tone: "amber", icon: "🍳",
    title: hasLeft ? "2. ทำให้สุกล่วงหน้า · เช้านี้ทำเพิ่มเท่านี้" : "2. ทำให้สุกล่วงหน้า · เช้านี้",
    sub: hasLeft ? "เนื้อเปล่า ยังไม่ใส่ซอส · หักของสุกที่เหลือให้แล้ว · หมดระหว่างวัน ทำสุกเพิ่มจากของละลาย"
      : "เนื้อเปล่า ยังไม่ใส่ซอส ออเดอร์มาค่อยผัดกับซอสตามเมนู · ยังไม่ได้กรอกของสุกที่เหลือ ตัวเลขนี้คือทั้งหมดที่ต้องมี ถ้ามีของเหลือให้หักออกเอง",
    items: cookItems,
    emptyText: p.cookDay ? "วันนี้ไม่มีรายการที่ต้องทำสุกไว้ก่อน" : "ยังไม่มีตัวเลขของวันนี้",
    extra: formItems.length ? h("button", { type: "button", class: "btn btn-soft btn-block prep-leftbtn", onClick: () => { pst.leftVals = {}; pst.leftOpen = true; paint(root, ctx); } },
      pi("scale", 15), (hasLeft && forDate === p.today ? "แก้ของสุกที่เหลือ" : "กรอกของสุกที่เหลือ") + (forDate === p.today ? "" : " (สำหรับเช้า" + dayLabel(forDate) + ")")) : null,
  }));
  const noCook = (p.src.noCook || []).filter(Boolean);
  if (noCook.length) kids.push(foot("ไม่ต้องทำสุกไว้ก่อน (ทำตอนสั่ง): " + noCook.join(", ")));

  kids.push(foot((last
    ? "บรรทัดเล็กใต้ชื่อ = รอบก่อนหน้า (" + dayLabel(last.date) + "): แผนของวันนั้น เทียบกับที่ขายจริงทั้งวัน · ตัวเลขทำสุกตั้งไว้ต่ำกว่าที่ขายทั้งวันโดยตั้งใจ (ทำสุกเฉพาะส่วนที่ใช้แน่)"
    : "ยังไม่มียอดขายของรอบก่อนหน้าให้เทียบ")
    + " · น้ำหนักที่ตักขาย · คำนวณจากยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + (pst.loading ? " · กำลังโหลด…" : "")));
  if (ctx.role === "owner" && ctx.back) {
    kids.push(h("button", { type: "button", class: "btn btn-soft btn-block", onClick: () => ctx.go({ name: "forecast" }) }, pi("trend", 15), "หน้าพยากรณ์ 7 วันแบบเดิม (เจ้าของ)"));
  }
  root.replaceChildren(...kids);
}
