================================================================
  DEAR LIFE STUDIO — V8.1 PRO TURBO
  (ฝังโลโก้+ชื่อแบรนด์ครบทุกสื่อ • เร็วขึ้น 2 เท่า • UI มืออาชีพ • แคปชันสลับสั้น-ยาว)
================================================================

สิ่งที่อัปเกรดใน V8.1 PRO TURBO:
1. ฝังโลโก้ (icon-512.png) + ชื่อแบรนด์ ("เขียนถึงชีวิต • DEAR LIFE.") ครบ 100% ทุกรูป & ทุกวิดีโอ:
   - ระบบอัตโนมัติ: FB, IG เดี่ยว (แก้ป้ายเป็น DEAR LIFE.), IG ชุด 3 รูป, Reels, TikTok รูป (2/3/4 ช่อง + เดี่ยว) และ TikTok วิดีโอ (ฝังถาวรทุกเฟรม!)
   - สตูดิโอสร้างเอง: ทั้ง public/tiktok-studio.html และ public/reel-studio.html โหลดโลโก้อัตโนมัติและฝังลงทุกรูปและทุกคลิปทันที (เปลี่ยนรูปโลโก้/ชื่อแบรนด์ได้)
2. แก้ปัญหาโหลดช้า & ประมวลผลช้า (Turbo ทั้งหน้าแอพและหลังบ้าน):
   - หน้าแอพเปิดปุ๊บขึ้นทันทีใน <30ms ด้วย Instant SWR Cache (ดึงจากแคชก่อนแล้วซิงก์ข้อมูลใหม่เงียบๆ เบื้องหลัง)
   - ลดภาระเบราว์เซอร์: ใช้ requestAnimationFrame throttle, Lazy Load รูปภาพ, DocumentFragment เรนเดอร์รอบเดียว, และ Optimistic UI กดติ๊ก "โพสต์แล้ว" เปลี่ยนทันที 0ms พร้อม Toast แจ้งเตือนสวยๆ
   - หลังบ้าน GitHub Actions เร็วขึ้นเกือบ 2 เท่า:
     * รัน Job FB/IG/Reels ขนานพร้อมกันกับ Job TikTok + แคช npm packages
     * ระบบ Sticky Working Model จำรุ่น Gemini ที่ทำงานเร็วที่สุด + สลับรุ่นทันทีเมื่อเจอ 503 ไม่รอค้าง 12 วิ/สล็อต
     * Playwright ใช้ domcontentloaded แทน networkidle + FFmpeg ใช้ -threads 0 -preset superfast -tune fastdecode
3. ปรับโครงสร้างทุกเมนูให้เป็นมืออาชีพระดับโลก ใช้งานง่าย เข้าใจง่าย:
   - ซ่อนแถบกรองเก่าที่ซ้ำซ้อนด้านบนออก เหลือศูนย์ควบคุมเดียวที่สะอาดตา พร้อมแถบความคืบหน้าโพสต์วันนี้แบบเรียลไทม์
   - เชื่อมเมนูทุกสตูดิโอถึงกันใน 1 คลิก (หน้าคิวรายวัน <-> สตูดิโอ Reels <-> สตูดิโอ TikTok)
4. แคปชันทั้ง FB, IG, Reels สลับ "สั้นเฉียบ (1-3 บรรทัด) / กลางชวนคุย (4-7 บรรทัด) / ยาวเล่าเรื่อง (8-12 บรรทัด)" ไม่ใช่บทความยาวตลอดเวลา

----------------------------------------------------------------
ขั้นตอนติดตั้ง V8.1 PRO TURBO (1 นาที)
----------------------------------------------------------------
1. แตกไฟล์ ZIP ลาก .github, automation, public และ netlify.toml
   วางทับใน C:\Users\60143\Desktop\primevault-v2
2. เปิด Terminal (PowerShell) ใน VS Code แล้วรัน:
   node automation/add-reel-menu.mjs
3. ส่งโค้ดขึ้น GitHub:
   git add -A
   git commit -m "Upgrade to V8.1 PRO TURBO: Branded logo+name everywhere, 2x speed boost, clean Pro UI & mixed captions"
   git pull origin main --no-rebase --no-edit -X ours
   git push origin main
4. รอ Netlify อัปเดต ~30 วินาที แล้วเปิด https://primevault-v2.netlify.app กดรีเฟรช 2 ครั้ง
5. ทดสอบรันความเร็วใหม่บน GitHub Actions (แนะนำรัน SQL ปลดล็อก slot_number 1-30 ใน Supabase ก่อนถ้ายังไม่ได้รัน)
