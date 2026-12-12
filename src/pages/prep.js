// ============================================================
// pages/prep.js — เตรียมของวันนี้ (พนักงานอ่านอย่างเดียว · หน้าจอเดียวจบ)
//   กล่อง 1: ทำเนื้อสัตว์ให้สุกไว้ตอนเช้า (เนื้อเปล่า ยังไม่ใส่ซอส) = ของที่ใช้แน่ · ออเดอร์มาค่อยผัดกับซอสตามเมนู
//   กล่อง 2: ของละลายในตู้เย็นที่ต้องมี = ของที่ต้องมีพร้อม (ไม่ได้แปลว่าใช้หมด)
// ตัวเลขมาจาก services/prepPlanService.js (สคริปต์ของชีตคำนวณทุกคืน)
// เปิดได้ 2 ทาง: แท็บแรกในแถบล่าง (ไม่มี back) หรือ route "prep" (มี back)
// ctx = { back?, go, role }
// ============================================================

import { h } from "../utils/dom.js";
import { pi } from "../components/icons.js";
import { hdr, note, emptyState, seg } from "../components/components.js";
import { bangkokToday, cachedPlan, fetchPlan, pickForToday } from "../services/prepPlanService.js";
import { kcountBody } from "./kcount.js";
import { applyCookedLeft, cachedCookedLeft, fetchCookedLeft, saveCookedLeft, cookedForDate, parseQty } from "../services/kitchenCountService.js";

const DOW = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์"];
const MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
function dayLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return "วัน" + DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + " " + d + " " + MON[m - 1];
}
const grams = (g) => Number(g).toLocaleString("en-US");

// view: "prep" | "count" · left = ของสุกที่เหลือของเช้าวันนี้ (null = ไม่มีใครกรอก → ใช้ตัวเลขเต็ม)
const pst = { ctx: null, map: {}, fresh: false, loading: false, seq: 0, view: "prep", left: null, leftOpen: false, leftVals: {}, leftSaving: false };

export function prepScreen(ctx) {
  pst.ctx = ctx;
  pst.map = cachedPlan().map || {};      // วาดทันทีจากชุดที่เก็บไว้ แล้วค่อยดึงของใหม่
  pst.fresh = false;
  pst.left = cachedCookedLeft(bangkokToday());
  const root = h("div", { class: "page-wrap", "data-screen-label": "prep" });
  paint(root);
  refresh(root);
  return root;
}

function refresh(root) {
  const my = ++pst.seq; pst.loading = true; paint(root);
  fetchCookedLeft(bangkokToday()).then((left) => {
    if (my !== pst.seq) return;
    pst.left = left;
    if (root.isConnected && pst.view === "prep" && !pst.leftOpen) paint(root);
  }).catch(() => {});
  fetchPlan().then((r) => {
    if (my !== pst.seq) return;           // กดรีเฟรชซ้ำ/ออกจากหน้าไปแล้ว
    pst.map = r.map; pst.fresh = r.fresh; pst.loading = false;
    if (root.isConnected && pst.view === "prep" && !pst.leftOpen) paint(root);
  }).catch(() => { if (my === pst.seq) { pst.loading = false; if (root.isConnected && pst.view === "prep" && !pst.leftOpen) paint(root); } });
}

function listCard({ tone, icon, title, sub, items, emptyText, extra }) {
  return h("div", { class: "soft-card soft-" + tone + " prep-card" },
    h("div", { class: "prep-card-head" },
      h("span", { class: "prep-card-ic" }, icon),
      h("div", null,
        h("div", { class: "prep-card-title" }, title),
        sub && h("div", { class: "prep-card-sub" }, sub)),
    ),
    items.length
      ? h("div", { class: "prep-rows" }, items.map((x) => h("div", { class: "prep-row" + (x.left != null && x.g === 0 ? " done" : "") },
          h("span", { class: "prep-name" }, x.name,
            x.left != null && h("span", { class: "prep-calc" }, "แผน " + grams(x.plan) + " − เหลือ " + grams(x.left))),
          x.left != null && x.g === 0
            ? h("span", { class: "prep-skip" }, "ไม่ต้องทำ")
            : [h("span", { class: "prep-num tnum" }, grams(x.g)), h("span", { class: "prep-unit" }, "กรัม")])))
      : h("div", { class: "prep-none" }, emptyText),
    extra,
  );
}

// แถบสลับ เตรียมของ / นับสต๊อก (อยู่บนสุดของแท็บ)
function viewSeg(root) {
  return h("div", { class: "prep-view" }, seg({
    grow: true, value: pst.view,
    onChange: (v) => { pst.view = v; pst.leftOpen = false; paint(root); },
    options: [{ v: "prep", t: "เตรียมของ", ic: "clipboard" }, { v: "count", t: "นับสต๊อก", ic: "scale" }],
  }));
}

// ฟอร์ม "ของสุกที่เหลือ" — กรอกเป็นกรัม · ช่องว่าง = ไม่เหลือ
function leftForm(root, items, forDate) {
  const ctx = pst.ctx;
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
    try { r = await saveCookedLeft(g, ctx.user ? ctx.user.name : (ctx.role === "owner" ? "เจ้าของ" : "พนักงาน"), forDate); }
    catch (e) { console.error("[prep] saveCookedLeft", e); }
    pst.leftSaving = false;
    if (!r || !r.saved) { btn.disabled = false; btn.style.opacity = 1; ctx.toast && ctx.toast("บันทึกไม่สำเร็จ ลองกดอีกครั้ง"); return; }
    if (forDate === bangkokToday()) pst.left = g;
    pst.leftVals = {}; pst.leftOpen = false;
    ctx.toast && ctx.toast((r.sent ? "บันทึกแล้ว" : "เก็บไว้ในเครื่องแล้ว จะส่งเองเมื่อต่อเน็ตได้") + " · ใช้กับเช้า" + dayLabel(forDate));
    if (root.isConnected) paint(root);
  });
  return h("div", { class: "kc-card prep-left" },
    h("div", { class: "kc-head" }, h("span", { class: "kc-ic" }, "🍱"), h("span", null, "ของสุกที่เหลือ"), h("span", { class: "kc-n" }, "ใช้กับเช้า" + dayLabel(forDate))),
    h("div", { class: "kc-hint" }, "ชั่งเนื้อสัตว์ที่ทำสุกไว้แล้วยังเหลือ (เนื้อเปล่า ยังไม่ใส่ซอส) · ไม่เหลือ ปล่อยว่างได้ · ระบบหักออกจากตัวเลขผัดสุกให้เอง"),
    rows, btn,
    h("button", { type: "button", class: "btn btn-block prep-cancel", onClick: () => { pst.leftOpen = false; paint(root); } }, "ยกเลิก"));
}

function paint(root) {
  const ctx = pst.ctx;
  const p = pickForToday(pst.map, bangkokToday());
  const refreshBtn = h("button", { type: "button", class: "hdr-icon", "aria-label": "โหลดใหม่", onClick: () => refresh(root) }, pi("refresh", 18));
  const sub = dayLabel(p.today) + (p.src && p.src.stores ? " · " + p.src.stores.join(" + ") : "");

  if (pst.view === "count") {
    root.replaceChildren(hdr({ title: "นับสต๊อก", sub: dayLabel(p.today) + " · ครัวพระราม 9", onBack: ctx.back }), viewSeg(root), kcountBody(ctx));
    return;
  }
  const head = hdr({ title: "เตรียมของวันนี้", sub, onBack: ctx.back, right: refreshBtn });

  if (!p.src) {
    root.replaceChildren(head, viewSeg(root), h("div", { class: "page stack" },
      emptyState({ iconName: "clipboard", title: pst.loading ? "กำลังโหลดตัวเลข…" : "ยังไม่มีตัวเลขของวันนี้", sub: pst.loading ? "" : "ระบบคำนวณให้ทุกคืนหลังปิดร้าน · ถ้ายังไม่ขึ้น แจ้งเจ้าของร้าน" })));
    return;
  }

  const body = h("div", { class: "page stack", style: { paddingBottom: "20px" } });
  if (p.stale) body.appendChild(note("ตัวเลขชุดนี้ยังไม่ได้อัปเดตเมื่อคืน (ใช้ยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + ") · ใช้เป็นแนวทางได้ แต่แจ้งเจ้าของร้านด้วย", { amber: true }));
  else if (!pst.fresh && !pst.loading) body.appendChild(note("ต่อเน็ตไม่ได้ · กำลังแสดงตัวเลขที่เก็บไว้ในเครื่อง", { amber: true }));

  // ของสุกที่เหลือ: มีคนกรอกของเช้านี้ → หักให้ · ไม่มี → ตัวเลขเต็มตามแผน (ตัวสำรอง)
  const forDate = cookedForDate();
  const formDay = pst.map[forDate] || p.cookDay;
  const formItems = formDay ? formDay.cook : [];
  const hasLeft = Boolean(pst.left) && Boolean(p.cookDay);
  const cookItems = p.cookDay ? applyCookedLeft(p.cookDay.cook, hasLeft ? pst.left : null) : [];

  if (pst.leftOpen && formItems.length) {
    body.appendChild(leftForm(root, formItems, forDate));
    root.replaceChildren(head, viewSeg(root), body);
    return;
  }

  body.appendChild(listCard({
    tone: "amber", icon: "🍳",
    title: hasLeft ? "เช้านี้ · ทำเนื้อสัตว์ให้สุก เพิ่มเท่านี้" : "เช้านี้ · ทำเนื้อสัตว์ให้สุกไว้ก่อน",
    sub: hasLeft ? "เนื้อเปล่า ยังไม่ใส่ซอส · หักของสุกที่เหลือให้แล้ว · หมดระหว่างวัน ทำสุกเพิ่มจากของละลาย"
      : "เนื้อเปล่า ยังไม่ใส่ซอส ออเดอร์มาค่อยผัดกับซอสตามเมนู · ยังไม่ได้กรอกของสุกที่เหลือ ตัวเลขนี้คือทั้งหมดที่ต้องมี ถ้ามีของเหลือให้หักออกเอง",
    items: cookItems,
    emptyText: p.cookDay ? "วันนี้ไม่มีรายการที่ต้องทำสุกไว้ก่อน" : "ยังไม่มีตัวเลขของวันนี้",
    extra: formItems.length ? h("button", { type: "button", class: "btn btn-soft btn-block prep-leftbtn", onClick: () => { pst.leftVals = {}; pst.leftOpen = true; paint(root); } },
      pi("scale", 15), (hasLeft && forDate === p.today ? "แก้ของสุกที่เหลือ" : "กรอกของสุกที่เหลือ") + (forDate === p.today ? "" : " (สำหรับเช้า" + dayLabel(forDate) + ")")) : null,
  }));
  const noCook = (p.src.noCook || []).filter(Boolean);
  if (noCook.length) body.appendChild(h("div", { class: "prep-foot" }, "ไม่ต้องทำสุกไว้ก่อน (ทำตอนสั่ง): " + noCook.join(", ")));

  body.appendChild(listCard({
    tone: "blue", icon: "❄️",
    title: "ตอนปิดร้าน · ของละลายต้องมี",
    sub: (p.thawIsTomorrow ? "สำหรับ" + dayLabel(p.tomorrow) : "ใช้ตัวเลขของวันนี้ไปก่อน") + " · ดูของละลายที่เหลือในตู้เย็น แล้วย้ายจากช่องแข็งลงมาเติมให้ครบ · ใช้ถุงเก่าก่อน",
    items: p.thawDay ? p.thawDay.thaw : [],
    emptyText: "ยังไม่มีตัวเลข",
  }));

  body.appendChild(h("div", { class: "prep-foot" },
    "ตัวเลขเป็นน้ำหนักที่ตักขาย · คำนวณจากยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + (pst.loading ? " · กำลังโหลด…" : "")));
  if (ctx.role === "owner" && ctx.back) {
    body.appendChild(h("button", { type: "button", class: "btn btn-soft btn-block", onClick: () => ctx.go({ name: "forecast" }) }, pi("trend", 15), "หน้าพยากรณ์ 7 วันแบบเดิม (เจ้าของ)"));
  }
  root.replaceChildren(head, viewSeg(root), body);
}
