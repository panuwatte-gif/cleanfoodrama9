// ============================================================
// config/kitchenOps.js — ค่าที่ปรับได้ของ "งานครัวพระราม9" (แก้ที่นี่ที่เดียว)
// หน้าจอทั้ง 6 แท็บวาดตามตารางในไฟล์นี้ — เพิ่ม/ลบ/เปลี่ยนชื่อ = แก้ตรงนี้ ไม่ต้องแตะไฟล์หน้าจอ
//
// รายการสต๊อกที่นับ "ไม่ได้อยู่ในไฟล์นี้" — อยู่ในฐานข้อมูล แก้จากแอปได้เอง (แท็บ นับสต๊อก → แก้รายการ)
// ============================================================

// แท็บในหน้า "เตรียมของ" (id ห้ามเปลี่ยน · t = ชื่อที่เห็น)
export const OPS_TABS = [
  { id: "prep", t: "เตรียมของ", ic: "🍳" },
  { id: "menu", t: "ขายรายเมนู", ic: "📊" },
  { id: "count", t: "นับสต๊อก", ic: "⚖️" },
  { id: "stock", t: "สต๊อกรวม", ic: "📦" },
  { id: "inflow", t: "ของเข้ารายวัน", ic: "📥" },
  { id: "receive", t: "ทองหล่อส่ง", ic: "🚚" },
  { id: "shop", t: "บิลร้านค้า", ic: "🧾" },
  { id: "buy", t: "พนักงานซื้อ", ic: "🛒" },
  { id: "bills", t: "ค่าน้ำค่าไฟ", ic: "💡" },
];

// แท็บ "ขายรายเมนู": ปรับตัวเลือกบนหน้าจอได้ที่นี่
//   ranges = ปุ่มช่วงวันที่ให้เลือก (วัน) · defaultRange = ช่วงที่เปิดมาเจอ · chartDays = กราฟแนวโน้มย้อนหลังกี่วัน
//   stores = ชื่อสั้นของร้าน (match = คำในชื่อร้านบน Grab · ไม่เข้าพวก = ใช้ชื่อเต็ม) · topN = แสดงกี่เมนูก่อนกด "ดูทั้งหมด"
export const MENU_SALES = {
  ranges: [7, 14, 28], defaultRange: 7, chartDays: 28, topN: 15,
  stores: [{ match: "เทรนเนอร์", t: "เทรนเนอร์" }, { match: "กะเพรา", t: "กะเพรา" }],
};

// แหล่งที่ซื้อ (id ห้ามเปลี่ยนหลังเริ่มใช้ · match = คำที่ใช้จัดกลุ่มบิลจากระบบบัญชี)
//   who: "staff" = พนักงานซื้อเอง · "owner" = เจ้าของสั่งให้ (บิลเข้าระบบเอง ไม่ต้องกรอก)
//   ลำดับในนี้ = ลำดับปุ่มร้านในแท็บ "บิลร้านค้า" · เพิ่มร้านใหม่ = เพิ่ม 1 บรรทัด (ก่อน "อื่นๆ")
export const BUY_SOURCES = [
  { id: "staff", name: "พนักงานซื้อ", who: "staff", match: [] },
  { id: "makro", name: "Makro", who: "owner", match: ["makro"] },
  { id: "freshket", name: "Freshket", who: "owner", match: ["freshket"] },
  { id: "lotus", name: "Lotus", who: "owner", match: ["lotus"] },
  { id: "bigc", name: "Big C", who: "owner", match: ["big c", "bigc", "บิ๊กซี"] },
  { id: "gowholesale", name: "GoWholesale", who: "owner", match: ["gowholesale", "go wholesale"] },
  { id: "shopee", name: "Shopee", who: "owner", match: ["shopee"] },
  { id: "lazada", name: "Lazada", who: "owner", match: ["lazada"] },
  { id: "thaimart", name: "Thaimart", who: "owner", match: ["thaimart"] },
  { id: "other", name: "อื่นๆ", who: "owner", match: [] },
];
export const buySource = (id) => BUY_SOURCES.find((s) => s.id === id) || BUY_SOURCES[BUY_SOURCES.length - 1];
// บิลจากระบบบัญชี → ร้านไหน (ดูคำใน match จากชื่อแหล่ง/ผู้ขาย · ไม่เข้าพวก = "อื่นๆ")
export function billSourceId(source, seller) {
  const t = (String(source || "") + " " + String(seller || "")).toLowerCase();
  const hit = BUY_SOURCES.find((x) => x.match.some((m) => t.includes(m)));
  return hit ? hit.id : "other";
}

// ค่าใช้จ่ายประจำเดือนของร้าน (เพิ่มได้ เช่น ค่าเช่า ค่าเน็ต)
export const UTILITY_KINDS = [
  { id: "water", name: "ค่าน้ำ", icon: "💧" },
  { id: "electric", name: "ค่าไฟ", icon: "⚡" },
];
export const utilityKind = (id) => UTILITY_KINDS.find((k) => k.id === id) || { id, name: id, icon: "🧾" };

// แจ้งเตือนของหมด / ใกล้หมด ในแท็บ "สต๊อกรวม" (ตัวตัดสินอยู่ในฐานข้อมูล: ฟังก์ชัน rama9_kitchen_alerts · ชุดเดียวกับข้อความ LINE)
//   เปลี่ยนจำนวนวันที่ถือว่า "ใกล้หมด" = แก้ค่า alert ในตารางตั้งค่าของฐานข้อมูล (ไม่ต้องแก้แอป)
//   kinds = ลำดับ + ข้อความของแต่ละแบบ (id ห้ามเปลี่ยน)
export const STOCK_ALERTS = {
  kinds: [
    { id: "out", t: "หมด", tag: "red" },
    { id: "low", t: "ใกล้หมด", tag: "amber" },
  ],
};

// ไอคอนของหมวดสต๊อก (หมวดที่ไม่มีในนี้ใช้ 📦)
export const GROUP_ICONS = {
  "เนื้อสัตว์": "🥩", "ซอส": "🥫", "ผัก": "🥬", "ไข่": "🥚", "ข้าว": "🍚",
  "เครื่องดื่ม": "🧃", "เครื่องปรุง": "🧂", "บรรจุภัณฑ์": "🥡", "ของใช้": "🧯",
};
export const groupIcon = (g) => GROUP_ICONS[g] || "📦";
// หมวดมาตรฐานของรายการสต๊อก (เรียงตามนี้) — พนักงานเพิ่มรายการได้ แต่ต้องเลือกจากหมวดเหล่านี้ (+ หมวดที่มีอยู่แล้วในระบบ)
// สร้างหมวดใหม่ได้เฉพาะเจ้าของ · อยากเพิ่มหมวดถาวร = เพิ่มบรรทัดใน GROUP_ICONS ด้านบน
export const STOCK_GROUPS = Object.keys(GROUP_ICONS);

// นับสต๊อก: กรอกก่อนกี่โมง = ถือเป็นยอด "สิ้นวันเมื่อวาน" (นับตอนเช้าก่อนเปิดร้าน) · หลังจากนั้น = สิ้นวันนี้
export const COUNT_YESTERDAY_BEFORE_HOUR = 15;
// ของสุกที่เหลือ: กรอกก่อนกี่โมง = ใช้กับเช้าวันนี้ · หลังจากนั้น = ใช้กับเช้าพรุ่งนี้ (นับตอนปิดร้าน)
export const COOKED_LEFT_CUTOFF_HOUR = 15;
// ของละลายรอบครึ่งวัน: ตั้งแต่ closeFrom โมง = รอบปิดร้าน (เตรียมเช้าพรุ่งนี้) · ก่อน closeUntil โมง = ยังเป็นรอบปิดร้านของเมื่อคืน (ทำตอนเช้าก่อนเปิด)
//   ระหว่างนั้น: ก่อนรอบกลางวัน = ยังไม่ต้องเอาของออก · ตั้งแต่รอบกลางวัน (เจ้าของตั้งในแอป) = เตรียมช่วงบ่าย
// ทำสุกแบบครึ่งวัน: "ขายแน่" ต่ำกว่านี้ (กรัม) = ไม่ต้องทำสุกไว้ก่อน ผัดตามออเดอร์
export const COOK_PLAN_MIN_G = 200;
export const THAW_HOURS = { closeFrom: 19, closeUntil: 9 };   // 19 = หลังออเดอร์สุดท้ายของวัน (ยอดขายหลัง 19:00 แทบไม่มี)

// ดูย้อนหลังกี่วัน (ประวัติการนับ · ของเข้า · รับของ)
export const HISTORY_DAYS = 60;
// บิลร้านค้า / ของเข้ารายวัน: ดูย้อนหลังกี่เดือน (นับเดือนนี้ด้วย)
export const BILL_MONTHS = 6;
export const INFLOW_MONTHS = 3;
// นับล่าสุดเก่ากว่ากี่วัน = ขึ้นเตือนในแท็บสต๊อกรวม
export const COUNT_STALE_DAYS = 8;
