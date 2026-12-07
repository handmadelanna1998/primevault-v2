// PrimeVault v3.0 — Quote Studio Pro (Logo Top-Left, Brand Top-Right, No Date/Category, Bilingual Fonts)

window.QuoteStudio = (() => {
  const RATIOS = {
    '4:5':  { w: 1080, h: 1350 },
    '1:1':  { w: 1080, h: 1080 },
    '9:16': { w: 1080, h: 1920 }
  };

  const FONT_LATIN_MAP = {
    'Noto Serif Thai': 'Playfair Display',
    'Prompt': 'Plus Jakarta Sans',
    'Sarabun': 'Lora',
    'Kanit': 'Montserrat',
    'Mitr': 'Quicksand',
    'Sriracha': 'Caveat',
    'Charmonman': 'Cormorant Garamond',
    'IBM Plex Sans Thai': 'IBM Plex Sans',
    'Chakra Petch': 'Space Grotesk',
    'Anuphan': 'DM Sans'
  };

  const THEMES = {
    'dark-luxury': {
      name: 'Obsidian Gold', swatch: 'linear-gradient(135deg,#0b0d12,#292214)',
      bg1: '#0b0d12', bg2: '#151922', glow: 'rgba(229,193,88,0.20)',
      text: '#f4f4f5', muted: '#a1a1aa', accent: '#e5c158',
      border: 'rgba(229,193,88,0.34)', card: 'rgba(18,22,30,0.68)'
    },
    'moody-film': {
      name: 'Moody Film', swatch: 'linear-gradient(135deg,#141210,#382b20)',
      bg1: '#141210', bg2: '#221d19', glow: 'rgba(229,184,105,0.18)',
      text: '#f5f0e6', muted: '#b0a89f', accent: '#e5b869',
      border: 'rgba(245,240,230,0.18)', card: 'rgba(30,26,23,0.52)'
    },
    'midnight-emerald': {
      name: 'Emerald', swatch: 'linear-gradient(135deg,#061714,#103d33)',
      bg1: '#061714', bg2: '#0d2b24', glow: 'rgba(110,231,183,0.18)',
      text: '#ecfdf5', muted: '#98bdb2', accent: '#6ee7b7',
      border: 'rgba(110,231,183,0.28)', card: 'rgba(7,32,26,0.58)'
    },
    'minimal-paper': {
      name: 'Warm Paper', swatch: 'linear-gradient(135deg,#f8f5ef,#dfd5c4)',
      bg1: '#f8f5ef', bg2: '#eee7da', glow: 'rgba(154,114,40,0.12)',
      text: '#1f1d1a', muted: '#6b655c', accent: '#9a7228',
      border: 'rgba(31,29,26,0.16)', card: 'rgba(255,253,248,0.82)'
    },
    'editorial-indigo': {
      name: 'Midnight Blue', swatch: 'linear-gradient(135deg,#0d1224,#222e57)',
      bg1: '#0d1224', bg2: '#17203a', glow: 'rgba(129,140,248,0.22)',
      text: '#f1f5f9', muted: '#94a3b8', accent: '#a5b4fc',
      border: 'rgba(165,180,252,0.30)', card: 'rgba(17,24,45,0.68)'
    },
    'rose-dusk': {
      name: 'Rose Dusk', swatch: 'linear-gradient(135deg,#190f16,#421f36)',
      bg1: '#190f16', bg2: '#2a1724', glow: 'rgba(244,114,182,0.20)',
      text: '#fdf2f8', muted: '#c8a8b9', accent: '#f472b6',
      border: 'rgba(244,114,182,0.30)', card: 'rgba(32,18,27,0.60)'
    },
    'ocean-abyss': {
      name: 'Ocean Abyss', swatch: 'linear-gradient(135deg,#071624,#133b5c)',
      bg1: '#071624', bg2: '#0f283e', glow: 'rgba(56,189,248,0.20)',
      text: '#f0f9ff', muted: '#98b9cc', accent: '#38bdf8',
      border: 'rgba(56,189,248,0.30)', card: 'rgba(9,28,45,0.62)'
    },
    'sunset-terracotta': {
      name: 'Terracotta', swatch: 'linear-gradient(135deg,#1f120d,#4a2617)',
      bg1: '#1f120d', bg2: '#331c13', glow: 'rgba(251,146,60,0.22)',
      text: '#fff7ed', muted: '#cfaea0', accent: '#fb923c',
      border: 'rgba(251,146,60,0.30)', card: 'rgba(38,22,15,0.60)'
    },
    'warm-linen': {
      name: 'Warm Linen', swatch: 'linear-gradient(135deg,#f4eee4,#dacab3)',
      bg1: '#f4eee4', bg2: '#e7ddd0', glow: 'rgba(140,90,43,0.14)',
      text: '#29221b', muted: '#75685a', accent: '#8c5a2b',
      border: 'rgba(41,34,27,0.16)', card: 'rgba(253,249,244,0.80)'
    },
    'sage-mist': {
      name: 'Sage Mist', swatch: 'linear-gradient(135deg,#eef4f0,#c8ded0)',
      bg1: '#eef4f0', bg2: '#dee9e2', glow: 'rgba(47,111,78,0.14)',
      text: '#1b2821', muted: '#5a7064', accent: '#2f6f4e',
      border: 'rgba(27,40,33,0.16)', card: 'rgba(249,253,250,0.82)'
    }
  };

  let state = {
    theme: 'dark-luxury',
    layout: 'classic-frame',
    ratio: '4:5',
    customBgImage: null,
    logoImage: null,
    logoLoaded: false
  };

  function preloadBrandLogo() {
    if (state.logoLoaded) return;
    state.logoLoaded = true;
    // บน http/https โหลด ./icon-512.png ตรง ๆ ได้โดยไม่ติดข้อจำกัด Canvas taint
    if (window.location.protocol !== 'file:') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { state.logoImage = img; render(); };
      img.src = './icon-512.png';
    }
  }

  function handleLogoUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => { state.logoImage = img; render(); };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function initSwatches() {
    preloadBrandLogo();
    const grid = document.getElementById('studioThemeGrid');
    if (!grid) return;
    grid.innerHTML = Object.entries(THEMES).map(([key, t]) => `
      <button type="button" data-studio-theme="${key}" onclick="window.QuoteStudio.selectTheme('${key}')"
        class="group flex flex-col items-center gap-1.5 p-1.5 rounded-xl border border-subtle hover:border-amber-400/60 transition surface-soft">
        <span class="w-full h-7 rounded-lg block border border-white/10" style="background: ${t.swatch};"></span>
        <span class="text-[10px] text-muted group-hover:text-main truncate w-full text-center">${t.name}</span>
      </button>
    `).join('');
    syncControlButtons();
  }

  function syncControlButtons() {
    document.querySelectorAll('[data-studio-theme]').forEach((el) => {
      const active = el.dataset.studioTheme === state.theme;
      el.classList.toggle('ring-2', active);
      el.classList.toggle('ring-amber-400', active);
    });
    document.querySelectorAll('[data-studio-layout]').forEach((el) => {
      const active = el.dataset.studioLayout === state.layout;
      el.classList.toggle('pill-active', active);
    });
    document.querySelectorAll('[data-studio-ratio]').forEach((el) => {
      const active = el.dataset.studioRatio === state.ratio;
      el.classList.toggle('pill-active', active);
    });
  }

  function selectTheme(key) { if (THEMES[key]) { state.theme = key; syncControlButtons(); render(); } }
  function selectLayout(key) { state.layout = key; syncControlButtons(); render(); }
  function selectRatio(key) { if (RATIOS[key]) { state.ratio = key; syncControlButtons(); render(); } }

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
      if (!para.trim()) { lines.push(''); continue; }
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

  function drawCoverImage(ctx, img, w, h, blurPx) {
    ctx.save();
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
    const imgRatio = img.width / img.height;
    const canvasRatio = w / h;
    let drawW, drawH, offsetX, offsetY;
    const bleed = blurPx * 2;
    if (imgRatio > canvasRatio) {
      drawH = h + bleed * 2;
      drawW = drawH * imgRatio;
      offsetX = (w - drawW) / 2;
      offsetY = -bleed;
    } else {
      drawW = w + bleed * 2;
      drawH = drawW / imgRatio;
      offsetX = -bleed;
      offsetY = (h - drawH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  function drawBrandLogo(ctx, x, y, size, accentColor, borderColor) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, 18);
    ctx.fillStyle = '#0f1117';
    ctx.fill();
    ctx.clip();

    if (state.logoImage) {
      drawCoverImage(ctx, state.logoImage, size, size, 0);
      // วาดใหม่ตรงตำแหน่ง x,y
      ctx.drawImage(state.logoImage, x, y, size, size);
    } else {
      // โลโก้เวกเตอร์สำรอง (กรณีเปิดแบบ file:// หรือยังไม่ได้เซฟ icon-512.png)
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, x + size * 0.34, y + size * 0.25, size * 0.32, size * 0.52, 6);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      drawRoundedRect(ctx, x + size * 0.43, y + size * 0.17, size * 0.14, size * 0.08, 2);
      ctx.fill();
      ctx.fillStyle = '#FF3B30';
      drawRoundedRect(ctx, x + size * 0.39, y + size * 0.61, size * 0.22, size * 0.10, 3);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, 18);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function readStateFromDOM() {
    return {
      style: state.theme,
      layout: state.layout,
      ratio: state.ratio,
      font: document.getElementById('studioFont')?.value || 'Noto Serif Thai',
      fontScale: parseInt(document.getElementById('studioFontScale')?.value || '100', 10) / 100,
      title: document.getElementById('studioTitle')?.value?.trim() || '',
      body: document.getElementById('studioBody')?.value?.trim() || 'พิมพ์ข้อความที่ต้องการสร้างเป็นภาพตรงนี้...',
      credit: document.getElementById('studioCredit')?.value?.trim() || '',
      brand: document.getElementById('studioBrand')?.value?.trim() || 'มนุษย์แบตเสื่อม',
      overlayOpacity: parseInt(document.getElementById('studioOverlay')?.value || '58', 10) / 100,
      bgBlur: parseInt(document.getElementById('studioBlur')?.value || '0', 10),
      showLogo: document.getElementById('studioShowLogo')?.checked ?? true
    };
  }

  async function render() {
    const canvas = document.getElementById('studioCanvas');
    if (!canvas) return;

    const s = readStateFromDOM();
    const latinFont = FONT_LATIN_MAP[s.font] || 'Plus Jakarta Sans';
    const fontStack = `"${latinFont}", "${s.font}", "Prompt", sans-serif`;

    const scaleLabel = document.getElementById('studioFontScaleVal');
    if (scaleLabel) scaleLabel.textContent = `${Math.round(s.fontScale * 100)}%`;

    if (document.fonts) {
      for (const f of [s.font, latinFont]) {
        try { await document.fonts.load(`400 44px "${f}"`); } catch {}
        try { await document.fonts.load(`700 44px "${f}"`); } catch {}
      }
      try { await document.fonts.ready; } catch {}
    }

    const dim = RATIOS[s.ratio] || RATIOS['4:5'];
    const t = THEMES[s.style] || THEMES['dark-luxury'];
    const hasPhoto = Boolean(state.customBgImage);
    const isMinimal = s.layout === 'minimal-film';
    const isLeft = s.layout === 'editorial-left';

    canvas.width = dim.w;
    canvas.height = dim.h;
    const ctx = canvas.getContext('2d');

    // 1. พื้นหลัง
    if (hasPhoto) {
      drawCoverImage(ctx, state.customBgImage, dim.w, dim.h, s.bgBlur);
      const ov = ctx.createLinearGradient(0, 0, 0, dim.h);
      ov.addColorStop(0, `rgba(7,8,11,${Math.max(0.25, s.overlayOpacity - 0.14)})`);
      ov.addColorStop(0.55, `rgba(7,8,11,${s.overlayOpacity})`);
      ov.addColorStop(1, `rgba(7,8,11,${Math.min(0.92, s.overlayOpacity + 0.14)})`);
      ctx.fillStyle = ov;
      ctx.fillRect(0, 0, dim.w, dim.h);
    } else {
      const grad = ctx.createLinearGradient(0, 0, dim.w, dim.h);
      grad.addColorStop(0, t.bg1);
      grad.addColorStop(1, t.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, dim.w, dim.h);

      const radial = ctx.createRadialGradient(dim.w * 0.25, dim.h * 0.2, 40, dim.w * 0.25, dim.h * 0.2, dim.w * 0.68);
      radial.addColorStop(0, t.glow);
      radial.addColorStop(1, 'transparent');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, dim.w, dim.h);
    }

    // 2. กรอบ
    const pad = isMinimal ? 88 : 74;
    const fx = pad, fy = pad, fw = dim.w - pad * 2, fh = dim.h - pad * 2;
    if (!isMinimal) {
      drawRoundedRect(ctx, fx, fy, fw, fh, 38);
      ctx.fillStyle = hasPhoto ? 'rgba(10, 12, 16, 0.44)' : t.card;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = hasPhoto ? 'rgba(255,255,255,0.22)' : t.border;
      ctx.stroke();
    }

    const textColor = hasPhoto ? '#ffffff' : t.text;
    const accentColor = hasPhoto ? '#f3d98b' : t.accent;
    const borderColor = hasPhoto ? 'rgba(255,255,255,0.24)' : t.border;

    const innerPadX = isMinimal ? 12 : 72;
    const innerX = fx + innerPadX;
    const innerW = fw - innerPadX * 2;
    const topY = fy + (isMinimal ? 16 : 62);

    // 3. แถบบน: โลโก้ซ้ายบน + ชื่อแบรนด์ขวาบน (ไม่มีป้ายประเภทและไม่มีวันที่)
    if (s.showLogo) {
      drawBrandLogo(ctx, innerX, topY, 64, accentColor, borderColor);
    }
    if (s.brand) {
      ctx.fillStyle = accentColor;
      ctx.font = '500 24px "Prompt", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.brand, fx + fw - innerPadX, topY + 32);
    }

    // 4. เนื้อหาตรงกลาง
    const len = s.body.length;
    const isScriptFont = s.font === 'Charmonman' || s.font === 'Sriracha';
    const baseSize =
      len < 65 ? (isScriptFont ? 58 : 52)
      : len < 130 ? (isScriptFont ? 48 : 43)
      : len < 220 ? (isScriptFont ? 40 : 36)
      : 31;

    const bodySize = Math.round(baseSize * s.fontScale);
    const bodyLineHeight = Math.round(bodySize * 1.74);
    const titleSize = Math.round(42 * s.fontScale);
    const titleLineHeight = Math.round(titleSize * 1.45);

    const textMaxW = isLeft ? innerW - 40 : innerW;
    ctx.font = `700 ${titleSize}px ${fontStack}`;
    const titleLines = s.title ? wrapLines(ctx, s.title, textMaxW) : [];

    ctx.font = `400 ${bodySize}px ${fontStack}`;
    const bodyLines = wrapLines(ctx, s.body, textMaxW);

    const totalTextH =
      (titleLines.length ? titleLines.length * titleLineHeight + 28 : 0) +
      bodyLines.length * bodyLineHeight + 48;

    const contentTop = fy + 165;
    const contentBottom = fy + fh - 135;
    const startY = contentTop + Math.max(20, (contentBottom - contentTop - totalTextH) / 2);
    let curY = startY;

    const alignX = isLeft ? innerX + 36 : dim.w / 2;
    ctx.textAlign = isLeft ? 'left' : 'center';
    ctx.textBaseline = 'top';

    if (isLeft) {
      ctx.fillStyle = accentColor;
      drawRoundedRect(ctx, innerX, startY - 6, 5, totalTextH - 12, 3);
      ctx.fill();
    } else {
      ctx.font = '700 90px "Playfair Display", Georgia, serif';
      ctx.fillStyle = accentColor;
      ctx.globalAlpha = 0.45;
      ctx.fillText('“', alignX, curY - 60);
      ctx.globalAlpha = 1;
    }

    if (hasPhoto) {
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 4;
    }

    if (titleLines.length) {
      ctx.font = `700 ${titleSize}px ${fontStack}`;
      ctx.fillStyle = accentColor;
      for (const line of titleLines) {
        ctx.fillText(line, alignX, curY);
        curY += titleLineHeight;
      }
      curY += 24;
    }

    ctx.font = `400 ${bodySize}px ${fontStack}`;
    ctx.fillStyle = textColor;
    for (const line of bodyLines) {
      ctx.fillText(line, alignX, curY);
      curY += bodyLineHeight;
    }

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    curY += 22;
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.8;
    const divX = isLeft ? alignX : (dim.w - 86) / 2;
    drawRoundedRect(ctx, divX, curY, 86, 4, 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 5. แถบล่าง: เหลือเฉพาะเครดิตมุมล่างขวา
    const footY = fy + fh - (isMinimal ? 62 : 100);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(innerX, footY);
    ctx.lineTo(fx + fw - innerPadX, footY);
    ctx.stroke();

    if (s.credit) {
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.fillStyle = accentColor;
      ctx.font = '500 22px "Prompt", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(s.credit, fx + fw - innerPadX, footY + 38);
    }

    const meta = document.getElementById('studioCanvasMeta');
    if (meta) meta.textContent = `${dim.w} × ${dim.h} px • ${s.font} + ${latinFont}`;
  }

  function handleBgUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        state.customBgImage = img;
        document.getElementById('studioClearBgBtn')?.classList.remove('hidden');
        document.getElementById('studioPhotoControls')?.classList.remove('hidden');
        render();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function clearBg() {
    state.customBgImage = null;
    const input = document.getElementById('studioBgFile');
    if (input) input.value = '';
    document.getElementById('studioClearBgBtn')?.classList.add('hidden');
    document.getElementById('studioPhotoControls')?.classList.add('hidden');
    render();
  }

  function downloadPng() {
    const canvas = document.getElementById('studioCanvas');
    if (!canvas) return;
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.download = `quote-${stamp}-${Date.now().toString().slice(-4)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    window.PrimeApp?.toast?.('ดาวน์โหลดภาพความละเอียดสูงแล้ว');
  }

  async function sharePng() {
    const canvas = document.getElementById('studioCanvas');
    if (!canvas) return;
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const file = new File([blob], `quote-${Date.now()}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'มนุษย์แบตเสื่อม', text: document.getElementById('studioBody')?.value || '' });
        return;
      }
      downloadPng();
    } catch (err) {
      if (err?.name !== 'AbortError') downloadPng();
    }
  }

  function loadContent({ title, body, credit, brand, style }) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.value = val;
    };
    setVal('studioTitle', title || '');
    setVal('studioBody', body || '');
    setVal('studioCredit', credit || '');
    setVal('studioBrand', brand || 'มนุษย์แบตเสื่อม');

    if (style) {
      const parts = String(style).split('|');
      const rawTheme = parts[0].replace(/^theme:/, '');
      const mappedTheme = rawTheme === 'editorial-card' ? 'editorial-indigo' : rawTheme;
      if (THEMES[mappedTheme]) state.theme = mappedTheme;
      if (parts[1] && ['classic-frame', 'editorial-left', 'minimal-film'].includes(parts[1])) {
        state.layout = parts[1];
      }
      const fontName = parts[2];
      const fontSelect = document.getElementById('studioFont');
      if (fontName && fontSelect && Array.from(fontSelect.options).some((o) => o.value === fontName)) {
        fontSelect.value = fontName;
      }
      syncControlButtons();
    }
    render();
  }

  return {
    initSwatches, selectTheme, selectLayout, selectRatio,
    render, handleBgUpload, handleLogoUpload, clearBg, downloadPng, sharePng, loadContent
  };
})();
