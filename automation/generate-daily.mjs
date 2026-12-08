import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;
const FORCE_REGENERATE = String(process.env.FORCE_REGENERATE || '').toLowerCase() === 'true';

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getBangkokDateString = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(
    new Date(Date.now() + offsetDays * 86400000)
  );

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
  const candidates = [
    '../public/icon-512.png',
    '../public/icon-512.jpg',
    '../public/icon-512.jpeg',
    '../public/icon-512.webp'
  ];
  for (const rel of candidates) {
    const full = path.resolve(__dirname, rel);
    if (fs.existsSync(full)) {
      const ext = path.extname(full).toLowerCase();
      const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
      return `data:${mime};base64,${fs.readFileSync(full).toString('base64')}`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="28" fill="#F5F0E6"/>
    <path d="M40 58 A24 24 0 0 1 88 58 Z" fill="#C85A32"/>
    <path d="M24 72 Q64 56 104 68" fill="none" stroke="#1E1D1B" stroke-width="5" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function parseLangWeights(raw) {
  const w = { th: 60, en: 20, mix: 20 };
  for (const part of String(raw || '').split(',')) {
    const [k, v] = part.split(':').map((s) => s.trim().toLowerCase());
    const n = Number(v);
    if (['th', 'en', 'mix'].includes(k) && !Number.isNaN(n) && n >= 0) w[k] = n;
  }
  const sum = w.th + w.en + w.mix;
  return sum <= 0 ? { th: 1, en: 0, mix: 0 } : { th: w.th / sum, en: w.en / sum, mix: w.mix / sum };
}

function pickLangModeByRatio(weights, usedLangsToday) {
  const modes = ['th', 'en', 'mix'].filter((m) => weights[m] > 0);
  if (modes.length === 0) return 'th';
  const counts = { th: 0, en: 0, mix: 0 };
  for (const m of usedLangsToday) if (counts[m] !== undefined) counts[m]++;
  const totalNext = counts.th + counts.en + counts.mix + 1;

  let maxDeficit = -Infinity;
  let tied = [];
  for (const m of modes) {
    const deficit = weights[m] - counts[m] / totalNext;
    if (deficit > maxDeficit + 1e-9) { maxDeficit = deficit; tied = [m]; }
    else if (Math.abs(deficit - maxDeficit) <= 1e-9) tied.push(m);
  }
  return tied[Math.floor(Math.random() * tied.length)];
}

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
    'family=Anuphan:wght@400;600', 'family=Caveat:wght@500;700', 'family=Chakra+Petch:wght@400;600',
    'family=Charmonman:wght@400;700', 'family=Cormorant+Garamond:ital,wght@0,500;0,700;1,500',
    'family=DM+Sans:wght@400;600', 'family=Great+Vibes', 'family=IBM+Plex+Sans+Thai:wght@400;600',
    'family=IBM+Plex+Sans:wght@400;600', 'family=Kanit:wght@300;500', 'family=Lora:ital,wght@0,400;0,600;1,400',
    'family=Mitr:wght@300;500', 'family=Montserrat:wght@400;600', 'family=Noto+Serif+Thai:wght@400;600;700',
    'family=Playfair+Display:ital,wght@0,500;0,700;1,500', 'family=Plus+Jakarta+Sans:wght@400;600',
    'family=Prompt:wght@300;400;500;600;700', 'family=Quicksand:wght@400;600',
    'family=Sarabun:wght@400;600', 'family=Space+Grotesk:wght@400;600', 'family=Sriracha'
  ].join('&') + '&display=swap';

const LAYOUTS = ['classic-frame', 'editorial-left', 'minimal-film'];
const PHOTO_EFFECTS = ['crisp', 'soft-blur', 'faded-mist'];

const CURATED_PHOTO_IDS = [
  10, 11, 13, 14, 15, 16, 17, 18, 19, 28, 29, 37, 42, 48, 49, 54, 57, 65, 70, 74,
  76, 82, 88, 92, 96, 103, 110, 116, 120, 128, 136, 142, 149, 152, 160, 164, 171,
  175, 180, 184, 188, 192, 197, 201, 206, 211, 218, 225, 231, 238, 244, 250, 256
];

const THEMES = {
  'dark-luxury': { bg: 'radial-gradient(circle at 20% 15%, rgba(212,175,55,0.18), transparent 45%), linear-gradient(160deg, #0b0d12 0%, #151922 100%)', text: '#f4f4f5', muted: '#a1a1aa', accent: '#e5c158', border: 'rgba(229,193,88,0.32)', cardBg: 'rgba(18,22,30,0.62)' },
  'moody-film': { bg: 'radial-gradient(circle at 50% 25%, rgba(245,158,11,0.16), transparent 55%), linear-gradient(180deg, #141210 0%, #221d19 55%, #0e0c0a 100%)', text: '#f5f0e6', muted: '#b0a89f', accent: '#e5b869', border: 'rgba(245,240,230,0.20)', cardBg: 'rgba(30,26,23,0.48)' },
  'midnight-emerald': { bg: 'radial-gradient(circle at 80% 20%, rgba(227,101,53,0.18), transparent 48%), linear-gradient(155deg, #091d17 0%, #14352b 55%, #081813 100%)', text: '#f4efe6', muted: '#9db8ae', accent: '#e8a274', border: 'rgba(244,239,230,0.24)', cardBg: 'rgba(10,32,26,0.52)' },
  'editorial-indigo': { bg: 'radial-gradient(circle at 90% 10%, rgba(99,102,241,0.22), transparent 48%), linear-gradient(160deg, #0d1224 0%, #17203a 60%, #0b101d 100%)', text: '#f1f5f9', muted: '#94a3b8', accent: '#a5b4fc', border: 'rgba(165,180,252,0.28)', cardBg: 'rgba(17,24,45,0.56)' },
  'rose-dusk': { bg: 'radial-gradient(circle at 25% 80%, rgba(244,114,182,0.18), transparent 50%), linear-gradient(150deg, #190f16 0%, #2a1724 55%, #130b11 100%)', text: '#fdf2f8', muted: '#c8a8b9', accent: '#f472b6', border: 'rgba(244,114,182,0.28)', cardBg: 'rgba(32,18,27,0.52)' },
  'ocean-abyss': { bg: 'radial-gradient(circle at 75% 15%, rgba(56,189,248,0.18), transparent 48%), linear-gradient(165deg, #071624 0%, #0f283e 60%, #06121d 100%)', text: '#f0f9ff', muted: '#98b9cc', accent: '#38bdf8', border: 'rgba(56,189,248,0.28)', cardBg: 'rgba(9,28,45,0.54)' },
  'sunset-terracotta': { bg: 'radial-gradient(circle at 80% 80%, rgba(200,90,50,0.22), transparent 50%), linear-gradient(155deg, #1f120d 0%, #331c13 55%, #170d09 100%)', text: '#fff7ed', muted: '#cfaea0', accent: '#f09464', border: 'rgba(240,148,100,0.28)', cardBg: 'rgba(38,22,15,0.52)' }
};

const THEME_KEYS = Object.keys(THEMES);

// =========================================================
// กำหนดโจทย์รูป + โจทย์แคปชันสั้น-กลาง-ยาวสลับกันทั้ง 5 สล็อต
// =========================================================
const SLOT_BLUEPRINTS = [
  {
    type: 'quote',
    categoryId: 'encourage',
    promptGuide: 'เขียนคำคมให้กำลังใจ/ฮีลใจคนเหนื่อยล้า 1-2 ประโยค สละสลวย อบอุ่น สไตล์สำนักพิมพ์ญี่ปุ่น ไม่ซ้ำซาก',
    captionGuide: '【แคปชันแบบสั้น-กระชับ 3-5 บรรทัด】เขียนเป็นคำพูดทักทายอบอุ่นเหมือนเพื่อนส่งกำลังใจให้กันตอนเช้า ขยายความจากข้อความบนภาพเล็กน้อย แล้วปิดท้ายด้วยคำถามปลายเปิดสั้น ๆ ชวนลูกเพจคอมเมนต์แบบเป็นกันเอง (ใช้ \\n\\n คั่นย่อหน้า)'
  },
  {
    type: 'philosopher',
    categoryId: 'brainflow',
    promptGuide: 'เขียนข้อคิดเชิงปรัชญาหรือสัจธรรมชีวิตสไตล์นักปราชญ์ 2-3 ประโยค อ่านแล้วฉุกคิดลึกซึ้ง',
    captionGuide: '【แคปชันแบบคำสอนขนาดกลาง 7-10 บรรทัด / 2-3 ย่อหน้า】เปิดประโยคแรกให้คมคายชวนกด "ดูเพิ่มเติม" จากนั้นขยายความจากข้อความบนภาพเป็นข้อคิดเตือนสติเรื่องชีวิต การงาน หรือความสัมพันธ์ ที่คนวัยทำงานอ่านแล้วรู้สึกตรงใจจนอยากกดแชร์ (ห้ามเขียนแบบเทศนา ให้ใช้ภาษาจริงใจเหมือนคุยกับเพื่อน ใช้ \\n\\n คั่นย่อหน้า)'
  },
  {
    type: 'poem',
    categoryId: 'poem',
    promptGuide: 'แต่งบทกวีหรือกลอนสั้น 3-4 บรรทัด (คั่นด้วย \\n) จังหวะนุ่มนวล ปลอบโยนหัวใจ',
    captionGuide: '【แคปชันกึ่งจดหมายปลอบใจ 5-8 บรรทัด / 2 ย่อหน้า】เขียนแทนความรู้สึกในใจของคนที่เหนื่อยมาทั้งวัน โทนละมุน นุ่มนวล เว้นจังหวะบรรทัดให้อ่านง่ายเหมือนหน้าหนังสือความเรียง ปิดท้ายด้วยประโยคสั้น ๆ ที่ทำให้คนอ่านรู้สึกว่ามีคนเข้าใจเขาอยู่ตรงนี้ (ใช้ \\n\\n คั่นย่อหน้า)'
  },
  {
    type: 'teaching',
    categoryId: 'stoic',
    promptGuide: 'เขียนคำสอนเตือนสติเรื่องการปล่อยวาง การเติบโต หรือความสงบในใจ ประมาณ 35-55 คำ',
    captionGuide: '【แคปชันบทความยาวสไตล์เพจหลักแสนไลก์ 12-16 บรรทัด / 3-4 ย่อหน้า】บรรทัดแรกต้องเป็น Hook ที่แทงใจดำหรือชวนหยุดอ่านให้คนกด "ดูเพิ่มเติม" ย่อหน้ากลางเล่าสถานการณ์จริงในชีวิตประจำวันที่คนส่วนใหญ่กำลังเผชิญ (เช่น การกดดันตัวเอง ความคาดหวัง หรือการฝืนอยู่ในที่ที่ไม่ใช่) แล้วย่อหน้าสุดท้ายขมวดเป็นบทเรียนชีวิตที่อบอุ่นและนำไปใช้ได้จริง ปิดท้ายชวนส่งกำลังใจหรือคอมเมนต์เบา ๆ (แบ่งย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัดให้อ่านสบายตาบนมือถือ)'
  },
  {
    type: 'article',
    categoryId: 'growth',
    promptGuide: 'เขียนมินิบทความที่มีหัวข้อสั้น (title) และเนื้อหา 2 ย่อหน้าสั้น ๆ (รวมไม่เกิน 75 คำ) เรื่องการรักตัวเองและการค่อยๆ เติบโต',
    captionGuide: '【แคปชันจดหมายถึงชีวิตก่อนนอน 8-12 บรรทัด / 2-3 ย่อหน้า】เขียนในน้ำเสียงสงบ อ่อนโยน เหมือนบทความอ่านก่อนนอน ชวนผู้อ่านค่อย ๆ วางเรื่องหนักใจของวันนี้ลง ให้อภัยตัวเองในสิ่งที่ทำไม่ทันหรือพลาดไป และขอบคุณตัวเองที่อดทนมาได้จนจบวัน ปิดท้ายด้วยคำอวยพรสั้น ๆ ให้คืนนี้หลับสบาย (ใช้ \\n\\n คั่นย่อหน้า)'
  }
];

let discoveredModelsCache = null;

async function discoverFlashModels() {
  if (discoveredModelsCache) return discoveredModelsCache;
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': GEMINI_API_KEY }
    });
    if (!res.ok) return [];
    const data = await res.json();
    const models = (data.models || [])
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /gemini-.*flash/i.test(m.name) &&
        !/image|audio|tts|live|exp|thinking|embedding/i.test(m.name)
      )
      .map((m) => m.name.replace(/^models\//, ''))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

    discoveredModelsCache = models.slice(0, 6);
    if (discoveredModelsCache.length > 0) {
      console.log(`🔎 Auto-discovered Gemini Flash models: ${discoveredModelsCache.join(', ')}`);
    }
    return discoveredModelsCache;
  } catch (err) {
    console.warn(`⚠️ Model discovery failed: ${err.message}`);
    return [];
  }
}

async function listCustomBackgrounds() {
  const { data, error } = await supabase.storage.from('quote-images').list('backgrounds', { limit: 100 });
  if (error || !data) return [];
  return data
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
    .map((f) => ({
      key: `custom:${f.name}`,
      imageUrl: supabase.storage.from('quote-images').getPublicUrl(`backgrounds/${f.name}`).data.publicUrl
    }));
}

function selectVisualLook(
  blueprint, customBgs, usedBgKeys7d, usedFontsToday,
  usedLayoutsToday, usedEffectsToday, usedLangsToday, langWeights
) {
  const moodFonts = FONT_PAIRINGS.filter((f) => f.moods.includes(blueprint.type));
  const pairing = pickUnused(moodFonts.length ? moodFonts : FONT_PAIRINGS, usedFontsToday, (f) => f.id);
  usedFontsToday.add(pairing.id);

  const layout = pickUnused(LAYOUTS, usedLayoutsToday);
  usedLayoutsToday.add(layout);

  const photoEffect = pickUnused(PHOTO_EFFECTS, usedEffectsToday);
  usedEffectsToday.add(photoEffect);

  const langMode = pickLangModeByRatio(langWeights, usedLangsToday);
  usedLangsToday.push(langMode);

  const themeKey = pickUnused(THEME_KEYS, usedBgKeys7d, (k) => `theme:${k}`);

  let bgKey = '';
  let bgImageUrl = null;
  const unusedCustom = customBgs.filter((b) => !usedBgKeys7d.has(b.key));
  if (unusedCustom.length > 0) {
    const pick = unusedCustom[Math.floor(Math.random() * unusedCustom.length)];
    bgKey = pick.key;
    bgImageUrl = pick.imageUrl;
  } else {
    const photoId = pickUnused(CURATED_PHOTO_IDS, usedBgKeys7d, (id) => `photo:${id}`);
    bgKey = `photo:${photoId}`;
    bgImageUrl = `https://picsum.photos/id/${photoId}/1080/1350`;
  }

  usedBgKeys7d.add(bgKey);

  return {
    bgKey, bgImageUrl, photoEffect, themeKey, layout, langMode, pairing,
    styleRecord: `${bgKey}|${layout}|${pairing.id}|${langMode}|${photoEffect}`
  };
}

function buildLangInstruction(langMode) {
  if (langMode === 'en') {
    return 'ภาษาบนภาพ (title, body): เขียนเป็นภาษาอังกฤษล้วนที่สละสลวย ระดับนักเขียนสากล\nภาษาในแคปชัน (caption): เปิดประโยคแรกด้วยการแปล/ตีความข้อความบนภาพเป็นภาษาไทยอย่างสละสลวย แล้วเขียนขยายความต่อเป็นภาษาไทยตามโจทย์แคปชันด้านล่างเพื่อให้คนอ่านชาวไทยเข้าถึงและอินได้ลึกซึ้ง';
  }
  if (langMode === 'mix') {
    return 'ภาษาบนภาพ (title, body): เขียนแบบผสมผสานภาษาไทยกับภาษาอังกฤษอย่างลงตัว (เช่น ประโยคภาษาไทยแทรกวลีภาษาอังกฤษสั้น ๆ ที่คมคาย)\nภาษาในแคปชัน (caption): เขียนเป็นภาษาไทยสละสลวยตามโจทย์แคปชัน โดยสอดแทรกวลีภาษาอังกฤษสั้น ๆ อย่างเป็นธรรมชาติ';
  }
  return 'ภาษาบนภาพและแคปชัน: เขียนเป็นภาษาไทยที่สละสลวย ลึกซึ้ง สะกดถูกต้อง 100% เป็นธรรมชาติเหมือนนักเขียนมืออาชีพ';
}

async function callSingleGeminiModel(modelName, prompt, defaultCredit) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.9, responseMimeType: 'application/json' }
        })
      });

      if (!res.ok) {
        const errBody = (await res.text()).slice(0, 180);
        const err = new Error(`Gemini (${modelName}) HTTP ${res.status}: ${errBody}`);
        if (res.status === 404) throw Object.assign(err, { skipRetry: true });
        throw err;
      }

      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim());
      if (!parsed?.body || typeof parsed.body !== 'string') throw new Error('Invalid JSON payload');

      return {
        title: (parsed.title || '').trim(),
        body: parsed.body.trim(),
        caption: (parsed.caption || parsed.body).trim(),
        hashtags: (parsed.hashtags || '#เขียนถึงชีวิต #DearLife #คำคมชีวิต #ฮีลใจ').trim(),
        author_credit: defaultCredit
      };
    } catch (err) {
      if (err.skipRetry) throw err;
      console.warn(`⏳ Retry ${attempt}/2 on ${modelName}: ${err.message}`);
      if (attempt < 2) await sleep(attempt * 3000);
      else throw err;
    }
  }
  return null;
}

async function generateWithGemini(blueprint, langMode, recentSamples, defaultCredit) {
  if (!GEMINI_API_KEY) return null;
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');

  const prompt = `คุณคือนักเขียนความเรียงและเจ้าของเพจ Facebook ชื่อดังระดับหลายแสนผู้ติดตาม ชื่อเพจ "เขียนถึงชีวิต — DEAR LIFE." (โทนอบอุ่น ลึกซึ้ง จริงใจ ไม่ประดิษฐ์ ไม่สั่งสอนเหมือนตำรา)

โจทย์ข้อความบนภาพ (body): ${blueprint.promptGuide}
โจทย์แคปชันโพสต์ Facebook (caption): ${blueprint.captionGuide}
${buildLangInstruction(langMode)}

กฎสำคัญที่ต้องทำตามอย่างเคร่งครัด:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ห้ามใส่เครดิตหรืออีโมจิรกตาลงในเนื้อหาหลักบนภาพ (body)
3. แคปชัน (caption) ห้ามก๊อปข้อความบนภาพมาวางซ้ำเด็ดขาด แต่ต้องเขียน "ต่อยอด/ขยายความ/เล่าเรื่องเสริม" ให้เข้ากับข้อความบนภาพ และต้องมีความยาวตามโจทย์แคปชันที่กำหนด
4. ในแคปชันให้เว้นย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัดเพื่อให้อ่านสบายตาบนจอมือถือ ใช้อีโมจิแบบเรียบง่ายได้ไม่เกิน 1-2 ตัว (เช่น 🤍 🌿 ☀️)
5. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "หัวข้อสั้น 3-7 คำ (ถ้าเป็นคำคมสั้นให้เว้นว่างได้)",
  "body": "เนื้อหาหลักสำหรับวางบนภาพ (ใช้ \\n เพื่อขึ้นบรรทัดใหม่ให้จัดวางสวย)",
  "caption": "แคปชันโพสต์ Facebook ตามโจทย์ความยาวและสไตล์ที่กำหนดด้านบน (ใช้ \\n\\n เว้นย่อหน้าให้สวยงาม)",
  "hashtags": "#เขียนถึงชีวิต #DearLife ตามด้วยแฮชแท็กที่ตรงกับเนื้อหาอีก 2 คำ (รวมทั้งหมด 4 คำ)"
}`;

  const tried = new Set();
  const baseModels = [...new Set([
    GEMINI_MODEL,
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash'
  ])];

  let lastError = null;
  for (const modelName of baseModels) {
    tried.add(modelName);
    try {
      return await callSingleGeminiModel(modelName, prompt, defaultCredit);
    } catch (err) {
      lastError = err;
    }
  }

  const discovered = await discoverFlashModels();
  for (const modelName of discovered) {
    if (tried.has(modelName)) continue;
    tried.add(modelName);
    try {
      return await callSingleGeminiModel(modelName, prompt, defaultCredit);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All Gemini models failed');
}

async function fallbackFromVault(defaultCredit) {
  let { data } = await supabase
    .from('contents')
    .select('id, title, body, author_credit')
    .eq('status', 'unused')
    .order('created_at', { ascending: true })
    .limit(10);

  if (!data || data.length === 0) {
    const alt = await supabase
      .from('contents')
      .select('id, title, body, author_credit')
      .order('created_at', { ascending: true })
      .limit(15);
    data = alt.data || [];
  }

  if (!data || data.length === 0) return null;
  const pick = data[Math.floor(Math.random() * data.length)];
  return {
    existingContentId: pick.id,
    title: pick.title || '',
    body: pick.body,
    caption: `${pick.body}\n\nขอให้วันนี้เป็นวันที่ใจดีกับคุณนะครับ ค่อย ๆ เดิน ค่อย ๆ เติบโตไปในจังหวะของตัวเอง 🤍`,
    hashtags: '#เขียนถึงชีวิต #DearLife #คำคมชีวิต #ฮีลใจ',
    author_credit: pick.author_credit || defaultCredit
  };
}

async function cleanupOldDrops(retainDays = 90) {
  const cutoffDate = getBangkokDateString(-retainDays);
  const { data: oldDrops, error } = await supabase
    .from('daily_drops')
    .select('id, image_path')
    .lt('drop_date', cutoffDate);

  if (error || !oldDrops || oldDrops.length === 0) return;

  const paths = oldDrops.map((d) => d.image_path).filter(Boolean);
  if (paths.length > 0) {
    const { error: rmErr } = await supabase.storage.from('quote-images').remove(paths);
    if (rmErr) console.warn('⚠️ Failed to remove some old storage files:', rmErr.message);
  }
  const { error: delErr } = await supabase
    .from('daily_drops')
    .delete()
    .in('id', oldDrops.map((d) => d.id));

  if (delErr) console.warn('⚠️ Failed to delete old daily_drops rows:', delErr.message);
  else console.log(`🧹 Auto-cleaned ${oldDrops.length} old drop(s) before ${cutoffDate}`);
}

function formatSignatureCredit(credit) {
  const raw = String(credit || '').trim();
  if (!raw) return 'Cr.Songsak';
  if (/^cr\.?/i.test(raw)) return raw.replace(/^cr\.?\s*/i, 'Cr.');
  return `Cr.${raw}`;
}

function buildPosterHtml({ visual, title, body, credit, brandName, logoDataUri }) {
  const formattedBody = escapeHtml(body).replace(/\n/g, '<br>');
  const safeTitle = escapeHtml(title);
  const safeCredit = escapeHtml(formatSignatureCredit(credit));
  const safeBrand = escapeHtml(brandName);

  const t = THEMES[visual.themeKey] || THEMES['dark-luxury'];
  const hasPhoto = Boolean(visual.bgImageUrl);
  const isLeft = visual.layout === 'editorial-left';
  const isMinimal = visual.layout === 'minimal-film';

  let photoFilter = 'contrast(1.05) saturate(0.95)';
  let photoOpacity = '1';
  let photoTransform = 'scale(1.02)';
  let overlayBg = 'linear-gradient(180deg, rgba(6,8,12,0.42) 0%, rgba(6,8,12,0.62) 55%, rgba(6,8,12,0.74) 100%)';

  if (visual.photoEffect === 'soft-blur') {
    photoFilter = 'blur(7px) contrast(1.04) saturate(0.92)';
    photoTransform = 'scale(1.08)';
    overlayBg = 'linear-gradient(180deg, rgba(6,8,12,0.46) 0%, rgba(6,8,12,0.64) 55%, rgba(6,8,12,0.76) 100%)';
  } else if (visual.photoEffect === 'faded-mist') {
    photoFilter = 'blur(2px) grayscale(25%) contrast(0.96)';
    photoOpacity = '0.32';
    photoTransform = 'scale(1.04)';
    overlayBg = 'linear-gradient(180deg, rgba(8,10,16,0.28) 0%, rgba(8,10,16,0.48) 100%)';
  }

  const textColor = '#ffffff';
  const accentColor = visual.photoEffect === 'faded-mist' ? t.accent : '#f3d98b';
  const borderColor = 'rgba(255,255,255,0.22)';
  const cardBg = isMinimal
    ? 'rgba(10,12,16,0.22)'
    : (visual.photoEffect === 'faded-mist' ? 'rgba(14,17,24,0.42)' : 'rgba(10,12,16,0.44)');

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
      width: 1080px; height: 1350px; background: ${t.bg}; color: ${textColor};
      font-family: 'Prompt', 'Plus Jakarta Sans', sans-serif;
      display: flex; align-items: center; justify-content: center;
      padding: ${isMinimal ? '90px' : '72px'}; position: relative; overflow: hidden;
    }
    .bg-photo {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; z-index: 0;
      filter: ${photoFilter}; opacity: ${photoOpacity}; transform: ${photoTransform};
    }
    .photo-overlay { position: absolute; inset: 0; z-index: 1; background: ${overlayBg}; }
    .grain { position: absolute; inset: 0; z-index: 2; opacity: 0.04; background-image: radial-gradient(#ffffff 1px, transparent 0); background-size: 6px 6px; pointer-events: none; }
    .frame {
      position: relative; z-index: 3; width: 100%; height: 100%;
      border: ${isMinimal ? 'none' : `1.5px solid ${borderColor}`};
      border-radius: ${isMinimal ? '0px' : '36px'}; background: ${cardBg};
      backdrop-filter: ${!isMinimal && visual.photoEffect === 'crisp' ? 'blur(4px)' : 'none'};
      padding: ${isMinimal ? '24px 16px' : '64px 72px'};
      display: flex; flex-direction: column; justify-content: space-between;
      box-shadow: ${isMinimal ? 'none' : '0 30px 90px rgba(0,0,0,0.35)'};
    }
    .top-bar { display: flex; align-items: center; justify-content: space-between; }
    .brand-logo-wrap {
      width: 96px; height: 96px; border-radius: 24px; overflow: hidden;
      border: 1.5px solid ${borderColor}; background: #f5f0e6;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
    }
    .brand-logo-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .top-brand-label { font-size: 26px; font-weight: 500; color: ${accentColor}; letter-spacing: 0.04em; text-shadow: 0 2px 12px rgba(0,0,0,0.45); }
    .content-wrap {
      flex: 1; display: flex; flex-direction: column; justify-content: center;
      text-align: ${isLeft ? 'left' : 'center'}; gap: 28px; padding: 36px 0;
      border-left: ${isLeft ? `4px solid ${accentColor}` : 'none'};
      padding-left: ${isLeft ? '36px' : '0'};
    }
    .quote-mark { font-family: 'Playfair Display', Georgia, serif; font-size: 94px; line-height: 0.5; color: ${accentColor}; opacity: 0.55; margin-bottom: -6px; }
    .title { font-family: ${fontStack}; font-size: 42px; font-weight: 700; color: ${accentColor}; line-height: 1.42; text-shadow: 0 4px 18px rgba(0,0,0,0.55); }
    .body { font-family: ${fontStack}; font-size: ${bodySize}; font-weight: 400; line-height: 1.78; color: ${textColor}; word-break: break-word; text-shadow: 0 3px 16px rgba(0,0,0,0.60); }
    .divider { width: 86px; height: 3.5px; background: ${accentColor}; opacity: 0.85; margin: ${isLeft ? '0' : '0 auto'}; border-radius: 999px; }
    .footer { display: flex; align-items: center; justify-content: flex-end; border-top: 1px solid ${borderColor}; padding-top: 22px; }
    .credit {
      font-family: 'Great Vibes', cursive;
      font-size: 56px; font-weight: 400; color: ${accentColor};
      letter-spacing: 0.02em; line-height: 1;
      transform: rotate(-3deg); display: inline-block; opacity: 0.94;
      text-shadow: 0 3px 14px rgba(0, 0, 0, 0.5);
    }
  </style>
</head>
<body>
  ${hasPhoto ? `<img id="bgPhoto" class="bg-photo" src="${escapeHtml(visual.bgImageUrl)}" alt="" /><div class="photo-overlay"></div>` : ''}
  <div class="grain"></div>
  <div class="frame">
    <div class="top-bar">
      <div class="brand-logo-wrap"><img class="brand-logo-img" src="${logoDataUri}" alt="Logo" /></div>
      <span class="top-brand-label">${safeBrand}</span>
    </div>
    <div class="content-wrap">
      ${!isLeft ? '<div class="quote-mark">“</div>' : ''}
      ${safeTitle ? `<h1 class="title">${safeTitle}</h1>` : ''}
      <p class="body">${formattedBody}</p>
      <div class="divider"></div>
    </div>
    <div class="footer"><span class="credit">${safeCredit}</span></div>
  </div>
</body>
</html>`;
}

async function main() {
  const today = getBangkokDateString(0);
  const sevenDaysAgo = getBangkokDateString(-7);

  const { data: settings } = await supabase.from('app_settings').select('*').eq('id', 1).maybeSingle();
  const targetQuota = Math.min(Math.max(FORCE_QUOTA || settings?.daily_quota || 5, 1), 5);
  const brandName = settings?.brand_name || 'เขียนถึงชีวิต';
  const defaultCredit = settings?.default_credit || 'Cr.Songsak';
  const langMixRaw = settings?.lang_mix || process.env.LANG_MIX || 'th:60,en:20,mix:20';
  const langWeights = parseLangWeights(langMixRaw);
  const logoDataUri = getBrandLogoDataUri();

  console.log(`🚀 Dear Life Auto Studio | Date=${today} | Brand=${brandName} | Quota=${targetQuota} | ForceRegen=${FORCE_REGENERATE}`);

  if (FORCE_REGENERATE) {
    console.log(`🔄 Clearing existing drops for ${today}...`);
    const { error: delErr } = await supabase.from('daily_drops').delete().eq('drop_date', today);
    if (delErr) console.warn('⚠️ Failed to clear existing drops:', delErr.message);
  }

  const { data: recentDrops } = await supabase
    .from('daily_drops')
    .select('drop_date, slot_number, template_style')
    .gte('drop_date', sevenDaysAgo);

  const doneSlots = new Set();
  const usedBgKeys7d = new Set();
  const usedFontsToday = new Set();
  const usedLayoutsToday = new Set();
  const usedEffectsToday = new Set();
  const usedLangsToday = [];

  for (const row of recentDrops || []) {
    if (row.drop_date === today) doneSlots.add(row.slot_number);
    const parts = String(row.template_style || '').split('|');
    if (parts[0]) usedBgKeys7d.add(parts[0]);
    if (row.drop_date === today && parts[1]) usedLayoutsToday.add(parts[1]);
    if (row.drop_date === today && parts[2]) usedFontsToday.add(parts[2]);
    if (row.drop_date === today && parts[3]) usedLangsToday.push(parts[3]);
    if (row.drop_date === today && parts[4]) usedEffectsToday.add(parts[4]);
  }

  const customBgs = await listCustomBackgrounds();
  const { data: recentRows } = await supabase.from('contents').select('body').order('created_at', { ascending: false }).limit(20);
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
      const visual = selectVisualLook(
        blueprint, customBgs, usedBgKeys7d, usedFontsToday,
        usedLayoutsToday, usedEffectsToday, usedLangsToday, langWeights
      );
      console.log(`✨ Slot ${slot}/${targetQuota} [${blueprint.type} / ${visual.langMode} / ${visual.photoEffect}] -> ${visual.styleRecord}`);

      let generated = null;
      try {
        generated = await generateWithGemini(blueprint, visual.langMode, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on slot ${slot}: ${err.message}. Falling back to vault.`);
      }

      if (!generated) generated = await fallbackFromVault(defaultCredit);
      if (!generated) { console.warn(`⚠️ No content available for slot ${slot}.`); continue; }

      let contentId = generated.existingContentId || null;
      if (!contentId) {
        const { data: inserted, error: insErr } = await supabase
          .from('contents')
          .upsert({
            category_id: blueprint.categoryId,
            content_type: blueprint.type,
            title: generated.title,
            body: generated.body,
            author_credit: generated.author_credit,
            status: 'queued',
            source: 'ai_auto',
            content_hash: hashText(generated.body)
          }, { onConflict: 'content_hash' })
          .select('id')
          .single();

        if (insErr) { console.error(`❌ Save content failed:`, insErr.message); continue; }
        contentId = inserted.id;
        recentSamples.unshift(generated.body);
      }

      const html = buildPosterHtml({ visual, title: generated.title, body: generated.body, credit: generated.author_credit, brandName, logoDataUri });
      await page.setContent(html, { waitUntil: 'networkidle' });
      await page.evaluate(async (pairing) => {
        const img = document.getElementById('bgPhoto');
        if (img && !img.complete) {
          await new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; setTimeout(resolve, 7000); });
        }
        for (const f of [pairing.thai, pairing.latin, 'Great Vibes']) {
          try { await document.fonts.load(`400 44px "${f}"`); } catch {}
          try { await document.fonts.load(`700 44px "${f}"`); } catch {}
        }
        await document.fonts.ready;
      }, visual.pairing);

      const imageBuffer = await page.screenshot({ type: 'png' });
      const imagePath = `${today}/slot-${slot}-${blueprint.type}-${Date.now().toString().slice(-4)}.png`;

      const { error: uploadErr } = await supabase.storage
        .from('quote-images')
        .upload(imagePath, imageBuffer, { contentType: 'image/png', upsert: true });

      if (uploadErr) { console.error(`❌ Upload failed:`, uploadErr.message); continue; }

      const { data: pub } = supabase.storage.from('quote-images').getPublicUrl(imagePath);
      const captionReady = [generated.caption, formatSignatureCredit(generated.author_credit), generated.hashtags]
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
        image_url: pub.publicUrl,
        status: 'ready'
      });

      if (dropErr) { console.error(`❌ Insert daily_drop failed:`, dropErr.message); continue; }
      createdCount++;
      console.log(`✅ Slot ${slot} ready: ${pub.publicUrl}`);
    }
  } finally {
    await browser.close();
  }

  await cleanupOldDrops(90);

  console.log(`🎉 Completed! Created ${createdCount} new visual post(s) for ${today}.`);
}

main().catch((err) => { console.error('❌ Fatal error:', err); process.exit(1); });
