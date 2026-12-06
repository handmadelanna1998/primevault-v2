// PrimeVault v2.5 Flagship — Quote Studio Pro (10 Themes, 10 Thai Fonts, 3 Layouts, Native Share)

window.QuoteStudio = (() => {
  const RATIOS = {
    '4:5':  { w: 1080, h: 1350, label: '4:5 Feed' },
    '1:1':  { w: 1080, h: 1080, label: '1:1 Square' },
    '9:16': { w: 1080, h: 1920, label: '9:16 Story' }
  };

  const THEMES = {
    'dark-luxury': {
      name: 'Dark Luxury', swatch: 'linear-gradient(135deg,#09090b,#262013)',
      bg1: '#09090b', bg2: '#151821', glow: 'rgba(229,193,88,0.20)',
      text: '#f4f4f5', muted: '#a1a1aa', accent: '#e5c158',
      border: 'rgba(229,193,88,0.38)', card: 'rgba(16,18,24,0.68)'
    },
    'moody-film': {
      name: 'Moody Film', swatch: 'linear-gradient(135deg,#12100f,#35281e)',
      bg1: '#12100f', bg2: '#1f1b18', glow: 'rgba(229,184,105,0.18)',
      text: '#f5f0e6', muted: '#a8a29e', accent: '#e5b869',
      border: 'rgba(245,240,230,0.18)', card: 'rgba(28,25,23,0.52)'
    },
    'midnight-emerald': {
      name: 'Emerald', swatch: 'linear-gradient(135deg,#041310,#0f3b31)',
      bg1: '#041310', bg2: '#0b2620', glow: 'rgba(110,231,183,0.18)',
      text: '#ecfdf5', muted: '#94b8ad', accent: '#6ee7b7',
      border: 'rgba(110,231,183,0.28)', card: 'rgba(6,30,24,0.58)'
    },
    'minimal-paper': {
      name: 'Cream Paper', swatch: 'linear-gradient(135deg,#f8f4ec,#dfd4c0)',
      bg1: '#f8f4ec', bg2: '#ede5d5', glow: 'rgba(154,114,40,0.12)',
      text: '#1f1d1a', muted: '#6b655c', accent: '#9a7228',
      border: 'rgba(31,29,26,0.16)', card: 'rgba(255,252,246,0.80)'
    },
    'editorial-indigo': {
      name: 'Editorial', swatch: 'linear-gradient(135deg,#0b1020,#212c52)',
      bg1: '#0b1020', bg2: '#141c33', glow: 'rgba(129,140,248,0.22)',
      text: '#f1f5f9', muted: '#94a3b8', accent: '#818cf8',
      border: 'rgba(129,140,248,0.32)', card: 'rgba(15,23,42,0.68)'
    },
    'rose-dusk': {
      name: 'Rose Dusk', swatch: 'linear-gradient(135deg,#170d14,#3f1c33)',
      bg1: '#170d14', bg2: '#261420', glow: 'rgba(244,114,182,0.20)',
      text: '#fdf2f8', muted: '#c4a4b5', accent: '#f472b6',
      border: 'rgba(244,114,182,0.30)', card: 'rgba(30,16,25,0.60)'
    },
    'ocean-abyss': {
      name: 'Ocean Abyss', swatch: 'linear-gradient(135deg,#06131f,#113654)',
      bg1: '#06131f', bg2: '#0c2235', glow: 'rgba(56,189,248,0.20)',
      text: '#f0f9ff', muted: '#93b4c8', accent: '#38bdf8',
      border: 'rgba(56,189,248,0.30)', card: 'rgba(8,26,42,0.62)'
    },
    'sunset-terracotta': {
      name: 'Terracotta', swatch: 'linear-gradient(135deg,#1c100b,#472416)',
      bg1: '#1c100b', bg2: '#2e1911', glow: 'rgba(251,146,60,0.22)',
      text: '#fff7ed', muted: '#c9a998', accent: '#fb923c',
      border: 'rgba(251,146,60,0.30)', card: 'rgba(36,20,14,0.60)'
    },
    'warm-linen': {
      name: 'Warm Linen', swatch: 'linear-gradient(135deg,#f3ece1,#d9c8b0)',
      bg1: '#f3ece1', bg2: '#e5dac9', glow: 'rgba(140,90,43,0.14)',
      text: '#29221b', muted: '#75685a', accent: '#8c5a2b',
      border: 'rgba(41,34,27,0.16)', card: 'rgba(252,248,242,0.78)'
    },
    'sage-mist': {
      name: 'Sage Mist', swatch: 'linear-gradient(135deg,#ecf2ee,#c5dbcd)',
      bg1: '#ecf2ee', bg2: '#dce7e0', glow: 'rgba(47,111,78,0.14)',
      text: '#1b2821', muted: '#5a7064', accent: '#2f6f4e',
      border: 'rgba(27,40,33,0.16)', card: 'rgba(248,252,249,0.80)'
    }
  };

  let state = {
    theme: 'dark-luxury',
    layout: 'classic-frame',
    ratio: '4:5',
    customBgImage: null
  };

  function initSwatches() {
    const grid = document.getElementById('studioThemeGrid');
    if (!grid) return;
    grid.innerHTML = Object.entries(THEMES).map(([key, t]) => `
      <button type="button" data-studio-theme="${key}" onclick="window.QuoteStudio.selectTheme('${key}')"
        class="group flex flex-col items-center gap-1.5 p-1.5 rounded-xl border border-white/10 hover:border-gold-400/60 transition bg-black/30">
        <span class="w-full h-7 rounded-lg block border border-white/10" style="background: ${t.swatch};"></span>
        <span class="text-[10px] text-zinc-400 group-hover:text-white truncate w-full text-center">${t.name}</span>
      </button>
    `).join('');
    syncControlButtons();
  }

  function syncControlButtons() {
    document.querySelectorAll('[data-studio-theme]').forEach((el) => {
      const active = el.dataset.studioTheme === state.theme;
      el.classList.toggle('border-gold-400', active);
      el.classList.toggle('ring-1', active);
      el.classList.toggle('ring-gold-400/50', active);
      el.classList.toggle('bg-gold-500/10', active);
    });
    document.querySelectorAll('[data-studio-layout]').forEach((el) => {
      const active = el.dataset.studioLayout === state.layout;
      el.classList.toggle('bg-gold-500/15', active);
      el.classList.toggle('text-gold-300', active);
      el.classList.toggle('border-gold-400/50', active);
      el.classList.toggle('text-zinc-400', !active);
    });
    document.querySelectorAll('[data-studio-ratio]').forEach((el) => {
      const active = el.dataset.studioRatio === state.ratio;
      el.classList.toggle('bg-gold-500/15', active);
      el.classList.toggle('text-gold-300', active);
      el.classList.toggle('border-gold-400/50', active);
      el.classList.toggle('text-zinc-400', !active);
    });
  }

  function selectTheme(key) {
    if (!THEMES[key]) return;
    state.theme = key;
    syncControlButtons();
    render();
  }

  function selectLayout(key) {
    state.layout = key;
    syncControlButtons();
    render();
  }

  function selectRatio(key) {
    if (!RATIOS[key]) return;
    state.ratio = key;
    syncControlButtons();
    render();
  }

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

  function readStateFromDOM() {
    return {
      style: state.theme,
      layout: state.layout,
      ratio: state.ratio,
      font: document.getElementById('studioFont')?.value || 'Noto Serif Thai',
      fontScale: parseInt(document.getElementById('studioFontScale')?.value || '100', 10) / 100,
      badge: document.getElementById('studioBadge')?.value?.trim() || 'ข้อคิดเตือนใจ',
      title: document.getElementById('studioTitle')?.value?.trim() || '',
      body: document.getElementById('studioBody')?.value?.trim() || 'พิมพ์ข้อความที่ต้องการสร้างเป็นภาพตรงนี้...',
      credit: document.getElementById('studioCredit')?.value?.trim() || '',
      brand: document.getElementById('studioBrand')?.value?.trim() || 'PrimeVault',
      overlayOpacity: parseInt(document.getElementById('studioOverlay')?.value || '58', 10) / 100,
      bgBlur: parseInt(document.getElementById('studioBlur')?.value || '0', 10),
      showDate: document.getElementById('studioShowDate')?.checked ?? true
    };
  }

  async function render() {
    const canvas = document.getElementById('studioCanvas');
    if (!canvas) return;

    const s = readStateFromDOM();
    const scaleLabel = document.getElementById('studioFontScaleVal');
    if (scaleLabel) scaleLabel.textContent = `${Math.round(s.fontScale * 100)}%`;

    if (document.fonts) {
      try { await document.fonts.load(`400 44px "${s.font}"`); } catch {}
      try { await document.fonts.load(`700 44px "${s.font}"`); } catch {}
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

    // 1. Background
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

      const radial = ctx.createRadialGradient(
        dim.w * 0.25, dim.h * 0.2, 40,
        dim.w * 0.25, dim.h * 0.2, dim.w * 0.68
      );
      radial.addColorStop(0, t.glow);
      radial.addColorStop(1, 'transparent');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, dim.w, dim.h);
    }

    // 2. Frame
    const pad = isMinimal ? 88 : 74;
    const fx = pad;
    const fy = pad;
    const fw = dim.w - pad * 2;
    const fh = dim.h - pad * 2;

    if (!isMinimal) {
      drawRoundedRect(ctx, fx, fy, fw, fh, 38);
      ctx.fillStyle = hasPhoto ? 'rgba(10, 12, 16, 0.44)' : t.card;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = hasPhoto ? 'rgba(255,255,255,0.22)' : t.border;
      ctx.stroke();
    }

    const textColor = hasPhoto ? '#ffffff' : t.text;
    const mutedColor = hasPhoto ? 'rgba(255,255,255,0.78)' : t.muted;
    const accentColor = hasPhoto ? '#f3d98b' : t.accent;
    const borderColor = hasPhoto ? 'rgba(255,255,255,0.24)' : t.border;

    const innerPadX = isMinimal ? 12 : 72;
    const innerX = fx + innerPadX;
    const innerW = fw - innerPadX * 2;

    // 3. Top bar
    ctx.font = '500 22px "Prompt", sans-serif';
    const badgeText = `✦ ${s.badge}`;
    const badgeW = ctx.measureText(badgeText).width + 44;
    drawRoundedRect(ctx, innerX, fy + (isMinimal ? 16 : 64), badgeW, 50, 25);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, innerX + 22, fy + (isMinimal ? 41 : 89));

    if (s.showDate) {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
      ctx.fillStyle = mutedColor;
      ctx.font = '400 21px "Prompt", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(today, fx + fw - innerPadX, fy + (isMinimal ? 41 : 89));
    }

    // 4. Typography Centerpiece
    const len = s.body.length;
    const isScriptFont = s.font === 'Charmonman' || s.font === 'Sriracha';
    const baseSize =
      len < 65 ? (isScriptFont ? 60 : 54)
      : len < 130 ? (isScriptFont ? 50 : 44)
      : len < 220 ? (isScriptFont ? 42 : 37)
      : 31;

    const bodySize = Math.round(baseSize * s.fontScale);
    const bodyLineHeight = Math.round(bodySize * 1.74);
    const titleSize = Math.round(42 * s.fontScale);
    const titleLineHeight = Math.round(titleSize * 1.45);

    const textMaxW = isLeft ? innerW - 40 : innerW;
    ctx.font = `700 ${titleSize}px "${s.font}", "Prompt", sans-serif`;
    const titleLines = s.title ? wrapLines(ctx, s.title, textMaxW) : [];

    ctx.font = `400 ${bodySize}px "${s.font}", "Prompt", sans-serif`;
    const bodyLines = wrapLines(ctx, s.body, textMaxW);

    const totalTextH =
      (titleLines.length ? titleLines.length * titleLineHeight + 28 : 0) +
      bodyLines.length * bodyLineHeight +
      48;

    const contentTop = fy + 160;
    const contentBottom = fy + fh - 140;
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
      ctx.font = '700 90px Georgia, serif';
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

    // 5. Footer
    const footY = fy + fh - (isMinimal ? 62 : 102);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(innerX, footY);
    ctx.lineTo(fx + fw - innerPadX, footY);
    ctx.stroke();

    ctx.font = '400 22px "Prompt", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = mutedColor;
    ctx.fillText(s.brand, innerX, footY + 38);

    ctx.textAlign = 'right';
    ctx.fillStyle = accentColor;
    ctx.font = '500 22px "Prompt", sans-serif';
    ctx.fillText(s.credit, fx + fw - innerPadX, footY + 38);

    const meta = document.getElementById('studioCanvasMeta');
    if (meta) meta.textContent = `${dim.w} × ${dim.h} px • ${s.font}`;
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
    link.download = `primevault-${stamp}-${Date.now().toString().slice(-4)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    window.PrimeApp?.toast?.('ดาวน์โหลดภาพความละเอียดสูงแล้ว');
  }

  async function sharePng() {
    const canvas = document.getElementById('studioCanvas');
    if (!canvas) return;
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const file = new File([blob], `primevault-${Date.now()}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'PrimeVault Quote',
          text: document.getElementById('studioBody')?.value || ''
        });
        return;
      }
      downloadPng();
    } catch (err) {
      if (err?.name !== 'AbortError') downloadPng();
    }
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
    render, handleBgUpload, clearBg, downloadPng, sharePng, loadContent
  };
})();
