// ============================================================
// config/kitchenCount.js — รายการที่ครัวพระราม9 ต้องนับ (แก้ที่นี่ที่เดียว)
//
// เพิ่ม/ลบ/เปลี่ยนชื่อรายการ = แก้ตารางนี้อย่างเดียว หน้าจอวาดตามเอง
//   id      รหัสถาวรของรายการ (ห้ามเปลี่ยนหลังเริ่มใช้ ไม่งั้นประวัติขาดตอน)
//   name    ชื่อที่พนักงานเห็น
//   unit    หน่วยที่พนักงานกรอก
//   ledger  รหัสรายการในสมุดสต๊อกกลาง (ใช้คิด "คงเหลือตามระบบ") · null = ยังไม่ผูก เก็บผลนับไว้เฉยๆ
//   per     พนักงานกรอกกี่หน่วย = 1 หน่วยของสมุดกลาง (เช่น ไข่ 30 ฟอง = 1 แผง)
// ============================================================

export const COUNT_GROUPS = [
  {
    id: "meat", name: "เนื้อสัตว์", icon: "🥩", hint: "ชั่งรวมทั้งช่องแข็งและของละลาย (ไม่รวมเนื้อที่ทำสุกไว้แล้ว)",
    items: [
      { id: "chicken_mince", name: "อกไก่สับ", unit: "กก.", ledger: "meat_chicken_mince", per: 1 },
      { id: "chicken_soft", name: "อกไก่นุ่ม", unit: "กก.", ledger: "meat_chicken_soft", per: 1 },
      { id: "pork_mince", name: "หมูสับ", unit: "กก.", ledger: "meat_pork_mince", per: 1 },
      { id: "beef_mince", name: "เนื้อสับ", unit: "กก.", ledger: "meat_beef_mince", per: 1 },
      { id: "beef_cube", name: "เนื้อหั่นเต๋า", unit: "กก.", ledger: null, per: 1 },
      { id: "salmon", name: "แซลมอน", unit: "กก.", ledger: "meat_salmon", per: 1 },
      { id: "shrimp", name: "กุ้ง", unit: "กก.", ledger: "meat_shrimp_mid", per: 1 },
    ],
  },
  {
    id: "sauce", name: "ซอส", icon: "🥫",
    items: [
      { id: "sauce_kaprao", name: "ซอสกะเพรา", unit: "กก.", ledger: "sauce_kaprao", per: 1 },
      { id: "sauce_kaprao_boran", name: "ซอสกะเพราโบราณ", unit: "กก.", ledger: "sauce_kaprao_boran", per: 1 },
      { id: "sauce_multi", name: "ซอสอเนกประสงค์", unit: "กก.", ledger: "sauce_multi", per: 1 },
      { id: "sauce_saltedegg", name: "ซอสไข่เค็ม", unit: "กก.", ledger: "sauce_saltedegg", per: 1 },
      { id: "sauce_hamburg", name: "ซอสแฮมเบิร์ก", unit: "กก.", ledger: null, per: 1 },
      { id: "sauce_teriyaki", name: "ซอสเทอริยากิ", unit: "กก.", ledger: null, per: 1 },
      { id: "sauce_seafood", name: "น้ำจิ้มซีฟู้ด", unit: "กก.", ledger: "sauce_seafood", per: 1 },
      { id: "sauce_jaew", name: "น้ำจิ้มแจ่ว", unit: "กก.", ledger: "sauce_jaew", per: 1 },
    ],
  },
  {
    id: "rice", name: "ข้าวสาร", icon: "🍚",
    items: [
      { id: "rice_old_purple", name: "ข้าวเก่า (ถุงม่วง ไอยรา)", unit: "กก.", ledger: null, per: 1 },
      { id: "rice_homali", name: "ข้าวหอมมะลิ", unit: "กก.", ledger: null, per: 1 },
    ],
  },
  {
    id: "egg", name: "ไข่", icon: "🥚",
    items: [
      { id: "egg_chicken", name: "ไข่ไก่", unit: "ฟอง", ledger: "egg_chicken", per: 30 },
    ],
  },
];

// ของสุกที่เหลือ: กรอกก่อนกี่โมง = ใช้กับเช้าวันนี้ · หลังจากนั้น = ใช้กับเช้าพรุ่งนี้ (นับตอนปิดร้าน)
export const COOKED_LEFT_CUTOFF_HOUR = 15;
