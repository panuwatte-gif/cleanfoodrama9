// ============================================================
// pages/prep.js — เตรียมของวันนี้ (พนักงานอ่านอย่างเดียว · หน้าจอเดียวจบ)
//   กล่อง 1: ผัดสุก/อบ ไว้ตอนเช้า  = ของที่ใช้แน่ ทำไว้ก่อนเพื่อความเร็ว
//   กล่อง 2: ของละลายในตู้เย็นที่ต้องมี = ของที่ต้องมีพร้อม (ไม่ได้แปลว่าใช้หมด)
// ตัวเลขมาจาก services/prepPlanService.js (สคริปต์ของชีตคำนวณทุกคืน)
// เปิดได้ 2 ทาง: แท็บแรกในแถบล่าง (ไม่มี back) หรือ route "prep" (มี back)
// ctx = { back?, go, role }
// ============================================================

import { h } from "../utils/dom.js";
import { pi } from "../components/icons.js";
import { hdr, note, emptyState } from "../components/components.js";
import { bangkokToday, cachedPlan, fetchPlan, pickForToday } from "../services/prepPlanService.js";

const DOW = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์"];
const MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
function dayLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return "วัน" + DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + " " + d + " " + MON[m - 1];
}
const grams = (g) => Number(g).toLocaleString("en-US");

const pst = { ctx: null, map: {}, fresh: false, loading: false, seq: 0 };

export function prepScreen(ctx) {
  pst.ctx = ctx;
  pst.map = cachedPlan().map || {};      // วาดทันทีจากชุดที่เก็บไว้ แล้วค่อยดึงของใหม่
  pst.fresh = false;
  const root = h("div", { class: "page-wrap", "data-screen-label": "prep" });
  paint(root);
  refresh(root);
  return root;
}

function refresh(root) {
  const my = ++pst.seq; pst.loading = true; paint(root);
  fetchPlan().then((r) => {
    if (my !== pst.seq) return;           // กดรีเฟรชซ้ำ/ออกจากหน้าไปแล้ว
    pst.map = r.map; pst.fresh = r.fresh; pst.loading = false;
    if (root.isConnected) paint(root);
  }).catch(() => { if (my === pst.seq) { pst.loading = false; if (root.isConnected) paint(root); } });
}

function listCard({ tone, icon, title, sub, items, emptyText }) {
  return h("div", { class: "soft-card soft-" + tone + " prep-card" },
    h("div", { class: "prep-card-head" },
      h("span", { class: "prep-card-ic" }, icon),
      h("div", null,
        h("div", { class: "prep-card-title" }, title),
        sub && h("div", { class: "prep-card-sub" }, sub)),
    ),
    items.length
      ? h("div", { class: "prep-rows" }, items.map((x) => h("div", { class: "prep-row" },
          h("span", { class: "prep-name" }, x.name),
          h("span", { class: "prep-num tnum" }, grams(x.g)),
          h("span", { class: "prep-unit" }, "กรัม"))))
      : h("div", { class: "prep-none" }, emptyText),
  );
}

function paint(root) {
  const ctx = pst.ctx;
  const p = pickForToday(pst.map, bangkokToday());
  const refreshBtn = h("button", { type: "button", class: "hdr-icon", "aria-label": "โหลดใหม่", onClick: () => refresh(root) }, pi("refresh", 18));
  const head = hdr({ title: "เตรียมของวันนี้", sub: dayLabel(p.today) + (p.src && p.src.stores ? " · " + p.src.stores.join(" + ") : ""), onBack: ctx.back, right: refreshBtn });

  if (!p.src) {
    root.replaceChildren(head, h("div", { class: "page stack" },
      emptyState({ iconName: "clipboard", title: pst.loading ? "กำลังโหลดตัวเลข…" : "ยังไม่มีตัวเลขของวันนี้", sub: pst.loading ? "" : "ระบบคำนวณให้ทุกคืนหลังปิดร้าน · ถ้ายังไม่ขึ้น แจ้งเจ้าของร้าน" })));
    return;
  }

  const body = h("div", { class: "page stack", style: { paddingBottom: "20px" } });
  if (p.stale) body.appendChild(note("ตัวเลขชุดนี้ยังไม่ได้อัปเดตเมื่อคืน (ใช้ยอดขายถึง" + dayLabel(p.src.salesThrough || p.today) + ") · ใช้เป็นแนวทางได้ แต่แจ้งเจ้าของร้านด้วย", { amber: true }));
  else if (!pst.fresh && !pst.loading) body.appendChild(note("ต่อเน็ตไม่ได้ · กำลังแสดงตัวเลขที่เก็บไว้ในเครื่อง", { amber: true }));

  body.appendChild(listCard({
    tone: "amber", icon: "🍳",
    title: "เช้านี้ · ผัดสุก / อบ ไว้ก่อน",
    sub: "มีของสุกเหลือจากเมื่อวาน ให้หักออกก่อน · หมดระหว่างวัน ผัดเพิ่มจากของละลาย",
    items: p.cookDay ? p.cookDay.cook : [],
    emptyText: p.cookDay ? "วันนี้ไม่มีรายการที่ต้องทำสุกไว้ก่อน" : "ยังไม่มีตัวเลขของวันนี้",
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
  root.replaceChildren(head, body);
}
