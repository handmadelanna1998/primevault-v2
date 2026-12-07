import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ================= 1. ตัวแปรสภาพแวดล้อม =================
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

// ================= 2. ฟังก์ชันช่วยพื้นฐาน =================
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

function getBrandLogoDataUri() {
  const candidatePaths = [
    path.resolve(__dirname, '../public/icon-512.png'),
    path.resolve(__dirname, '../public/icon-512.jpg'),
    path.resolve(__dirname, '../public/icon-512.jpeg'),
    path.resolve(__dirname, '../public/icon-512.webp')
  ];

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      const ext = path.extname(p).toLowerCase();
      const mime =
        ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : 'image/png';
      const b64 = fs.readFileSync(p).toString('base64');
      return `data:${mime};base64,${b64}`;
    }
  }

  // โลโก้สำรองกรณีหาไฟล์ public/icon-512.png ไม่เจอ
  const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="28" fill="#0F1117"/>
    <circle cx="64" cy="64" r="46" fill="none" stroke="#E5C158" stroke-width="3.5"/>
    <rect x="46" y="34" width="36" height="60" rx="8" fill="none" stroke="#E5C158" stroke-width="5"/>
    <rect x="56" y="26" width="16" height="8" rx="3" fill="#E5C158"/>
    <rect x="52" y="76" width="24" height="11" rx="3" fill="#FF3B30"/>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(fallbackSvg).toString('base64')}`;
}

function parseLangWeights(raw) {
  const weights = { th: 60, en: 20, mix: 20 };
  for (const part of String(raw || '').split(',')) {
    const [k, v] = part.split(':').map((s) => s.trim().toLowerCase());
    const num = Number(v);
    if (['th', 'en', 'mix'].includes(k) && !Number.isNaN(num) && num >= 0) {
      weights[k] = num;
    }
  }
  const sum = weights.th + weights.en + weights.mix;
  if (sum <= 0) return { th: 1, en: 0, mix: 0 };
  return {
    th: weights.th / sum,
    en: weights.en / sum,
    mix: weights.mix / sum
  };
}

function pickLangModeByRatio(weights, usedLangsToday) {
  const modes = ['th', 'en', 'mix'].filter((m) => weights[m] > 0);
  if (modes.length === 0) return 'th';

  const counts = { th: 0, en: 0, mix: 0 };
  for (const m of usedLangsToday) {
    if (counts[m] !== undefined) counts[m]++;
  }
  const totalNext = counts.th + counts.en + counts.mix + 1;

  let maxDeficit = -Infinity;
  let tiedBest = [];

  for (const m of modes) {
    const deficit = weights[m] - counts[m] / totalNext;
    if (deficit > maxDeficit + 1e-9) {
      maxDeficit = deficit;
      tiedBest = [m];
    } else if (Math.abs(deficit - maxDeficit) <= 1e-9) {
      tiedBest.push(m);
    }
  }

  return tiedBest[Math.floor(Math.random() * tiedBest.length)];
}

// ================= 3. คู่ฟอนต์ไทย+อังกฤษ 10 คู่ + 10 ธีม + 3 เลย์เอาต์ =================
const FONT_PAIRINGS = [
  { id: 'Noto Serif Thai',    thai: 'Noto Serif Thai',    latin: 'Playfair Display',   moods: ['quote', 'philosopher', 'poem', 'teaching'] },
  { id: 'Prompt',             thai: 'Prompt',             latin: 'Plus Jakarta Sans',  moods: ['quote', 'article', 'business'] },
  { id: 'Sarabun',            thai: 'Sarabun',            latin: 'Lora',               moods: ['article', 'teaching', 'philosopher'] },
  { id: 'Kanit',              thai: 'Kanit',              latin: 'Montserrat',         moods: ['quote', 'business', 'article'] },
  { id: 'Mitr',               thai: 'Mitr',               latin: 'Quicksand',          moods: ['quote', 'poem', 'teaching'] },
  { id: 'Sriracha',           thai: 'Sriracha',           latin: 'Caveat',             moods: ['quote', 'poem'] },
  { id: 'Charmonman',         thai: 'Charmonman',         latin: 'Cormorant Garamond', moods: ['poem', 'philosopher'] },
  { id: 'IBM Plex Sans Thai', thai: 'IBM Plex Sans Thai', latin: 'IBM Plex Sans',      moods: ['article', 'business', 'teaching'] },
  { id: 'Chakra Petch',       thai: 'Chakra Petch',       latin: 'Space Grotesk',      moods: ['business', 'philosopher'] },
  { id: 'Anuphan',            thai: 'Anuphan',            latin: 'DM Sans',            moods: ['quote', 'article', 'teaching'] }
];

const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?' +
  [
    'family=Anuphan:wght@400;600',
    'family=Caveat:wght@500;700',
    'family=Chakra+Petch:wght@400;600',
    'family=Charmonman:wght@400;700',
    'family=Cormorant+Garamond:ital,wght@0,500;0,700;1,500',
    'family=DM+Sans:wght@400;600',
    'family=IBM+Plex+Sans+Thai:wght@400;600',
    'family=IBM+Plex+Sans:wght@400;600',
    'family=Kanit:wght@300;500',
    'family=Lora:ital,wght@0,400;0,600;1,400',
    'family=Mitr:wght@300;500',
    'family=Montserrat:wght@400;600',
    'family=Noto+Serif+Thai:wght@400;600;700',
    'family=Playfair+Display:ital,wght@0,500;0,700;1,500',
    'family=Plus+Jakarta+Sans:wght@400;600',
    'family=Prompt:wght@300;400;500;600;700',
    'family=Quicksand:wght@400;600',
    'family=Sarabun:wght@400;600',
    'family=Space+Grotesk:wght@400;600',
    'family=Sriracha'
  ].join('&') +
  '&display=swap';

const LAYOUTS = ['classic-frame', 'editorial-left', 'minimal-film'];

const THEMES = {
  'dark-luxury': {
    bg: 'radial-gradient(circle at 20% 15%, rgba(212,175,55,0.18), transparent 45%), linear-gradient(160deg, #0b0d12 0%, #151922 100%)',
    text: '#f4f4f5', muted: '#a1a1aa', accent: '#e5c158', border: 'rgba(229,193,88,0.32)', cardBg: 'rgba(18,22,30,0.68)'
  },
  'moody-film': {
    bg: 'radial-gradient(circle at 50% 25%, rgba(245,158,11,0.16), transparent 55%), linear-gradient(180deg, #141210 0%, #221d19 55%, #0e0c0a 100%)',
    text: '#f5f0e6', muted: '#b0a89f', accent: '#e5b869', border: 'rgba(245,240,230,0.18)', cardBg: 'rgba(30,26,23,0.52)'
  },
  'midnight-emerald': {
    bg: 'radial-gradient(circle at 80% 20%, rgba(52,211,153,0.18), transparent 48%), linear-gradient(155deg, #061714 0%, #0d2b24 55%, #061411 100%)',
    text: '#ecfdf5', muted: '#98bdb2', accent: '#6ee7b7', border: 'rgba(110,231,183,0.28)', cardBg: 'rgba(7,32,26,0.58)'
  },
  'minimal-paper': {
    bg: 'radial-gradient(circle at 15% 15%, rgba(180,150,100,0.12), transparent 45%), linear-gradient(180deg, #f8f5ef 0%, #eee7da 100%)',
    text: '#1f1d1a', muted: '#6b655c', accent: '#9a7228', border: 'rgba(31,29,26,0.15)', cardBg: 'rgba(255,253,248,0.82)'
  },
  'editorial-indigo': {
    bg: 'radial-gradient(circle at 90% 10%, rgba(99,102,241,0.22), transparent 48%), linear-gradient(160deg, #0d1224 0%, #17203a 60%, #0b101d 100%)',
    text: '#f1f5f9', muted: '#94a3b8', accent: '#a5b4fc', border: 'rgba(165,180,252,0.28)', cardBg: 'rgba(17,24,45,0.65)'
  },
  'rose-dusk': {
    bg: 'radial-gradient(circle at 25% 80%, rgba(244,114,182,0.18), transparent 50%), linear-gradient(150deg, #190f16 0%, #2a1724 55%, #130b11 100%)',
    text: '#fdf2f8', muted: '#c8a8b9', accent: '#f472b6', border: 'rgba(244,114,182,0.28)', cardBg: 'rgba(32,18,27,0.58)'
  },
  'ocean-abyss': {
    bg: 'radial-gradient(circle at 75% 15%, rgba(56,189,248,0.18), transparent 48%), linear-gradient(165deg, #071624 0%, #0f283e 60%, #06121d 100%)',
    text: '#f0f9ff', muted: '#98b9cc', accent: '#38bdf8', border: 'rgba(56,189,248,0.28)', cardBg: 'rgba(9,28,45,0.60)'
  },
  'sunset-terracotta': {
    bg: 'radial-gradient(circle at 80% 80%, rgba(251,146,60,0.20), transparent 50%), linear-gradient(155deg, #1f120d 0%, #331c13 55%, #170d09 100%)',
    text: '#fff7ed', muted: '#cfaea0', accent: '#fb923c', border: 'rgba(251,146,60,0.28)', cardBg: 'rgba(38,22,15,0.58)'
  },
  'warm-linen': {
    bg: 'radial-gradient(circle at 85% 20%, rgba(190,140,90,0.14), transparent 50%), linear-gradient(160deg, #f4eee4 0%, #e7ddd0 100%)',
    text: '#29221b', muted: '#75685a', accent: '#8c5a2b', border: 'rgba(41,34,27,0.16)', cardBg: 'rgba(253,249,244,0.80)'
  },
  'sage-mist': {
    bg: 'radial-gradient(circle at 20% 80%, rgba(134,239,172,0.14), transparent 50%), linear-gradient(160deg, #eef4f0 0%, #dee9e2 100%)',
    text: '#1b2821', muted: '#5a7064', accent: '#2f6f4e', border: 'rgba(27,40,33,0.15)', cardBg: 'rgba(249,253,250,0.82)'
  }
};

const THEME_KEYS = Object.keys(THEMES);

// ================= 4. โจทย์คอนเทนต์ประจำวัน =================
const SLOT_BLUEPRINTS = [
  {
    type: 'quote',
    categoryId: 'encourage',
    promptGuide: 'เขียนคำคมให้กำลังใจ/ฮีลใจคนเหนื่อยล้า 1-2 ประโยค สละสลวย มีอุปมาอุปไมย ไม่ซ้ำซาก'
  },
  {
    type: 'philosopher',
    categoryId: 'brainflow',
    promptGuide: 'เขียนข้อคิดเชิงปรัชญาหรือสัจธรรมชีวิตสไตล์นักปราชญ์ 2-3 ประโยค อ่านแล้วฉุกคิดลึกซึ้ง'
  },
  {
    type: 'poem',
    categoryId: 'poem',
    promptGuide: 'แต่งบทกวีหรือกลอนสั้น 3-4 บรรทัด (คั่นด้วย \\n) จังหวะนุ่มนวล ปลอบโยนหัวใจ'
  },
  {
    type: 'teaching',
    categoryId: 'stoic',
    promptGuide: 'เขียนคำสอนเตือนสติเรื่องการปล่อยวาง การเติบโต หรือความสงบในใจ ประมาณ 35-55 คำ'
  },
  {
    type: 'article',
    categoryId: 'growth',
    promptGuide: 'เขียนมินิบทความที่มีหัวข้อสั้น (title) และเนื้อหา 2 ย่อหน้าสั้น ๆ (รวมไม่เกิน 75 คำ) เรื่องการรักตัวเองและวินัย'
  }
];

// ================= 5. แหล่งพื้นหลัง & การสุ่มสไตล์ไม่ซ้ำ 7 วัน =================
async function listCustomBackgrounds() {
  const { data, error } = await supabase.storage
    .from('quote-images')
    .list('backgrounds', { limit: 100 });

  if (error || !data) return [];
  return data
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
    .map((f) => {
      const { data: pub } = supabase.storage
        .from('quote-images')
        .getPublicUrl(`backgrounds/${f.name}`);
      return { key: `custom:${f.name}`, imageUrl: pub.publicUrl };
    });
}

function selectVisualLook(
  blueprint,
  customBgs,
  usedBgKeys7d,
  usedFontsToday,
  usedLayoutsToday,
  usedLangsToday,
  langWeights
) {
  const moodFonts = FONT_PAIRINGS.filter((f) => f.moods.includes(blueprint.type));
  const pairing = pickUnused(moodFonts.length ? moodFonts : FONT_PAIRINGS, usedFontsToday, (f) => f.id);
  usedFontsToday.add(pairing.id);

  const layout = pickUnused(LAYOUTS, usedLayoutsToday);
  usedLayoutsToday.add(layout);

  const langMode = pickLangModeByRatio(langWeights, usedLangsToday);
  usedLangsToday.push(langMode);

  let bgKey = '';
  let bgImageUrl = null;
  const themeKey = pickUnused(THEME_KEYS, usedBgKeys7d, (k) => `theme:${k}`);

  const unusedCustom = customBgs.filter((b) => !usedBgKeys7d.has(b.key));
  if (unusedCustom.length > 0) {
    const pick = unusedCustom[Math.floor(Math.random() * unusedCustom.length)];
    bgKey = pick.key;
    bgImageUrl = pick.imageUrl;
  } else if (customBgs.length > 0) {
    const pick = customBgs[Math.floor(Math.random() * customBgs.length)];
    bgKey = pick.key;
    bgImageUrl = pick.imageUrl;
  } else {
    bgKey = `theme:${themeKey}`;
  }

  usedBgKeys7d.add(bgKey);

  return {
    bgKey,
    bgImageUrl,
    themeKey,
    layout,
    langMode,
    pairing,
    styleRecord: `${bgKey}|${layout}|${pairing.id}|${langMode}`
  };
}

// ================= 6. เรียก Gemini API สร้างข้อความตามโหมดภาษา =================
function buildLangInstruction(langMode) {
  if (langMode === 'en') {
    return 'ภาษา: เขียนเนื้อหาหลัก (title, body) เป็นภาษาอังกฤษล้วนที่สละสลวย เป็นธรรมชาติ ระดับนักเขียนสากล ส่วนแคปชัน (caption) เขียนเป็นภาษาอังกฤษคู่กับคำแปล/มุมมองภาษาไทยสั้น ๆ และใส่แฮชแท็กภาษาอังกฤษ';
  }
  if (langMode === 'mix') {
    return 'ภาษา: เขียนแบบผสมผสานภาษาไทยกับภาษาอังกฤษอย่างลงตัวและเป็นธรรมชาติ (เช่น ประโยคภาษาไทยแทรกวลีภาษาอังกฤษสั้น ๆ ที่คมคาย หรือมีบรรทัดภาษาอังกฤษคู่กับภาษาไทยที่สอดคล้องกัน) ส่วนแคปชันและแฮชแท็กให้ผสมทั้งไทยและอังกฤษ';
  }
  return 'ภาษา: เขียนเป็นภาษาไทยที่สละสลวย ลึกซึ้ง สะกดถูกต้อง 100% พร้อมแฮชแท็กภาษาไทย';
}

async function generateWithGemini(blueprint, langMode, recentSamples, defaultCredit) {
  if (!GEMINI_API_KEY) return null;

  const avoidList = recentSamples
    .slice(0, 12)
    .map((t, i) => `${i + 1}. ${t.slice(0, 80)}`)
    .join('\n');

  const prompt = `คุณคือนักเขียนวรรณศิลป์และครีเอเตอร์ระดับมืออาชีพ
โจทย์วันนี้: ${blueprint.promptGuide}
${buildLangInstruction(langMode)}

กฎสำคัญ:
- ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
- ห้ามใส่เครดิตหรืออีโมจิรกตาลงในเนื้อหาหลัก (body)
- ตอบกลับเป็น JSON เท่านั้น ตามโครงสร้างนี้:
{
  "title": "หัวข้อสั้น 3-7 คำ (ถ้าเป็นคำคมสั้นให้เว้นว่างได้)",
  "body": "เนื้อหาหลักสำหรับวางบนภาพ (ใช้ \\n เพื่อขึ้นบรรทัดใหม่ให้จัดวางสวย)",
  "caption": "แคปชันโพสต์โซเชียลสั้น ๆ 1-2 บรรทัด",
  "hashtags": "#แฮชแท็ก 4-5 คำ คั่นด้วยช่องว่าง"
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
    hashtags: (parsed.hashtags || '#มนุษย์แบตเสื่อม #พลังใจ').trim(),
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
    hashtags: '#มนุษย์แบตเสื่อม #คำคมชีวิต #พลังใจ',
    author_credit: pick.author_credit || defaultCredit
  };
}

// ================= 7. เรนเดอร์โปสเตอร์ (โลโก้บนซ้าย + ชื่อแบรนด์บนขวา + เครดิตล่างขวา) =================
function buildPosterHtml({ visual, title, body, credit, brandName, logoDataUri }) {
  const formattedBody = escapeHtml(body).replace(/\n/g, '<br>');
  const safeTitle = escapeHtml(title);
  const safeCredit = escapeHtml(credit);
  const safeBrand = escapeHtml(brandName);

  const t = THEMES[visual.themeKey] || THEMES['dark-luxury'];
  const hasPhoto = Boolean(visual.bgImageUrl);
  const isLeft = visual.layout === 'editorial-left';
  const isMinimal = visual.layout === 'minimal-film';

  const textColor = hasPhoto ? '#ffffff' : t.text;
  const mutedColor = hasPhoto ? 'rgba(255,255,255,0.82)' : t.muted;
  const accentColor = hasPhoto ? '#f3d98b' : t.accent;
  const borderColor = hasPhoto ? 'rgba(255,255,255,0.24)' : t.border;
  const cardBg = hasPhoto
    ? (isMinimal ? 'rgba(10,10,12,0.32)' : 'rgba(10,12,16,0.48)')
    : (isMinimal ? 'transparent' : t.cardBg);

  const fontStack = `'${visual.pairing.latin}', '${visual.pairing.thai}', 'Prompt', sans-serif`;
  const isScriptFont = visual.pairing.id === 'Charmonman' || visual.pairing.id === 'Sriracha';
  const len = body.length;
  const bodySize =
    len < 65 ? (isScriptFont ? '58px' : '52px')
    : len < 130 ? (isScriptFont ? '48px' : '43px')
    : len < 220 ? (isScriptFont ? '40px' : '36px')
    : '31px';

  return `<!DOCTYPE html>
<html lang="${visual.langMode === 'en' ? 'en' : 'th'}">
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
      font-family: 'Prompt', 'Plus Jakarta Sans', sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: ${isMinimal ? '92px' : '74px'};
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
      border: ${isMinimal ? 'none' : `1.5px solid ${borderColor}`};
      border-radius: ${isMinimal ? '0px' : '36px'};
      background: ${cardBg};
      backdrop-filter: ${hasPhoto && !isMinimal ? 'blur(10px)' : 'none'};
      padding: ${isMinimal ? '28px 16px' : '68px 74px'};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: ${isMinimal ? 'none' : '0 30px 90px rgba(0,0,0,0.35)'};
    }
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand-logo-wrap {
      width: 68px;
      height: 68px;
      border-radius: 18px;
      overflow: hidden;
      border: 1.5px solid ${borderColor};
      background: #0f1117;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.32);
    }
    .brand-logo-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .top-brand-label {
      font-size: 24px;
      font-weight: 500;
      color: ${accentColor};
      letter-spacing: 0.04em;
    }
    .content-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      text-align: ${isLeft ? 'left' : 'center'};
      gap: 28px;
      padding: 36px 0;
      border-left: ${isLeft ? `4px solid ${accentColor}` : 'none'};
      padding-left: ${isLeft ? '36px' : '0'};
    }
    .quote-mark {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 94px;
      line-height: 0.5;
      color: ${accentColor};
      opacity: 0.5;
      margin-bottom: -6px;
    }
    .title {
      font-family: ${fontStack};
      font-size: 42px;
      font-weight: 700;
      color: ${accentColor};
      line-height: 1.42;
      text-shadow: ${hasPhoto ? '0 4px 18px rgba(0,0,0,0.5)' : 'none'};
    }
    .body {
      font-family: ${fontStack};
      font-size: ${bodySize};
      font-weight: 400;
      line-height: 1.78;
      color: ${textColor};
      word-break: break-word;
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
      justify-content: flex-end;
      border-top: 1px solid ${borderColor};
      padding-top: 26px;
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
      <div class="brand-logo-wrap">
        <img class="brand-logo-img" src="${logoDataUri}" alt="Logo" />
      </div>
      <span class="top-brand-label">${safeBrand}</span>
    </div>

    <div class="content-wrap">
      ${!isLeft ? '<div class="quote-mark">“</div>' : ''}
      ${safeTitle ? `<h1 class="title">${safeTitle}</h1>` : ''}
      <p class="body">${formattedBody}</p>
      <div class="divider"></div>
    </div>

    <div class="footer">
      <span class="credit">${safeCredit}</span>
    </div>
  </div>
</body>
</html>`;
}

// ================= 8. รันกระบวนการผลิตภาพประจำวัน =================
async function main() {
  const today = getBangkokDateString(0);
  const sevenDaysAgo = getBangkokDateString(-7);

  const { data: settings } = await supabase
    .from('app_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  const targetQuota = Math.min(Math.max(FORCE_QUOTA || settings?.daily_quota || 3, 1), 5);
  const brandName = settings?.brand_name || 'มนุษย์แบตเสื่อม';
  const defaultCredit = settings?.default_credit || 'cr.Songsak';
  const langMixRaw = settings?.lang_mix || process.env.LANG_MIX || 'th:60,en:20,mix:20';
  const langWeights = parseLangWeights(langMixRaw);
  const logoDataUri = getBrandLogoDataUri();

  console.log(`🚀 PrimeVault Auto Studio starting for ${today} | Quota=${targetQuota} | LANG_MIX=${langMixRaw}`);

  const { data: recentDrops } = await supabase
    .from('daily_drops')
    .select('drop_date, slot_number, template_style')
    .gte('drop_date', sevenDaysAgo);

  const doneSlots = new Set();
  const usedBgKeys7d = new Set();
  const usedFontsToday = new Set();
  const usedLayoutsToday = new Set();
  const usedLangsToday = [];

  for (const row of recentDrops || []) {
    if (row.drop_date === today) doneSlots.add(row.slot_number);
    const parts = String(row.template_style || '').split('|');
    if (parts[0]) usedBgKeys7d.add(parts[0]);
    if (row.drop_date === today && parts[1]) usedLayoutsToday.add(parts[1]);
    if (row.drop_date === today && parts[2]) usedFontsToday.add(parts[2]);
    if (row.drop_date === today && parts[3]) usedLangsToday.push(parts[3]);
  }

  const customBgs = await listCustomBackgrounds();
  console.log(`🖼️ Custom backgrounds in Storage: ${customBgs.length}`);

  const { data: recentRows } = await supabase
    .from('contents')
    .select('body')
    .order('created_at', { ascending: false })
    .limit(20);

  const recentSamples = (recentRows || []).map((r) => r.body);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1080, height: 1350 },
    deviceScaleFactor: 1
  });

  let createdCount = 0;

  try {
    for (let slot = 1; slot <= targetQuota; slot++) {
      if (doneSlots.has(slot)) {
        console.log(`⏭️ Slot ${slot}/${targetQuota} already exists for ${today}, skipping.`);
        continue;
      }

      const blueprint = SLOT_BLUEPRINTS[(slot - 1) % SLOT_BLUEPRINTS.length];
      const visual = selectVisualLook(
        blueprint,
        customBgs,
        usedBgKeys7d,
        usedFontsToday,
        usedLayoutsToday,
        usedLangsToday,
        langWeights
      );

      console.log(`✨ Slot ${slot}/${targetQuota} [${blueprint.type} / ${visual.langMode}] -> ${visual.styleRecord}`);

      let generated = null;
      try {
        generated = await generateWithGemini(blueprint, visual.langMode, recentSamples, defaultCredit);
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
        title: generated.title,
        body: generated.body,
        credit: generated.author_credit,
        brandName,
        logoDataUri
      });

      await page.setContent(html, { waitUntil: 'networkidle' });
      await page.evaluate(async (pairing) => {
        const img = document.getElementById('bgPhoto');
        if (img && !img.complete) {
          await new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
            setTimeout(resolve, 6000);
          });
        }
        for (const f of [pairing.thai, pairing.latin]) {
          try { await document.fonts.load(`400 44px "${f}"`); } catch {}
          try { await document.fonts.load(`700 44px "${f}"`); } catch {}
        }
        await document.fonts.ready;
      }, visual.pairing);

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

      const captionReady = [generated.caption, generated.author_credit, generated.hashtags]
        .filter((s) => Boolean(s && String(s).trim()))
        .join('\n\n')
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
