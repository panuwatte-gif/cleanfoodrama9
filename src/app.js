// ============================================================
// app.js — bootstrap + render orchestration (เปลือกแอป vanilla)
// โครงตามต้นแบบ prototype v2:
//   • login (รหัส 4 หลัก) → shell
//   • shell = demo-strip + เนื้อหา (แท็บ หรือ route ที่ push) + bottom nav
//   • ปุ่มกลาง (FAB) เปิด Dash sheet (เกมส์)
//   • สลับ role เจ้าของ/พนักงาน — แท็บที่ 5 เปลี่ยน (เพิ่มเติม/บัญชี)
//
// เลเยอร์แยกกัน: #chrome (login/shell) · #toast · #overlay (sheet)
// → toast/sheet ไม่รีเรนเดอร์ chrome (กัน input หลุดโฟกัสในเฟสถัดไป)
//
// draft ของฟอร์ม (กันค่าหาย) อยู่ที่ state/store.js — ยังคงไว้ใช้เฟส 1+
// ============================================================

import { h } from "./utils/dom.js";
import { load, save } from "./utils/storage.js";
import { initData, subscribeData, hydrateData } from "./data/store.js";
import { isConfigured as backendConfigured, isOnline as backendOnline, onStatus as onBackendStatus } from "./api/apiClient.js";
import { loadTheme, applyTheme, saveTheme } from "./utils/theme.js";
import { loginScreen } from "./components/login.js";
import * as authService from "./services/authService.js";
import { appRoleOf } from "./services/authService.js";
import { userById } from "./data/store.js";
import { CONFIG } from "./config/config.js";
import { navBar } from "./components/layout.js";
import { sheet, toastNode, dashSheetBody } from "./components/sheet.js";
import { homeScreen } from "./pages/home.js";
import { moreScreen, accountScreen } from "./pages/more.js";
import { placeholderScreen, tabPlaceholder } from "./pages/placeholder.js";
import { orderRecvScreen } from "./pages/orderrecv.js";
import { wasteScreen } from "./pages/waste.js";
import { stockListScreen } from "./pages/stocklist.js";
import { alertSettingsScreen } from "./pages/alerts.js";
import { stockDetailScreen } from "./pages/stockdetail.js";
import { masterScreen } from "./pages/master.js";
import { rawCostScreen } from "./pages/rawcost.js";
import { menuCostScreen } from "./pages/menucost.js";
import { salesAnalyticsScreen } from "./pages/salesanalytics.js";
import { assumptionsScreen } from "./pages/assumptions.js";
import { colorSettingsScreen } from "./pages/colorsettings.js";
import { recipesScreen } from "./pages/recipes.js";
import { manualScreen } from "./pages/manual.js";
import { musicScreen } from "./pages/music.js";
import { historyScreen } from "./pages/history.js";
import { payrollScreen } from "./pages/payroll.js";
import { unitConvertScreen } from "./pages/unitconvert.js";
import { moneyScreen } from "./pages/money.js";
import { incomeScreen } from "./pages/income.js";
import { expenseScreen } from "./pages/expense.js";
import { forecastScreen } from "./pages/forecast.js";
import { prepScreen } from "./pages/prep.js";
import { taxScreen } from "./pages/tax.js";
import { execSummaryScreen } from "./pages/execsummary.js";
import { orderExpenseScreen } from "./pages/orderexpense.js";
import { orderPlanScreen } from "./pages/orderplan.js";
import { reportBackScreen } from "./pages/reportback.js";
import { lineSendScreen } from "./pages/linesend.js";
import { reportsScreen, incExpReportScreen, topSellersScreen, lowSellersScreen, stockReportScreen } from "./pages/reports.js";
import { stockNowScreen, recvReportScreen } from "./pages/stockview.js";
import { dataScreen } from "./pages/data.js";
import { nutritionScreen } from "./pages/nutrition.js";
import { menuListScreen } from "./pages/menulist.js";
import { forecastSettingsScreen } from "./pages/forecastsettings.js";
import { formulaSettingsScreen } from "./pages/formulasettings.js";
import { messagesScreen } from "./pages/messages.js";
import { exportScreen } from "./pages/export.js";
import { grabImportScreen } from "./pages/grabimport.js";
import { grabReportsScreen } from "./pages/grabreports.js";
import { finStatementScreen } from "./pages/finstatement.js";
import { grabAssumptionsScreen } from "./pages/grabassumptions.js";
import { syncGrabLive } from "./services/grabLiveService.js"; // รายงาน Grab: ดึงตัวเลขที่ระบบเก็บเองทุกวัน
import "./lib/image-slot.js"; // ลงทะเบียน <image-slot> + window.kkSlots
// เปิดให้ <image-slot> แก้ไขได้ในแอปจริง (ปุ่มเปลี่ยนรูป/ลบรูป + ลากครอบรูป)
// แม้ไม่มี window.omelette — เพราะรูป persist ผ่าน Supabase Storage (image-sync.js)
window.KK_IMG_EDITABLE = true;
import { initImageSync } from "./lib/image-sync.js"; // เชื่อมรูป ↔ Supabase Storage
import { initGestures } from "./lib/gestures.js"; // ลากเลื่อนแท็บ (PC) + ปัดขอบจอ back/forward
import { recordTodayRuns } from "./forecast/forecastRuns.js"; // เริ่มเก็บ forecast ก่อนเห็นจริง (backtest)

// ---- เปลือกสถานะแอป (single source สำหรับ navigation) ----
const S = {
  user: load("session", null),      // { role } | null  (null = หน้า login)
  tab: "home",                      // home | data | reports | more | account
  stack: [],                        // route ที่ push ทับ (จอลึก)
  fwd: [],                          // route ที่ back ออกมา (ไว้ปัดขอบขวา = forward)
  dash: false,                      // เปิด Dash sheet?
  theme: loadTheme(),
  iconStyle: load("iconStyle", "emoji"),  // emoji | line
  shop: load("shop", "กะเพราโคตรคลีน"),
  shops: load("shops", [{ name: "กะเพราโคตรคลีน" }, { name: "365แคล", soon: true }, { name: "ร้านที่ 3", soon: true }]),
};
window.__kkIcons = S.iconStyle;

let chromeLayer, toastLayer, overlayLayer, toastTimer;

// ผู้ใช้ปัจจุบัน: อ่านสด ๆ จากชั้นข้อมูล (ตาม id) → ชื่อ/ระดับอัปเดตทันทีหลังแก้
// fallback = snapshot ใน session (รองรับ session เก่าก่อนเฟส 4b ที่ไม่มี id)
function liveUser() {
  if (!S.user) return null;
  const fromStore = S.user.id ? userById(S.user.id) : null;
  return fromStore ? { ...fromStore, role: appRoleOf(fromStore) } : S.user;
}

const role = () => { const u = liveUser(); return u ? (u.role || "owner") : "owner"; };

// ---- navigation ----
function go(route) {
  S.stack = route && route.replace ? [...S.stack.slice(0, -1), route] : [...S.stack, route];
  S.fwd = [];                       // นำทางใหม่ = ล้างประวัติ forward
  renderChrome();
}
function back() {
  if (!S.stack.length) return;
  S.fwd = [S.stack[S.stack.length - 1], ...S.fwd];
  S.stack = S.stack.slice(0, -1);
  renderChrome();
}
function forward() {
  if (!S.fwd.length) return;
  S.stack = [...S.stack, S.fwd[0]];
  S.fwd = S.fwd.slice(1);
  renderChrome();
}
function onTab(id) { S.tab = id; S.stack = []; S.fwd = []; renderChrome(); }
function openDash() { S.dash = true; renderOverlay(); }
function closeDash() { S.dash = false; renderOverlay(); }

// ปรับธีมสี (จากหน้า colorsettings) — merge + persist + re-render (ทาตัวแปร CSS ใหม่)
function setTheme(patch) {
  S.theme = { ...S.theme, ...patch };
  saveTheme(S.theme);
  renderChrome();
}

function showToast(message, type) {
  renderToast(message, type);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => renderToast(null), 2400);
}

// รายงาน Grab (เจ้าของ): ดึงข้อมูลอัตโนมัติจากฐานข้อมูล · มีของใหม่ = วาดหน้าปัจจุบันใหม่ (ไม่วาดทับตอนกำลังพิมพ์ในช่องกรอก)
function refreshGrabLive() {
  if (!S.user || role() !== "owner") return;
  syncGrabLive().then((changed) => {
    const el = document.activeElement, typing = el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
    if (changed && !typing) renderChrome();
  }).catch(() => {});
}

function doLoginUser(user) {
  S.user = { ...user, role: user.role || appRoleOf(user) };
  S.tab = "home"; S.stack = [];
  save("session", S.user);
  renderChrome();
  // โหลดข้อมูลใหม่ด้วยสิทธิ์ของผู้ที่ล็อกอิน (สำคัญหลังปิด RLS)
  try { hydrateData(); } catch (_) {}
  refreshGrabLive();
}
// login จริง: ตรวจ PIN ผ่าน authService → คืนผลให้หน้า login จัดการ feedback
async function onLoginSubmit(pin) {
  const res = await authService.login(pin);
  if (res.ok) { doLoginUser(res.user); return { ok: true }; }
  return { ok: false, reason: res.reason };
}
function doLogout() {
  S.user = null; S.tab = "home"; S.stack = []; S.dash = false;
  save("session", null);
  renderOverlay();
  renderChrome();
}

// shopCtx (ส่งให้ StoreChip + หน้าจอ) · เจ้าของแก้ชื่อร้านได้ (canEdit)
const shopCtx = {
  get shop() { return S.shop; },
  get shops() { return S.shops; },
  get canEdit() { return role() === "owner"; },
  setShop(name) { S.shop = name; save("shop", name); renderChrome(); },
  addShop() {
    S.shops = [...S.shops, { name: "สาขาใหม่ " + (S.shops.length + 1) }];
    save("shops", S.shops); renderChrome();
  },
  renameShop(oldName, newName) {
    const nm = (newName || "").trim();
    if (!nm) return false;
    if (S.shops.some((s) => s.name === nm && s.name !== oldName)) return false; // กันชื่อซ้ำ
    S.shops = S.shops.map((s) => (s.name === oldName ? { ...s, name: nm } : s));
    if (S.shop === oldName) { S.shop = nm; save("shop", nm); }
    save("shops", S.shops);
    renderChrome();
    return true;
  },
  removeShop(name) {
    if (S.shops.length <= 1) return false;           // เหลืออย่างน้อย 1 ร้าน
    S.shops = S.shops.filter((s) => s.name !== name);
    if (S.shop === name) { S.shop = S.shops[0].name; save("shop", S.shop); }
    save("shops", S.shops);
    renderChrome();
    return true;
  },
};

// ---- เนื้อหา (แท็บ หรือ route) ----
function renderContent() {
  const r = S.stack[S.stack.length - 1];
  if (r) {
    // จอจริงเฟส 1 (พนักงานหลัก) + เฟส 2 (เจ้าของ: ข้อมูลกลาง/ตั้งค่า/สูตร/ประวัติ)
  const sctx = { go, back, role: role(), toast: showToast, shopCtx, theme: S.theme, setTheme, user: liveUser() };
    switch (r.name) {
      // นับสต๊อกมีที่เดียว = แท็บ "นับสต๊อก" ในหน้าเตรียมของ (หน้านับแบบเก่ารายการไม่ครบ เลิกใช้)
      case "count":         return prepScreen({ ...sctx, tab: "count" });
      case "orderrecv":     return orderRecvScreen({ ...sctx, mode: r.mode });
      case "waste":         return wasteScreen(sctx);
      case "stocklist":     return stockListScreen({ ...sctx, low: r.low });
      case "alerts":        return alertSettingsScreen(sctx);
      case "stockdetail":   return stockDetailScreen({ ...sctx, id: r.id });
      case "master":        return masterScreen({ ...sctx, mode: r.mode });
      case "rawcost":       return rawCostScreen(sctx);
      case "menucost":      return menuCostScreen(sctx);
      case "salesanalytics": return salesAnalyticsScreen(sctx);
      case "assumptions":   return assumptionsScreen(sctx);
      case "colorsettings": return colorSettingsScreen(sctx);
      case "recipes":       return recipesScreen(sctx);
      case "manual":        return manualScreen({ ...sctx, ref: r.ref });
      case "music":         return musicScreen(sctx);
      case "history":       return historyScreen(sctx);
      case "payroll":       return payrollScreen(sctx);
      case "unitconvert":   return unitConvertScreen(sctx);
      // ---- เฟส 3: เงิน · รายงาน · พยากรณ์ · ภาษี ----
      case "money":         return moneyScreen(sctx);
      case "income":        return incomeScreen({ ...sctx, date: r.date });
      case "expense":       return expenseScreen({ ...sctx, date: r.date });
      case "forecast":      return forecastScreen(sctx);
      case "prep":          return prepScreen(sctx);
      case "forecastsettings": return forecastSettingsScreen(sctx);
      case "formulasettings": return formulaSettingsScreen(sctx);
      case "orderplan":     return orderPlanScreen(sctx);
      case "reportback":    return reportBackScreen(sctx);      case "tax":           return taxScreen(sctx);
      case "execsummary":   return execSummaryScreen(sctx);
      case "orderexpense":  return orderExpenseScreen(sctx);
      case "linesend":      return lineSendScreen(sctx);
      case "dailyreport":   return lineSendScreen(sctx);
      case "incexpreport":  return incExpReportScreen(sctx);
      case "topsellers":    return topSellersScreen(sctx);
      case "lowsellers":    return lowSellersScreen(sctx);
      case "stockreport":   return stockReportScreen(sctx);
      case "stocknow":      return stockNowScreen(sctx);
      case "recvreport":    return recvReportScreen(sctx);
      case "nutrition":     return nutritionScreen(sctx);
      case "menulist":      return menuListScreen(sctx);
      case "messages":      return messagesScreen(sctx);
      case "export":        return exportScreen(sctx);
      // ---- โมดูล รายงาน Grab & งบการเงิน (เจ้าของเท่านั้น) ----
      case "grabimport":    return grabImportScreen(sctx);
      case "grabreports":   return grabReportsScreen(sctx);
      case "finstatement":  return finStatementScreen(sctx);
      case "grabassumptions": return grabAssumptionsScreen(sctx);
      default:              return placeholderScreen(r, { onBack: back });
    }
  }

  const ctx = { go, role: role(), toast: showToast, onLogout: doLogout, shopCtx, user: liveUser() };
  switch (S.tab) {
    case "prep": return prepScreen({ go, role: role(), toast: showToast, user: liveUser() });   // แท็บ: ไม่มีปุ่มย้อนกลับ
    case "data": return dataScreen(ctx);
    case "reports": return reportsScreen(ctx);
    case "account": return accountScreen(ctx);
    case "more": return role() === "owner" ? moreScreen(ctx) : homeScreen(ctx);
    default: return homeScreen(ctx);
  }
}

// ---- backend status strip (โชว์เฉพาะตอนออฟไลน์/ยังไม่ตั้งค่า — ออนไลน์ = ซ่อน) ----
function backendStripText() {
  if (!backendConfigured()) return "ยังไม่ได้เชื่อมฐานข้อมูล — บันทึกในเครื่องชั่วคราว";
  return backendOnline()
    ? ""
    : "ออฟไลน์ · ใช้ข้อมูลในเครื่องชั่วคราว — จะ sync เมื่อกลับมาออนไลน์";
}

// ---- chrome (login vs shell) ----
function renderChrome() {
  // กันแท็บที่อีกบทบาทไม่มี
  if (role() !== "owner" && S.tab === "more") { S.tab = "home"; }
  if (role() === "owner" && S.tab === "account") { S.tab = "home"; }

  chromeLayer.replaceChildren();
  if (!S.user) {
    const stage = loginScreen({ onSubmit: onLoginSubmit });
    applyTheme(stage, S.theme); // เผื่อปรับธีมในอนาคต
    chromeLayer.appendChild(stage);
    return;
  }

  const r = S.stack[S.stack.length - 1];
  const shell = h("div", { class: "shell" + (r ? " no-pad" : ""), "data-screen-label": r ? r.name : S.tab },
    h("div", { class: "demo-strip" }, backendStripText()),
    renderContent(),
    !r && navBar({ active: S.tab, role: role(), onTab, onFab: openDash }),
  );
  applyTheme(shell, S.theme);
  chromeLayer.appendChild(shell);
  if (window.__kkRefreshHints) window.__kkRefreshHints(); // อัปเดตเงาขอบแถบแท็บ

  // dash sheet ผูกกับ shell theme เช่นกัน — รีเฟรช overlay ให้ตรง role
  renderOverlay();
}

// ---- toast layer ----
function renderToast(message, type) {
  toastLayer.replaceChildren();
  if (message) {
    const t = toastNode(message, type);
    applyTheme(t, S.theme);
    toastLayer.appendChild(t);
  }
}

// ---- overlay layer (dash sheet) ----
function renderOverlay() {
  overlayLayer.replaceChildren();
  if (S.user && S.dash) {
    const wrap = sheet({ onClose: closeDash, children: dashSheetBody({ toast: showToast, user: liveUser() }) });
    applyTheme(wrap, S.theme);
    overlayLayer.appendChild(wrap);
  }
}

// ---- boot ----
function boot() {
  initData();
  const app = document.getElementById("app");
  chromeLayer = h("div", { id: "chrome-layer" });
  toastLayer = h("div", { id: "toast-layer" });
  overlayLayer = h("div", { id: "overlay-layer" });
  app.replaceChildren(chromeLayer, toastLayer, overlayLayer);

  // ข้อมูลกลางแก้ → รีเรนเดอร์เปลือก (ทุกหน้า link ข้อมูลชุดเดียว)
  subscribeData(() => renderChrome());

  renderChrome();

  // ท่าทาง: ลากแท็บด้วยเมาส์ (PC) + ปัดขอบจอ back/forward (มือถือ)
  initGestures({ back, forward, canBack: () => S.stack.length > 0, canForward: () => S.fwd.length > 0 });

  // LIFF (LINE) = ออปชันเสริม — ทำงานเฉพาะตอน ENABLED=true เท่านั้น
  // default ENABLED=false → เป็น webapp ปกติ ไม่ error
  if (CONFIG.LIFF.ENABLED && !S.user) {
    authService.initSession().then((u) => { if (u && !S.user) doLoginUser(u); }).catch(() => {});
  }

  // ดึงข้อมูลจริงจาก Supabase (ถ้า config ไว้) มาแทนที่แคช localStorage แล้ว
  // bumpData() ให้ทุกหน้าวาดใหม่ · ออฟไลน์ → คงใช้ข้อมูลในเครื่อง
  hydrateData();
  refreshGrabLive();
  try { initImageSync(); } catch (_) {}
  // เก็บ forecast ของวันนี้ไว้ก่อนเห็น actual (วันละครั้ง) — สำหรับ backtest/error ภายหลัง
  try { recordTodayRuns(); } catch (_) {}
  // อัปเดตแถบสถานะเมื่อ online/offline สลับ (ไม่ rerender ทั้งหน้า กัน focus หลุด)
  onBackendStatus(() => {
    const strip = document.querySelector(".demo-strip");
    if (strip) strip.textContent = backendStripText();
  });
}

boot();
