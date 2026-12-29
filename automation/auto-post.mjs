// Dear Life Studio — Automated Publisher (Facebook Page + Instagram + Reels)
// Zero-dependency Node.js 20 ESM script (runs in seconds on GitHub Actions, 0 Netlify credits)

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const META_PAGE_ID = (process.env.META_PAGE_ID || '').trim();
const META_IG_USER_ID = (process.env.META_IG_USER_ID || '').trim();
const META_PAGE_ACCESS_TOKEN = (process.env.META_PAGE_ACCESS_TOKEN || '').trim();
const META_GRAPH_VERSION = (process.env.META_GRAPH_VERSION || 'v27.0').trim();

const POST_BATCH = (process.env.POST_BATCH || 'all').trim().toLowerCase();
const POST_DATE = (process.env.POST_DATE || '').trim();
const DRY_RUN = String(process.env.DRY_RUN || 'false').toLowerCase() === 'true';
const CROSSPOST_REELS_TO_FB = String(process.env.CROSSPOST_REELS_TO_FB || 'true').toLowerCase() === 'true';

const GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

// =========================================================
// ตารางเวลาโพสต์อัตโนมัติ (เวลาไทย UTC+7)
// - Slots 1-3: Facebook Page Photo (3 โพสต์/วัน)
// - Slots 4-5: Instagram Single Photo (2 โพสต์/วัน)
// - Slots 6-8: Instagram Carousel ปัดซ้าย 3 รูป (รวมเป็น 1 โพสต์/วัน)
// - Slots 9-11: Instagram Reels + Crosspost Facebook Page Reels (3 คลิป/วัน)
// * Slots 12-15 (TikTok) ระบบจะไม่แตะ เพื่อให้โพสต์มือและใส่เพลงฮิตได้เอง
// =========================================================
const BATCH_SLOTS = {
  morning: [1, 4, 9],         // 07:30 น. -> FB #1, IG เดี่ยว #1, Reel #1
  noon: [2, 6, 7, 8],         // 12:00 น. -> FB #2, IG ปัดซ้าย 3 รูป
  evening: [5, 10],           // 18:00 น. -> IG เดี่ยว #2, Reel #2
  night: [3, 11],             // 20:30 น. -> FB #3, Reel #3
  all: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  test_fb_1: [1],
  test_ig_4: [4],
  test_carousel: [6, 7, 8],
  test_reel_9: [9]
};

const FB_SLOTS = new Set([1, 2, 3]);
const IG_SINGLE_SLOTS = new Set([4, 5]);
const IG_CAROUSEL_SLOTS = [6, 7, 8];
const REEL_SLOTS = new Set([9, 10, 11]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getBangkokDateString = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(
    new Date(Date.now() + offsetDays * 86400000)
  );

function assertEnv() {
  const missing = [];
  if (!SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!DRY_RUN) {
    if (!META_PAGE_ID) missing.push('META_PAGE_ID');
    if (!META_IG_USER_ID) missing.push('META_IG_USER_ID');
    if (!META_PAGE_ACCESS_TOKEN) missing.push('META_PAGE_ACCESS_TOKEN');
  }
  if (missing.length > 0) {
    console.error(`❌ Missing required environment variable(s): ${missing.join(', ')}`);
    process.exit(1);
  }
}

// =========================================================
// Supabase REST Helpers (Zero npm dependencies)
// =========================================================
async function supabaseRequest(restPath, method = 'GET', body = null) {
  const headers = {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    Accept: 'application/json'
  };
  const opts = { method, headers, signal: AbortSignal.timeout(25000) };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
    headers.Prefer = 'return=minimal';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${restPath}`, opts);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${method} ${restPath} HTTP ${res.status}: ${text.slice(0, 260)}`);
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function fetchTargetDrops(targetDate, targetSlots) {
  const inList = targetSlots.join(',');
  const query = `daily_drops?select=*&drop_date=eq.${encodeURIComponent(targetDate)}&slot_number=in.(${inList})&order=slot_number.asc`;
  const rows = await supabaseRequest(query, 'GET');
  return Array.isArray(rows) ? rows : [];
}

async function markDropsPosted(drops) {
  if (DRY_RUN || drops.length === 0) return;
  for (const drop of drops) {
    if (!drop.id) continue;
    try {
      await supabaseRequest(
        `daily_drops?id=eq.${encodeURIComponent(drop.id)}`,
        'PATCH',
        { status: 'posted' }
      );
    } catch (err) {
      console.warn(`⚠️ Published on Meta, but failed to update daily_drops id=${drop.id}: ${err.message}`);
    }
  }

  const contentIds = [...new Set(drops.map((d) => d.content_id).filter(Boolean))];
  for (const cid of contentIds) {
    try {
      await supabaseRequest(
        `contents?id=eq.${encodeURIComponent(cid)}`,
        'PATCH',
        { status: 'used' }
      );
    } catch (err) {
      console.warn(`⚠️ Could not update contents id=${cid} to used: ${err.message}`);
    }
  }
}

// =========================================================
// Meta Graph API Helpers
// =========================================================
async function graphRequest(endpoint, method = 'GET', params = {}) {
  const url = new URL(`${GRAPH_BASE}/${endpoint.replace(/^\//, '')}`);
  const opts = { method, signal: AbortSignal.timeout(45000) };

  if (method === 'GET') {
    url.searchParams.set('access_token', META_PAGE_ACCESS_TOKEN);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  } else {
    const form = new URLSearchParams();
    form.set('access_token', META_PAGE_ACCESS_TOKEN);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') form.set(k, String(v));
    }
    opts.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    opts.body = form.toString();
  }

  const res = await fetch(url.toString(), opts);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!res.ok || data?.error) {
    const errMsg = data?.error?.message || text.slice(0, 300);
    const errCode = data?.error?.code ? ` (code ${data.error.code})` : '';
    throw new Error(`Meta API ${method} /${endpoint} failed HTTP ${res.status}${errCode}: ${errMsg}`);
  }
  return data;
}

async function waitForIgContainerReady(containerId, label = 'IG media', maxAttempts = 36, intervalMs = 5000) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const info = await graphRequest(containerId, 'GET', { fields: 'status_code,status' });
    const code = String(info.status_code || '').toUpperCase();
    if (code === 'FINISHED' || code === 'PUBLISHED') {
      return info;
    }
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new Error(`${label} container ${containerId} failed: ${JSON.stringify(info)}`);
    }
    console.log(`   ⏳ Waiting for ${label} (${containerId})... [${attempt}/${maxAttempts}] status=${code || 'IN_PROGRESS'}`);
    await sleep(intervalMs);
  }
  throw new Error(`${label} container ${containerId} timed out after ${(maxAttempts * intervalMs) / 1000}s`);
}

function buildCaption(drop) {
  const ready = String(drop.caption_ready || '').trim();
  if (ready) return ready;
  return [drop.body, drop.hashtags].filter(Boolean).join('\n\n').trim();
}

function resolveReelVideoUrl(drop) {
  const imgPath = String(drop.image_path || '').trim();
  if (imgPath && /-cover\.jpe?g$/i.test(imgPath)) {
    const videoPath = imgPath.replace(/-cover\.jpe?g$/i, '.mp4');
    return `${SUPABASE_URL}/storage/v1/object/public/quote-images/${videoPath}`;
  }
  const imgUrl = String(drop.image_url || '').trim();
  if (imgUrl && /-cover\.jpe?g$/i.test(imgUrl)) {
    return imgUrl.replace(/-cover\.jpe?g$/i, '.mp4');
  }
  if (/\.mp4(\?|$)/i.test(imgUrl)) return imgUrl;
  return '';
}

async function verifyPublicMediaUrl(url, label) {
  if (!url) throw new Error(`Missing public URL for ${label}`);
  const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    throw new Error(`${label} URL unreachable (HTTP ${res.status}): ${url}`);
  }
}

// 1) Facebook Page Photo (Slots 1-3)
async function publishFacebookPhoto(drop) {
  const caption = buildCaption(drop);
  await verifyPublicMediaUrl(drop.image_url, `FB Slot ${drop.slot_number}`);
  if (DRY_RUN) {
    console.log(`🧪 [DRY_RUN] Would post FB Photo Slot ${drop.slot_number}: ${drop.image_url}`);
    return { id: 'dry-run-fb' };
  }
  return graphRequest(`${META_PAGE_ID}/photos`, 'POST', {
    url: drop.image_url,
    message: caption,
    published: 'true'
  });
}

// 2) Instagram Single Photo (Slots 4-5)
async function publishInstagramSinglePhoto(drop) {
  const caption = buildCaption(drop);
  await verifyPublicMediaUrl(drop.image_url, `IG Single Slot ${drop.slot_number}`);
  if (DRY_RUN) {
    console.log(`🧪 [DRY_RUN] Would post IG Single Photo Slot ${drop.slot_number}: ${drop.image_url}`);
    return { id: 'dry-run-ig-single' };
  }
  const container = await graphRequest(`${META_IG_USER_ID}/media`, 'POST', {
    image_url: drop.image_url,
    caption
  });
  await waitForIgContainerReady(container.id, `IG Single Slot ${drop.slot_number}`, 18, 3000);
  return graphRequest(`${META_IG_USER_ID}/media_publish`, 'POST', {
    creation_id: container.id
  });
}

// 3) Instagram Carousel 3 Slides (Slots 6-8)
async function publishInstagramCarousel(slides) {
  const sorted = [...slides].sort((a, b) => a.slot_number - b.slot_number);
  const caption = buildCaption(sorted[0]);

  for (const s of sorted) {
    await verifyPublicMediaUrl(s.image_url, `IG Carousel Slot ${s.slot_number}`);
  }

  if (DRY_RUN) {
    console.log(`🧪 [DRY_RUN] Would post IG Carousel (${sorted.length} slides): slots ${sorted.map((s) => s.slot_number).join(', ')}`);
    return { id: 'dry-run-ig-carousel' };
  }

  const childIds = [];
  for (const s of sorted) {
    const child = await graphRequest(`${META_IG_USER_ID}/media`, 'POST', {
      image_url: s.image_url,
      is_carousel_item: 'true'
    });
    await waitForIgContainerReady(child.id, `Carousel Slide Slot ${s.slot_number}`, 18, 3000);
    childIds.push(child.id);
    await sleep(1500);
  }

  const parent = await graphRequest(`${META_IG_USER_ID}/media`, 'POST', {
    media_type: 'CAROUSEL',
    children: childIds.join(','),
    caption
  });
  await waitForIgContainerReady(parent.id, 'IG Carousel Parent', 24, 3000);
  return graphRequest(`${META_IG_USER_ID}/media_publish`, 'POST', {
    creation_id: parent.id
  });
}

// 4A) Instagram Reels (Slots 9-11)
async function publishInstagramReel(drop, videoUrl) {
  const caption = buildCaption(drop);
  if (DRY_RUN) {
    console.log(`🧪 [DRY_RUN] Would post IG Reel Slot ${drop.slot_number}: ${videoUrl}`);
    return { id: 'dry-run-ig-reel' };
  }

  const baseParams = {
    media_type: 'REELS',
    video_url: videoUrl,
    caption,
    share_to_feed: 'true'
  };

  let container;
  if (drop.image_url && /\.jpe?g(\?|$)/i.test(drop.image_url)) {
    try {
      container = await graphRequest(`${META_IG_USER_ID}/media`, 'POST', {
        ...baseParams,
        cover_url: drop.image_url
      });
    } catch (err) {
      console.warn(`⚠️ IG Reel cover_url rejected (${err.message.split('\n')[0]}), retrying without custom cover...`);
      container = await graphRequest(`${META_IG_USER_ID}/media`, 'POST', baseParams);
    }
  } else {
    container = await graphRequest(`${META_IG_USER_ID}/media`, 'POST', baseParams);
  }

  await waitForIgContainerReady(container.id, `IG Reel Slot ${drop.slot_number}`, 45, 5000);
  return graphRequest(`${META_IG_USER_ID}/media_publish`, 'POST', {
    creation_id: container.id
  });
}

// 4B) Facebook Page Reels (Hosted URL 3-Step Upload)
async function publishFacebookReel(drop, videoUrl) {
  const description = buildCaption(drop);
  if (DRY_RUN) {
    console.log(`🧪 [DRY_RUN] Would crosspost FB Reel Slot ${drop.slot_number}: ${videoUrl}`);
    return { id: 'dry-run-fb-reel' };
  }

  // Step 1: Start upload session
  const startRes = await graphRequest(`${META_PAGE_ID}/video_reels`, 'POST', {
    upload_phase: 'start'
  });
  const videoId = startRes.video_id;
  const uploadUrl = startRes.upload_url;
  if (!videoId || !uploadUrl) {
    throw new Error(`FB Reel start session missing video_id/upload_url: ${JSON.stringify(startRes)}`);
  }

  // Step 2: Upload via hosted Supabase public URL
  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${META_PAGE_ACCESS_TOKEN}`,
      file_url: videoUrl
    },
    signal: AbortSignal.timeout(90000)
  });
  const upText = await upRes.text();
  let upData;
  try {
    upData = JSON.parse(upText);
  } catch {
    upData = { raw: upText };
  }
  if (!upRes.ok || upData?.error || upData?.success === false) {
    throw new Error(`FB Reel hosted upload failed HTTP ${upRes.status}: ${upText.slice(0, 260)}`);
  }

  // Step 3: Finish & publish
  await sleep(3000);
  const finishRes = await graphRequest(`${META_PAGE_ID}/video_reels`, 'POST', {
    upload_phase: 'finish',
    video_id: videoId,
    video_state: 'PUBLISHED',
    description
  });
  return { id: videoId, ...finishRes };
}

async function main() {
  assertEnv();

  const targetDate = POST_DATE || getBangkokDateString(0);
  const targetSlots = BATCH_SLOTS[POST_BATCH] || BATCH_SLOTS.all;

  console.log(`🚀 Dear Life Auto-Post | Date=${targetDate} | Batch=${POST_BATCH} | Slots=[${targetSlots.join(',')}] | Graph=${META_GRAPH_VERSION} | CrosspostFBReels=${CROSSPOST_REELS_TO_FB} | DryRun=${DRY_RUN}`);

  const drops = await fetchTargetDrops(targetDate, targetSlots);
  const readyDrops = drops.filter((d) => d.status === 'ready');

  if (readyDrops.length === 0) {
    console.log(`✅ No pending 'ready' items for ${targetDate} in batch '${POST_BATCH}'. Nothing to post.`);
    return;
  }

  const bySlot = new Map(readyDrops.map((d) => [d.slot_number, d]));
  let successCount = 0;
  let failCount = 0;

  // --- A) Facebook Photo Posts (Slots 1-3) ---
  for (const slot of targetSlots.filter((s) => FB_SLOTS.has(s))) {
    const drop = bySlot.get(slot);
    if (!drop) continue;
    try {
      console.log(`📘 Posting FB Photo Slot ${slot}: ${drop.title || ''}`);
      const res = await publishFacebookPhoto(drop);
      await markDropsPosted([drop]);
      successCount++;
      console.log(`✅ FB Photo Slot ${slot} published! (id=${res.post_id || res.id})`);
      await sleep(5000);
    } catch (err) {
      failCount++;
      console.error(`❌ FB Photo Slot ${slot} failed:`, err.message);
    }
  }

  // --- B) Instagram Single Photos (Slots 4-5) ---
  for (const slot of targetSlots.filter((s) => IG_SINGLE_SLOTS.has(s))) {
    const drop = bySlot.get(slot);
    if (!drop) continue;
    try {
      console.log(`📸 Posting IG Single Photo Slot ${slot}: ${drop.title || ''}`);
      const res = await publishInstagramSinglePhoto(drop);
      await markDropsPosted([drop]);
      successCount++;
      console.log(`✅ IG Single Slot ${slot} published! (id=${res.id})`);
      await sleep(5000);
    } catch (err) {
      failCount++;
      console.error(`❌ IG Single Slot ${slot} failed:`, err.message);
    }
  }

  // --- C) Instagram Carousel 3 Slides (Slots 6-8 combined into 1 post) ---
  const wantsCarousel = IG_CAROUSEL_SLOTS.some((s) => targetSlots.includes(s));
  if (wantsCarousel) {
    const carouselSlides = IG_CAROUSEL_SLOTS.map((s) => bySlot.get(s)).filter(Boolean);
    if (carouselSlides.length >= 2) {
      try {
        console.log(`🎠 Posting IG Carousel (${carouselSlides.length} slides: slots ${carouselSlides.map((s) => s.slot_number).join(', ')})`);
        const res = await publishInstagramCarousel(carouselSlides);
        await markDropsPosted(carouselSlides);
        successCount++;
        console.log(`✅ IG Carousel published! (id=${res.id})`);
        await sleep(5000);
      } catch (err) {
        failCount++;
        console.error(`❌ IG Carousel failed:`, err.message);
      }
    } else if (carouselSlides.length === 1) {
      console.warn(`⚠️ Only 1 ready slide found for IG Carousel (Slot ${carouselSlides[0].slot_number}); skipping carousel to avoid incomplete post.`);
    }
  }

  // --- D) Reels Videos (Slots 9-11: IG Reels + optional FB Page Reels) ---
  for (const slot of targetSlots.filter((s) => REEL_SLOTS.has(s))) {
    const drop = bySlot.get(slot);
    if (!drop) continue;
    try {
      const videoUrl = resolveReelVideoUrl(drop);
      await verifyPublicMediaUrl(videoUrl, `Reel MP4 Slot ${slot}`);

      console.log(`🎬 Posting IG Reel Slot ${slot}: ${drop.title || ''}`);
      const igRes = await publishInstagramReel(drop, videoUrl);
      console.log(`✅ IG Reel Slot ${slot} published! (id=${igRes.id})`);

      if (CROSSPOST_REELS_TO_FB) {
        try {
          console.log(`📘 Crossposting FB Page Reel Slot ${slot}...`);
          const fbRes = await publishFacebookReel(drop, videoUrl);
          console.log(`✅ FB Page Reel Slot ${slot} published! (id=${fbRes.id})`);
        } catch (fbErr) {
          console.warn(`⚠️ IG Reel Slot ${slot} succeeded, but FB Reel crosspost failed: ${fbErr.message}`);
        }
      }

      await markDropsPosted([drop]);
      successCount++;
      await sleep(6000);
    } catch (err) {
      failCount++;
      console.error(`❌ Reel Slot ${slot} failed:`, err.message);
    }
  }

  console.log(`🎉 Auto-Post finished! Success=${successCount}, Failed=${failCount}`);
  if (successCount === 0 && failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('❌ Fatal Auto-Post error:', err);
  process.exit(1);
});
