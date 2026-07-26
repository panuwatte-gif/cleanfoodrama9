// ============================================================
// components/kaewMascot.js — ภาพ "แก้ว" (มาสคอตเฉพาะบุคคล)
//   • โผล่เฉพาะตอน login ด้วยชื่อ "แก้ว" (u-kaew) เท่านั้น — คนอื่นไม่เห็น
//   • สไปรต์ตัดจากชีตท่าทาง 6 ท่า อยู่ที่ assets/mascots/kaew-*.png
//   • ใช้แทนมาสคอตทั่วไปในจุดส่วนตัวของแก้ว (ฮีโร่ · การ์ดชื่อ · ปุ่มกลาง)
// ============================================================

export const KAEW_POSES = ["stand", "wave", "elephant", "sleepy", "eat", "cheer"];

// เป็นแก้วไหม — เช็คจาก id หรือชื่อ (เผื่อ session เก่าไม่มี id)
export function isKaew(user) {
  return !!user && (user.id === "u-kaew" || String(user.name || "").trim() === "แก้ว");
}

// ท่าประจำวัน — สลับไปเรื่อยๆ แต่คงที่ภายในวันเดียว (ไม่กระพริบตอน re-render)
export function kaewPoseOfDay(offset = 0) {
  const now = new Date();
  const dayNum = Math.floor(now.getTime() / 86400000);
  return KAEW_POSES[(dayNum + offset) % KAEW_POSES.length];
}

const src = (pose) => (pose === "floral" ? "assets/mascots/kaew.png" : "assets/mascots/kaew-" + (pose || "wave") + ".png") + "?v=2";

// รูปเต็มตัว (สูง = size px, กว้าง auto) — วางเป็นอาร์ตในฮีโร่/การ์ด
export function kaewImg(pose = "wave", size = 120, extra = {}) {
  const img = document.createElement("img");
  img.src = src(pose);
  img.alt = "แก้ว";
  img.className = "kaew-sprite";
  Object.assign(img.style, {
    height: size + "px", width: "auto", display: "block", flex: "none",
    objectFit: "contain", pointerEvents: "none",
    filter: "drop-shadow(0 8px 14px rgba(214,120,154,.28))",
  }, extra);
  return img;
}

// อวตารกลม/มน โชว์ใบหน้า (crop บนสุด) — ใช้แทนไอคอนผู้ใช้ในการ์ดโปรไฟล์
export function kaewAvatar(size = 52, radius = 16, pose = "wave") {
  const wrap = document.createElement("div");
  Object.assign(wrap.style, {
    flex: "none", width: size + "px", height: size + "px", borderRadius: radius + "px",
    overflow: "hidden", background: "linear-gradient(150deg,#FFE7C4,#FFD3E2)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,.7), 0 3px 8px rgba(214,120,154,.22)",
  });
  const img = document.createElement("img");
  img.src = src(pose);
  img.alt = "แก้ว";
  Object.assign(img.style, {
    width: "150%", height: "auto", display: "block",
    marginLeft: "-25%", marginTop: "-6%", pointerEvents: "none",
  });
  wrap.appendChild(img);
  return wrap;
}
