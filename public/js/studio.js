// PrimeVault v2.0 — Quote Image Studio Engine (Thai-aware Canvas Renderer + 10 Thai Fonts)

window.QuoteStudio = (() => {
  const RATIOS = {
    '4:5': { w: 1080, h: 1350 },
    '1:1': { w: 1080, h: 1080 },
    '9:16': { w: 1080, h: 1920 }
  };

  const THEMES = {
    'dark-luxury': {
      bg1: '#09090b', bg2: '#151821', glow: 'rgba(212,175,55,0.18)',
      text: '#f4f4f5', muted: '#a1a1aa', accent: '#d4af37',
      border: 'rgba(212,175,55,0.38)', card: 'rgba(18,20,26,0.68)', left: false
    },
    'moody-film': {
      bg1: '#111010', bg2: '#1c1917', glow: 'rgba(229,184,105,0.16)',
      text: '#f5f0e6', muted: '#a8a29e', accent: '#e5b869',
      border: 'rgba(245,240,230,0.18)', card: 'rgba(28,25,23,0.52)', left: false
    },
    'midnight-emerald': {
      bg1: '#041310', bg2: '#0b2620', glow: 'rgba(110,231,183,0.16)',
      text: '#ecfdf5', muted: '#94b8ad', accent: '#6ee7b7',
      border: 'rgba(110,231,183,0.28)', card: 'rgba(6,30,24,0.58)', left: false
    },
    'minimal-paper': {
      bg1: '#f8f4ec', bg2: '#ede5d5', glow: 'rgba(154,114,40,0.10)',
      text: '#1f1d1a', muted: '#6b655c', accent: '#9a7228',
      border: 'rgba(31,29,26,0.16)', card: 'rgba(255,252,246,0.78)', left: true
    },
    'editorial-card': {
      bg1: '#0b1020', bg2: '#141c33', glow: 'rgba(129,140,248,0.20)',
      text: '#f1f5f9', muted: '#94a3b8', accent: '#818cf8',
      border: 'rgba(129,140,248,0.30)', card: 'rgba(15,23,42,0.68)', left: true
    }
  };

  let customBgImage = null;

  function segmentThaiWords(text) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
      return Array.from(segmenter.segment(text), (s) => s.segment);
    }
    return Array.from(text);
  }

  function wrapLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split('\n');
    const lines = [];

    for (const para of paragraphs) {
      if (!para.trim()) {
        lines.push('');
        continue;
      }
      const tokens = segmentThaiWords(para);
      let current = '';

      for (const token of tokens) {
        const testLine = current + token;
        if (ctx.measureText(testLine).width > maxWidth && current.length > 0) {
          lines.push(current.trimEnd());
          current = token.trimStart();
        } else {
          current = testLine;
        }
      }
      if (current) lines.push(current.trimEnd());
    }
    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawCoverImage(ctx, img, w, h) {
    const imgRatio = img.width / img.height;
    const canvasRatio = w / h;
    let drawW, drawH, offsetX, offsetY;

    if (imgRatio > canvasRatio) {
      drawH = h;
      drawW = h * imgRatio;
      offsetX = (w - drawW) / 2;
      offsetY = 0;
    } else {
      drawW = w;
      drawH = w / imgRatio;
      offsetX = 0;
      offsetY = (h - drawH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  }

  function readStateFromDOM() {
    return {
      style: document.getElementById('studioStyle')?.value || 'dark-luxury',
      ratio: document.getElementById('studioRatio')?.value || '4:5',
      font: document.getElementById('studioFont')?.value || 'Noto Serif Thai',
      badge: document.getElementById('studioBadge')?.value?.trim() || 'ข้อคิดเตือนใจ',
      title: document.getElementById('studioTitle')?.value?.trim() || '',
      body: document.getElementById('studioBody')?.value?.trim() || 'พิมพ์ข้อความที่ต้องการสร้างเป็นภาพตรงนี้...',
      credit: document.getElementById('studioCredit')?.value?.trim() || '',
      brand: document.getElementById('studioBrand')?.value?.trim() || 'PrimeVault',
      overlayOpacity: parseInt(document.getElementById('studioOverlay')?.value || '55', 10) / 100,
      showDate: document.getElementById('studioShowDate')?.checked ?? true
    };
  }

  async function render() {
    const canvas = document.getElementById('studioCanvas');
    if (!canvas) return;

    const s = readStateFromDOM();

    // โหลดฟอนต์ที่เลือกให้พร้อมก่อนวาดลง Canvas ทันทีตั้งแต่คลิกแรก
    if (document.fonts) {
      try { await document.fonts.load(`400 44px "${s.font}"`); } catch {}
      try { await document.fonts.load(`700 44px "${s.font}"`); } catch {}
      try { await document.fonts.ready; } catch {}
    }

    const dim = RATIOS[s.ratio] || RATIOS['4:5'];
    const t = THEMES[s.style] || THEMES['dark-luxury'];

    canvas.width = dim.w;
    canvas.height = dim.h;
    const ctx = canvas.getContext('2d');

    // 1. พื้นหลัง
    if (customBgImage) {
      drawCoverImage(ctx, customBgImage, dim.w, dim.h);
      ctx.fillStyle = `rgba(8, 8, 10, ${s.overlayOpacity})`;
      ctx.fillRect(0, 0, dim.w, dim.h);
    } else {
      const grad = ctx.createLinearGradient(0, 0, dim.w, dim.h);
      grad.addColorStop(0, t.bg1);
      grad.addColorStop(1, t.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, dim.w, dim.h);

      const radial = ctx.createRadialGradient(
        dim.w * 0.25, dim.h * 0.2, 40,
        dim.w * 0.25, dim.h * 0.2, dim.w * 0.65
      );
      radial.addColorStop(0, t.glow);
      radial.addColorStop(1, 'transparent');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, dim.w, dim.h);
    }

    // 2. กรอบการ์ดด้านใน
    const pad = 74;
    const fx = pad;
    const fy = pad;
    const fw = dim.w - pad * 2;
    const fh = dim.h - pad * 2;

    drawRoundedRect(ctx, fx, fy, fw, fh, 36);
    ctx.fillStyle = customBgImage ? 'rgba(10, 12, 16, 0.42)' : t.card;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = customBgImage ? 'rgba(255,255,255,0.22)' : t.border;
    ctx.stroke();

    const textColor = customBgImage ? '#ffffff' : t.text;
    const mutedColor = customBgImage ? 'rgba(255,255,255,0.75)' : t.muted;
    const accentColor = customBgImage ? '#f5d061' : t.accent;

    const innerX = fx + 72;
    const innerW = fw - 144;

    // 3. แถบบน (Badge + วันที่)
    ctx.font = '500 22px "Prompt", sans-serif';
    const badgeText = `✦ ${s.badge}`;
    const badgeW = ctx.measureText(badgeText).width + 44;
    drawRoundedRect(ctx, innerX, fy + 64, badgeW, 50, 25);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, innerX + 22, fy + 89);

    if (s.showDate) {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
      ctx.fillStyle = mutedColor;
      ctx.font = '400 21px "Prompt", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(today, fx + fw - 72, fy + 89);
    }

    // 4. เนื้อหาหลักตรงกลาง (ปรับขนาดให้เหมาะกับฟอนต์ลายมือและจำนวนอักษร)
    const len = s.body.length;
    const isScriptFont = s.font === 'Charmonman' || s.font === 'Sriracha';
    const bodySize =
      len < 65 ? (isScriptFont ? 60 : 54)
      : len < 130 ? (isScriptFont ? 50 : 44)
      : len < 220 ? (isScriptFont ? 42 : 37)
      : 31;
    const bodyLineHeight = Math.round(bodySize * 1.72);
    const titleSize = 42;
    const titleLineHeight = 60;

    ctx.font = `700 ${titleSize}px "${s.font}", "Prompt", sans-serif`;
    const titleLines = s.title ? wrapLines(ctx, s.title, innerW) : [];

    ctx.font = `400 ${bodySize}px "${s.font}", "Prompt", sans-serif`;
    const bodyLines = wrapLines(ctx, s.body, innerW);

    const totalTextH =
      (titleLines.length ? titleLines.length * titleLineHeight + 28 : 0) +
      bodyLines.length * bodyLineHeight +
      48;

    const contentTop = fy + 160;
    const contentBottom = fy + fh - 140;
    let curY = contentTop + Math.max(20, (contentBottom - contentTop - totalTextH) / 2);

    const alignX = t.left ? innerX : dim.w / 2;
    ctx.textAlign = t.left ? 'left' : 'center';
    ctx.textBaseline = 'top';

    if (!t.left) {
      ctx.font = '700 84px Georgia, serif';
      ctx.fillStyle = accentColor;
      ctx.globalAlpha = 0.45;
      ctx.fillText('“', alignX, curY - 56);
      ctx.globalAlpha = 1;
    }

    if (titleLines.length) {
      ctx.font = `700 ${titleSize}px "${s.font}", "Prompt", sans-serif`;
      ctx.fillStyle = accentColor;
      for (const line of titleLines) {
        ctx.fillText(line, alignX, curY);
        curY += titleLineHeight;
      }
      curY += 24;
    }

    ctx.font = `400 ${bodySize}px "${s.font}", "Prompt", sans-serif`;
    ctx.fillStyle = textColor;
    for (const line of bodyLines) {
      ctx.fillText(line, alignX, curY);
      curY += bodyLineHeight;
    }

    // เส้นคั่นตกแต่ง
    curY += 20;
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.75;
    const divX = t.left ? innerX : (dim.w - 86) / 2;
    drawRoundedRect(ctx, divX, curY, 86, 4, 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 5. แถบล่าง (Brand + Credit)
    const footY = fy + fh - 102;
    ctx.strokeStyle = customBgImage ? 'rgba(255,255,255,0.22)' : t.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(innerX, footY);
    ctx.lineTo(fx + fw - 72, footY);
    ctx.stroke();

    ctx.font = '400 22px "Prompt", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = mutedColor;
    ctx.fillText(s.brand, innerX, footY + 38);

    ctx.textAlign = 'right';
    ctx.fillStyle = accentColor;
    ctx.font = '500 22px "Prompt", sans-serif';
    ctx.fillText(s.credit, fx + fw - 72, footY + 38);
  }

  function handleBgUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        customBgImage = img;
        document.getElementById('studioClearBgBtn')?.classList.remove('hidden');
        render();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function clearBg() {
    customBgImage = null;
    const input = document.getElementById('studioBgFile');
    if (input) input.value = '';
    document.getElementById('studioClearBgBtn')?.classList.add('hidden');
    render();
  }

  function downloadPng() {
    const canvas = document.getElementById('studioCanvas');
    if (!canvas) return;
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.download = `primevault-quote-${stamp}-${Date.now().toString().slice(-4)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  function loadContent({ badge, title, body, credit, brand, style }) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.value = val;
    };
    setVal('studioBadge', badge || 'ข้อคิดเตือนใจ');
    setVal('studioTitle', title || '');
    setVal('studioBody', body || '');
    setVal('studioCredit', credit || '');
    setVal('studioBrand', brand || 'PrimeVault');

    // รองรับทั้งชื่อธีมเดิม และรูปแบบใหม่ "bgKey|layout|fontName" จาก Daily Drops
    if (style) {
      const parts = String(style).split('|');
      const rawTheme = parts[0].replace(/^theme:/, '');
      const mappedTheme = rawTheme === 'editorial-indigo' ? 'editorial-card' : rawTheme;
      if (THEMES[mappedTheme]) setVal('studioStyle', mappedTheme);

      const fontName = parts[2];
      const fontSelect = document.getElementById('studioFont');
      if (fontName && fontSelect && Array.from(fontSelect.options).some((o) => o.value === fontName)) {
        fontSelect.value = fontName;
      }
    }

    render();
  }

  return { render, handleBgUpload, clearBg, downloadPng, loadContent };
})();
