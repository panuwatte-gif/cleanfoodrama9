// ============================================================
// config.js — SINGLE SOURCE OF TRUTH for everything that changes
// often. If a table name / endpoint / flag changes, change it
// HERE and nowhere else. No other file may hardcode table names,
// endpoints, branch codes, or LIFF ids.
//
// FRONTEND RULE: only PUBLIC config lives here. Never put a
// Supabase service key, LINE Channel Secret, or any secret in the
// frontend. SUPABASE_ANON_KEY is the public anon key only.
// ============================================================

export const CONFIG = {
  APP_NAME: "CleanFoodRama9 Stock App",
  DEFAULT_BRANCH_CODE: "rama9",

  // รหัสยืนยันก่อน "ลบ" รายการ/หมวด/ค่ากลาง (กันลบพลาด) — แก้ที่นี่ที่เดียว
  DELETE_CONFIRM_PIN: "0000",

  // --- Backend (Supabase project "Stock Tracker") ---
  // PUBLIC anon key only — safe to ship to the browser. RLS guards the data.
  // Empty either field → app runs fully on localStorage (offline mode).
  SUPABASE_URL: "https://qxhvmrxbrrweundfspzp.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4aHZtcnhicnJ3ZXVuZGZzcHpwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUxNTY1NjYsImV4cCI6MjA5MDczMjU2Nn0.OibDQzDrFvoV0-a7EH97ynBKCBfFwXXAyv6vlMtH0t0",
  REPORT_WEBHOOK_URL: "https://qxhvmrxbrrweundfspzp.supabase.co/functions/v1/rama9-line", // edge function ส่ง LINE (อ่าน token จาก env ฝั่งเซิร์ฟเวอร์)

  // --- LIFF (LINE Front-end Framework) ---
  // ENABLED=false → behaves as a normal webapp, must never error for a
  // missing LIFF_ID. ALLOW_NORMAL_BROWSER_MODE lets owner/testing open
  // it outside the LINE client.
  LIFF: { ENABLED: false, LIFF_ID: "", ALLOW_NORMAL_BROWSER_MODE: true },

  // --- Table names — ALL physical names use the `rama9_` prefix ---
  // The ONLY place table names live. api/apiClient.js + data/store.js resolve
  // a logical key (e.g. "itemMaster") to the physical name through this map.
  // Never hardcode a table name anywhere else — always go via tableName(key).
  TABLES: {
    // editable store collections (data/store.js round-trips these)
    categories: "rama9_categories",          // หมวด + หมวดย่อย (subs in jsonb)
    itemMaster: "rama9_item_master",         // central master list — every item (cost = owner-only column)
    menuPrices: "rama9_menus",               // เมนูขาย (carries a `shops` tag column)
    assumptions: "rama9_assumptions",        // ค่ากลางที่เจ้าของแก้ได้
    stockItems: "rama9_stock_items",         // คงเหลือปัจจุบัน + ล็อต FIFO (jsonb)
    nutritionMenu: "rama9_nutrition_menu",   // โภชนาการต่อเมนู
    nutritionIngredient: "rama9_nutrition_ingredient", // โภชนาการต่อวัตถุดิบ
    // forward financial / ops model (relational where the data model needs it)
    shops: "rama9_shops",                     // สาขา/ร้าน (rama9 = สาขาพระราม 9)
    incomeRecords: "rama9_income",            // รายได้ (มีคอลัมน์ shop)
    expenseRecords: "rama9_expenses",         // ค่าใช้จ่าย (มี receipt_url แนบใบเสร็จ)
    stockCounts: "rama9_stock_counts",
    stockCountLines: "rama9_stock_count_lines",
    wasteLogs: "rama9_waste_logs",            // discard / waste records
    orders: "rama9_orders",                   // advance orders (staff → owner)
    orderLines: "rama9_order_lines",
    receipts: "rama9_receipts",               // actual goods received
    receiptLines: "rama9_receipt_lines",
    recipes: "rama9_recipes",
    forecastResults: "rama9_forecast_results",
    settings: "rama9_settings",
    editLogs: "rama9_edit_logs",              // audit trail of every retroactive edit
    users: "rama9_users",
    usersSafe: "rama9_users_safe",      // อ่านรายชื่อแบบไม่มีรหัส (หลังปิด RLS)
    tasks: "rama9_tasks",                     // งานที่มอบหมาย + โน้ต/ประกาศ (assignee/assigner)
    manual: "rama9_manual",                   // คู่มือพนักงาน (เจ้าของแก้/เพิ่ม/ลบ)
    payroll: "rama9_payroll",                 // ค่าแรงพนักงาน (รายวัน/เงินเดือน + OT)
    songs: "rama9_songs",                     // เพลงร้าน (metadata · ไฟล์เสียงอยู่ใน Storage)
    priceList: "rama9_price_list",            // เมนู·ราคาขาย — ตารางเดี่ยว standalone (จดโปร · ไม่มี FK)
    prepPlan: "rama9_prep_plan",              // เตรียมของรายวัน (สคริปต์ของชีตเขียนทุกคืน · แอปอ่านอย่างเดียว · 1 แถว = 1 วัน)
    kitchenCount: "rama9_kitchen_count",      // ของสุกที่เหลือ (แท็บ เตรียมของ) · เขียนเพิ่มอย่างเดียว ไม่ผ่านตัว sync
    kitchenItem: "rama9_kitchen_item",        // รายการสต๊อกครัว (ตามที่พนักงานนับ · เพิ่ม/แก้/ซ่อนจากแอป) · ไม่ผ่านตัว sync
    kitchenSetting: "rama9_kitchen_setting",  // การตั้งค่างานครัว (key/value) · แอปอ่าน · เจ้าของแก้ผ่านฟังก์ชันในฐานข้อมูล · ไม่ผ่านตัว sync
    kitchenLog: "rama9_kitchen_log",          // สมุดบันทึกครัว: นับ · ซื้อ/ของเข้า · ทิ้ง · ค่าน้ำค่าไฟ · ไม่ผ่านตัว sync
    salesDaily: "rama9_sales_daily",          // ยอดขายรายวันต่อรายการ (ledger ป้อนพยากรณ์) — 1 แถว = วัน+รายการ
  },

  // --- ฟังก์ชันในฐานข้อมูล (คำนวณฝั่งเซิร์ฟเวอร์ · แอปอ่านอย่างเดียว) ---
  // ที่เดียวที่ชื่อฟังก์ชันอยู่ — เรียกผ่าน rpcName(key) เสมอ
  RPC: {
    kitchenStock: "rama9_kitchen_stock",       // ยอดคงเหลือ ณ สิ้นวันที่เลือก
    kitchenAlerts: "rama9_kitchen_alerts",     // แจ้งเตือนของหมด / ใกล้หมด (ชุดเดียวกับข้อความ LINE)
    kitchenPeriods: "rama9_kitchen_periods",   // สถิติส่วนต่างต่อรอบนับ
    kitchenDelivery: "rama9_kitchen_delivery", // ของที่ทองหล่อส่งมา (เฉพาะจำนวน)
    receiveFixes: "rama9_receive_fixes",       // บรรทัดที่พระราม9 แก้จำนวนรับจริง (จำนวนที่ส่ง · ใครแก้)
    receiveFix: "rama9_receive_fix",           // แก้จำนวนรับจริง → แก้ที่บรรทัดส่งของของครัวทองหล่อ (ตัวเลขเดียวกันทั้งสองฝั่ง)
    kitchenSources: "rama9_kitchen_sources",   // ตัวเลือกสำหรับผูกรายการ
    kitchenInflow: "rama9_kitchen_inflow",     // ของเข้าทุกทาง (ทองหล่อส่ง · บิลเจ้าของ · พนักงานซื้อ)
    restock: "kk_restock",                     // แผนซื้อเติม: เหลือพอกี่วัน ควรซื้อเมื่อไหร่ เท่าไหร่ (คิดจากยอดขาย ยอดนับ และบิลซื้อ)
    ownerPurchases: "rama9_owner_purchases",   // บิลที่เจ้าของซื้อให้ (จากระบบบัญชี)
    prepViewSave: "rama9_prep_view_save",      // เจ้าของบันทึกการตั้งค่าหน้าเตรียมของ (ซ่อน/กำหนดตัวเลข/กติกาของละลาย)
    kitchenSpeed: "kk_kitchen_speed",          // ความเร็วครัวรายวัน (กดรับ → กดอาหารพร้อม) · ตัวเลขเดียวกับที่ส่ง LINE
    cookPlan: "kk_cook_plan_r9",               // ทำสุกแบบครึ่งวันตามกลุ่มวัน (ชุดเดียวกับแท็บ วิเคราะห์_ทำสุกพระราม9 ในชีต)
    prepPeak: "rama9_prep_peak",               // กรัมเนื้อสัตว์ที่ขายเฉพาะช่วงเวลาเร่งด่วนต่อวัน + จำนวนออเดอร์ช่วงนั้น
    menuSales: "rama9_menu_sales",             // ยอดขายรายเมนูต่อวันต่อร้าน (ทั้งวัน + ช่วงเร่งด่วน) · ตัดออเดอร์เจ้าของ/เพื่อน/พนักงานแล้ว
    grabFeed: "rama9_grab_feed",               // รายงาน Grab: ตัวเลขรายวันที่ระบบเก็บเองทุกวัน (เฉพาะเจ้าของ)
    prepUse: "rama9_prep_use",                 // ยอดขายจริงเป็นกรัมต่อเนื้อสัตว์ต่อวัน
  },

  // Storage bucket for expense receipt images (Supabase Storage, private).
  RECEIPTS_BUCKET: "rama9-receipts",
  // Public bucket reused for user-uploaded media (item photos + audio files).
  AUDIO_BUCKET: "item-images",

  // --- Feature flags — flip behaviour without touching page code ---
  FEATURE_FLAGS: {
    enableForecast: true,
    enableLineReport: true,
    enableAdminCost: true,          // owner can see/edit costPrice
    enableAlerts: true,
    enableLiffMode: false,
    enableSpicySplit: true,         // เผ็ด / ไม่เผ็ด split inputs in stock count
    enableAccounting: false,        // full accounting module (off in skeleton)
  },

  // --- Item categories (seed list; master data is editable in-app,
  //     this is only the bootstrap default — never the single source) ---
  CATEGORY_SEED: [
    "เนื้อ", "เป็ด", "ไก่", "ปลา", "กุ้ง", "ไข่",
    "เครื่องดื่ม", "ข้าว", "บรรจุภัณฑ์", "ซอส-น้ำจิ้ม", "อื่นๆ",
  ],

  // --- Income channels (seed) ---
  INCOME_CHANNELS: ["Grab", "Lineman", "Shopee", "หน้าร้าน", "อื่นๆ"],
};

// Convenience: resolve a logical table key → physical table name.
// Always go through this — never read CONFIG.TABLES[...] elsewhere.
export function tableName(key) {
  const name = CONFIG.TABLES[key];
  if (!name) throw new Error(`[config] unknown table key: "${key}"`);
  return name;
}

// Convenience: resolve a logical RPC key → database function name.
export function rpcName(key) {
  const name = CONFIG.RPC[key];
  if (!name) throw new Error(`[config] unknown rpc key: "${key}"`);
  return name;
}
