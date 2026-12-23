// Dear Life V8.0 Omnichannel Hub UI (FB + IG + Reels + TikTok + Calendar + DIY TikTok Studio)
window.DEARLIFE_SUPABASE_CONFIG = window.DEARLIFE_SUPABASE_CONFIG || {
  url: "https://thzjnghpcqbtsryuydxz.supabase.co",
  anonKey: "sb_publishable_ibU4TKtgXERsF2Odjj5QqQ_gQgmXkkG"
};

(function () {
  'use strict';

  const REEL_URL = './reel-studio.html';
  const TIKTOK_STUDIO_URL = './tiktok-studio.html';
  const AUDIO_TAGS = ['vo', 'vo-f', 'vo-m', 'rain', 'ocean', 'vinyl', 'forest', 'fireplace'];
  const FILM_SVG_INNER =
    '<rect x="2" y="4" width="20" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"></rect>' +
    '<polygon points="10,8.5 16,12 10,15.5" fill="currentColor" stroke="none"></polygon>';

  // Default Optimal Thai Posting Schedule (13 Posts/Day across 4 Channels)
  const DEFAULT_SCHEDULE = [
    { id: 'fb1', time: '07:30', channel: 'fb',    label: 'Facebook โพสต์ที่ 1 (เช้าเติมพลัง)',       matchSlots: [1],       tip: 'เปิดฟีดเช้าก่อนเข้างาน ยอดแชร์สูง' },
    { id: 'ig1', time: '08:30', channel: 'ig',    label: 'Instagram โพสต์เดี่ยวที่ 1 (4:5)',         matchSlots: [4],       tip: 'กลุ่มคนเช็ก IG ระหว่างเดินทาง' },
    { id: 'tt1', time: '11:30', channel: 'tiktok',label: 'TikTok รูปฟิล์ม #1 (แบ่งช่อง 2/3/4)',     matchSlots: [12],      tip: 'พักเที่ยงคนไถรูปสั้นและเซฟไว้อ่าน' },
    { id: 'rl1', time: '12:00', channel: 'reels', label: 'Reels คลิปที่ 1 (เสียงพากย์ผู้หญิง)',      matchSlots: [9],       tip: 'ยอดดูช่วงพักกลางวัน 12:00-13:00 น.' },
    { id: 'fb2', time: '12:30', channel: 'fb',    label: 'Facebook โพสต์ที่ 2 (พักเที่ยง)',         matchSlots: [2],       tip: 'ข้อความสั้นสะกิดใจระหว่างพักเที่ยง' },
    { id: 'ig2', time: '15:30', channel: 'ig',    label: 'Instagram โพสต์เดี่ยวที่ 2 (4:5)',         matchSlots: [5],       tip: 'ช่วงบ่ายแก่ง่วง คนไถฟีดพักสายตา' },
    { id: 'tt2', time: '17:30', channel: 'tiktok',label: 'TikTok คลิปที่ 1 (พากย์พอดแคสต์อินดี้)',   matchSlots: [14],      tip: 'ช่วงเลิกงาน 17:30-19:00 น. เปิดเสียงฟังดีมาก' },
    { id: 'rl2', time: '18:30', channel: 'reels', label: 'Reels คลิปที่ 2 (เสียงพากย์ผู้ชาย)',       matchSlots: [10],      tip: 'หลังเลิกงาน คนดู Reels นานขึ้น' },
    { id: 'ig3', time: '19:30', channel: 'ig',    label: 'Instagram โพสต์ชุด 3 รูป (ปัดซ้าย)',       matchSlots: [6, 7, 8], tip: 'Prime Time IG ยอดกดเซฟ Carousel สูงสุด' },
    { id: 'fb3', time: '20:00', channel: 'fb',    label: 'Facebook โพสต์ที่ 3 (ฮีลใจก่อนนอน)',      matchSlots: [3],       tip: 'ช่วงค่ำยอดคอมเมนต์และแชร์สูงสุดของ FB' },
    { id: 'tt3', time: '20:30', channel: 'tiktok',label: 'TikTok รูปฟิล์ม #2 (ภาพเดี่ยวมินิมอล)',     matchSlots: [13],      tip: 'ลงคู่เพลงชิลๆ ยอดรีโพสต์หน้าโปรไฟล์สูง' },
    { id: 'rl3', time: '21:00', channel: 'reels', label: 'Reels คลิปที่ 3 (ดนตรี + บรรยากาศล้วน)',   matchSlots: [11],      tip: 'ผ่อนคลายก่อนนอน ฟังดนตรีสบายตา' },
    { id: 'tt4', time: '21:30', channel: 'tiktok',label: 'TikTok คลิปที่ 2 (ฟิล์มมู้ด ใส่เพลงฮิตได้)', matchSlots: [15],      tip: 'ดึกสายอินดี้ 21:30-23:00 น. คนดูวนซ้ำเยอะ' }
  ];

  const WEEKLY_THEMES = [
    { day: 'จันทร์',   focus: 'เริ่มสัปดาห์ใหม่ • ปลุกไฟเบาๆ',   quota: 'FB 3 • IG 3 • Reels 3 • TikTok 4' },
    { day: 'อังคาร',   focus: 'การงาน • วินัย • การเงิน',         quota: 'FB 3 • IG 3 • Reels 3 • TikTok 4' },
    { day: 'พุธ',      focus: 'พักหายใจกลางสัปดาห์ • ฮีลใจ',      quota: 'FB 3 • IG 3 • Reels 3 • TikTok 4' },
    { day: 'พฤหัสบดี', focus: 'ความสัมพันธ์ • ขอบเขตใจ',          quota: 'FB 3 • IG 3 • Reels 3 • TikTok 4' },
    { day: 'ศุกร์',    focus: 'ปล่อยวาง • เหนื่อยมาทั้งอาทิตย์',    quota: 'FB 3 • IG 3 • Reels 3 • TikTok 4' },
    { day: 'เสาร์',    focus: 'วันว่างๆ • ฟิล์มอินดี้ • ธรรมชาติ', quota: 'FB 3 • IG 3 • Reels 3 • TikTok 4' },
    { day: 'อาทิตย์',  focus: 'ทบทวนตัวเอง • เตรียมใจสัปดาห์หน้า', quota: 'FB 3 • IG 3 • Reels 3 • TikTok 4' }
  ];

  const folderCache = new Map();
  const mp4ResolveCache = new Map();
  let allDailyRows = [];
  let activeTab = 'fb'; // 'fb' | 'ig' | 'reels' | 'tiktok' | 'calendar'
  let tiktokSubTab = 'queue'; // 'queue' | 'studio'
  let tiktokTypeFilter = 'all'; // 'all' | 'video' | 'photo'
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

  function loadCustomTimes() {
    try { return JSON.parse(localStorage.getItem('dearlife_schedule_times_v8') || '{}'); } catch (e) { return {}; }
  }

  function saveCustomTime(id, val) {
    const cur = loadCustomTimes();
    cur[id] = val;
    try { localStorage.setItem('dearlife_schedule_times_v8', JSON.stringify(cur)); } catch (e) {}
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
    if (style.startsWith('tiktok-video') || img.includes('tiktok-video')) return 'tiktok-video';
    if (style.startsWith('tiktok-photo') || img.includes('tiktok-photo')) return 'tiktok-photo';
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
        cfg.url + '/rest/v1/daily_drops?select=id,drop_date,slot_number,content_id,title,body,caption_ready,template_style,image_path,image_url,status&order=drop_date.desc,slot_number.asc&limit=260',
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
    if (document.getElementById('dl-v80-hub-styles')) return;
    const style = document.createElement('style');
    style.id = 'dl-v80-hub-styles';
    style.textContent = [
      '@media (max-width: 900px) {',
      '  .dl-bottom-nav-5 { display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important; align-items: center !important; gap: 2px !important; padding-left: 6px !important; padding-right: 6px !important; }',
      '  .dl-bottom-nav-5 > button, .dl-bottom-nav-5 > a { min-width: 0 !important; width: 100% !important; padding-left: 2px !important; padding-right: 2px !important; display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 3px !important; font-size: 11px !important; line-height: 1.2 !important; white-space: nowrap !important; overflow: hidden !important; }',
      '  .dl-bottom-nav-5 > button svg, .dl-bottom-nav-5 > a svg { width: 20px !important; height: 20px !important; flex-shrink: 0 !important; }',
      '}',
      '#dl-daily-3tab-hub { margin: 16px 0 36px; border-radius: 22px; padding: 18px; border: 1px solid rgba(200,90,50,0.28); background: rgba(255,255,255,0.92); backdrop-filter: blur(8px); box-shadow: 0 10px 28px rgba(0,0,0,0.06); font-family: "Kanit","Prompt",sans-serif; color: #221f1c; box-sizing: border-box; }',
      '#dl-daily-3tab-hub *, #dl-daily-3tab-hub *::before, #dl-daily-3tab-hub *::after { box-sizing: border-box; }',
      '#dl-daily-3tab-hub.dl-dark { background: rgba(22,25,34,0.94); border-color: rgba(229,193,88,0.26); color: #f4f4f5; }',
      '.dl-tabs-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; width: 100%; margin-bottom: 9px; }',
      '.dl-cal-banner-btn { width: 100%; border: 1px solid rgba(200,90,50,0.32); border-radius: 14px; padding: 10px 14px; background: rgba(200,90,50,0.08); color: #8c3a1d; font-family: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; transition: all 0.16s; }',
      '#dl-daily-3tab-hub.dl-dark .dl-cal-banner-btn { background: rgba(229,193,88,0.10); color: #f3d27a; border-color: rgba(229,193,88,0.28); }',
      '.dl-cal-banner-btn.active { background: linear-gradient(135deg, #2c7a5b, #1f5c44) !important; color: #ffffff !important; border-color: transparent !important; box-shadow: 0 6px 16px rgba(44,122,91,0.30); }',
      '.dl-tab-btn { min-width: 0; width: 100%; overflow: hidden; border: 1px solid rgba(120,110,100,0.22); border-radius: 15px; padding: 10px 8px; background: rgba(255,255,255,0.94); color: #3a342e; font-family: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; transition: all 0.16s; text-align: center; }',
      '.dl-tab-main { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; }',
      '.dl-tab-icon { font-size: 16px; line-height: 1; flex-shrink: 0; }',
      '.dl-tab-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.25; }',
      '#dl-daily-3tab-hub.dl-dark .dl-tab-btn { background: rgba(36,40,54,0.88); color: #e4e4e7; border-color: rgba(255,255,255,0.14); }',
      '.dl-tab-btn.active { background: linear-gradient(135deg, #c85a32, #a64623) !important; color: #ffffff !important; border-color: transparent !important; box-shadow: 0 6px 18px rgba(200,90,50,0.32); }',
      '.dl-tab-count { font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: rgba(0,0,0,0.08); white-space: nowrap; flex-shrink: 0; line-height: 1.3; }',
      '#dl-daily-3tab-hub.dl-dark .dl-tab-count { background: rgba(255,255,255,0.12); color: #f4f4f5; }',
      '.dl-tab-btn.active .dl-tab-count { background: rgba(255,255,255,0.24) !important; color: #fff !important; }',
      '.dl-subtabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; }',
      '.dl-subtab-btn { border: 1px solid rgba(120,110,100,0.24); border-radius: 12px; padding: 10px 8px; background: rgba(255,255,255,0.85); color: inherit; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }',
      '#dl-daily-3tab-hub.dl-dark .dl-subtab-btn { background: rgba(36,40,54,0.85); border-color: rgba(255,255,255,0.15); }',
      '.dl-subtab-btn.active { background: #18181b !important; color: #fff !important; border-color: #18181b !important; }',
      '#dl-daily-3tab-hub.dl-dark .dl-subtab-btn.active { background: #e5c158 !important; color: #18181b !important; border-color: #e5c158 !important; }',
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
      '.dl-studio-frame { width: 100%; height: 920px; border: 1px solid rgba(120,110,100,0.22); border-radius: 16px; background: transparent; }',
      '.dl-cal-section { display: flex; flex-direction: column; gap: 16px; }',
      '.dl-cal-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }',
      '.dl-cal-stat { padding: 12px; border-radius: 14px; border: 1px solid rgba(120,110,100,0.20); background: rgba(255,255,255,0.75); text-align: center; }',
      '#dl-daily-3tab-hub.dl-dark .dl-cal-stat { background: rgba(34,38,52,0.85); border-color: rgba(255,255,255,0.12); }',
      '.dl-timeline { display: flex; flex-direction: column; gap: 8px; }',
      '.dl-tl-row { display: grid; grid-template-columns: 82px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 13px; border: 1px solid rgba(120,110,100,0.18); background: rgba(255,255,255,0.82); }',
      '#dl-daily-3tab-hub.dl-dark .dl-tl-row { background: rgba(30,34,46,0.86); border-color: rgba(255,255,255,0.10); }',
      '.dl-tl-row.done { border-color: rgba(44,122,91,0.45); background: rgba(44,122,91,0.08); }',
      '.dl-time-inp { width: 78px; padding: 5px 6px; border-radius: 8px; border: 1px solid rgba(120,110,100,0.26); background: transparent; color: inherit; font-family: inherit; font-size: 13px; font-weight: 700; text-align: center; }',
      '.dl-week-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 9px; }',
      '.dl-week-card { padding: 11px; border-radius: 13px; border: 1px solid rgba(120,110,100,0.20); background: rgba(255,255,255,0.78); }',
      '#dl-daily-3tab-hub.dl-dark .dl-week-card { background: rgba(30,34,46,0.86); border-color: rgba(255,255,255,0.12); }',
      '.dl-hist-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; }',
      '.dl-hist-pill { padding: 9px 10px; border-radius: 11px; border: 1px solid rgba(120,110,100,0.20); text-align: center; font-size: 12px; cursor: pointer; background: rgba(255,255,255,0.75); }',
      '#dl-daily-3tab-hub.dl-dark .dl-hist-pill { background: rgba(30,34,46,0.86); }',
      '@media (max-width: 640px) {',
      '  #dl-daily-3tab-hub { margin: 10px 0 116px; padding: 12px; border-radius: 18px; }',
      '  .dl-tabs-grid { grid-template-columns: 1fr 1fr; gap: 7px; }',
      '  .dl-tab-btn { flex-direction: row; justify-content: space-between; padding: 10px 10px; border-radius: 13px; font-size: 13px; }',
      '  .dl-cal-banner-btn { font-size: 12.5px; padding: 10px 12px; }',
      '  .dl-cal-summary { grid-template-columns: 1fr 1fr; }',
      '  .dl-tl-row { grid-template-columns: 74px minmax(0, 1fr); gap: 8px; }',
      '  .dl-tl-act { grid-column: 1 / -1; display: flex; justify-content: flex-end; }',
      '  .dl-hub-controls { flex-direction: column; align-items: stretch; gap: 8px; margin-bottom: 14px; }',
      '  .dl-hub-left { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; width: 100%; }',
      '  .dl-hub-left .dl-select { width: 100%; min-width: 0; }',
      '  .dl-hub-right { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; width: 100%; }',
      '  .dl-hub-right .dl-ctl-btn { width: 100%; padding: 0 4px; font-size: 12.5px; }',
      '  .dl-cards-grid { grid-template-columns: 1fr; gap: 14px; }',
      '  .dl-card-media.ratio-reel { aspect-ratio: 9 / 13; max-height: 56vh; }',
      '  .dl-card-body { padding: 12px; gap: 8px; }',
      '  .dl-studio-frame { height: 1180px; }',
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

  function buildClonedReelButton(sourceBtn, newId, newLabel, targetUrl) {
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
      window.location.href = targetUrl;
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
        const reelMobileBtn = buildClonedReelButton(mobilePhotoBtn, 'dl-nav-reel-mobile', 'สร้างคลิป', REEL_URL);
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
        const reelDesktopBtn = buildClonedReelButton(desktopPhotoBtn, 'dl-nav-reel-desktop', 'สตูดิโอสร้างคลิป', REEL_URL);
        const ttDesktopBtn = buildClonedReelButton(desktopPhotoBtn, 'dl-nav-tiktok-desktop', 'สตูดิโอ TikTok', TIKTOK_STUDIO_URL);
        desktopPhotoBtn.insertAdjacentElement('afterend', reelDesktopBtn);
        reelDesktopBtn.insertAdjacentElement('afterend', ttDesktopBtn);
      }
    }
  }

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
        if (!carouselGroups.has(key)) carouselGroups.set(key, []);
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

    posts.sort((a, b) => {
      if (a.drop_date !== b.drop_date) return String(b.drop_date).localeCompare(String(a.drop_date));
      const aMin = Math.min.apply(null, a.slides.map((s) => s.slot_number || 0));
      const bMin = Math.min.apply(null, b.slides.map((s) => s.slot_number || 0));
      return aMin - bMin;
    });
    return posts;
  }

  function buildSimpleImageCard(row, badgeText, ratioClass, prefixName) {
    const card = document.createElement('div');
    card.className = 'dl-card';
    const isPosted = row.status === 'posted';

    const media = document.createElement('div');
    media.className = 'dl-card-media ' + ratioClass;

    const kindBadge = document.createElement('div');
    kindBadge.className = 'dl-badge-kind';
    kindBadge.textContent = badgeText;
    media.appendChild(kindBadge);

    const statusBadge = document.createElement('div');
    statusBadge.className = 'dl-badge-status' + (isPosted ? ' posted' : '');
    statusBadge.textContent = isPosted ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
    media.appendChild(statusBadge);

    const img = document.createElement('img');
    img.src = row.image_url;
    img.alt = row.title || badgeText;
    media.appendChild(img);

    const body = document.createElement('div');
    body.className = 'dl-card-body';

    const meta = document.createElement('div');
    meta.className = 'dl-card-meta';
    meta.innerHTML = '<span>' + escapeHtml(row.drop_date || '') + ' • สล็อต ' + escapeHtml(row.slot_number) + '</span><span>' + (ratioClass === 'ratio-reel' ? '9:16 TikTok Photo' : 'โพสต์เดี่ยว') + '</span>';

    const titleEl = document.createElement('div');
    titleEl.className = 'dl-card-title';
    titleEl.textContent = row.title || badgeText;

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
      triggerNativeDownload(row.image_url, (row.drop_date || prefixName) + '-' + prefixName + '-slot-' + row.slot_number + '.jpg');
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

  function buildVideoCard(row, badgeText) {
    const card = document.createElement('div');
    card.className = 'dl-card';
    const isPosted = row.status === 'posted';

    const media = document.createElement('div');
    media.className = 'dl-card-media ratio-reel';

    const kindBadge = document.createElement('div');
    kindBadge.className = 'dl-badge-kind';
    kindBadge.textContent = badgeText;
    media.appendChild(kindBadge);

    const statusBadge = document.createElement('div');
    statusBadge.className = 'dl-badge-status' + (isPosted ? ' posted' : '');
    statusBadge.textContent = isPosted ? '✅ โพสต์แล้ว' : '⚡ พร้อมโพสต์';
    media.appendChild(statusBadge);

    if (row.image_url) {
      const coverImg = document.createElement('img');
      coverImg.src = row.image_url;
      coverImg.alt = row.title || badgeText;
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
    titleEl.textContent = row.title || (badgeText + ' สล็อต ' + row.slot_number);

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

  function renderCalendarView(hub, dates) {
    const wrap = document.createElement('div');
    wrap.className = 'dl-cal-section';

    const latestDate = dates[0] || '';
    const todayRows = allDailyRows.filter((r) => r.drop_date === latestDate);
    const customTimes = loadCustomTimes();

    const slotMap = new Map();
    todayRows.forEach((r) => slotMap.set(r.slot_number, r));

    let doneScheduleCount = 0;
    const timelineHtmlRows = DEFAULT_SCHEDULE.map((item) => {
      const matched = item.matchSlots.map((s) => slotMap.get(s)).filter(Boolean);
      const isReady = matched.length > 0;
      const isDone = isReady && matched.every((r) => r.status === 'posted');
      if (isDone) doneScheduleCount++;
      const tVal = customTimes[item.id] || item.time;
      return { item, isReady, isDone, tVal };
    });

    // 1) Daily Channel Quota Summary
    const sumGrid = document.createElement('div');
    sumGrid.className = 'dl-cal-summary';
    [
      { icon: '📘', title: 'Facebook',  val: '3 โพสต์/วัน', sub: '07:30 • 12:30 • 20:00' },
      { icon: '📸', title: 'Instagram', val: '3 โพสต์/วัน', sub: '2 เดี่ยว + 1 ชุด(3 รูป)' },
      { icon: '🎬', title: 'Reels',     val: '3 คลิป/วัน',  sub: 'หญิง 1 • ชาย 1 • ดนตรี 1' },
      { icon: '🎵', title: 'TikTok',    val: '4 โพสต์/วัน', sub: '2 รูปฟิล์ม + 2 คลิปอินดี้' }
    ].forEach((s) => {
      const box = document.createElement('div');
      box.className = 'dl-cal-stat';
      box.innerHTML =
        '<div style="font-size:20px;">' + s.icon + '</div>' +
        '<div style="font-size:13px;font-weight:700;margin-top:2px;">' + s.title + '</div>' +
        '<div style="font-size:14px;font-weight:700;color:#c85a32;">' + s.val + '</div>' +
        '<div style="font-size:11px;opacity:0.74;margin-top:2px;">' + s.sub + '</div>';
      sumGrid.appendChild(box);
    });
    wrap.appendChild(sumGrid);

    // 2) Live Daily Posting Timeline (Editable Times + Jump to Tab)
    const tlTitle = document.createElement('div');
    tlTitle.style.cssText = 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:14.5px;font-weight:700;';
    tlTitle.innerHTML =
      '<span>⏰ ตารางเวลาโพสต์ประจำวัน (' + escapeHtml(latestDate || 'วันนี้') + ') — รวม 13 โพสต์/วัน</span>' +
      '<span style="font-size:12.5px;color:#2c7a5b;">เสร็จแล้ว ' + doneScheduleCount + ' / ' + DEFAULT_SCHEDULE.length + ' คิว (แตะเวลาเพื่อแก้ไขได้)</span>';
    wrap.appendChild(tlTitle);

    const tlList = document.createElement('div');
    tlList.className = 'dl-timeline';
    timelineHtmlRows.forEach(({ item, isReady, isDone, tVal }) => {
      const row = document.createElement('div');
      row.className = 'dl-tl-row' + (isDone ? ' done' : '');

      const timeInp = document.createElement('input');
      timeInp.type = 'time';
      timeInp.className = 'dl-time-inp';
      timeInp.value = tVal;
      timeInp.addEventListener('change', () => saveCustomTime(item.id, timeInp.value));

      const info = document.createElement('div');
      info.innerHTML =
        '<div style="font-size:13.5px;font-weight:700;">' + escapeHtml(item.label) + '</div>' +
        '<div style="font-size:11.5px;opacity:0.75;">' + escapeHtml(item.tip) + '</div>';

      const act = document.createElement('div');
      act.className = 'dl-tl-act';
      act.style.cssText = 'display:flex;align-items:center;gap:6px;';

      const badge = document.createElement('span');
      badge.style.cssText = 'font-size:11.5px;font-weight:700;padding:4px 9px;border-radius:999px;' +
        (isDone ? 'background:#2c7a5b;color:#fff;' : (isReady ? 'background:rgba(200,90,50,0.14);color:#c85a32;' : 'background:rgba(120,110,100,0.15);opacity:0.75;'));
      badge.textContent = isDone ? '✅ โพสต์แล้ว' : (isReady ? '⚡ พร้อมโพสต์' : '⏳ รอรอบสร้าง');

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'dl-act-sec';
      goBtn.textContent = 'ไปที่โพสต์ →';
      goBtn.addEventListener('click', () => {
        activeTab = item.channel;
        if (item.channel === 'tiktok') tiktokSubTab = 'queue';
        selectedDate = latestDate || 'all';
        renderHub(hub);
      });

      act.appendChild(badge);
      act.appendChild(goBtn);

      row.appendChild(timeInp);
      row.appendChild(info);
      row.appendChild(act);
      tlList.appendChild(row);
    });
    wrap.appendChild(tlList);

    // 3) 7-Day Weekly Content Calendar
    const wkTitle = document.createElement('div');
    wkTitle.style.cssText = 'font-size:14.5px;font-weight:700;margin-top:6px;';
    wkTitle.textContent = '🗓️ ปฏิทินธีมคอนเทนต์รายสัปดาห์ (จันทร์ – อาทิตย์)';
    wrap.appendChild(wkTitle);

    const wkGrid = document.createElement('div');
    wkGrid.className = 'dl-week-grid';
    WEEKLY_THEMES.forEach((w) => {
      const wc = document.createElement('div');
      wc.className = 'dl-week-card';
      wc.innerHTML =
        '<div style="font-size:13px;font-weight:700;color:#c85a32;">วัน' + w.day + '</div>' +
        '<div style="font-size:12px;font-weight:600;margin:4px 0;">' + w.focus + '</div>' +
        '<div style="font-size:11px;opacity:0.74;">' + w.quota + '</div>';
      wkGrid.appendChild(wc);
    });
    wrap.appendChild(wkGrid);

    // 4) 14-Day History Consistency Tracker
    if (dates.length > 0) {
      const hTitle = document.createElement('div');
      hTitle.style.cssText = 'font-size:14.5px;font-weight:700;margin-top:6px;';
      hTitle.textContent = '📊 ปฏิทินความสม่ำเสมอย้อนหลัง (กดวันที่เพื่อดูคิววันนั้น)';
      wrap.appendChild(hTitle);

      const hGrid = document.createElement('div');
      hGrid.className = 'dl-hist-grid';
      dates.slice(0, 14).forEach((d) => {
        const dRows = allDailyRows.filter((r) => r.drop_date === d);
        const postedCnt = dRows.filter((r) => r.status === 'posted').length;
        const pill = document.createElement('div');
        pill.className = 'dl-hist-pill';
        if (postedCnt > 0 && postedCnt === dRows.length) {
          pill.style.borderColor = '#2c7a5b';
        }
        pill.innerHTML =
          '<div style="font-weight:700;">' + escapeHtml(d) + '</div>' +
          '<div style="font-size:11.5px;margin-top:2px;color:' + (postedCnt === dRows.length ? '#2c7a5b' : '#c85a32') + ';font-weight:700;">โพสต์แล้ว ' + postedCnt + '/' + dRows.length + '</div>';
        pill.addEventListener('click', () => {
          selectedDate = d;
          activeTab = 'fb';
          renderHub(hub);
        });
        hGrid.appendChild(pill);
      });
      wrap.appendChild(hGrid);
    }

    return wrap;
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
    const dark = isDarkMode();
    hub.classList.toggle('dl-dark', dark);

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
    const tiktokAll = byDate.filter((r) => {
      const k = classifyRow(r);
      return k === 'tiktok-video' || k === 'tiktok-photo';
    });

    function applyStatus(list) {
      if (statusFilter === 'ready') return list.filter((x) => x.status !== 'posted');
      if (statusFilter === 'posted') return list.filter((x) => x.status === 'posted');
      return list;
    }

    const fbList = applyStatus(fbAll);
    const igList = applyStatus(igAll);
    const reelsList = applyStatus(reelsAll);
    const tiktokList = applyStatus(tiktokAll);

    hub.innerHTML = '';

    // 1) 4 Platform Tabs (2x2 on mobile, 4-col on desktop — ZERO overlap!)
    const tabsGrid = document.createElement('div');
    tabsGrid.className = 'dl-tabs-grid';

    const tabDefs = [
      { id: 'fb',     icon: '📘', name: 'Facebook',  count: fbList.length,     unit: 'โพสต์' },
      { id: 'ig',     icon: '📸', name: 'Instagram', count: igList.length,     unit: 'โพสต์' },
      { id: 'reels',  icon: '🎬', name: 'Reels',     count: reelsList.length,  unit: 'คลิป' },
      { id: 'tiktok', icon: '🎵', name: 'TikTok',    count: tiktokList.length, unit: 'รายการ' }
    ];

    tabDefs.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dl-tab-btn' + (activeTab === t.id ? ' active' : '');
      btn.innerHTML =
        '<span class="dl-tab-main"><span class="dl-tab-icon">' + t.icon + '</span><span class="dl-tab-name">' + t.name + '</span></span>' +
        '<span class="dl-tab-count">' + t.count + '</span>';
      btn.addEventListener('click', () => {
        activeTab = t.id;
        renderHub(hub);
      });
      tabsGrid.appendChild(btn);
    });
    hub.appendChild(tabsGrid);

    // 2) Full-Width Calendar & Schedule Banner Button
    const calBtn = document.createElement('button');
    calBtn.type = 'button';
    calBtn.className = 'dl-cal-banner-btn' + (activeTab === 'calendar' ? ' active' : '');
    calBtn.innerHTML = '<span>📅 ปฏิทิน & ตารางเวลาโพสต์ (FB • IG • Reels • TikTok)</span><span style="font-size:12px;">13 โพสต์/วัน →</span>';
    calBtn.addEventListener('click', () => {
      activeTab = 'calendar';
      renderHub(hub);
    });
    hub.appendChild(calBtn);

    // Calendar View
    if (activeTab === 'calendar') {
      hub.appendChild(renderCalendarView(hub, dates));
      hideLegacyFlatGrid(hub);
      return;
    }

    // TikTok Sub-Tab Switcher (Auto Queue vs Built-in DIY Creator Studio!)
    if (activeTab === 'tiktok') {
      const subBar = document.createElement('div');
      subBar.className = 'dl-subtabs';

      const bQueue = document.createElement('button');
      bQueue.type = 'button';
      bQueue.className = 'dl-subtab-btn' + (tiktokSubTab === 'queue' ? ' active' : '');
      bQueue.textContent = '📥 คิวอัตโนมัติ (2 คลิป + 2 รูป)';
      bQueue.addEventListener('click', () => { tiktokSubTab = 'queue'; renderHub(hub); });

      const bStudio = document.createElement('button');
      bStudio.type = 'button';
      bStudio.className = 'dl-subtab-btn' + (tiktokSubTab === 'studio' ? ' active' : '');
      bStudio.textContent = '🎨 สร้างภาพ / ตัดต่อคลิปเอง';
      bStudio.addEventListener('click', () => { tiktokSubTab = 'studio'; renderHub(hub); });

      subBar.appendChild(bQueue);
      subBar.appendChild(bStudio);
      hub.appendChild(subBar);

      if (tiktokSubTab === 'studio') {
        const topNote = document.createElement('div');
        topNote.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;font-size:12.5px;';
        topNote.innerHTML = '<span>✨ สร้างภาพฟิล์ม 1–4 ช่อง หรือตัดต่อวิดีโอ TikTok พร้อมซับและอัดเสียงพากย์สดได้ทันทีด้านล่าง</span>';
        const openFull = document.createElement('a');
        openFull.href = TIKTOK_STUDIO_URL;
        openFull.target = '_blank';
        openFull.className = 'dl-ctl-btn';
        openFull.style.textDecoration = 'none';
        openFull.textContent = '↗ เปิดสตูดิโอเต็มจอ';
        topNote.appendChild(openFull);
        hub.appendChild(topNote);

        const iframe = document.createElement('iframe');
        iframe.className = 'dl-studio-frame';
        iframe.src = TIKTOK_STUDIO_URL + '?embed=1' + (dark ? '&dark=1' : '');
        iframe.setAttribute('allow', 'microphone');
        hub.appendChild(iframe);
        hideLegacyFlatGrid(hub);
        return;
      }
    }

    // 3) Controls bar (Date + Refresh + Status Filter)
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

    // Extra type filter pill row for TikTok Queue (All / Video / Photo)
    if (activeTab === 'tiktok') {
      const tRow = document.createElement('div');
      tRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;';
      [
        { id: 'all', label: 'ทั้งหมด (คลิป + รูป)' },
        { id: 'video', label: '🎬 เฉพาะวิดีโอ (2 คลิป)' },
        { id: 'photo', label: '🖼️ เฉพาะรูปภาพ (2 รูป)' }
      ].forEach((tf) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dl-ctl-btn' + (tiktokTypeFilter === tf.id ? ' active-pill' : '');
        b.style.height = '32px';
        b.style.fontSize = '12px';
        b.textContent = tf.label;
        b.addEventListener('click', () => { tiktokTypeFilter = tf.id; renderHub(hub); });
        tRow.appendChild(b);
      });
      hub.appendChild(tRow);
    }

    // 4) Cards Grid
    const grid = document.createElement('div');
    grid.className = 'dl-cards-grid';

    if (activeTab === 'fb') {
      if (fbList.length === 0) {
        grid.innerHTML = '<div style="font-size:13px;opacity:0.75;padding:10px 4px;">ไม่มีโพสต์ Facebook ในตัวกรองนี้</div>';
      } else {
        fbList.forEach((r) => grid.appendChild(buildSimpleImageCard(r, '📘 Facebook', 'ratio-sq', 'fb')));
      }
    } else if (activeTab === 'ig') {
      if (igList.length === 0) {
        grid.innerHTML = '<div style="font-size:13px;opacity:0.75;padding:10px 4px;">ไม่มีโพสต์ Instagram ในตัวกรองนี้</div>';
      } else {
        igList.forEach((p) => grid.appendChild(buildIgCard(p)));
      }
    } else if (activeTab === 'reels') {
      if (reelsList.length === 0) {
        grid.innerHTML = '<div style="font-size:13px;opacity:0.75;padding:10px 4px;">ไม่มีคลิป Reels ในตัวกรองนี้</div>';
      } else {
        reelsList.forEach((r) => grid.appendChild(buildVideoCard(r, '🎬 Reels .MP4')));
      }
    } else if (activeTab === 'tiktok') {
      const filteredTt = tiktokList.filter((r) => {
        const k = classifyRow(r);
        if (tiktokTypeFilter === 'video') return k === 'tiktok-video';
        if (tiktokTypeFilter === 'photo') return k === 'tiktok-photo';
        return true;
      });
      if (filteredTt.length === 0) {
        grid.innerHTML = '<div style="font-size:13px;opacity:0.75;padding:10px 4px;">ยังไม่มีคิว TikTok ในวันนี้ — สามารถกดรัน GitHub Actions (เลือก channel_scope = tiktok) เพื่อสร้างทันที หรือสลับไปแท็บ "🎨 สร้างภาพ / ตัดต่อคลิปเอง" ได้เลยครับ</div>';
      } else {
        filteredTt.forEach((r) => {
          const k = classifyRow(r);
          if (k === 'tiktok-video') {
            grid.appendChild(buildVideoCard(r, '🎵 TikTok คลิป .MP4'));
          } else {
            grid.appendChild(buildSimpleImageCard(r, '🎵 TikTok รูปฟิล์ม', 'ratio-reel', 'tiktok'));
          }
        });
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
      hub.innerHTML = '<div style="font-size:13px;opacity:0.75;">⏳ กำลังโหลดคิว Facebook • Instagram • Reels • TikTok & ปฏิทินโพสต์...</div>';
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
