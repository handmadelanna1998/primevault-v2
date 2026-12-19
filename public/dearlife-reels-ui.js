// Dear Life 3-Tab Daily Content Hub UI (V7.7)
window.DEARLIFE_SUPABASE_CONFIG = window.DEARLIFE_SUPABASE_CONFIG || {
  url: "https://thzjnghpcqbtsryuydxz.supabase.co",
  anonKey: "sb_publishable_ibU4TKtgXERsF2Odjj5QqQ_gQgmXkkG"
};

(function () {
  'use strict';

  const REEL_URL = './reel-studio.html';
  const AUDIO_TAGS = ['vo', 'vo-f', 'vo-m', 'rain', 'ocean', 'vinyl', 'forest', 'fireplace'];
  const FILM_SVG_INNER =
    '<rect x="2" y="4" width="20" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"></rect>' +
    '<polygon points="10,8.5 16,12 10,15.5" fill="currentColor" stroke="none"></polygon>';

  const folderCache = new Map();
  const mp4ResolveCache = new Map();
  let allDailyRows = [];
  let activeTab = 'fb'; // 'fb' | 'ig' | 'reels'
  let selectedDate = '';
  let statusFilter = 'all'; // 'all' | 'ready' | 'posted'
  let isFetching = false;
  let hasLoadedOnce = false;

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

  function triggerNativeDownload(fileUrl, filename) {
    const sep = fileUrl.includes('?') ? '&' : '?';
    const dlUrl = fileUrl + sep + 'download=' + encodeURIComponent(filename || 'dearlife-file');
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = filename || 'dearlife-file';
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

    if (filename.toLowerCase().endsWith('-cover.jpg')) {
      const directName = filename.slice(0, -10) + '.mp4';
      const directUrl = base + dateFolder + '/' + directName;
      const res = { url: directUrl, filename: dateFolder + '-' + directName };
      mp4ResolveCache.set(cleanUrl, res);
      return res;
    }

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

  function classifyRow(row) {
    const style = String(row.template_style || '').toLowerCase();
    const img = String(row.image_url || row.image_path || '').toLowerCase();
    if (style.startsWith('ig-reel') || img.includes('-reel-')) return 'reels';
    if (style.startsWith('ig-carousel') || img.includes('ig-carousel')) return 'ig-carousel';
    if (style.startsWith('ig-single') || img.includes('ig-single')) return 'ig-single';
    return 'fb';
  }

  async function fetchAllDailyDrops() {
    const cfg = getSupabaseConfig();
    if (!cfg.url || !cfg.anonKey) return [];
    const token = getAuthToken(cfg.anonKey);
    try {
      const res = await fetch(
        cfg.url + '/rest/v1/daily_drops?select=id,drop_date,slot_number,content_id,title,body,caption_ready,template_style,image_path,image_url,status&order=drop_date.desc,slot_number.asc&limit=180',
        { headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + token } }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) return data;
      }
    } catch (e) {}
    return [];
  }

  async function updateRowsPostedStatus(ids, nextStatus) {
    const validIds = (ids || []).filter((id) => id && !String(id).startsWith('storage-'));
    if (validIds.length === 0) return false;
    const cfg = getSupabaseConfig();
    if (!cfg.url || !cfg.anonKey) return false;
    const token = getAuthToken(cfg.anonKey);
    try {
      const results = await Promise.all(
        validIds.map((id) =>
          fetch(cfg.url + '/rest/v1/daily_drops?id=eq.' + encodeURIComponent(id), {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              apikey: cfg.anonKey,
              Authorization: 'Bearer ' + token,
              Prefer: 'return=minimal'
            },
            body: JSON.stringify({ status: nextStatus })
          }).then((r) => r.ok)
        )
      );
      return results.every(Boolean);
    } catch (e) {
      return false;
    }
  }

  function injectStyles() {
    if (document.getElementById('dl-v76-hub-styles')) return;
    const style = document.createElement('style');
    style.id = 'dl-v76-hub-styles';
    style.textContent = [
      '@media (max-width: 900px) {',
      '  .dl-bottom-nav-5 { display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important; align-items: center !important; gap: 2px !important; padding-left: 6px !important; padding-right: 6px !important; }',
      '  .dl-bottom-nav-5 > button, .dl-bottom-nav-5 > a { min-width: 0 !important; width: 100% !important; padding-left: 2px !important; padding-right: 2px !important; display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 3px !important; font-size: 11px !important; line-height: 1.2 !important; white-space: nowrap !important; overflow: hidden !important; }',
      '  .dl-bottom-nav-5 > button svg, .dl-bottom-nav-5 > a svg { width: 20px !important; height: 20px !important; flex-shrink: 0 !important; }',
      '}',
      '#dl-daily-3tab-hub { margin: 16px 0 36px; border-radius: 22px; padding: 18px; border: 1px solid rgba(200,90,50,0.28); background: rgba(255,255,255,0.90); backdrop-filter: blur(8px); box-shadow: 0 10px 28px rgba(0,0,0,0.06); font-family: "Kanit","Prompt",sans-serif; color: #221f1c; box-sizing: border-box; }',
      '#dl-daily-3tab-hub *, #dl-daily-3tab-hub *::before, #dl-daily-3tab-hub *::after { box-sizing: border-box; }',
      '#dl-daily-3tab-hub.dl-dark { background: rgba(22,25,34,0.92); border-color: rgba(229,193,88,0.26); color: #f4f4f5; }',
      '.dl-tabs-bar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; width: 100%; margin-bottom: 14px; }',
      '.dl-tab-btn { min-width: 0; width: 100%; overflow: hidden; border: 1px solid rgba(120,110,100,0.22); border-radius: 16px; padding: 11px 10px; background: rgba(255,255,255,0.92); color: #3a342e; font-family: inherit; font-size: 14px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 7px; transition: all 0.16s; text-align: center; }',
      '.dl-tab-main { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; }',
      '.dl-tab-icon { font-size: 17px; line-height: 1; flex-shrink: 0; }',
      '.dl-tab-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.25; }',
      '#dl-daily-3tab-hub.dl-dark .dl-tab-btn { background: rgba(36,40,54,0.88); color: #e4e4e7; border-color: rgba(255,255,255,0.14); }',
      '.dl-tab-btn.active { background: linear-gradient(135deg, #c85a32, #a64623) !important; color: #ffffff !important; border-color: transparent !important; box-shadow: 0 6px 18px rgba(200,90,50,0.32); }',
      '.dl-tab-count { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(0,0,0,0.08); white-space: nowrap; flex-shrink: 0; line-height: 1.3; }',
      '#dl-daily-3tab-hub.dl-dark .dl-tab-count { background: rgba(255,255,255,0.12); color: #f4f4f5; }',
      '.dl-tab-btn.active .dl-tab-count { background: rgba(255,255,255,0.24) !important; color: #fff !important; }',
      '.dl-hub-controls { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; }',
      '.dl-hub-left, .dl-hub-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.dl-select, .dl-ctl-btn { height: 38px; padding: 0 12px; border-radius: 11px; border: 1px solid rgba(120,110,100,0.24); background: rgba(255,255,255,0.96); color: #221f1c; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; }',
      '#dl-daily-3tab-hub.dl-dark .dl-select, #dl-daily-3tab-hub.dl-dark .dl-ctl-btn { background: rgba(38,42,56,0.92); color: #f4f4f5; border-color: rgba(255,255,255,0.16); }',
      '.dl-ctl-btn.active-pill { background: #c85a32 !important; color: #fff !important; border-color: #c85a32 !important; }',
      '.dl-cards-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 18px; }',
      '.dl-card { border-radius: 18px; overflow: hidden; border: 1px solid rgba(120,110,100,0.22); background: #ffffff; display: flex; flex-direction: column; box-shadow: 0 6px 18px rgba(0,0,0,0.06); }',
      '#dl-daily-3tab-hub.dl-dark .dl-card { background: #141720; border-color: rgba(255,255,255,0.12); }',
      '.dl-card-media { position: relative; width: 100%; background: #0c0d10; overflow: hidden; }',
      '.dl-card-media.ratio-sq { aspect-ratio: 1 / 1; }',
      '.dl-card-media.ratio-ig { aspect-ratio: 4 / 5; }',
      '.dl-card-media.ratio-reel { aspect-ratio: 9 / 14; }',
      '.dl-card-media img { width: 100%; height: 100%; object-fit: cover; display: block; }',
      '.dl-card-media video { width: 100%; height: 100%; object-fit: contain; background: #0c0d10; display: block; }',
      '.dl-badge-status { position: absolute; top: 10px; right: 10px; z-index: 12; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; color: #fff; background: #c85a32; box-shadow: 0 4px 12px rgba(0,0,0,0.35); }',
      '.dl-badge-status.posted { background: #2c7a5b; }',
      '.dl-badge-kind { position: absolute; top: 10px; left: 10px; z-index: 12; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; color: #fff; background: rgba(16,18,24,0.78); backdrop-filter: blur(6px); }',
      '.dl-slide-nav { position: absolute; top: 50%; transform: translateY(-50%); z-index: 14; width: 34px; height: 34px; border-radius: 50%; border: none; background: rgba(0,0,0,0.62); color: #fff; font-size: 16px; cursor: pointer; display: flex; align-items: center; justify-content: center; }',
      '.dl-slide-nav.prev { left: 8px; }',
      '.dl-slide-nav.next { right: 8px; }',
      '.dl-slide-dots { position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); z-index: 14; display: flex; gap: 6px; padding: 4px 10px; border-radius: 999px; background: rgba(0,0,0,0.52); }',
      '.dl-slide-dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.45); cursor: pointer; border: none; padding: 0; }',
      '.dl-slide-dot.active { background: #ffffff; transform: scale(1.2); }',
      '.dl-play-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.22); cursor: pointer; transition: background 0.15s; }',
      '.dl-play-overlay:hover { background: rgba(0,0,0,0.38); }',
      '.dl-play-circle { width: 64px; height: 64px; border-radius: 50%; background: rgba(200,90,50,0.92); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 26px; box-shadow: 0 10px 28px rgba(0,0,0,0.45); border: 2px solid rgba(255,255,255,0.65); padding-left: 4px; }',
      '.dl-card-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; flex: 1; }',
      '.dl-card-meta { font-size: 11px; font-weight: 600; opacity: 0.72; display: flex; justify-content: space-between; gap: 6px; }',
      '.dl-card-title { font-size: 13.5px; font-weight: 700; line-height: 1.4; }',
      '.dl-card-caption { font-size: 12px; line-height: 1.55; opacity: 0.86; max-height: 92px; overflow-y: auto; white-space: pre-wrap; padding: 8px 10px; border-radius: 10px; background: rgba(120,110,100,0.08); }',
      '#dl-daily-3tab-hub.dl-dark .dl-card-caption { background: rgba(255,255,255,0.06); }',
      '.dl-card-actions { display: flex; flex-direction: column; gap: 7px; margin-top: auto; }',
      '.dl-act-primary { width: 100%; border: none; border-radius: 11px; padding: 10px 12px; background: linear-gradient(135deg, #c85a32, #a64623); color: #fff; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }',
      '.dl-act-primary:disabled { opacity: 0.6; cursor: wait; }',
      '.dl-act-row { display: grid; grid-template-columns: 1fr auto; gap: 7px; }',
      '.dl-act-sec { border: 1px solid rgba(120,110,100,0.28); border-radius: 10px; padding: 8px 10px; background: transparent; color: inherit; font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }',
      '.dl-act-sec.posted { background: rgba(44,122,91,0.14); border-color: #2c7a5b; color: #2c7a5b; }',
      '#dl-daily-3tab-hub.dl-dark .dl-act-sec.posted { color: #6ee7b7; border-color: #34d399; }',
      '@media (max-width: 640px) {',
      '  #dl-daily-3tab-hub { margin: 10px 0 112px; padding: 12px; border-radius: 18px; }',
      '  .dl-tabs-bar { gap: 7px; margin-bottom: 12px; }',
      '  .dl-tab-btn { flex-direction: column; padding: 10px 4px; gap: 4px; border-radius: 14px; font-size: 12.5px; }',
      '  .dl-tab-main { flex-direction: column; gap: 3px; width: 100%; }',
      '  .dl-tab-icon { font-size: 19px; }',
      '  .dl-tab-name { font-size: 12.5px; width: 100%; }',
      '  .dl-tab-count { font-size: 10.5px; padding: 2px 8px; }',
      '  .dl-hub-controls { flex-direction: column; align-items: stretch; gap: 8px; margin-bottom: 14px; }',
      '  .dl-hub-left { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; width: 100%; }',
      '  .dl-hub-left .dl-select { width: 100%; min-width: 0; }',
      '  .dl-hub-right { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; width: 100%; }',
      '  .dl-hub-right .dl-ctl-btn { width: 100%; padding: 0 4px; font-size: 12.5px; }',
      '  .dl-cards-grid { grid-template-columns: 1fr; gap: 14px; }',
      '  .dl-card-media.ratio-reel { aspect-ratio: 9 / 13; max-height: 56vh; }',
      '  .dl-card-body { padding: 12px; gap: 8px; }',
      '}',
      '.dl-legacy-hidden { display: none !important; }'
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

  // Group IG rows: single posts stay 1 card; carousel slides of same day/content_id merge into 1 multi-slide card!
  function buildIgPosts(rows) {
    const posts = [];
    const carouselGroups = new Map();

    rows.forEach((r) => {
      const kind = classifyRow(r);
      if (kind === 'ig-single') {
        posts.push({
          type: 'ig-single',
          drop_date: r.drop_date,
          slot_label: 'สล็อต ' + r.slot_number,
          title: r.title || 'โพสต์ IG เดี่ยว',
          caption: r.caption_ready || r.body || '',
          slides: [r],
          ids: [r.id],
          status: r.status
        });
      } else if (kind === 'ig-carousel') {
        const key = r.drop_date + '::' + (r.content_id || 'carousel');
        if (!carouselGroups.has(key)) {
          carouselGroups.set(key, []);
        }
        carouselGroups.get(key).push(r);
      }
    });

    carouselGroups.forEach((groupRows) => {
      groupRows.sort((a, b) => (a.slot_number || 0) - (b.slot_number || 0));
      const first = groupRows[0];
      const allPosted = groupRows.every((x) => x.status === 'posted');
      const cleanGroupTitle = String(first.title || 'โพสต์ IG ชุดหลายรูป')
        .replace(/\[IG ปัดซ้าย \d+\/\d+ • /g, '[IG ชุด ' + groupRows.length + ' รูป • ');
      posts.push({
        type: 'ig-carousel',
        drop_date: first.drop_date,
        slot_label: 'สล็อต ' + groupRows.map((x) => x.slot_number).join('-'),
        title: cleanGroupTitle,
        caption: first.caption_ready || first.body || '',
        slides: groupRows,
        ids: groupRows.map((x) => x.id),
        status: allPosted ? 'posted' : 'ready'
      });
    });

    // Sort: IG single first, then IG carousel
    posts.sort((a, b) => {
      if (a.drop_date !== b.drop_date) return String(b.drop_date).localeCompare(String(a.drop_date));
      const aMin = Math.min.apply(null, a.slides.map((s) => s.slot_number || 0));
      const bMin = Math.min.apply(null, b.slides.map((s) => s.slot_number || 0));
      return aMin - bMin;
    });
    return posts;
  }

  function buildFbCard(row) {
    const card = document.createElement('div');
    card.className = 'dl-card';
    const isPosted = row.status === 'posted';

    const media = document.createElement('div');
    media.className = 'dl-card-media ratio-sq';

    const kindBadge = document.createElement('div');
    kindBadge.className = 'dl-badge-kind';
    kindBadge.textContent = '📘 Facebook';
    media.appendChild(kindBadge);

    const statusBadge = document.createElement('div');
    statusBadge.className = 'dl-badge-status' + (isPosted ? ' posted' : '');
    statusBadge.textContent = isPosted ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
    media.appendChild(statusBadge);

    const img = document.createElement('img');
    img.src = row.image_url;
    img.alt = row.title || 'FB Post';
    media.appendChild(img);

    const body = document.createElement('div');
    body.className = 'dl-card-body';

    const meta = document.createElement('div');
    meta.className = 'dl-card-meta';
    meta.innerHTML = '<span>' + escapeHtml(row.drop_date || '') + ' • สล็อต ' + escapeHtml(row.slot_number) + '</span><span>โพสต์เดี่ยว</span>';

    const titleEl = document.createElement('div');
    titleEl.className = 'dl-card-title';
    titleEl.textContent = row.title || 'โพสต์ Facebook';

    const capEl = document.createElement('div');
    capEl.className = 'dl-card-caption';
    capEl.textContent = row.caption_ready || row.body || '(ไม่มีแคปชัน)';

    const actions = document.createElement('div');
    actions.className = 'dl-card-actions';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'dl-act-primary';
    dlBtn.textContent = '⬇ โหลดรูปภาพ (.JPG)';
    dlBtn.addEventListener('click', () => {
      triggerNativeDownload(row.image_url, (row.drop_date || 'fb') + '-slot-' + row.slot_number + '.jpg');
      dlBtn.textContent = '✅ กำลังโหลด...';
      setTimeout(() => { dlBtn.textContent = '⬇ โหลดรูปภาพ (.JPG)'; }, 1800);
    });

    const rowBtns = document.createElement('div');
    rowBtns.className = 'dl-act-row';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'dl-act-sec';
    copyBtn.textContent = '📋 ก๊อปแคปชัน';
    copyBtn.addEventListener('click', async () => {
      await copyTextToClipboard(row.caption_ready || row.body || '');
      copyBtn.textContent = '✅ คัดลอกแล้ว!';
      setTimeout(() => { copyBtn.textContent = '📋 ก๊อปแคปชัน'; }, 1800);
    });

    const markBtn = document.createElement('button');
    markBtn.type = 'button';
    markBtn.className = 'dl-act-sec' + (isPosted ? ' posted' : '');
    markBtn.textContent = isPosted ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
    markBtn.addEventListener('click', async () => {
      const next = row.status === 'posted' ? 'ready' : 'posted';
      markBtn.disabled = true;
      const ok = await updateRowsPostedStatus([row.id], next);
      markBtn.disabled = false;
      if (ok) {
        row.status = next;
        const p = next === 'posted';
        statusBadge.className = 'dl-badge-status' + (p ? ' posted' : '');
        statusBadge.textContent = p ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
        markBtn.className = 'dl-act-sec' + (p ? ' posted' : '');
        markBtn.textContent = p ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
      } else {
        alert('อัปเดตสถานะไม่สำเร็จ (กรุณาล็อกอินก่อนครับ)');
      }
    });

    rowBtns.appendChild(copyBtn);
    rowBtns.appendChild(markBtn);
    actions.appendChild(dlBtn);
    actions.appendChild(rowBtns);

    body.appendChild(meta);
    body.appendChild(titleEl);
    body.appendChild(capEl);
    body.appendChild(actions);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function buildIgCard(post) {
    const card = document.createElement('div');
    card.className = 'dl-card';
    const isMulti = post.slides.length > 1;
    let curIdx = 0;

    const media = document.createElement('div');
    media.className = 'dl-card-media ratio-ig';

    const kindBadge = document.createElement('div');
    kindBadge.className = 'dl-badge-kind';
    kindBadge.textContent = isMulti ? ('🎠 ชุด ' + post.slides.length + ' รูป (1/' + post.slides.length + ')') : '📸 IG โพสต์เดี่ยว';
    media.appendChild(kindBadge);

    const isPosted = post.status === 'posted';
    const statusBadge = document.createElement('div');
    statusBadge.className = 'dl-badge-status' + (isPosted ? ' posted' : '');
    statusBadge.textContent = isPosted ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
    media.appendChild(statusBadge);

    const img = document.createElement('img');
    img.src = post.slides[0].image_url;
    img.alt = post.title;
    media.appendChild(img);

    const dotEls = [];
    function showSlide(nextIdx) {
      curIdx = (nextIdx + post.slides.length) % post.slides.length;
      img.src = post.slides[curIdx].image_url;
      kindBadge.textContent = '🎠 ชุด ' + post.slides.length + ' รูป (' + (curIdx + 1) + '/' + post.slides.length + ')';
      dotEls.forEach((d, i) => d.classList.toggle('active', i === curIdx));
    }

    if (isMulti) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'dl-slide-nav prev';
      prevBtn.textContent = '‹';
      prevBtn.addEventListener('click', () => showSlide(curIdx - 1));

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'dl-slide-nav next';
      nextBtn.textContent = '›';
      nextBtn.addEventListener('click', () => showSlide(curIdx + 1));

      const dotsWrap = document.createElement('div');
      dotsWrap.className = 'dl-slide-dots';
      post.slides.forEach((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'dl-slide-dot' + (i === 0 ? ' active' : '');
        dot.addEventListener('click', () => showSlide(i));
        dotEls.push(dot);
        dotsWrap.appendChild(dot);
      });

      media.appendChild(prevBtn);
      media.appendChild(nextBtn);
      media.appendChild(dotsWrap);
    }

    const body = document.createElement('div');
    body.className = 'dl-card-body';

    const meta = document.createElement('div');
    meta.className = 'dl-card-meta';
    meta.innerHTML = '<span>' + escapeHtml(post.drop_date || '') + ' • ' + escapeHtml(post.slot_label) + '</span><span>' + (isMulti ? '1 โพสต์ • แคปชันเดียว' : 'โพสต์เดี่ยว 4:5') + '</span>';

    const titleEl = document.createElement('div');
    titleEl.className = 'dl-card-title';
    titleEl.textContent = post.title;

    const capEl = document.createElement('div');
    capEl.className = 'dl-card-caption';
    capEl.textContent = post.caption || '(ไม่มีแคปชัน)';

    const actions = document.createElement('div');
    actions.className = 'dl-card-actions';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'dl-act-primary';
    dlBtn.textContent = isMulti ? ('⬇ โหลดครบทั้งชุด (' + post.slides.length + ' รูป)') : '⬇ โหลดรูปภาพ (.JPG)';
    dlBtn.addEventListener('click', () => {
      if (!isMulti) {
        triggerNativeDownload(post.slides[0].image_url, (post.drop_date || 'ig') + '-single.jpg');
      } else {
        post.slides.forEach((s, idx) => {
          setTimeout(() => {
            triggerNativeDownload(s.image_url, (post.drop_date || 'ig') + '-carousel-' + (idx + 1) + '.jpg');
          }, idx * 450);
        });
      }
      const orig = dlBtn.textContent;
      dlBtn.textContent = '✅ กำลังโหลด...';
      setTimeout(() => { dlBtn.textContent = orig; }, 2200);
    });

    const rowBtns = document.createElement('div');
    rowBtns.className = 'dl-act-row';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'dl-act-sec';
    copyBtn.textContent = '📋 ก๊อปแคปชันเดียว';
    copyBtn.addEventListener('click', async () => {
      await copyTextToClipboard(post.caption || '');
      copyBtn.textContent = '✅ คัดลอกแล้ว!';
      setTimeout(() => { copyBtn.textContent = '📋 ก๊อปแคปชันเดียว'; }, 1800);
    });

    const markBtn = document.createElement('button');
    markBtn.type = 'button';
    markBtn.className = 'dl-act-sec' + (isPosted ? ' posted' : '');
    markBtn.textContent = isPosted ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
    markBtn.addEventListener('click', async () => {
      const next = post.status === 'posted' ? 'ready' : 'posted';
      markBtn.disabled = true;
      const ok = await updateRowsPostedStatus(post.ids, next);
      markBtn.disabled = false;
      if (ok) {
        post.status = next;
        post.slides.forEach((s) => { s.status = next; });
        const p = next === 'posted';
        statusBadge.className = 'dl-badge-status' + (p ? ' posted' : '');
        statusBadge.textContent = p ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
        markBtn.className = 'dl-act-sec' + (p ? ' posted' : '');
        markBtn.textContent = p ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
      } else {
        alert('อัปเดตสถานะไม่สำเร็จ (กรุณาล็อกอินก่อนครับ)');
      }
    });

    rowBtns.appendChild(copyBtn);
    rowBtns.appendChild(markBtn);
    actions.appendChild(dlBtn);
    actions.appendChild(rowBtns);

    body.appendChild(meta);
    body.appendChild(titleEl);
    body.appendChild(capEl);
    body.appendChild(actions);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function buildReelCard(row) {
    const card = document.createElement('div');
    card.className = 'dl-card';
    const isPosted = row.status === 'posted';

    const media = document.createElement('div');
    media.className = 'dl-card-media ratio-reel';

    const kindBadge = document.createElement('div');
    kindBadge.className = 'dl-badge-kind';
    kindBadge.textContent = '🎬 Reels .MP4';
    media.appendChild(kindBadge);

    const statusBadge = document.createElement('div');
    statusBadge.className = 'dl-badge-status' + (isPosted ? ' posted' : '');
    statusBadge.textContent = isPosted ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
    media.appendChild(statusBadge);

    if (row.image_url) {
      const coverImg = document.createElement('img');
      coverImg.src = row.image_url;
      coverImg.alt = row.title || 'Reel Cover';
      media.appendChild(coverImg);
    }

    const playOverlay = document.createElement('div');
    playOverlay.className = 'dl-play-overlay';
    playOverlay.title = 'กดเพื่อเล่นคลิปวิดีโอพร้อมเสียง';
    playOverlay.innerHTML = '<div class="dl-play-circle">▶</div>';
    playOverlay.addEventListener('click', async () => {
      playOverlay.innerHTML = '<div style="color:#fff;font-size:13px;background:rgba(0,0,0,0.72);padding:8px 14px;border-radius:999px;">⏳ กำลังโหลดวิดีโอ...</div>';
      const info = await resolveMp4FromCoverUrl(row.image_url);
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
    body.className = 'dl-card-body';

    const meta = document.createElement('div');
    meta.className = 'dl-card-meta';
    meta.innerHTML = '<span>' + escapeHtml(row.drop_date || '') + ' • สล็อต ' + escapeHtml(row.slot_number) + '</span><span>9:16 Full HD</span>';

    const titleEl = document.createElement('div');
    titleEl.className = 'dl-card-title';
    titleEl.textContent = row.title || ('Reels สล็อต ' + row.slot_number);

    const capEl = document.createElement('div');
    capEl.className = 'dl-card-caption';
    capEl.textContent = row.caption_ready || row.body || '(ไม่มีแคปชัน)';

    const actions = document.createElement('div');
    actions.className = 'dl-card-actions';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'dl-act-primary';
    dlBtn.textContent = '⬇ ดาวน์โหลดวิดีโอ .MP4';
    dlBtn.addEventListener('click', async () => {
      dlBtn.disabled = true;
      const orig = dlBtn.textContent;
      dlBtn.textContent = '⏳ กำลังเตรียมไฟล์ .MP4...';
      try {
        const info = await resolveMp4FromCoverUrl(row.image_url);
        if (!info) throw new Error('ไม่พบไฟล์ .mp4 ใน Supabase Storage');
        triggerNativeDownload(info.url, info.filename);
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
    copyBtn.textContent = '📋 ก๊อปแคปชัน';
    copyBtn.addEventListener('click', async () => {
      await copyTextToClipboard(row.caption_ready || row.body || '');
      copyBtn.textContent = '✅ คัดลอกแล้ว!';
      setTimeout(() => { copyBtn.textContent = '📋 ก๊อปแคปชัน'; }, 1800);
    });

    const markBtn = document.createElement('button');
    markBtn.type = 'button';
    markBtn.className = 'dl-act-sec' + (isPosted ? ' posted' : '');
    markBtn.textContent = isPosted ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
    markBtn.addEventListener('click', async () => {
      const next = row.status === 'posted' ? 'ready' : 'posted';
      markBtn.disabled = true;
      const ok = await updateRowsPostedStatus([row.id], next);
      markBtn.disabled = false;
      if (ok) {
        row.status = next;
        const p = next === 'posted';
        statusBadge.className = 'dl-badge-status' + (p ? ' posted' : '');
        statusBadge.textContent = p ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
        markBtn.className = 'dl-act-sec' + (p ? ' posted' : '');
        markBtn.textContent = p ? '✓ โพสต์แล้ว' : 'ติ๊กโพสต์แล้ว';
      } else {
        alert('อัปเดตสถานะไม่สำเร็จ (กรุณาล็อกอินก่อนครับ)');
      }
    });

    rowBtns.appendChild(copyBtn);
    rowBtns.appendChild(markBtn);
    actions.appendChild(dlBtn);
    actions.appendChild(rowBtns);

    body.appendChild(meta);
    body.appendChild(titleEl);
    body.appendChild(capEl);
    body.appendChild(actions);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function hideLegacyFlatGrid(hubEl) {
    if (!hubEl || !hasLoadedOnce || allDailyRows.length === 0) return;
    let sib = hubEl.nextElementSibling;
    while (sib) {
      if (sib.querySelector && sib.querySelector('img[src*="quote-images"]')) {
        sib.classList.add('dl-legacy-hidden');
      }
      sib = sib.nextElementSibling;
    }
  }

  function renderHub(hub) {
    hub.classList.toggle('dl-dark', isDarkMode());

    const dates = [];
    for (let i = 0; i < allDailyRows.length; i++) {
      const d = allDailyRows[i].drop_date;
      if (d && !dates.includes(d)) dates.push(d);
    }
    if (!selectedDate || (selectedDate !== 'all' && !dates.includes(selectedDate))) {
      selectedDate = dates[0] || 'all';
    }

    const byDate = selectedDate === 'all'
      ? allDailyRows
      : allDailyRows.filter((r) => r.drop_date === selectedDate);

    const fbAll = byDate.filter((r) => classifyRow(r) === 'fb');
    const igAll = buildIgPosts(byDate.filter((r) => {
      const k = classifyRow(r);
      return k === 'ig-single' || k === 'ig-carousel';
    }));
    const reelsAll = byDate.filter((r) => classifyRow(r) === 'reels');

    function applyStatus(list) {
      if (statusFilter === 'ready') return list.filter((x) => x.status !== 'posted');
      if (statusFilter === 'posted') return list.filter((x) => x.status === 'posted');
      return list;
    }

    const fbList = applyStatus(fbAll);
    const igList = applyStatus(igAll);
    const reelsList = applyStatus(reelsAll);

    hub.innerHTML = '';

    // 1) 3 Big Platform Tabs
    const tabsBar = document.createElement('div');
    tabsBar.className = 'dl-tabs-bar';

    const tabDefs = [
      { id: 'fb',    icon: '📘', name: 'Facebook',  count: fbList.length,    unit: 'โพสต์' },
      { id: 'ig',    icon: '📸', name: 'Instagram', count: igList.length,    unit: 'โพสต์' },
      { id: 'reels', icon: '🎬', name: 'Reels',     count: reelsList.length, unit: 'คลิป' }
    ];

    tabDefs.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dl-tab-btn' + (activeTab === t.id ? ' active' : '');
      btn.innerHTML =
        '<span class="dl-tab-main"><span class="dl-tab-icon">' + t.icon + '</span><span class="dl-tab-name">' + t.name + '</span></span>' +
        '<span class="dl-tab-count">' + t.count + ' ' + t.unit + '</span>';
      btn.addEventListener('click', () => {
        activeTab = t.id;
        renderHub(hub);
      });
      tabsBar.appendChild(btn);
    });
    hub.appendChild(tabsBar);

    // 2) Controls bar (Date + Status Filter + Refresh)
    const controls = document.createElement('div');
    controls.className = 'dl-hub-controls';

    const left = document.createElement('div');
    left.className = 'dl-hub-left';

    const sel = document.createElement('select');
    sel.className = 'dl-select';
    const optAll = document.createElement('option');
    optAll.value = 'all';
    optAll.textContent = '📅 ทุกวัน';
    if (selectedDate === 'all') optAll.selected = true;
    sel.appendChild(optAll);
    dates.forEach((d, i) => {
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = (i === 0 ? 'ล่าสุด: ' : '') + d;
      if (d === selectedDate) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => {
      selectedDate = sel.value;
      renderHub(hub);
    });
    left.appendChild(sel);

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'dl-ctl-btn';
    refreshBtn.textContent = '🔄 รีเฟรช';
    refreshBtn.addEventListener('click', () => loadAndRenderHub(true));
    left.appendChild(refreshBtn);

    const right = document.createElement('div');
    right.className = 'dl-hub-right';

    [
      { id: 'all', label: 'ทั้งหมด' },
      { id: 'ready', label: 'พร้อมโพสต์' },
      { id: 'posted', label: 'โพสต์แล้ว' }
    ].forEach((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dl-ctl-btn' + (statusFilter === f.id ? ' active-pill' : '');
      b.textContent = f.label;
      b.addEventListener('click', () => {
        statusFilter = f.id;
        renderHub(hub);
      });
      right.appendChild(b);
    });

    controls.appendChild(left);
    controls.appendChild(right);
    hub.appendChild(controls);

    // 3) Cards Grid for Active Tab
    const grid = document.createElement('div');
    grid.className = 'dl-cards-grid';

    if (activeTab === 'fb') {
      if (fbList.length === 0) {
        grid.innerHTML = '<div style="font-size:13px;opacity:0.75;padding:10px 4px;">ไม่มีโพสต์ Facebook ในตัวกรองนี้</div>';
      } else {
        fbList.forEach((r) => grid.appendChild(buildFbCard(r)));
      }
    } else if (activeTab === 'ig') {
      if (igList.length === 0) {
        grid.innerHTML = '<div style="font-size:13px;opacity:0.75;padding:10px 4px;">ไม่มีโพสต์ Instagram ในตัวกรองนี้</div>';
      } else {
        igList.forEach((p) => grid.appendChild(buildIgCard(p)));
      }
    } else {
      if (reelsList.length === 0) {
        grid.innerHTML = '<div style="font-size:13px;opacity:0.75;padding:10px 4px;">ไม่มีคลิป Reels ในตัวกรองนี้</div>';
      } else {
        reelsList.forEach((r) => grid.appendChild(buildReelCard(r)));
      }
    }

    hub.appendChild(grid);
    hideLegacyFlatGrid(hub);
  }

  function findHeaderAnchor() {
    const allEls = Array.from(document.querySelectorAll('h1, h2, h3, div, p'));
    const heading = allEls.find((el) => {
      if (el.children.length > 0) return false;
      const t = cleanText(el.textContent);
      return t.includes('คิวภาพคอนเทนต์อัตโนมัติรายวัน');
    });
    if (!heading) return null;

    let box = heading.parentElement;
    for (let step = 0; step < 5 && box && box.parentElement; step++) {
      const txt = box.textContent || '';
      if (txt.includes('ความคืบหน้าวันนี้') && (txt.includes('ทั้งหมด') || txt.includes('พร้อมโพสต์'))) {
        return box;
      }
      box = box.parentElement;
    }
    return heading.parentElement;
  }

  async function loadAndRenderHub(forceReload) {
    let hub = document.getElementById('dl-daily-3tab-hub');
    if (!hub) {
      const headerCard = findHeaderAnchor();
      if (!headerCard) return;
      hub = document.createElement('section');
      hub.id = 'dl-daily-3tab-hub';
      headerCard.insertAdjacentElement('afterend', hub);
    }

    if (forceReload || !hasLoadedOnce) {
      if (isFetching) return;
      isFetching = true;
      hub.classList.toggle('dl-dark', isDarkMode());
      hub.innerHTML = '<div style="font-size:13px;opacity:0.75;">⏳ กำลังจัดหมวดหมู่โพสต์ Facebook • Instagram • คลิป Reels...</div>';
      if (forceReload) {
        folderCache.clear();
        mp4ResolveCache.clear();
      }
      allDailyRows = await fetchAllDailyDrops();
      hasLoadedOnce = true;
      isFetching = false;
    }

    renderHub(hub);
  }

  function runAll() {
    injectStyles();
    mountNativeReelMenus();
    const hub = document.getElementById('dl-daily-3tab-hub');
    if (!hub) {
      loadAndRenderHub(false);
    } else {
      hub.classList.toggle('dl-dark', isDarkMode());
      hideLegacyFlatGrid(hub);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runAll);
  } else {
    runAll();
  }

  const observer = new MutationObserver(() => runAll());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(() => loadAndRenderHub(true), 1200);
})();
