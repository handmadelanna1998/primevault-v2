import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const indexPath = path.resolve(__dirname, '../public/index.html');
const backupPath = path.resolve(__dirname, '../public/index.html.bak');

if (!fs.existsSync(indexPath)) {
  console.error('❌ ไม่พบไฟล์ public/index.html');
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf8');

if (html.includes('reel-studio.html')) {
  console.log('✅ มีปุ่มเมนู "สตูดิโอสร้างคลิป Reels เอง" อยู่ใน public/index.html เรียบร้อยแล้ว');
  process.exit(0);
}

// สำรองไฟล์เดิมไว้ก่อนเสมอเพื่อความปลอดภัย 100%
fs.writeFileSync(backupPath, html, 'utf8');
console.log('🛡️ สำรองไฟล์เดิมไว้ที่ public/index.html.bak เรียบร้อย');

const menuButtonSnippet = `
<!-- Dear Life Reel Studio Floating Menu Button -->
<a href="./reel-studio.html"
   title="สตูดิโอสร้างคลิป Reels เอง (ใส่วิดีโอ เลือกโทน ใส่ข้อความ)"
   style="position:fixed;right:20px;bottom:20px;z-index:9999;display:inline-flex;align-items:center;gap:8px;padding:12px 18px;border-radius:999px;text-decoration:none;color:#ffffff;font-family:'Kanit','Prompt',sans-serif;font-size:14px;font-weight:600;background:linear-gradient(135deg,#c85a32,#a64623);box-shadow:0 10px 28px rgba(200,90,50,0.42);border:1.5px solid rgba(255,255,255,0.28);transition:transform 0.15s;"
   onmouseover="this.style.transform='translateY(-2px)'"
   onmouseout="this.style.transform='translateY(0)'">
  <span>🎬 สตูดิโอสร้างคลิป Reels เอง</span>
</a>
`;

if (html.includes('</body>')) {
  html = html.replace('</body>', `${menuButtonSnippet}\n</body>`);
} else {
  html += `\n${menuButtonSnippet}\n`;
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('🎉 เพิ่มปุ่มเมนู "🎬 สตูดิโอสร้างคลิป Reels เอง" ลงใน public/index.html เรียบร้อยแล้ว!');
