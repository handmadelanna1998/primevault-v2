import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

// ================= 1. ตัวแปรสภาพแวดล้อม =================
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const PEXELS_API_KEY = process.env.PEXELS_API_KEY || '';
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

const getBangkokDateString = (offsetDays = 0) => {
  const dt = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(dt);
};

const hashText = (text) =>
  crypto.createHash('sha256').update(text.trim().replace(/\s+/g, ' ')).digest('hex');

const escapeHtml = (str = '') =>
  String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const pickUnused = (pool, usedSet, keyFn = (x) => x) => {
  const fresh = pool.filter((item) => !usedSet.has(keyFn(item)));
  const source = fresh.length > 0 ? fresh : pool;
  return source[Math.floor(Math.random() * source.length)];
};

// ================= 2. คลัง 10 ฟอนต์ไทย + 15 ธีม + 3 เลย์เอาต์ =================
const THAI_FONTS = [
  { name: 'Noto Serif Thai',    moods: ['quote', 'philosopher', 'poem', 'teaching'] },
  { name: 'Prompt',             moods: ['quote', 'article', 'business'] },
  { name: 'Sarabun',            moods: ['article', 'teaching', 'philosopher'] },
  { name: 'Kanit',              moods: ['quote', 'business', 'article'] },
  { name: 'Mitr',               moods: ['quote', 'poem', 'teaching'] },
  { name: 'Sriracha',           moods: ['quote', 'poem'] },
  { name: 'Charmonman',         moods: ['poem', 'philosopher'] },
  { name: 'IBM Plex Sans Thai', moods: ['article', 'business', 'teaching'] },
  { name: 'Chakra Petch',       moods: ['business', 'philosopher'] },
  { name: 'Anuphan',            moods: ['quote', 'article', 'teaching'] }
];

const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?' +
  [
    'family=Anuphan:wght@400;600',
    'family=Chakra+Petch:wght@400;600',
    'family=Charmonman:wght@400;700',
    'family=IBM+Plex+Sans+Thai:wght@400;600',
    'family=Kanit:wght@300;500',
    'family=Mitr:wght@300;500',
    'family=Noto+Serif+Thai:wght@400;600;700',
    'family=Prompt:wght@300;400;500;600',
    'family=Sarabun:wght@400;600',
    'family=Sriracha'
  ].join('&') +
  '&display=swap';

const LAYOUTS = ['classic-frame', 'editorial-left', 'minimal-film'];

const THEMES = {
  'dark-luxury': {
    bg: 'radial-gradient(circle at 20% 15%, rgba(212,175,55,0.18), transparent 45%), linear-gradient(160deg, #09090b 0%, #14161c 100%)',
    text: '#f4f4f5', muted: '#a1a1aa', accent: '#d4af37', border: 'rgba(212,175,55,0.35)', cardBg: 'rgba(18,20,26,0.68)'
  },
  'moody-film': {
    bg: 'radial-gradient(circle at 50% 25%, rgba(245,158,11,0.16), transparent 55%), linear-gradient(180deg, #12100f 0%, #1f1b18 55%, #0c0a09 100%)',
    text: '#f5f0e6', muted: '#a8a29e', accent: '#e5b869', border: 'rgba(245,240,230,0.16)', cardBg: 'rgba(28,25,23,0.48)'
  },
  'midnight-emerald': {
    bg: 'radial-gradient(circle at 80% 20%, rgba(52,211,153,0.18), transparent 48%), linear-gradient(155deg, #041310 0%, #0b2620 55%, #05110e 100%)',
    text: '#ecfdf5', muted: '#94b8ad', accent: '#6ee7b7', border: 'rgba(110,231,183,0.28)', cardBg: 'rgba(6,30,24,0.58)'
  },
  'minimal-paper': {
    bg: 'radial-gradient(circle at 15% 15%, rgba(180,150,100,0.12), transparent 45%), linear-gradient(180deg, #f8f4ec 0%, #ede5d5 100%)',
    text: '#1f1d1a', muted: '#6b655c', accent: '#9a7228', border: 'rgba(31,29,26,0.15)', cardBg: 'rgba(255,252,246,0.78)'
  },
  'editorial-indigo': {
    bg: 'radial-gradient(circle at 90% 10%, rgba(99,102,241,0.22), transparent 48%), linear-gradient(160deg, #0b1020 0%, #141c33 60%, #090d18 100%)',
    text: '#f1f5f9', muted: '#94a3b8', accent: '#818cf8', border: 'rgba(129,140,248,0.30)', cardBg: 'rgba(15,23,42,0.65)'
  },
  'rose-dusk': {
    bg: 'radial-gradient(circle at 25% 80%, rgba(244,114,182,0.18), transparent 50%), linear-gradient(150deg, #170d14 0%, #261420 55%, #11090f 100%)',
    text: '#fdf2f8', muted: '#c4a4b5', accent: '#f472b6', border: 'rgba(244,114,182,0.28)', cardBg: 'rgba(30,16,25,0.58)'
  },
  'ocean-abyss': {
    bg: 'radial-gradient(circle at 75% 15%, rgba(56,189,248,0.18), transparent 48%), linear-gradient(165deg, #06131f 0%, #0c2235 60%, #050f18 100%)',
    text: '#f0f9ff', muted: '#93b4c8', accent: '#38bdf8', border: 'rgba(56,189,248,0.28)', cardBg: 'rgba(8,26,42,0.60)'
  },
  'sunset-terracotta': {
    bg: 'radial-gradient(circle at 80% 80%, rgba(251,146,60,0.20), transparent 50%), linear-gradient(155deg, #1c100b 0%, #2e1911 55%, #140b08 100%)',
    text: '#fff7ed', muted: '#c9a998', accent: '#fb923c', border: 'rgba(251,146,60,0.28)', cardBg: 'rgba(36,20,14,0.58)'
  },
  'obsidian-violet': {
    bg: 'radial-gradient(circle at 20% 20%, rgba(167,139,250,0.20), transparent 48%), linear-gradient(160deg, #0f0b1a 0%, #1d1430 58%, #0a0712 100%)',
    text: '#f5f3ff', muted: '#b2a6cc', accent: '#a78bfa', border: 'rgba(167,139,250,0.30)', cardBg: 'rgba(22,16,38,0.62)'
  },
  'warm-linen': {
    bg: 'radial-gradient(circle at 85% 20%, rgba(190,140,90,0.14), transparent 50%), linear-gradient(160deg, #f3ece1 0%, #e5dac9 100%)',
    text: '#29221b', muted: '#75685a', accent: '#8c5a2b', border: 'rgba(41,34,27,0.16)', cardBg: 'rgba(252,248,242,0.75)'
  },
  'sage-mist': {
    bg: 'radial-gradient(circle at 20% 80%, rgba(134,239,172,0.14), transparent 50%), linear-gradient(160deg, #ecf2ee 0%, #dce7e0 100%)',
    text: '#1b2821', muted: '#5a7064', accent: '#2f6f4e', border: 'rgba(27,40,33,0.15)', cardBg: 'rgba(248,252,249,0.78)'
  },
  'charcoal-mono': {
    bg: 'radial-gradient(circle at 50% 10%, rgba(255,255,255,0.08), transparent 45%), linear-gradient(180deg, #111113 0%, #1c1c20 100%)',
    text: '#fafafa', muted: '#a1a1aa', accent: '#e4e4e7', border: 'rgba(255,255,255,0.18)', cardBg: 'rgba(24,24,27,0.65)'
  },
  'crimson-velvet': {
    bg: 'radial-gradient(circle at 80% 25%, rgba(251,113,133,0.16), transparent 50%), linear-gradient(160deg, #18090d 0%, #2a1017 55%, #12070a 100%)',
    text: '#fff1f2', muted: '#c79ea6', accent: '#fb7185', border: 'rgba(251,113,133,0.28)', cardBg: 'rgba(34,12,18,0.60)'
  },
  'espresso-gold': {
    bg: 'radial-gradient(circle at 20% 85%, rgba(217,119,6,0.18), transparent 50%), linear-gradient(160deg, #140e0a 0%, #241912 58%, #0f0a07 100%)',
    text: '#fef3c7', muted: '#b8a48c', accent: '#f59e0b', border: 'rgba(245,158,11,0.30)', cardBg: 'rgba(28,20,14,0.62)'
  },
  'aurora-teal': {
    bg: 'radial-gradient(circle at 25% 20%, rgba(45,212,191,0.18), transparent 48%), linear-gradient(160deg, #061618 0%, #0d2b2e 55%, #051113 100%)',
    text: '#f0fdfa', muted: '#90b8b5', accent: '#2dd4bf', border: 'rgba(45,212,191,0.28)', cardBg: 'rgba(9,32,35,0.60)'
  }
};

const THEME_KEYS = Object.keys(THEMES);

// ================= 3. รูปแบบคอนเทนต์ประจำวัน =================
const SLOT_BLUEPRINTS = [
  {
    type: 'quote',
    label: 'คำคมพลังใจ',
    categoryId: 'encourage',
    pexelsQuery: 'moody nature sunrise mist',
    promptGuide: 'เขียนคำคมภาษาไทยสั้นกระชับแต่ทรงพลัง 1-2 ประโยค แนวให้กำลังใจ/ฮีลใจคนเหนื่อยล้า ใช้ภาษาสละสลวย มีอุปมาอุปไมย ไม่ซ้ำซาก'
  },
  {
    type: 'philosopher',
    label: 'ข้อคิดนักปราชญ์',
    categoryId: 'brainflow',
    pexelsQuery: 'minimalist architecture shadow dark',
    promptGuide: 'เขียนข้อคิดเชิงปรัชญาหรือสัจธรรมชีวิตสไตล์นักปราชญ์ (เช่น สโตอิก / เซน / ปราชญ์ตะวันออก) 2-3 ประโยค อ่านแล้วได้ฉุกคิดลึกซึ้ง'
  },
  {
    type: 'poem',
    label: 'บทกวี / กลอนร่วมสมัย',
    categoryId: 'poem',
    pexelsQuery: 'calm ocean twilight aesthetic',
    promptGuide: 'แต่งบทกวีหรือกลอนเปล่าร่วมสมัยภาษาไทย 4 บรรทัด (ขึ้นบรรทัดใหม่ด้วย \\n) จังหวะนุ่มนวล ปลอบโยนหัวใจ สัมผัสคล้องจองอย่างเป็นธรรมชาติ'
  },
  {
    type: 'teaching',
    label: 'คำสอนเตือนสติ',
    categoryId: 'stoic',
    pexelsQuery: 'peaceful forest rain window',
    promptGuide: 'เขียนคำสอนเตือนสติเรื่องการใช้ชีวิต การปล่อยวาง หรือความสัมพันธ์ เป็นย่อหน้าสั้นที่อบอุ่น ตรงไปตรงมา ประมาณ 35-55 คำ'
  },
  {
    type: 'article',
    label: 'บทความสั้นพัฒนาชีวิต',
    categoryId: 'growth',
    pexelsQuery: 'aesthetic coffee desk minimal dark',
    promptGuide: 'เขียนมินิบทความที่มีหัวข้อสั้นดึงดูดใจ (title) และเนื้อหา 2 ย่อหน้าสั้น ๆ (รวมไม่เกิน 75 คำ) เรื่องการเติบโต วินัย หรือการรักตัวเอง'
  }
];

// ================= 4. แหล่งพื้นหลัง (Custom Storage + Pexels + 15 Themes) =================
async function listCustomBackgrounds() {
  const { data, error } = await supabase.storage
    .from('quote-images')
    .list('backgrounds', { limit: 100 });

  if (error || !data) return [];
  return data
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
    .map((f) => {
      const path = `backgrounds/${f.name}`;
      const { data: pub } = supabase.storage.from('quote-images').getPublicUrl(path);
      return { key: `custom:${f.name}`, imageUrl: pub.publicUrl };
    });
}

async function fetchPexelsBackground(query, usedBgKeys7d) {
  if (!PEXELS_API_KEY) return null;
  try {
    const pageNum = Math.floor(Math.random() * 4) + 1;
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&orientation=portrait&per_page=30&page=${pageNum}`;
    const res = await fetch(url, { headers: { Authorization: PEXELS_API_KEY } });
    if (!res.ok) return null;
    const json = await res.json();
    const photos = (json.photos || [])
      .map((p) => ({
        key: `pexels:${p.id}`,
        imageUrl: p.src?.large2x || p.src?.portrait || p.src?.large
      }))
      .filter((p) => p.imageUrl && !usedBgKeys7d.has(p.key));

    if (photos.length === 0) return null;
    return photos[Math.floor(Math.random() * photos.length)];
  } catch {
    return null;
  }
}

async function selectVisualLook(blueprint, customBgs, usedBgKeys7d, usedFontsToday, usedLayoutsToday) {
  // 1) เลือกฟอนต์ให้เข้ากับแนวเนื้อหาและไม่ซ้ำกับที่ใช้ไปแล้วในวันนี้
  const moodFonts = THAI_FONTS.filter((f) => f.moods.includes(blueprint.type));
  const fontObj = pickUnused(moodFonts.length ? moodFonts : THAI_FONTS, usedFontsToday, (f) => f.name);
  usedFontsToday.add(fontObj.name);

  // 2) เลือกเลย์เอาต์กรอบภาพไม่ซ้ำกันในวันเดียวกัน
  const layout = pickUnused(LAYOUTS, usedLayoutsToday);
  usedLayoutsToday.add(layout);

  // 3) เลือกพื้นหลังไม่ซ้ำย้อนหลัง 7 วัน: รูปที่อัปเอง -> Pexels ฟรี -> 15 ธีมกราฟิก
  let bgKey = '';
  let bgImageUrl = null;
  let themeKey = pickUnused(THEME_KEYS, usedBgKeys7d, (k) => `theme:${k}`);

  const unusedCustom = customBgs.filter((b) => !usedBgKeys7d.has(b.key));
  if (unusedCustom.length > 0) {
    const pick = unusedCustom[Math.floor(Math.random() * unusedCustom.length)];
    bgKey = pick.key;
    bgImageUrl = pick.imageUrl;
  } else {
    const pexelsPick = await fetchPexelsBackground(blueprint.pexelsQuery, usedBgKeys7d);
    if (pexelsPick) {
      bgKey = pexelsPick.key;
      bgImageUrl = pexelsPick.imageUrl;
    } else if (customBgs.length > 0) {
      // ถ้ารูปที่อัปเองถูกใช้ครบทุกใบในรอบ 7 วันแล้ว ให้วนกลับมาใช้แบบไม่ซ้ำในวันเดียวกัน
      const pick = customBgs[Math.floor(Math.random() * customBgs.length)];
      bgKey = pick.key;
      bgImageUrl = pick.imageUrl;
    } else {
      bgKey = `theme:${themeKey}`;
    }
  }

  usedBgKeys7d.add(bgKey);

  return {
    bgKey,
    bgImageUrl,
    themeKey,
    layout,
    fontName: fontObj.name,
    styleRecord: `${bgKey}|${layout}|${fontObj.name}`
  };
}

// ================= 5. เรียก Gemini API สร้างคอนเทนต์ =================
async function generateWithGemini(blueprint, recentSamples, defaultCredit) {
  if (!GEMINI_API_KEY) return null;

  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');

  const prompt = `คุณคือนักเขียนวรรณศิลป์และครีเอเตอร์ภาษาไทยระดับมืออาชีพ
โจทย์วันนี้: ${blueprint.promptGuide}

กฎสำคัญ:
- เขียนเป็นภาษาไทยที่สะกดถูกต้อง 100% เป็นธรรมชาติ ลึกซึ้ง ไม่ใช้คำคลิเช่ซ้ำเดิม
- ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
- ห้ามใส่เครดิตหรืออีโมจิรกตาลงในเนื้อหาหลัก (body)
- ตอบกลับเป็น JSON เท่านั้น ตามโครงสร้างนี้:
{
  "title": "หัวข้อสั้น 3-7 คำ (ถ้าเป็นคำคมสั้นให้ใส่สั้น ๆ หรือเว้นว่างได้)",
  "body": "เนื้อหาหลักสำหรับวางบนภาพ (ใช้ \\n เพื่อขึ้นบรรทัดใหม่ให้จัดวางสวย)",
  "caption": "แคปชันโพสต์ Facebook/IG สั้น ๆ ชวนคุยหรือต่อยอดอารมณ์ 1-2 บรรทัด",
  "hashtags": "#แฮชแท็กที่เกี่ยวข้อง 4-5 คำ คั่นด้วยช่องว่าง"
}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.9,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API ${response.status}: ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
  const parsed = JSON.parse(cleaned);

  if (!parsed?.body || typeof parsed.body !== 'string') {
    throw new Error('Gemini returned invalid JSON payload');
  }

  return {
    title: (parsed.title || '').trim(),
    body: parsed.body.trim(),
    caption: (parsed.caption || parsed.body).trim(),
    hashtags: (parsed.hashtags || '#ข้อคิดชีวิต #พลังใจ').trim(),
    author_credit: defaultCredit
  };
}

async function fallbackFromVault(defaultCredit) {
  const { data } = await supabase
    .from('contents')
    .select('id, title, body, author_credit')
    .eq('status', 'unused')
    .order('created_at', { ascending: true })
    .limit(10);

  if (!data || data.length === 0) return null;
  const pick = data[Math.floor(Math.random() * data.length)];

  return {
    existingContentId: pick.id,
    title: pick.title || '',
    body: pick.body,
    caption: pick.body,
    hashtags: '#คำคมชีวิต #พลังใจ #ข้อคิดเตือนใจ',
    author_credit: pick.author_credit || defaultCredit
  };
}

// ================= 6. เรนเดอร์ HTML/CSS ความละเอียด 1080x1350px =================
function buildPosterHtml({ visual, badge, title, body, credit, brandName, dateLabel }) {
  const formattedBody = escapeHtml(body).replace(/\n/g, '<br>');
  const safeTitle = escapeHtml(title);
  const safeBadge = escapeHtml(badge);
  const safeCredit = escapeHtml(credit);
  const safeBrand = escapeHtml(brandName);
  const safeDate = escapeHtml(dateLabel);

  const t = THEMES[visual.themeKey] || THEMES['dark-luxury'];
  const hasPhoto = Boolean(visual.bgImageUrl);

  const textColor = hasPhoto ? '#ffffff' : t.text;
  const mutedColor = hasPhoto ? 'rgba(255,255,255,0.78)' : t.muted;
  const accentColor = hasPhoto ? '#f5d061' : t.accent;
  const borderColor = hasPhoto ? 'rgba(255,255,255,0.24)' : t.border;
  const cardBg = hasPhoto
    ? (visual.layout === 'minimal-film' ? 'rgba(10,10,12,0.32)' : 'rgba(10,12,16,0.48)')
    : (visual.layout === 'minimal-film' ? 'transparent' : t.cardBg);

  const isLeft = visual.layout === 'editorial-left';
  const len = body.length;
  const isScriptFont = visual.fontName === 'Charmonman' || visual.fontName === 'Sriracha';
  const bodySize =
    len < 65 ? (isScriptFont ? '60px' : '54px')
    : len < 130 ? (isScriptFont ? '50px' : '45px')
    : len < 220 ? (isScriptFont ? '42px' : '38px')
    : '32px';

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1080px;
      height: 1350px;
      background: ${t.bg};
      color: ${textColor};
      font-family: 'Prompt', sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: ${visual.layout === 'minimal-film' ? '92px' : '74px'};
      position: relative;
      overflow: hidden;
    }
    .bg-photo {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      z-index: 0;
      filter: contrast(1.04) saturate(0.95);
    }
    .photo-overlay {
      position: absolute;
      inset: 0;
      z-index: 1;
      background: linear-gradient(180deg, rgba(6,8,12,0.52) 0%, rgba(6,8,12,0.68) 55%, rgba(6,8,12,0.78) 100%);
    }
    .grain {
      position: absolute;
      inset: 0;
      z-index: 2;
      opacity: 0.04;
      background-image: radial-gradient(#ffffff 1px, transparent 0);
      background-size: 6px 6px;
      pointer-events: none;
    }
    .frame {
      position: relative;
      z-index: 3;
      width: 100%;
      height: 100%;
      border: ${visual.layout === 'minimal-film' ? 'none' : `1.5px solid ${borderColor}`};
      border-radius: ${visual.layout === 'minimal-film' ? '0px' : '36px'};
      background: ${cardBg};
      backdrop-filter: ${hasPhoto && visual.layout !== 'minimal-film' ? 'blur(10px)' : 'none'};
      padding: ${visual.layout === 'minimal-film' ? '28px 16px' : '70px 74px'};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: ${visual.layout === 'minimal-film' ? 'none' : '0 30px 90px rgba(0,0,0,0.35)'};
    }
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 24px;
      border-radius: 999px;
      border: 1px solid ${borderColor};
      background: rgba(0,0,0,0.18);
      color: ${accentColor};
      font-size: 22px;
      font-weight: 500;
      letter-spacing: 0.04em;
    }
    .date-tag {
      font-size: 20px;
      color: ${mutedColor};
      letter-spacing: 0.08em;
    }
    .content-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      text-align: ${isLeft ? 'left' : 'center'};
      gap: 30px;
      padding: 36px 0;
      border-left: ${isLeft ? `4px solid ${accentColor}` : 'none'};
      padding-left: ${isLeft ? '36px' : '0'};
    }
    .quote-mark {
      font-family: Georgia, serif;
      font-size: 94px;
      line-height: 0.5;
      color: ${accentColor};
      opacity: 0.5;
      margin-bottom: -6px;
    }
    .title {
      font-family: '${visual.fontName}', 'Prompt', sans-serif;
      font-size: 44px;
      font-weight: 700;
      color: ${accentColor};
      line-height: 1.42;
      text-shadow: ${hasPhoto ? '0 4px 18px rgba(0,0,0,0.5)' : 'none'};
    }
    .body {
      font-family: '${visual.fontName}', 'Prompt', sans-serif;
      font-size: ${bodySize};
      font-weight: 400;
      line-height: 1.78;
      color: ${textColor};
      word-break: keep-all;
      text-shadow: ${hasPhoto ? '0 3px 16px rgba(0,0,0,0.55)' : 'none'};
    }
    .divider {
      width: 86px;
      height: 3.5px;
      background: ${accentColor};
      opacity: 0.8;
      margin: ${isLeft ? '0' : '0 auto'};
      border-radius: 999px;
    }
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-top: 1px solid ${borderColor};
      padding-top: 28px;
      font-size: 22px;
      color: ${mutedColor};
    }
    .credit {
      color: ${accentColor};
      font-weight: 500;
    }
  </style>
</head>
<body>
  ${hasPhoto ? `<img id="bgPhoto" class="bg-photo" src="${escapeHtml(visual.bgImageUrl)}" alt="" /><div class="photo-overlay"></div>` : ''}
  <div class="grain"></div>
  <div class="frame">
    <div class="top-bar">
      <div class="badge">✦ ${safeBadge}</div>
      <div class="date-tag">${safeDate}</div>
    </div>

    <div class="content-wrap">
      ${!isLeft ? '<div class="quote-mark">“</div>' : ''}
      ${safeTitle ? `<h1 class="title">${safeTitle}</h1>` : ''}
      <p class="body">${formattedBody}</p>
      <div class="divider"></div>
    </div>

    <div class="footer">
      <span>${safeBrand}</span>
      <span class="credit">${safeCredit}</span>
    </div>
  </div>
</body>
</html>`;
}

// ================= 7. รันกระบวนการผลิต 3-5 รูปต่อวัน =================
async function main() {
  const today = getBangkokDateString(0);
  const sevenDaysAgo = getBangkokDateString(-7);
  console.log(`🚀 PrimeVault Auto Studio starting for ${today} (anti-repeat window: since ${sevenDaysAgo})`);

  const { data: settings } = await supabase
    .from('app_settings')
    .select('*')
    .eq('id', 1)
    .single();

  const targetQuota = Math.min(Math.max(FORCE_QUOTA || settings?.daily_quota || 5, 1), 5);
  const brandName = settings?.brand_name || 'PrimeVault';
  const defaultCredit = settings?.default_credit || 'cr.Songsak';

  // ดึงประวัติย้อนหลัง 7 วัน เพื่อกันซ้ำทั้งพื้นหลัง เลย์เอาต์ และฟอนต์
  const { data: recentDrops } = await supabase
    .from('daily_drops')
    .select('drop_date, slot_number, template_style')
    .gte('drop_date', sevenDaysAgo);

  const doneSlots = new Set();
  const usedBgKeys7d = new Set();
  const usedFontsToday = new Set();
  const usedLayoutsToday = new Set();

  for (const row of recentDrops || []) {
    if (row.drop_date === today) doneSlots.add(row.slot_number);
    const parts = String(row.template_style || '').split('|');
    if (parts[0]) usedBgKeys7d.add(parts[0]);
    if (row.drop_date === today && parts[1]) usedLayoutsToday.add(parts[1]);
    if (row.drop_date === today && parts[2]) usedFontsToday.add(parts[2]);
  }

  const customBgs = await listCustomBackgrounds();
  console.log(`🖼️ Custom backgrounds found in Storage: ${customBgs.length} | Pexels API: ${PEXELS_API_KEY ? 'ON' : 'OFF'}`);

  const { data: recentRows } = await supabase
    .from('contents')
    .select('body')
    .order('created_at', { ascending: false })
    .limit(20);

  const recentSamples = (recentRows || []).map((r) => r.body);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });

  let createdCount = 0;

  try {
    for (let slot = 1; slot <= targetQuota; slot++) {
      if (doneSlots.has(slot)) {
        console.log(`⏭️ Slot ${slot}/${targetQuota} already exists for ${today}, skipping.`);
        continue;
      }

      const blueprint = SLOT_BLUEPRINTS[(slot - 1) % SLOT_BLUEPRINTS.length];
      const visual = await selectVisualLook(blueprint, customBgs, usedBgKeys7d, usedFontsToday, usedLayoutsToday);

      console.log(`✨ Slot ${slot}/${targetQuota} [${blueprint.type}] -> ${visual.styleRecord}`);

      let generated = null;
      try {
        generated = await generateWithGemini(blueprint, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on slot ${slot}: ${err.message}. Falling back to vault.`);
      }

      if (!generated) {
        generated = await fallbackFromVault(defaultCredit);
      }
      if (!generated) {
        console.warn(`⚠️ No content available for slot ${slot}. Skipping.`);
        continue;
      }

      let contentId = generated.existingContentId || null;
      if (!contentId) {
        const contentHash = hashText(generated.body);
        const { data: insertedContent, error: insertErr } = await supabase
          .from('contents')
          .upsert(
            {
              category_id: blueprint.categoryId,
              content_type: blueprint.type,
              title: generated.title,
              body: generated.body,
              author_credit: generated.author_credit,
              status: 'queued',
              source: 'ai_auto',
              content_hash: contentHash
            },
            { onConflict: 'content_hash' }
          )
          .select('id')
          .single();

        if (insertErr) {
          console.error(`❌ Failed to save content for slot ${slot}:`, insertErr.message);
          continue;
        }
        contentId = insertedContent.id;
        recentSamples.unshift(generated.body);
      }

      const html = buildPosterHtml({
        visual,
        badge: blueprint.label,
        title: generated.title,
        body: generated.body,
        credit: generated.author_credit,
        brandName,
        dateLabel: today
      });

      await page.setContent(html, { waitUntil: 'networkidle' });
      await page.evaluate(async (fontName) => {
        const img = document.getElementById('bgPhoto');
        if (img && !img.complete) {
          await new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
            setTimeout(resolve, 6000);
          });
        }
        try {
          await document.fonts.load(`400 44px "${fontName}"`);
          await document.fonts.load(`700 44px "${fontName}"`);
        } catch {}
        await document.fonts.ready;
      }, visual.fontName);

      const imageBuffer = await page.screenshot({ type: 'png' });

      const imagePath = `${today}/slot-${slot}-${blueprint.type}.png`;
      const { error: uploadErr } = await supabase.storage
        .from('quote-images')
        .upload(imagePath, imageBuffer, { contentType: 'image/png', upsert: true });

      if (uploadErr) {
        console.error(`❌ Storage upload failed on slot ${slot}:`, uploadErr.message);
        continue;
      }

      const { data: publicUrlData } = supabase.storage
        .from('quote-images')
        .getPublicUrl(imagePath);

      const captionReady = [generated.caption, '', generated.author_credit, '', generated.hashtags]
        .filter((line) => line !== null && line !== undefined)
        .join('\n')
        .trim();

      const { error: dropErr } = await supabase.from('daily_drops').insert({
        drop_date: today,
        slot_number: slot,
        content_id: contentId,
        content_type: blueprint.type,
        category_id: blueprint.categoryId,
        title: generated.title,
        body: generated.body,
        caption_ready: captionReady,
        hashtags: generated.hashtags,
        template_style: visual.styleRecord,
        image_path: imagePath,
        image_url: publicUrlData.publicUrl,
        status: 'ready'
      });

      if (dropErr) {
        console.error(`❌ Failed to insert daily_drop slot ${slot}:`, dropErr.message);
        continue;
      }

      createdCount++;
      console.log(`✅ Slot ${slot} ready: ${publicUrlData.publicUrl}`);
    }
  } finally {
    await browser.close();
  }

  console.log(`🎉 Completed! Created ${createdCount} new visual post(s) for ${today}.`);
}

main().catch((err) => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
