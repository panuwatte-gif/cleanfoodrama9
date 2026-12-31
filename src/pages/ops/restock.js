// ============================================================
// pages/ops/restock.js — แท็บ "ต้องซื้อเติม" (อ่านอย่างเดียว)
//   ของแต่ละอย่างเหลือพอกี่วัน ควรซื้อเมื่อไหร่ เท่าไหร่ — คิดในฐานข้อมูลจากยอดขายรายเมนู ยอดนับจริง และบิลซื้อ
//   หัวกลุ่มและสีป้าย = RESTOCK_GROUPS ใน config/kitchenOps.js · ตัวเลขวันรอของ/วันปิดร้าน = ตั้งค่า restock ในฐานข้อมูล
// ============================================================

import { h } from "../../utils/dom.js";
import { RESTOCK_GROUPS, RESTOCK_BRANCH } from "../../config/kitchenOps.js";
import { groupImg } from "../../config/opsLook.js";
import * as svc from "../../services/kitchenService.js";
import { dayLabel, fmtQty, statusNotes, banner, groupHead, box, qty, pic, foot, empty, more, loadingBox } from "./ui.js";

const st = { rows: null, failed: false, meta: { fresh: true }, seq: 0 };

export function restockBody(ctx) {
  const root = h("div", { class: "o-page" });
  paint(root);
  reload(root);
  return root;
}

async function reload(root) {
  const my = ++st.seq;
  const r = await svc.fetchRestock(RESTOCK_BRANCH);
  if (my !== st.seq) return;
  st.rows = r.data || []; st.failed = !r.data; st.meta = { fresh: r.fresh, at: r.at };
  if (root.isConnected) paint(root);
}

const short = (iso) => (iso ? dayLabel(iso, { short: true }) : "–");

// บรรทัดเล็กใต้ชื่อ: เหลือเท่าไหร่ ใช้วันละเท่าไหร่ มาจากทางไหน
function sub(r) {
  if (r.status === "unknown") return r.count_date ? "ยังไม่รู้ว่าใช้วันละเท่าไหร่" : "ยังไม่เคยนับ";
  const left = (r.balance_est ? "น่าจะเหลือ " : "เหลือ ") + fmtQty(r.balance, 1) + " " + r.unit;
  const use = "ใช้วันละ " + fmtQty(r.use_per_day, 2);
  return [left, use, r.supply].filter(Boolean).join(" · ");
}

// ของที่นับเป็นชิ้น/แพ็ค/ขวด ปัดขึ้นเป็นจำนวนเต็ม · ของที่ชั่งเป็นกิโลหรือลิตรใช้ทศนิยม 1 ตำแหน่ง
const buyQty = (r) => (/^(kg|กก\.?|ลิตร)$/i.test(r.unit || "") ? fmtQty(r.buy_qty, 1) : fmtQty(Math.ceil(Number(r.buy_qty)), 0));

function row(r, g) {
  const buying = r.buy_qty != null, verb = r.supply === "ทองหล่อส่ง" ? "ขอทองหล่อส่ง" : "ซื้อ";
  const right = buying ? qty(buyQty(r), r.unit) : r.status === "recount" ? null : r.days_left != null ? qty(r.days_left >= 365 ? "365+" : String(r.days_left), "วัน") : null;
  const when = r.status === "buy_sale" ? "ซื้อวันลด " + short(r.buy_by) + " ตุนถึง " + short(r.sale_after)
    : r.status === "before_sale" ? "สั่งก่อน " + short(r.buy_by) + " ให้พอถึงวันลด " + short(r.next_sale)
    : r.status === "soon" ? verb + "ก่อน " + short(r.buy_by) + " · หมด " + short(r.runout)
    : r.status === "buy_now" ? verb + "เลย" + (r.days_left > 0 ? " · เหลือ " + r.days_left + " วัน" : " · หมดแล้ว")
    : r.status === "recount" ? "ยอดในระบบติดลบ นับใหม่ก่อน" : r.status === "ok" ? "หมดประมาณ " + short(r.runout) : null;
  return h("div", { class: "o-row" }, h("span", { class: "o-icontile o-amber" }, pic(groupImg(r.grp), 30, 30)),
    h("div", { class: "o-main" }, h("b", { class: "sm" }, r.item_name),
      when && h("span", { class: "o-s " + (g.tone === "bad" ? "bad" : g.tone === "low" ? "warn" : "") }, when),
      h("span", { class: "o-s" }, sub(r))),
    right);
}

function paint(root) {
  const kids = [...statusNotes({ fresh: st.meta.fresh, at: st.meta.at })];
  if (st.rows == null) { root.replaceChildren(...kids, loadingBox()); return; }
  if (st.failed) { root.replaceChildren(...kids, empty({ title: "โหลดข้อมูลไม่ได้", sub: "เช็กอินเทอร์เน็ต แล้วกดปุ่มโหลดใหม่มุมขวาบน" })); return; }

  const by = (id) => st.rows.filter((r) => r.status === id).sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999));
  const now = by("buy_now").length, soon = by("soon").length + by("before_sale").length;
  kids.push(banner("restock", { title: now ? "ต้องซื้อเลย\n" + now + " อย่าง" : soon ? "ซื้อเร็วๆ นี้\n" + soon + " อย่าง" : "ของยังพอ", text: now && soon ? "อีก " + soon + " อย่างต้องซื้อในไม่กี่วัน" : "ตัวเลขใหญ่ขวามือ = จำนวนที่ควรซื้อ" }));

  for (const g of RESTOCK_GROUPS) {
    const list = by(g.id); if (!list.length) continue;
    const body = box(list.map((r) => row(r, g)));
    kids.push(g.fold ? more(g.t + " " + list.length + " อย่าง", body)
      : h("section", null, groupHead(g.t, h("span", { class: "o-pill" + (g.tone === "bad" ? "" : " " + g.tone) }, list.length + " อย่าง")), body));
  }
  kids.push(foot("คิดจากยอดขายแต่ละเมนู แล้วปรับด้วยยอดนับจริงและบิลซื้อ · ยิ่งนับสต๊อกสม่ำเสมอ ตัวเลขยิ่งแม่น · ของที่สั่งออนไลน์จะให้ซื้อวันลดราคา (วันที่ 15, 25) แล้วตุนถึงรอบถัดไป"));
  root.replaceChildren(...kids);
}
