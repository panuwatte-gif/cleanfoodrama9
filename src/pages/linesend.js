// ============================================================
// pages/linesend.js — ส่งรายงานเข้ากลุ่ม LINE (กดส่งเอง)
//   ข้อความทั้งหมดมาจากข้อมูลจริง (services/lineReportService.js) · ที่เห็นในกล่องตัวอย่าง = ที่ส่งจริงทุกตัวอักษร
//   หัวข้อที่ดึงข้อมูลไม่ได้จะเลือกส่งไม่ได้ (ไม่ส่งตัวเลขเดา)
// ctx = { back, toast, role, user }
// ============================================================

import { h } from "../utils/dom.js";
import { pi } from "../components/icons.js";
import { hdr, note, toggle } from "../components/components.js";
import { sendLineReport } from "../services/reportService.js";
import { TOPICS, buildLineReport, dayText } from "../services/lineReportService.js";

const bold = (t) => h("b", null, t);
const STORE = "ครัวพระราม 9";
const lst = { sel: {}, ctx: null, data: null, loading: false, sending: false, seq: 0 };

export function lineSendScreen(ctx) {
  lst.ctx = ctx; lst.data = null; lst.sending = false;
  lst.sel = { sales: true, stock: true, waste: true, money: false };
  const root = h("div", { class: "page-wrap", style: { display: "flex", flexDirection: "column", flex: 1 } });
  paint(root);
  load(root);
  return root;
}

async function load(root) {
  const my = ++lst.seq; lst.loading = true; paint(root);
  const data = await buildLineReport(lst.ctx.role);
  if (my !== lst.seq) return;
  lst.data = data; lst.loading = false;
  if (root.isConnected) paint(root);
}

const usable = (k) => Boolean(lst.data && lst.data.parts[k]);
const chosen = () => TOPICS.filter((t) => lst.sel[t.k] && usable(t.k));
const senderName = () => { const { user, role } = lst.ctx; return user && user.name ? user.name : role === "owner" ? "เจ้าของ" : "พนักงาน"; };
function composeText() {
  return ["📋 รายงาน" + STORE + " · " + dayText(lst.data.today), ...chosen().map((t) => lst.data.parts[t.k]), "ส่งโดย " + senderName()].join("\n\n");
}

function paint(root) {
  const { back, toast, role } = lst.ctx;
  const topics = TOPICS.filter((t) => !t.owner || role === "owner");
  const count = lst.data ? chosen().length : 0;

  const optRows = topics.map((o, i) =>
    h("div", { class: "split", style: { padding: "11px 0", borderBottom: i < topics.length - 1 ? "1px solid var(--border-soft)" : "none", opacity: lst.data && !usable(o.k) ? .5 : 1 } },
      h("div", { class: "rowflex", style: { minWidth: 0 } },
        h("span", { class: "catic sm " + (o.owner ? "amber" : o.k === "stock" ? "rose" : "green") }, pi(o.ic, 14)),
        h("div", { style: { minWidth: 0 } },
          h("div", { style: { fontSize: "13.5px", fontWeight: 600 } }, o.t),
          h("div", { style: { fontSize: "11.5px", color: o.owner ? "#9A7A2E" : "var(--muted)" } }, lst.data && !usable(o.k) ? "ดึงข้อมูลไม่ได้ตอนนี้ ส่งหัวข้อนี้ไม่ได้" : o.s))),
      toggle(Boolean(lst.sel[o.k]) && (!lst.data || usable(o.k)), () => { if (lst.data && !usable(o.k)) return; lst.sel[o.k] = !lst.sel[o.k]; paint(root); })));

  const preview = lst.loading || !lst.data ? "กำลังดึงข้อมูลจริง…" : count ? composeText() : "— ยังไม่ได้เลือกหัวข้อ —";
  const sendBtn = h("button", { type: "button", class: "btn btn-primary btn-block", disabled: !count || lst.sending, style: { opacity: count && !lst.sending ? 1 : .45 } },
    pi("send", 16), lst.sending ? "กำลังส่ง…" : "ส่งเข้ากลุ่ม (" + count + " หัวข้อ)");
  sendBtn.addEventListener("click", async () => {
    if (!count || lst.sending) return;
    lst.sending = true; paint(root);
    const res = await sendLineReport({ title: "รายงาน" + STORE, text: composeText(), topics: chosen().map((t) => t.k), asImage: false, shop: STORE, by: senderName() });
    lst.sending = false;
    if (res.ok) { toast("ส่ง " + count + " หัวข้อเข้ากลุ่ม LINE แล้ว"); back(); }
    else if (res.skipped) { toast("ยังส่งไม่ได้: ระบบยังไม่ได้ตั้งค่าปลายทาง LINE", "err"); if (root.isConnected) paint(root); }
    else { toast("ส่งไม่สำเร็จ: " + (res.error || "เครือข่าย") + " ลองใหม่อีกครั้ง", "err"); if (root.isConnected) paint(root); }
  });

  root.replaceChildren(
    hdr({ title: "ส่งเข้ากลุ่ม LINE", sub: STORE + (lst.data ? " · " + dayText(lst.data.today) : ""), onBack: back, right: h("span", { class: "catic fill" }, pi("chat", 18)) }),
    h("div", { class: "page stack", style: { paddingBottom: "12px" } },
      note([bold("เลือกหัวข้อที่จะส่ง"), " ตัวเลขทั้งหมดดึงจากระบบจริง ณ ตอนที่เปิดหน้านี้ ข้อความในกล่องด้านล่างคือข้อความที่จะเข้ากลุ่ม"]),
      h("div", { class: "overline" }, "หัวข้อ"),
      h("div", { class: "card", style: { padding: "2px 14px" } }, optRows),
      h("div", { class: "overline" }, "ข้อความที่จะส่ง"),
      h("div", { class: "card", "data-line-preview": "1", style: { background: "var(--primary-tint)", borderColor: "var(--primary-soft)", padding: "12px 14px", fontSize: "12.5px", lineHeight: 1.65, whiteSpace: "pre-wrap", overflowWrap: "anywhere" } }, preview)),
    h("div", { class: "foot" },
      h("button", { type: "button", class: "btn", disabled: lst.loading, onClick: () => load(root) }, pi("refresh", 16), "ดึงใหม่"),
      sendBtn));
}
