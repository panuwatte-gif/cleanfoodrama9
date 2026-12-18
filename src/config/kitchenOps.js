// ============================================================
// config/kitchenOps.js — ค่าที่ปรับได้ของ "งานครัวพระราม9" (แก้ที่นี่ที่เดียว)
// หน้าจอทั้ง 6 แท็บวาดตามตารางในไฟล์นี้ — เพิ่ม/ลบ/เปลี่ยนชื่อ = แก้ตรงนี้ ไม่ต้องแตะไฟล์หน้าจอ
//
// รายการสต๊อกที่นับ "ไม่ได้อยู่ในไฟล์นี้" — อยู่ในฐานข้อมูล แก้จากแอปได้เอง (แท็บ นับสต๊อก → แก้รายการ)
// ============================================================

// แท็บในหน้า "เตรียมของ" (id ห้ามเปลี่ยน · t = ชื่อที่เห็น)
export const OPS_TABS = [
  { id: "prep", t: "เตรียมของ", ic: "🍳" },
  { id: "count", t: "นับสต๊อก", ic: "⚖️" },
  { id: "receive", t: "รับของ", ic: "🚚" },
  { id: "buy", t: "ซื้อของ", ic: "🛒" },
  { id: "stock", t: "สต๊อกรวม", ic: "📦" },
  { id: "bills", t: "ค่าใช้จ่าย", ic: "💡" },
];

// แหล่งที่ซื้อ (id ห้ามเปลี่ยนหลังเริ่มใช้ · match = คำที่ใช้จัดกลุ่มบิลจากระบบบัญชี)
//   who: "staff" = พนักงานซื้อเอง · "owner" = เจ้าของซื้อให้
export const BUY_SOURCES = [
  { id: "staff", name: "พนักงานซื้อ", who: "staff", match: [] },
  { id: "shopee", name: "Shopee", who: "owner", match: ["shopee"] },
  { id: "lazada", name: "Lazada", who: "owner", match: ["lazada"] },
  { id: "makro", name: "Makro", who: "owner", match: ["makro"] },
  { id: "freshket", name: "Freshket", who: "owner", match: ["freshket"] },
  { id: "lotus", name: "Lotus", who: "owner", match: ["lotus"] },
  { id: "gowholesale", name: "GoWholesale", who: "owner", match: ["gowholesale", "go wholesale"] },
  { id: "other", name: "อื่นๆ", who: "owner", match: [] },
];
export const buySource = (id) => BUY_SOURCES.find((s) => s.id === id) || BUY_SOURCES[BUY_SOURCES.length - 1];

// ค่าใช้จ่ายประจำเดือนของร้าน (เพิ่มได้ เช่น ค่าเช่า ค่าเน็ต)
export const UTILITY_KINDS = [
  { id: "water", name: "ค่าน้ำ", icon: "💧" },
  { id: "electric", name: "ค่าไฟ", icon: "⚡" },
];
export const utilityKind = (id) => UTILITY_KINDS.find((k) => k.id === id) || { id, name: id, icon: "🧾" };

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

// ดูย้อนหลังกี่วัน (ประวัติการนับ · ของเข้า · รับของ)
export const HISTORY_DAYS = 60;
// นับล่าสุดเก่ากว่ากี่วัน = ขึ้นเตือนในแท็บสต๊อกรวม
export const COUNT_STALE_DAYS = 8;
