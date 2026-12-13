import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../public');
const indexPath = path.join(publicDir, 'index.html');
const backupPath = path.join(publicDir, 'index.html.menu-backup.bak');
const configOutPath = path.join(publicDir, 'supabase-config.js');

if (!fs.existsSync(indexPath)) {
  console.error('❌ ไม่พบไฟล์ public/index.html');
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf8');

// 1) สำรองไฟล์เดิมก่อนแก้ไขเสมอ
fs.writeFileSync(backupPath, html, 'utf8');
console.log('🛡️ สำรองไฟล์เดิมไว้ที่ public/index.html.menu-backup.bak เรียบร้อย');

// 2) ลบปุ่มลอยเดิมที่ทับแถบเมนูด้านล่าง + ลบแพตช์เก่า (กันซ้ำ)
html = html
  .replace(/<!--\s*Dear Life Reel Studio Floating Menu Button\s*-->[\s\S]*?<\/a>\s*/gi, '')
  .replace(/<a[^>]*href=["']\.\/reel-studio\.html["'][^>]*>[\s\S]*?<\/a>\s*/gi, '')
  .replace(/<!--\s*Dear Life Native Reel Menu Patch\s*-->[\s\S]*?<!--\s*\/Dear Life Native Reel Menu Patch\s*-->\s*/gi, '');

// 3) แทรกแพตช์จัดโครงสร้างเมนู 5 ช่อง (วาง "สร้างคลิป" ข้าง "แต่งรูป" ทั้งมือถือและคอม)
const nativeMenuPatch = `
<!-- Dear Life Native Reel Menu Patch -->
<style id="dl-native-reel-nav-style">
  .dl-bottom-nav-5 {
    display: grid !important;
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
    align-items: center !important;
    gap: 2px !important;
    padding-left: 6px !important;
    padding-right: 6px !important;
  }
  .dl-bottom-nav-5 > button,
  .dl-bottom-nav-5 > a {
    min-width: 0 !important;
    width: 100% !important;
    padding-left: 2px !important;
    padding-right: 2px !important;
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    justify-content: center !important;
    gap: 3px !important;
    font-size: 11px !important;
    line-height: 1.2 !important;
    white-space: nowrap !important;
    overflow: hidden !important;
  }
  .dl-bottom-nav-5 > button svg,
  .dl-bottom-nav-5 > a svg {
    width: 20px !important;
    height: 20px !important;
    flex-shrink: 0 !important;
  }
</style>
<script id="dl-native-reel-nav-script">
(function () {
  const REEL_URL = './reel-studio.html';
  const FILM_SVG_INNER =
    '<rect x="2" y="4" width="20" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"></rect>' +
    '<polygon points="10,8.5 16,12 10,15.5" fill="currentColor" stroke="none"></polygon>';

  function replaceButtonLabel(el, newLabel) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let targetNode = null;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeValue && node.nodeValue.trim().length > 0) {
        targetNode = node;
        if (node.nodeValue.includes('แต่งรูป')) break;
      }
    }
    if (targetNode) {
      targetNode.nodeValue = newLabel;
    } else {
      const span = document.createElement('span');
      span.textContent = newLabel;
      el.appendChild(span);
    }
  }

  function replaceButtonIcon(el) {
    const svg = el.querySelector('svg');
    if (svg) {
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.innerHTML = FILM_SVG_INNER;
      return;
    }
    const iconEl = el.querySelector('i, .icon');
    if (iconEl) {
      const newSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      newSvg.setAttribute('viewBox', '0 0 24 24');
      newSvg.setAttribute('width', '20');
      newSvg.setAttribute('height', '20');
      newSvg.setAttribute('fill', 'none');
      newSvg.innerHTML = FILM_SVG_INNER;
      iconEl.replaceWith(newSvg);
    }
  }

  function buildClonedReelButton(sourceBtn, newId, newLabel) {
    const clone = sourceBtn.cloneNode(true);
    clone.id = newId;
    clone.removeAttribute('onclick');
    clone.removeAttribute('data-tab');
    clone.removeAttribute('data-view');
    clone.removeAttribute('data-page');
    clone.removeAttribute('data-section');
    clone.removeAttribute('aria-current');
    clone.classList.remove('active', 'is-active', 'selected');

    // ลบ badge ตัวเลขถ้าติดมาจากการโคลน
    clone.querySelectorAll('.badge, [class*="badge"], [class*="count"]').forEach((b) => b.remove());

    replaceButtonIcon(clone);
    replaceButtonLabel(clone, newLabel);

    clone.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.location.href = REEL_URL;
    }, true);

    return clone;
  }

  function mountNativeReelMenus() {
    const candidates = Array.from(document.querySelectorAll('button, a'));

    // 1) แถบด้านล่างมือถือ: หาปุ่ม "แต่งรูป" ที่อยู่ในแถบที่มีเมนูอย่างน้อย 3 ปุ่ม
    if (!document.getElementById('dl-nav-reel-mobile')) {
      const mobilePhotoBtn = candidates.find((el) => {
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt !== 'แต่งรูป' && !(txt.includes('แต่งรูป') && !txt.includes('สตูดิโอ') && txt.length <= 12)) {
          return false;
        }
        const parent = el.parentElement;
        return parent && parent.querySelectorAll(':scope > button, :scope > a').length >= 3;
      });

      if (mobilePhotoBtn && mobilePhotoBtn.parentElement) {
        const reelMobileBtn = buildClonedReelButton(mobilePhotoBtn, 'dl-nav-reel-mobile', 'สร้างคลิป');
        mobilePhotoBtn.insertAdjacentElement('afterend', reelMobileBtn);
        mobilePhotoBtn.parentElement.classList.add('dl-bottom-nav-5');
      }
    }

    // 2) แถบเมนูซ้ายคอมพิวเตอร์: หาปุ่ม "สตูดิโอแต่งรูป"
    if (!document.getElementById('dl-nav-reel-desktop')) {
      const desktopPhotoBtn = candidates.find((el) => {
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        return txt.includes('สตูดิโอแต่งรูป');
      });

      if (desktopPhotoBtn && desktopPhotoBtn.parentElement) {
        const reelDesktopBtn = buildClonedReelButton(desktopPhotoBtn, 'dl-nav-reel-desktop', 'สตูดิโอสร้างคลิป');
        desktopPhotoBtn.insertAdjacentElement('afterend', reelDesktopBtn);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountNativeReelMenus);
  } else {
    mountNativeReelMenus();
  }

  // รองรับกรณีหน้าแดชบอร์ดถูกเรนเดอร์หลังล็อกอิน
  const observer = new MutationObserver(() => {
    mountNativeReelMenus();
    if (document.getElementById('dl-nav-reel-mobile') && document.getElementById('dl-nav-reel-desktop')) {
      observer.disconnect();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(mountNativeReelMenus, 800);
})();
</script>
<!-- /Dear Life Native Reel Menu Patch -->
`;

if (html.includes('</body>')) {
  html = html.replace('</body>', `${nativeMenuPatch}\n</body>`);
} else {
  html += `\n${nativeMenuPatch}\n`;
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('✅ ลบปุ่มลอยเดิม และฝังเมนู "สร้างคลิป" ข้าง "แต่งรูป" ลงใน public/index.html เรียบร้อยแล้ว!');

// 4) สแกนหาค่า Supabase URL และ Anon Key อัตโนมัติเพื่อคงการเชื่อมต่อหน้าคลังวิดีโอ
function collectTextFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'supabase-config.js' || entry.name === 'reel-studio.html') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectTextFiles(full, out);
    else if (/\.(html|js|mjs)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

let detectedUrl = '';
let detectedKey = '';
for (const file of collectTextFiles(publicDir)) {
  const content = fs.readFileSync(file, 'utf8');
  if (!detectedUrl) {
    const mUrl = content.match(/https:\/\/[a-z0-9-]+\.supabase\.co/i);
    if (mUrl) detectedUrl = mUrl[0];
  }
  if (!detectedKey) {
    const mPub = content.match(/sb_publishable_[A-Za-z0-9_-]{20,}/);
    const mJwt = content.match(/eyJhbGciOi[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    if (mPub) detectedKey = mPub[0];
    else if (mJwt) detectedKey = mJwt[0];
  }
  if (detectedUrl && detectedKey) break;
}

if (detectedUrl && detectedKey) {
  const configJs = `// Auto-generated by automation/add-reel-menu.mjs\nwindow.DEARLIFE_SUPABASE_CONFIG = {\n  url: ${JSON.stringify(detectedUrl)},\n  anonKey: ${JSON.stringify(detectedKey)}\n};\n`;
  fs.writeFileSync(configOutPath, configJs, 'utf8');
  console.log(`✅ อัปเดต public/supabase-config.js เรียบร้อย (${detectedUrl})`);
}