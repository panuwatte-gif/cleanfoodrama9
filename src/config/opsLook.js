// ============================================================
// config/opsLook.js — "หน้าตา" ของหน้าเตรียมของ: รูป + สีป้ายหัว (แก้ที่นี่ที่เดียว ไม่เกี่ยวกับตัวเลข/ข้อมูล)
//   รูปอยู่ในโฟลเดอร์ assets/ops/ · อยากเปลี่ยนรูป = วางไฟล์ใหม่ชื่อใหม่ แล้วแก้ชื่อในนี้
//   (อย่าทับไฟล์ชื่อเดิม: มือถือจำรูปเก่าไว้ จะไม่เห็นรูปใหม่)
//   สี ตัวอักษร ระยะห่าง อยู่ที่ css/ops.css
// ============================================================

export const img = (name) => "assets/ops/" + name + ".webp";

// แท็บ: row "main" = แถวบนปุ่มใหญ่ · "more" = แถวล่าง · t = ชื่อบนปุ่ม (\n = ขึ้นบรรทัดใหม่) · bg = สีพื้นปุ่มแถวบน
export const TAB_LOOK = {
  prep:    { row: "main", t: "เตรียมของ",       img: "ic-recipe",     bg: "amber" },
  count:   { row: "main", t: "นับสต๊อก",        img: "ic-clipboard",  bg: "green" },
  stock:   { row: "main", t: "สต๊อกรวม",        img: "ic-box",        bg: "blue" },
  menu:    { row: "main", t: "ขายรายเมนู",      img: "ic-barchart",   bg: "violet" },
  restock: { row: "more", t: "ต้องซื้อ\nเติม",   img: "ic-box" },
  inflow:  { row: "more", t: "ของเข้า\nรายวัน", img: "ic-veggiebox" },
  receive: { row: "more", t: "ทองหล่อ\nส่ง",    img: "ic-delivery" },
  shop:    { row: "more", t: "บิล\nร้านค้า",    img: "ic-store" },
  buy:     { row: "more", t: "พนักงาน\nซื้อ",   img: "ic-wallet-out" },
  bills:   { row: "more", t: "ค่าน้ำ\nค่าไฟ",   img: "ic-calculator" },
};
export const tabLook = (tab) => TAB_LOOK[tab.id] || { row: "more", t: tab.t, img: "ic-box" };

// รูปในป้ายหัวของแต่ละหน้า (tone = สีพื้น · w/h = ขนาดรูป · right/bottom = ระยะจากขอบ · pad = ที่ว่างให้รูป)
export const BANNER = {
  am:      { tone: "amber",  img: "chick-wave",      w: 92,  h: 138, right: 22, pad: 128 },
  rush:    { tone: "rose",   img: "chick-cheer",     w: 122, h: 122, right: 12, bottom: 6, pad: 140 },
  pm:      { tone: "blue",   img: "chick-fridge",    w: 142, h: 124, right: 8,  pad: 150 },
  close:   { tone: "violet", img: "chick-clipboard", w: 80,  h: 138, right: 26, pad: 126 },
  count:   { tone: "green",  img: "chick-clipboard", w: 84,  h: 142, right: 26, pad: 128 },
  stock:   { tone: "blue",   img: "chick-fridge",    w: 142, h: 124, right: 8,  pad: 152 },
  menu:    { tone: "violet", img: "chick-present",   w: 112, h: 124, right: 8,  pad: 122 },
  restock: { tone: "amber",  img: "chick-phone",     w: 86,  h: 144, right: 26, pad: 130 },
  inflow:  { tone: "peach",  img: "chick-happy",     w: 106, h: 136, right: 16, pad: 136 },
  receive: { tone: "rose",   img: "ic-delivery",     w: 138, h: 128, right: 8,  bottom: 8, pad: 152 },
  shop:    { tone: "green",  img: "chick-phone",     w: 86,  h: 144, right: 26, pad: 130 },
  buy:     { tone: "amber",  img: "chick-sprout",    w: 94,  h: 144, right: 20, pad: 136 },
  bills:   { tone: "blue",   img: "chick-calc",      w: 120, h: 142, right: 12, pad: 140 },
};

// หมวดสต๊อก (หมวดที่ไม่มีในนี้ใช้รูปกล่อง)
const GROUP_IMG = {
  "เนื้อสัตว์": "meat-salmon", "ซอส": "grp-sauce", "ผัก": "grp-veg", "ไข่": "grp-egg", "ข้าว": "ic-rice-jasmine",
  "เครื่องดื่ม": "grp-drink", "เครื่องปรุง": "grp-season", "บรรจุภัณฑ์": "grp-pack", "ของใช้": "ic-box",
};
export const ALL_GROUPS = "ทุกหมวด";
export const groupImg = (g) => (g === ALL_GROUPS ? "ic-veggiebox" : GROUP_IMG[g] || "ic-box");

// เนื้อ / เมนู / ข้าว: ดูจากคำในชื่อ บรรทัดบนชนะ · ไม่เข้าพวก = ใช้รูปท้ายสุด
const pick = (rules, name, dflt) => { const r = rules.find(([w]) => w.some((x) => String(name).includes(x))); return r ? r[1] : dflt; };
const MEAT = [
  [["อกไก่อบ", "เทอริยากิ"], "dish-teriyaki"], [["ไก่สับ", "ไก่บด"], "meat-chicken-mince"], [["ไก่นุ่ม", "สันในไก่"], "meat-chicken-tender"],
  [["แซลม"], "meat-salmon"], [["กุ้ง"], "meat-shrimp"], [["เนื้อเต๋า"], "meat-beef-cube"], [["เนื้อสับ", "เนื้อบด"], "meat-beef-mince"],
  [["หมู"], "meat-pork-mince"], [["ไก่"], "meat-chicken-breast"],
];
const DISH = [
  [["กุ้ง"], "menu-kung-khaikem"], [["แซลม"], "dish-kaprao-salmon"], [["ไข่เค็ม"], "menu-sankai-khaikem"], [["กะเพราเนื้อ"], "menu-kaprao-nuea"],
  [["กะเพรา"], "menu-kaprao-okkai"], [["พริกเกลือ", "พริกไทย"], "menu-okkai-prikthaidam"], [["ต้นหอม"], "menu-okkai-tonhom"], [["เทอริยากิ"], "dish-teriyaki"],
];
export const meatImg = (name) => pick(MEAT, name, "ic-recipe");
export const dishImg = (name) => pick(DISH, name, "ic-recipe");
export const riceImg = (name) => (/ไรซ์|เบอ/.test(String(name)) ? "ic-rice-berry" : "ic-rice-jasmine");

// ที่มาของของเข้า → รูป + สีพื้น
export const INFLOW_LOOK = { delivery: ["ic-delivery", "rose"], bill: ["ic-store", "green"], staff: ["ic-wallet-out", "amber"] };

// สีปุ่มร้านในแท็บ "บิลร้านค้า" (id เดียวกับ BUY_SOURCES)
export const SHOP_TONE = { makro: "rose", freshket: "green", lotus: "blue", bigc: "mint", gowholesale: "amber", shopee: "peach", lazada: "violet", thaimart: "pink", other: "gray" };
