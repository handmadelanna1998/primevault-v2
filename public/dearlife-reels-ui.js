// Dear Life Reels UI V7.2
window.DEARLIFE_SUPABASE_CONFIG = window.DEARLIFE_SUPABASE_CONFIG || {
  url: "https://thzjnghpcqbtsryuydxz.supabase.co",
  anonKey: "sb_publishable_ibU4TKtgXERsF2Odjj5QqQ_gQgmXkkG"
};

(function () {
  'use strict';

  const REEL_URL = './reel-studio.html';
  const AUDIO_TAGS = ['vo', 'rain', 'ocean', 'vinyl', 'forest', 'fireplace'];
  const FILM_SVG_INNER =
    '<rect x="2" y="4" width="20" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"></rect>' +
    '<polygon points="10,8.5 16,12 10,15.5" fill="currentColor" stroke="none"></polygon>';

  const folderCache = new Map();
  const mp4ResolveCache = new Map();
  let cachedReelsRows = [];
  let selectedReelDate = '';
  let panelCollapsed = false;
  let isFetchingReels = false;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => regs.forEach((r) => r.update()))
      .catch(() => {});
  }

  function cleanText(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSupabaseConfig() {
    const fromFile = window.DEARLIFE_SUPABASE_CONFIG || {};
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('dearlife_sb_config') || '{}'); } catch (e) {}
    return {
      url: String(saved.url || fromFile.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(saved.anonKey || fromFile.anonKey || '').trim()
    };
  }

  function getAuthToken(fallbackKey) {
    try {
      const keys = Object.keys(localStorage);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k.includes('auth-token') || k.includes('supabase.auth.token')) {
          const raw = localStorage.getItem(k);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          const token =
            (parsed && parsed.access_token) ||
            (parsed && parsed.currentSession && parsed.currentSession.access_token) ||
            (parsed && parsed.session && parsed.session.access_token);
          if (token && typeof token === 'string') return token;
        }
      }
    } catch (e) {}
    return fallbackKey;
  }

  function isDarkMode() {
    try {
      const bg = getComputedStyle(document.body).backgroundColor || '';
      const m = bg.match(/\d+/g);
      if (m && m.length >= 3) {
        const lum = (Number(m[0]) * 299 + Number(m[1]) * 587 + Number(m[2]) * 114) / 1000;
        return lum < 120;
      }
    } catch (e) {}
    return false;
  }

  function triggerNativeMp4Download(mp4Url, filename) {
    const sep = mp4Url.includes('?') ? '&' : '?';
    const dlUrl = mp4Url + sep + 'download=' + encodeURIComponent(filename || 'dearlife-reel.mp4');
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = filename || 'dearlife-reel.mp4';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  async function listStoragePrefix(prefix) {
    if (folderCache.has(prefix)) return folderCache.get(prefix);
    const cfg = getSupabaseConfig();
    if (!cfg.url || !cfg.anonKey) return [];
    const token = getAuthToken(cfg.anonKey);
    try {
      const res = await fetch(cfg.url + '/storage/v1/object/list/quote-images', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({ prefix: prefix, limit: 100 })
      });
      if (!res.ok) return [];
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      if (list.length > 0) folderCache.set(prefix, list);
      return list;
    } catch (e) {
      return [];
    }
  }

  async function probeUrlExists(url) {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async function resolveMp4FromCoverUrl(coverUrl) {
    const cleanUrl = String(coverUrl || '').split('?')[0];
    if (!cleanUrl) return null;
    if (mp4ResolveCache.has(cleanUrl)) return mp4ResolveCache.get(cleanUrl);

    const marker = '/quote-images/';
    const idx = cleanUrl.indexOf(marker);
    if (idx === -1) return null;

    const base = cleanUrl.slice(0, idx + marker.length);
    const relPath = cleanUrl.slice(idx + marker.length);
    const slashIdx = relPath.indexOf('/');
    if (slashIdx === -1) return null;

    const dateFolder = relPath.slice(0, slashIdx);
    const filename = relPath.slice(slashIdx + 1);

    // 1) V7 Direct 1-to-1 (ไม่ต้องรอ HEAD): ...-cover.jpg -> ....mp4
    if (filename.toLowerCase().endsWith('-cover.jpg')) {
      const directName = filename.slice(0, -10) + '.mp4';
      const directUrl = base + dateFolder + '/' + directName;
      const res = { url: directUrl, filename: dateFolder + '-' + directName };
      mp4ResolveCache.set(cleanUrl, res);
      return res;
    }

    // 2) V4-V6 format: ...-cover-ZZZZ.jpg
    const coverIdx = filename.indexOf('-cover-');
    if (coverIdx === -1) return null;

    const prefix = filename.slice(0, coverIdx);
    const ts = filename.slice(coverIdx + 7).replace(/\.jpe?g$/i, '');

    if (prefix.toLowerCase().startsWith('ig-reel-')) {
      const url = base + dateFolder + '/' + prefix + '-' + ts + '.mp4';
      const res = { url: url, filename: dateFolder + '-' + prefix + '.mp4' };
      mp4ResolveCache.set(cleanUrl, res);
      return res;
    }

    const files = await listStoragePrefix(dateFolder + '/');
    const exact = files.find((f) => f.name && f.name.startsWith(prefix + '-') && f.name.endsWith('-' + ts + '.mp4'));
    const fallback = files.find((f) => f.name && f.name.startsWith(prefix + '-') && f.name.endsWith('.mp4'));
    const picked = exact || fallback;
    if (picked) {
      const res = { url: base + dateFolder + '/' + picked.name, filename: dateFolder + '-' + picked.name };
      mp4ResolveCache.set(cleanUrl, res);
      return res;
    }

    const probes = AUDIO_TAGS.map(async (tag) => {
      const fname = prefix + '-' + tag + '-' + ts + '.mp4';
      const url = base + dateFolder + '/' + fname;
      const ok = await probeUrlExists(url);
      return ok ? { url: url, filename: dateFolder + '-' + fname } : null;
    });
    const probeResults = await Promise.all(probes);
    const found = probeResults.find(Boolean);
    if (found) {
      mp4ResolveCache.set(cleanUrl, found);
      return found;
    }
    return null;
  }

  async function fetchDailyReelsFromDb() {
    const cfg = getSupabaseConfig();
    if (!cfg.url || !cfg.anonKey) return [];
    const token = getAuthToken(cfg.anonKey);
    let rows = [];
    try {
      const res = await fetch(
        cfg.url + '/rest/v1/daily_drops?select=id,drop_date,slot_number,title,body,caption_ready,template_style,image_path,image_url,status&order=drop_date.desc,slot_number.asc&limit=120',
        { headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + token } }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          rows = data.filter((r) => {
            const style = String(r.template_style || '').toLowerCase();
            const img = String(r.image_url || r.image_path || '').toLowerCase();
            return style.startsWith('ig-reel') || img.includes('-reel-');
          });
        }
      }
    } catch (e) {}

    // Fallback: ถ้ายังดึงจาก daily_drops ไม่ได้ ให้สแกนโฟลเดอร์วันที่ใน Storage โดยตรง
    if (rows.length === 0) {
      try {
        const root = await listStoragePrefix('');
        const dateFolders = root
          .map((f) => f && f.name)
          .filter((n) => n && /^\d{4}-\d{2}-\d{2}$/.test(n))
          .sort()
          .reverse()
          .slice(0, 7);

        for (let i = 0; i < dateFolders.length; i++) {
          const d = dateFolders[i];
          const dayFiles = await listStoragePrefix(d + '/');
          const mp4s = dayFiles.filter((f) => f && f.name && f.name.toLowerCase().endsWith('.mp4'));
          for (let j = 0; j < mp4s.length; j++) {
            const f = mp4s[j];
            const base = cfg.url + '/storage/v1/object/public/quote-images/' + d + '/';
            const coverName = f.name.replace(/\.mp4$/i, '-cover.jpg');
            const hasCover = dayFiles.some((x) => x && x.name === coverName);
            rows.push({
              id: 'storage-' + d + '-' + f.name,
              drop_date: d,
              slot_number: j + 7,
              title: '🎬 ' + f.name,
              body: '',
              caption_ready: '(ดึงตรงจาก Supabase Storage — กดเล่นและดาวน์โหลด .MP4 ได้ทันที)',
              image_url: hasCover ? base + encodeURIComponent(coverName) : '',
              direct_mp4_url: base + encodeURIComponent(f.name),
              storage_name: f.name,
              status: 'ready'
            });
          }
        }
      } catch (e) {}
    }

    return rows;
  }

  async function toggleDropPostedStatus(dropId, nextStatus) {
    if (String(dropId).startsWith('storage-')) return false;
    const cfg = getSupabaseConfig();
    if (!cfg.url || !cfg.anonKey) return false;
    const token = getAuthToken(cfg.anonKey);
    try {
      const res = await fetch(cfg.url + '/rest/v1/daily_drops?id=eq.' + encodeURIComponent(dropId), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: 'Bearer ' + token,
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({ status: nextStatus })
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  function injectStyles() {
    if (document.getElementById('dl-reels-ui-styles')) return;
    const style = document.createElement('style');
    style.id = 'dl-reels-ui-styles';
    style.textContent = [
      '@media (max-width: 900px) {',
      '  .dl-bottom-nav-5 { display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important; align-items: center !important; gap: 2px !important; padding-left: 6px !important; padding-right: 6px !important; }',
      '  .dl-bottom-nav-5 > button, .dl-bottom-nav-5 > a { min-width: 0 !important; width: 100% !important; padding-left: 2px !important; padding-right: 2px !important; display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 3px !important; font-size: 11px !important; line-height: 1.2 !important; white-space: nowrap !important; overflow: hidden !important; }',
      '  .dl-bottom-nav-5 > button svg, .dl-bottom-nav-5 > a svg { width: 20px !important; height: 20px !important; flex-shrink: 0 !important; }',
      '}',
      '.dl-card-play-fab { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 22; width: 64px; height: 64px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.8); background: rgba(200,90,50,0.92); color: #fff; font-size: 26px; padding-left: 4px; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 10px 28px rgba(0,0,0,0.45); transition: transform 0.15s; }',
      '.dl-card-play-fab:hover { transform: translate(-50%, -50%) scale(1.07); }',
      '.dl-reel-bar { position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 25; display: flex; gap: 8px; pointer-events: auto; }',
      '.dl-reel-btn { flex: 1; border: 1px solid rgba(255,255,255,0.28); border-radius: 12px; padding: 9px 10px; font-family: "Kanit","Prompt",sans-serif; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; backdrop-filter: blur(8px); transition: transform 0.15s, opacity 0.15s; box-shadow: 0 6px 18px rgba(0,0,0,0.35); }',
      '.dl-reel-btn:active { transform: scale(0.97); }',
      '.dl-reel-btn:disabled { opacity: 0.65; cursor: wait; }',
      '.dl-reel-btn-play { background: rgba(18,20,26,0.86); color: #ffffff; }',
      '.dl-reel-btn-dl { background: linear-gradient(135deg, #c85a32, #a64623); color: #ffffff; }',
      '.dl-reel-video-player { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 23; background: #000; border-radius: inherit; }',
      '#dl-daily-reels-panel { margin: 16px 0 20px; border-radius: 20px; padding: 18px; border: 1px solid rgba(200,90,50,0.30); background: rgba(255,255,255,0.84); backdrop-filter: blur(8px); box-shadow: 0 8px 26px rgba(0,0,0,0.06); font-family: "Kanit","Prompt",sans-serif; color: #221f1c; }',
      '#dl-daily-reels-panel.dl-dark { background: rgba(24,27,36,0.90); border-color: rgba(229,193,88,0.26); color: #f4f4f5; }',
      '.dl-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }',
      '.dl-panel-title { font-size: 17px; font-weight: 700; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.dl-panel-badge { font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; background: rgba(200,90,50,0.14); color: #c85a32; }',
      '#dl-daily-reels-panel.dl-dark .dl-panel-badge { background: rgba(229,193,88,0.18); color: #f3d98b; }',
      '.dl-panel-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.dl-select, .dl-ctl-btn { padding: 7px 12px; border-radius: 10px; border: 1px solid rgba(120,110,100,0.28); background: rgba(255,255,255,0.94); color: #221f1c; font-family: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }',
      '#dl-daily-reels-panel.dl-dark .dl-select, #dl-daily-reels-panel.dl-dark .dl-ctl-btn { background: rgba(38,42,56,0.92); color: #f4f4f5; border-color: rgba(255,255,255,0.16); }',
      '.dl-reels-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }',
      '.dl-rcard { border-radius: 18px; overflow: hidden; border: 1px solid rgba(120,110,100,0.22); background: #ffffff; display: flex; flex-direction: column; box-shadow: 0 6px 18px rgba(0,0,0,0.06); }',
      '#dl-daily-reels-panel.dl-dark .dl-rcard { background: #141720; border-color: rgba(255,255,255,0.12); }',
      '.dl-rcard-media { position: relative; width: 100%; aspect-ratio: 9 / 14; background: #0c0c0e; overflow: hidden; }',
      '.dl-rcard-media img, .dl-rcard-media video { width: 100%; height: 100%; object-fit: cover; display: block; }',
      '.dl-rcard-status { position: absolute; top: 10px; right: 10px; z-index: 10; font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 999px; color: #fff; background: #c85a32; box-shadow: 0 4px 12px rgba(0,0,0,0.35); }',
      '.dl-rcard-status.posted { background: #2c7a5b; }',
      '.dl-rcard-play-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.22); cursor: pointer; transition: background 0.15s; }',
      '.dl-rcard-play-overlay:hover { background: rgba(0,0,0,0.38); }',
      '.dl-play-circle { width: 64px; height: 64px; border-radius: 50%; background: rgba(200,90,50,0.92); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 26px; box-shadow: 0 10px 28px rgba(0,0,0,0.45); border: 2px solid rgba(255,255,255,0.65); padding-left: 4px; }',
      '.dl-rcard-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; flex: 1; }',
      '.dl-rcard-title { font-size: 13px; font-weight: 600; line-height: 1.4; }',
      '.dl-rcard-caption { font-size: 12px; line-height: 1.55; opacity: 0.84; max-height: 84px; overflow-y: auto; white-space: pre-wrap; padding: 8px 10px; border-radius: 10px; background: rgba(120,110,100,0.08); }',
      '#dl-daily-reels-panel.dl-dark .dl-rcard-caption { background: rgba(255,255,255,0.06); }',
      '.dl-rcard-actions { display: flex; flex-direction: column; gap: 7px; margin-top: auto; }',
      '.dl-act-primary { width: 100%; border: none; border-radius: 11px; padding: 10px 12px; background: linear-gradient(135deg, #c85a32, #a64623); color: #fff; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }',
      '.dl-act-primary:disabled { opacity: 0.6; cursor: wait; }',
      '.dl-act-row { display: grid; grid-template-columns: 1fr auto; gap: 7px; }',
      '.dl-act-sec { border: 1px solid rgba(120,110,100,0.28); border-radius: 10px; padding: 8px 10px; background: transparent; color: inherit; font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }',
      '.dl-act-sec.posted { background: rgba(44,122,91,0.14); border-color: #2c7a5b; color: #2c7a5b; }',
      '#dl-daily-reels-panel.dl-dark .dl-act-sec.posted { color: #6ee7b7; border-color: #34d399; }'
    ].join('\n');
    document.head.appendChild(style);
  }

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
    if (!document.getElementById('dl-nav-reel-mobile')) {
      const mobilePhotoBtn = candidates.find((el) => {
        const txt = cleanText(el.textContent);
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
    if (!document.getElementById('dl-nav-reel-desktop')) {
      const desktopPhotoBtn = candidates.find((el) => {
        const txt = cleanText(el.textContent);
        return txt.includes('สตูดิโอแต่งรูป');
      });
      if (desktopPhotoBtn && desktopPhotoBtn.parentElement) {
        const reelDesktopBtn = buildClonedReelButton(desktopPhotoBtn, 'dl-nav-reel-desktop', 'สตูดิโอสร้างคลิป');
        desktopPhotoBtn.insertAdjacentElement('afterend', reelDesktopBtn);
      }
    }
  }

  function enhanceReelCardImages() {
    const imgs = document.querySelectorAll('img[src*="-reel-"]');
    imgs.forEach((img) => {
      if (img.closest('#dl-daily-reels-panel')) return;
      const container = img.parentElement;
      if (!container || container.dataset.dlReelEnhanced === '1') return;
      container.dataset.dlReelEnhanced = '1';

      if (getComputedStyle(container).position === 'static') {
        container.style.position = 'relative';
      }

      const playFab = document.createElement('button');
      playFab.type = 'button';
      playFab.className = 'dl-card-play-fab';
      playFab.title = 'กดเล่นคลิปวิดีโอ Reels';
      playFab.textContent = '▶';

      const bar = document.createElement('div');
      bar.className = 'dl-reel-bar';

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'dl-reel-btn dl-reel-btn-play';
      playBtn.textContent = '▶ ดูคลิป';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'dl-reel-btn dl-reel-btn-dl';
      dlBtn.textContent = '⬇ โหลด .MP4';

      async function toggleVideoPlayback(e) {
        e.preventDefault();
        e.stopPropagation();

        const existingVid = container.querySelector('.dl-reel-video-player');
        if (existingVid) {
          existingVid.pause();
          existingVid.remove();
          playBtn.textContent = '▶ ดูคลิป';
          playFab.style.display = 'flex';
          return;
        }

        playBtn.disabled = true;
        playFab.disabled = true;
        playBtn.textContent = '⏳ กำลังเปิด...';
        try {
          const info = await resolveMp4FromCoverUrl(img.src);
          if (!info) throw new Error('ไม่พบไฟล์ .mp4 ในคลัง');
          const vid = document.createElement('video');
          vid.className = 'dl-reel-video-player';
          vid.src = info.url;
          vid.controls = true;
          vid.playsInline = true;
          vid.autoplay = true;
          vid.addEventListener('click', (ev) => ev.stopPropagation());
          container.appendChild(vid);
          playFab.style.display = 'none';
          playBtn.textContent = '⏹ ปิดคลิป';
        } catch (err) {
          alert('ไม่สามารถเปิดคลิปได้: ' + err.message);
          playBtn.textContent = '▶ ดูคลิป';
        } finally {
          playBtn.disabled = false;
          playFab.disabled = false;
        }
      }

      async function handleDownloadMp4(e, btnEl) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const origText = btnEl.textContent;
        btnEl.disabled = true;
        btnEl.textContent = '⏳ โหลด .MP4...';
        try {
          const info = await resolveMp4FromCoverUrl(img.src);
          if (!info) throw new Error('ไม่พบไฟล์วิดีโอ .mp4 ของการ์ดนี้');
          triggerNativeMp4Download(info.url, info.filename);
          btnEl.textContent = '✅ กำลังโหลด';
          setTimeout(() => { btnEl.textContent = origText; }, 2200);
        } catch (err) {
          alert('ดาวน์โหลดคลิปไม่สำเร็จ: ' + err.message);
          btnEl.textContent = origText;
        } finally {
          btnEl.disabled = false;
        }
      }

      playFab.addEventListener('click', toggleVideoPlayback);
      playBtn.addEventListener('click', toggleVideoPlayback);
      dlBtn.addEventListener('click', (e) => handleDownloadMp4(e, dlBtn));

      bar.appendChild(playBtn);
      bar.appendChild(dlBtn);
      container.appendChild(playFab);
      container.appendChild(bar);

      // อัปเกรดปุ่มส้ม "โหลด" เฉพาะภายในการ์ดใบนี้ใบเดียว (ป้องกันข้ามไปการ์ดอื่น)
      let cardRoot = container.parentElement;
      for (let step = 0; step < 3 && cardRoot; step++) {
        if (cardRoot.querySelectorAll('img[src*="quote-images"]').length > 1) break;
        const origDlBtn = Array.from(cardRoot.querySelectorAll('button, a')).find((b) => {
          if (b.classList.contains('dl-reel-btn') || b.dataset.dlUpgraded === '1') return false;
          const t = cleanText(b.textContent);
          return t === 'โหลด' || (t.includes('โหลด') && !t.includes('MP4') && t.length <= 10);
        });
        if (origDlBtn) {
          origDlBtn.dataset.dlUpgraded = '1';
          origDlBtn.textContent = '⬇ โหลด .MP4';
          origDlBtn.addEventListener('click', (e) => handleDownloadMp4(e, origDlBtn), true);
          break;
        }
        cardRoot = cardRoot.parentElement;
      }
    });
  }

  function buildReelCardElement(row) {
    const card = document.createElement('div');
    card.className = 'dl-rcard';

    const media = document.createElement('div');
    media.className = 'dl-rcard-media';

    const isPosted = row.status === 'posted';
    const statusBadge = document.createElement('div');
    statusBadge.className = 'dl-rcard-status' + (isPosted ? ' posted' : '');
    statusBadge.textContent = isPosted ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
    media.appendChild(statusBadge);

    if (row.image_url) {
      const coverImg = document.createElement('img');
      coverImg.src = row.image_url;
      coverImg.alt = row.title || 'Reel Cover';
      media.appendChild(coverImg);
    }

    const playOverlay = document.createElement('div');
    playOverlay.className = 'dl-rcard-play-overlay';
    playOverlay.title = 'กดเพื่อเล่นคลิปวิดีโอพร้อมเสียง';
    playOverlay.innerHTML = '<div class="dl-play-circle">▶</div>';
    playOverlay.addEventListener('click', async () => {
      playOverlay.innerHTML = '<div style="color:#fff;font-size:13px;background:rgba(0,0,0,0.72);padding:8px 14px;border-radius:999px;">⏳ กำลังโหลดวิดีโอ...</div>';
      const info = row.direct_mp4_url
        ? { url: row.direct_mp4_url, filename: (row.drop_date || 'reel') + '-' + (row.storage_name || 'video.mp4') }
        : await resolveMp4FromCoverUrl(row.image_url);
      if (!info) {
        playOverlay.innerHTML = '<div style="color:#fff;font-size:12px;background:rgba(180,40,30,0.9);padding:8px 14px;border-radius:999px;">ไม่พบไฟล์ .mp4</div>';
        return;
      }
      const vid = document.createElement('video');
      vid.src = info.url;
      if (row.image_url) vid.poster = row.image_url;
      vid.controls = true;
      vid.playsInline = true;
      vid.autoplay = true;
      media.querySelectorAll('img').forEach((el) => el.remove());
      playOverlay.remove();
      media.appendChild(vid);
    });
    media.appendChild(playOverlay);

    const body = document.createElement('div');
    body.className = 'dl-rcard-body';

    const titleEl = document.createElement('div');
    titleEl.className = 'dl-rcard-title';
    titleEl.textContent = row.title || ('Reels สล็อต ' + row.slot_number);

    const capEl = document.createElement('div');
    capEl.className = 'dl-rcard-caption';
    capEl.textContent = row.caption_ready || row.body || '(ไม่มีแคปชัน)';

    const actions = document.createElement('div');
    actions.className = 'dl-rcard-actions';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'dl-act-primary';
    dlBtn.textContent = '⬇ ดาวน์โหลดวิดีโอ .MP4';
    dlBtn.addEventListener('click', async () => {
      dlBtn.disabled = true;
      const orig = dlBtn.textContent;
      dlBtn.textContent = '⏳ กำลังเตรียมไฟล์ .MP4...';
      try {
        const info = row.direct_mp4_url
          ? { url: row.direct_mp4_url, filename: (row.drop_date || 'reel') + '-' + (row.storage_name || 'video.mp4') }
          : await resolveMp4FromCoverUrl(row.image_url);
        if (!info) throw new Error('ไม่พบไฟล์ .mp4 ใน Supabase Storage');
        triggerNativeMp4Download(info.url, info.filename);
        dlBtn.textContent = '✅ เริ่มดาวน์โหลดแล้ว!';
        setTimeout(() => { dlBtn.textContent = orig; }, 2200);
      } catch (err) {
        alert('ดาวน์โหลดไม่สำเร็จ: ' + err.message);
        dlBtn.textContent = orig;
      } finally {
        dlBtn.disabled = false;
      }
    });

    const rowBtns = document.createElement('div');
    rowBtns.className = 'dl-act-row';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'dl-act-sec';
    copyBtn.textContent = '📋 คัดลอกแคปชัน';
    copyBtn.addEventListener('click', async () => {
      try {
        await copyTextToClipboard(row.caption_ready || row.body || '');
        copyBtn.textContent = '✅ คัดลอกแล้ว!';
        setTimeout(() => { copyBtn.textContent = '📋 คัดลอกแคปชัน'; }, 2000);
      } catch (err) {
        alert('คัดลอกไม่สำเร็จ');
      }
    });

    const markBtn = document.createElement('button');
    markBtn.type = 'button';
    markBtn.className = 'dl-act-sec' + (isPosted ? ' posted' : '');
    markBtn.textContent = isPosted ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
    markBtn.addEventListener('click', async () => {
      const next = row.status === 'posted' ? 'ready' : 'posted';
      markBtn.disabled = true;
      const ok = await toggleDropPostedStatus(row.id, next);
      markBtn.disabled = false;
      if (ok) {
        row.status = next;
        const postedNow = next === 'posted';
        statusBadge.className = 'dl-rcard-status' + (postedNow ? ' posted' : '');
        statusBadge.textContent = postedNow ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
        markBtn.className = 'dl-act-sec' + (postedNow ? ' posted' : '');
        markBtn.textContent = postedNow ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
      } else {
        alert('อัปเดตสถานะไม่สำเร็จ (กรุณาล็อกอินก่อนครับ)');
      }
    });

    rowBtns.appendChild(copyBtn);
    rowBtns.appendChild(markBtn);
    actions.appendChild(dlBtn);
    actions.appendChild(rowBtns);

    body.appendChild(titleEl);
    body.appendChild(capEl);
    body.appendChild(actions);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function renderDailyReelsPanelContents(panel) {
    panel.classList.toggle('dl-dark', isDarkMode());
    const dates = [];
    for (let i = 0; i < cachedReelsRows.length; i++) {
      const d = cachedReelsRows[i].drop_date;
      if (d && !dates.includes(d)) dates.push(d);
    }
    if (!selectedReelDate || !dates.includes(selectedReelDate)) {
      selectedReelDate = dates[0] || '';
    }

    const filtered = selectedReelDate
      ? cachedReelsRows.filter((r) => r.drop_date === selectedReelDate)
      : cachedReelsRows;

    panel.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'dl-panel-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'dl-panel-title';
    titleWrap.innerHTML =
      '<span>🎬 คลิป Reels อัตโนมัติพร้อมโพสต์ (V7.2)</span>' +
      '<span class="dl-panel-badge">' + filtered.length + ' คลิป' + (selectedReelDate ? ' • ' + escapeHtml(selectedReelDate) : '') + '</span>';

    const controls = document.createElement('div');
    controls.className = 'dl-panel-controls';

    if (dates.length > 0) {
      const sel = document.createElement('select');
      sel.className = 'dl-select';
      dates.forEach((d, i) => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = (i === 0 ? 'ล่าสุด: ' : '') + d;
        if (d === selectedReelDate) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        selectedReelDate = sel.value;
        renderDailyReelsPanelContents(panel);
      });
      controls.appendChild(sel);
    }

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'dl-ctl-btn';
    refreshBtn.textContent = '🔄 รีเฟรช';
    refreshBtn.addEventListener('click', () => loadAndRenderDailyReelsPanel(true));
    controls.appendChild(refreshBtn);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'dl-ctl-btn';
    toggleBtn.textContent = panelCollapsed ? 'ขยายดูคลิป ▾' : 'ย่อ ▴';
    toggleBtn.addEventListener('click', () => {
      panelCollapsed = !panelCollapsed;
      renderDailyReelsPanelContents(panel);
    });
    controls.appendChild(toggleBtn);

    head.appendChild(titleWrap);
    head.appendChild(controls);
    panel.appendChild(head);

    if (panelCollapsed) return;

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:13px;opacity:0.78;padding:10px 4px;';
      empty.textContent = 'ยังไม่พบคลิป Reels อัตโนมัติ — กดปุ่ม "🔄 รีเฟรช" หรือล็อกอินเข้าแอพก่อนครับ';
      panel.appendChild(empty);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'dl-reels-grid';
    filtered.forEach((row) => grid.appendChild(buildReelCardElement(row)));
    panel.appendChild(grid);
  }

  function findPanelAnchor() {
    const allEls = Array.from(document.querySelectorAll('h1, h2, h3, div, p'));
    const heading = allEls.find((el) => {
      if (el.children.length > 0) return false;
      const t = cleanText(el.textContent);
      return t.includes('คิวภาพคอนเทนต์อัตโนมัติรายวัน');
    });
    if (heading) {
      let box = heading.parentElement;
      for (let step = 0; step < 5 && box && box.parentElement; step++) {
        const txt = box.textContent || '';
        if (txt.includes('ความคืบหน้าวันนี้') && (txt.includes('ทั้งหมด') || txt.includes('พร้อมโพสต์'))) {
          return { el: box, position: 'afterend' };
        }
        box = box.parentElement;
      }
      return { el: heading.parentElement, position: 'afterend' };
    }

    // Fallback: วางไว้ด้านบนสุดของตารางการ์ดรูปภาพ
    const firstImg = document.querySelector('img[src*="quote-images"]');
    if (firstImg) {
      let grid = firstImg.parentElement;
      for (let step = 0; step < 5 && grid && grid.parentElement; step++) {
        if (grid.querySelectorAll('img[src*="quote-images"]').length >= 2) {
          return { el: grid, position: 'beforebegin' };
        }
        grid = grid.parentElement;
      }
    }
    return null;
  }

  async function loadAndRenderDailyReelsPanel(forceReload) {
    let panel = document.getElementById('dl-daily-reels-panel');
    if (!panel) {
      const anchor = findPanelAnchor();
      if (!anchor || !anchor.el) return;
      panel = document.createElement('section');
      panel.id = 'dl-daily-reels-panel';
      anchor.el.insertAdjacentElement(anchor.position, panel);
    }

    if (forceReload || cachedReelsRows.length === 0) {
      if (isFetchingReels) return;
      isFetchingReels = true;
      panel.classList.toggle('dl-dark', isDarkMode());
      panel.innerHTML = '<div style="font-size:13px;opacity:0.75;">⏳ กำลังโหลดคลิป Reels อัตโนมัติ...</div>';
      if (forceReload) {
        folderCache.clear();
        mp4ResolveCache.clear();
      }
      cachedReelsRows = await fetchDailyReelsFromDb();
      isFetchingReels = false;
    }

    renderDailyReelsPanelContents(panel);
  }

  function syncPanelTheme() {
    const panel = document.getElementById('dl-daily-reels-panel');
    if (panel) panel.classList.toggle('dl-dark', isDarkMode());
  }

  function runAll() {
    injectStyles();
    mountNativeReelMenus();
    enhanceReelCardImages();
    if (!document.getElementById('dl-daily-reels-panel')) {
      loadAndRenderDailyReelsPanel(false);
    } else {
      syncPanelTheme();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runAll);
  } else {
    runAll();
  }

  const observer = new MutationObserver(() => runAll());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(() => loadAndRenderDailyReelsPanel(true), 1200);
})();
