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
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;
const FORCE_REGENERATE = String(process.env.FORCE_REGENERATE || '').toLowerCase() === 'true';

const FB_DEFAULT_QUOTA = 4;
const IG_DEFAULT_QUOTA = 3;
const TOTAL_DEFAULT_QUOTA = FB_DEFAULT_QUOTA + IG_DEFAULT_QUOTA; // 7 รูป/วัน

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

const FB_LAYOUTS = ['classic-frame', 'editorial-left', 'minimal-film'];
const FB_PHOTO_EFFECTS = ['crisp', 'soft-blur', 'faded-mist'];

// คัดเฉพาะภาพวิวธรรมชาติ ท้องฟ้า ทะเล ภูเขา และบรรยากาศอบอุ่น
const SCENIC_POOLS = {
  nature:     [10, 11, 15, 17, 18, 19, 28, 29, 54, 70, 82, 83, 110, 116, 128, 152, 167, 190, 231, 256],
  sky_sea:    [12, 13, 14, 16, 37, 74, 92, 120, 136, 164, 171, 179, 184, 211, 218, 244],
  quiet_mood: [49, 57, 76, 88, 103, 142, 188, 197, 206, 238]
};
const ALL_SCENIC_IDS = [...SCENIC_POOLS.nature, ...SCENIC_POOLS.sky_sea, ...SCENIC_POOLS.quiet_mood];

const IG_FILM_GRADES = [
  { id: 'sunset-amber',  filter: 'contrast(1.06) saturate(1.18) sepia(0.24) brightness(0.92)', subtitleColor: '#fff3c4', fallbackBg: 'linear-gradient(160deg, #3b2216 0%, #7c4427 55%, #1d120c 100%)' },
  { id: 'moody-forest',  filter: 'contrast(1.08) saturate(0.84) brightness(0.86) hue-rotate(-6deg)', subtitleColor: '#f5f5f4', fallbackBg: 'linear-gradient(160deg, #10241d 0%, #244034 55%, #0c1713 100%)' },
  { id: 'sky-pastel',    filter: 'contrast(0.98) saturate(1.08) brightness(1.00)', subtitleColor: '#fff5b8', fallbackBg: 'linear-gradient(160deg, #274868 0%, #5b86ad 55%, #1d3247 100%)' },
  { id: 'warm-kodak',    filter: 'contrast(1.05) saturate(1.12) sepia(0.16) brightness(0.94)', subtitleColor: '#ffffff', fallbackBg: 'linear-gradient(160deg, #2b221a 0%, #5c4632 55%, #191410 100%)' },
  { id: 'midnight-blue', filter: 'contrast(1.10) saturate(0.88) brightness(0.84) hue-rotate(6deg)', subtitleColor: '#f8fafc', fallbackBg: 'linear-gradient(160deg, #0d1b2a 0%, #1b344d 55%, #09121c 100%)' }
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
// คลัง 12 หมวดหมู่คอนเทนต์ (ตัดซ้ำแล้ว สุ่มไม่ซ้ำวันและเว้นเมื่อวาน)
// =========================================================
const CONTENT_THEMES = [
  {
    id: 'healing',
    label: 'ฮีลใจ & พักผ่อนใจ',
    dbCategoryId: 'encourage',
    contentType: 'poem',
    moods: ['sky_sea', 'quiet_mood'],
    fbPrompt: 'เขียนข้อความปลอบโยนและฮีลใจคนเหนื่อยล้า อนุญาตให้ตัวเองอ่อนแอ วันธรรมดาที่ไม่ต้องเก่ง หรือคำปลอบใจก่อนนอน (2-3 บรรทัด อบอุ่นละมุน)'
  },
  {
    id: 'encourage',
    label: 'ให้กำลังใจ & พลังบวก',
    dbCategoryId: 'encourage',
    contentType: 'quote',
    moods: ['sky_sea', 'nature'],
    fbPrompt: 'เขียนคำให้กำลังใจและมุมมองคิดบวกที่ไม่โลกสวยเกินจริง เติมพลังให้คนที่กำลังพยายามอย่างหนักและมองเห็นแสงเล็ก ๆ ในวันธรรมดา (1-2 ประโยค)'
  },
  {
    id: 'love',
    label: 'ความรัก & ความสัมพันธ์',
    dbCategoryId: 'poem',
    contentType: 'quote',
    moods: ['sky_sea', 'quiet_mood'],
    fbPrompt: 'เขียนถ้อยคำเรื่องความรักที่เติบโต โรแมนติกอย่างเรียบง่าย ความสัมพันธ์ที่ไม่ต้องฝืน หรือความสบายใจในการอยู่กับตัวเอง (1-3 ประโยค ละมุนไม่เลี่ยน)'
  },
  {
    id: 'moveon',
    label: 'อกหัก มูฟออน & ความทรงจำ',
    dbCategoryId: 'encourage',
    contentType: 'quote',
    moods: ['quiet_mood', 'sky_sea'],
    fbPrompt: 'เขียนข้อความปลอบใจคนอกหัก การยอมรับการจากลา การเก็บอดีตและความทรงจำไว้เป็นบทเรียนแล้วเดินต่ออย่างสง่างาม (2-3 ประโยค)'
  },
  {
    id: 'relationship',
    label: 'ครอบครัว & มิตรภาพ',
    dbCategoryId: 'encourage',
    contentType: 'quote',
    moods: ['nature', 'quiet_mood'],
    fbPrompt: 'เขียนข้อคิดเรื่องครอบครัวและมิตรภาพที่ดี การรักษาคนที่รักเราจริง และการยอมรับคนที่ค่อย ๆ เดินออกจากชีวิตเมื่อโตขึ้น (2 ประโยค)'
  },
  {
    id: 'work',
    label: 'การงาน & ชีวิตวัยทำงาน',
    dbCategoryId: 'growth',
    contentType: 'teaching',
    moods: ['quiet_mood', 'sky_sea'],
    fbPrompt: 'เขียนข้อความเข้าใจหัวอกคนวัยทำงาน คนสู้ชีวิต ภาวะหมดไฟ (Burnout) ความกดดันในที่ทำงาน และการไม่เปรียบเทียบชีวิตตัวเองกับใคร (2-3 ประโยค)'
  },
  {
    id: 'mindset',
    label: 'การเงิน ธุรกิจ & การเติบโต',
    dbCategoryId: 'growth',
    contentType: 'article',
    moods: ['nature', 'quiet_mood'],
    fbPrompt: 'เขียนข้อคิดเรื่องการเงิน วิธีคิดความสำเร็จ ธุรกิจ วินัยเงียบ ๆ การค่อย ๆ เติบโต และการใช้ชีวิตให้คุ้มค่า (25-50 คำ คมคาย)'
  },
  {
    id: 'psychology',
    label: 'จิตวิทยา ขอบเขต & กฎเหล็ก',
    dbCategoryId: 'stoic',
    contentType: 'teaching',
    moods: ['quiet_mood', 'nature'],
    fbPrompt: 'เขียนข้อคิดจิตวิทยาและกฎเหล็กการใช้ชีวิต เรื่องการตั้งขอบเขต การปฏิเสธคนให้เป็น การปกป้องพลังงานใจ และเลิกแคร์สายตาคนอื่น (2-3 ประโยค หนักแน่น)'
  },
  {
    id: 'wisdom',
    label: 'เตือนสติ สัจธรรม & คำสอนจากพ่อ',
    dbCategoryId: 'stoic',
    contentType: 'teaching',
    moods: ['nature', 'quiet_mood'],
    fbPrompt: 'เขียนคำเตือนสติเรื่องสัจธรรมชีวิต การปล่อยวาง ความอดทน ศักดิ์ศรี หรือน้ำเสียงอบอุ่นเปี่ยมปัญญาเหมือนคำสอนจากพ่อ (2-3 ประโยค)'
  },
  {
    id: 'philosophy',
    label: 'ปรัชญา & คำคมโดนๆ',
    dbCategoryId: 'brainflow',
    contentType: 'philosopher',
    moods: ['quiet_mood', 'nature'],
    fbPrompt: 'เขียนข้อคิดเชิงปรัชญาชีวิตหรือคำคมสั้นเฉียบคม สมองไหลชวนฉุกคิด แทงใจคนอ่านจนอยากหยุดนิ้วกดแชร์ (1-3 ประโยค)'
  },
  {
    id: 'poetry',
    label: 'บทกวี ธรรมชาติ & การเดินทาง',
    dbCategoryId: 'poem',
    contentType: 'poem',
    moods: ['nature', 'sky_sea'],
    fbPrompt: 'แต่งบทกวีหรือกลอนสั้น 3-4 บรรทัด (คั่นด้วย \\n) ที่เปรียบเทียบชีวิตกับธรรมชาติ ท้องฟ้า ฤดูกาล หรือการเดินทาง ชวนใช้ชีวิตช้าลง'
  },
  {
    id: 'humor',
    label: 'ตลก & แคปชั่นกวนๆ',
    dbCategoryId: 'encourage',
    contentType: 'quote',
    moods: ['sky_sea', 'nature'],
    fbPrompt: 'เขียนแคปชันกวน ๆ มีอารมณ์ขันแบบผู้ใหญ่ แซวชีวิตวัยทำงาน การนอน การเงิน หรือความรักแบบน่ารักมีคลาส อ่านแล้วยิ้มมุมปาก (1-2 ประโยค ไม่หยาบ)'
  }
];

const THEME_ID_SET = new Set(CONTENT_THEMES.map((t) => t.id));

// โครงสร้างแคปชันฝั่ง Facebook สลับสั้น-กลาง-ยาวทั้ง 4 สล็อต
const FB_CAPTION_GUIDES = [
  '【แคปชันแบบสั้น-กระชับ 4-6 บรรทัด / 2 ย่อหน้า】เขียนเป็นคำพูดทักทายอบอุ่นที่เชื่อมโยงและขยายความหมายข้อความบนภาพให้ชัดขึ้น เหมือนเพื่อนส่งกำลังใจให้กัน แล้วปิดท้ายด้วยคำถามปลายเปิดสั้น ๆ ชวนลูกเพจคอมเมนต์แบบเป็นกันเอง (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันคำสอนขนาดกลาง 8-11 บรรทัด / 2-3 ย่อหน้า】เปิดประโยคแรกให้คมคายชวนกด "ดูเพิ่มเติม" จากนั้นขยายความหมายจากข้อความบนภาพเป็นคำสอนหรือมุมมองชีวิตที่คนวัยทำงานอ่านแล้วตรงใจจนอยากกดแชร์ (ห้ามเขียนแบบเทศนา ใช้ภาษาจริงใจเหมือนคุยกับเพื่อน ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันเรื่องเล่าสั้น 7-10 บรรทัด / 2-3 ย่อหน้า】เล่าเรื่องสั้นหรือฉากชีวิตจริงในวันธรรมดาที่เชื่อมโยงตรงกับข้อความบนภาพ โทนละมุน จริงใจ เหมือนความเรียงในหนังสือ ปิดท้ายด้วยประโยคโอบกอดใจผู้อ่าน (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันบทความยาวสไตล์เพจหลักแสนไลก์ 12-16 บรรทัด / 3-4 ย่อหน้า】บรรทัดแรกต้องเป็น Hook ที่ตรงใจชวนกด "ดูเพิ่มเติม" ย่อหน้ากลางเล่าสถานการณ์จริงในชีวิตประจำวันที่สื่อถึงความหมายของข้อความบนภาพ แล้วย่อหน้าสุดท้ายขมวดเป็นบทเรียนชีวิตที่อบอุ่นและนำไปใช้ได้จริง (แบ่งย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัด)'
];

// โครงสร้างแคปชันฝั่ง Instagram สลับสั้น-กลาง-ยาวทั้ง 3 สล็อต
const IG_CAPTION_STYLES = [
  '【แคปชันคำสอนสั้น-กลาง 4-6 บรรทัด / 2 ย่อหน้า】เขียนคำสอนหรือข้อคิดกระชับที่อธิบายและขยายความหมายของข้อความบนภาพให้ลึกซึ้งขึ้น อ่านจบไว กระตุ้นให้คนรู้สึกตรงใจจนอยากกดเซฟหรือแชร์ลงสตอรี่ (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันเรื่องเล่าสั้นขนาดกลาง 8-11 บรรทัด / 2-3 ย่อหน้า】เล่าเรื่องสั้นหรือฉากชีวิตจริงในวันธรรมดาที่สะท้อนความหมายของข้อความบนภาพอย่างเป็นธรรมชาติ โทนละมุน จริงใจ เหมือนความเรียงในหนังสือเล่มโปรด ปิดท้ายด้วยข้อคิดอุ่น ๆ ที่เชื่อมกลับมาหาประโยคบนภาพ (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันบทความยาวสไตล์เพจนักเขียน 12-16 บรรทัด / 3-4 ย่อหน้า】บรรทัดแรกเปิด Hook คม ๆ ชวนกด "ดูเพิ่มเติม" ย่อหน้ากลางขยายความหมายเบื้องลึกของข้อความบนภาพให้เห็นภาพชัดในชีวิตจริง แล้วขมวดจบเป็นคำปลอบใจหรือบทเรียนชีวิตที่อบอุ่น พร้อมประโยคชวนคุยท้ายโพสต์เบา ๆ (แบ่งย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัด)'
];

const IG_TEMPLATES = [
  {
    id: 'ig-film-3strip',
    label: 'ฟิล์ม 3 ช่อง',
    photoCount: 3,
    lineCount: 3,
    preferredMoods: ['sky_sea', 'nature'],
    formatGuide: 'เขียนประโยคซับไตเติลหนัง 3 ท่อนสั้น ๆ ที่ร้อยเรียงเป็นเรื่องเดียวกัน (ท่อนละ 5-12 คำ) ท่อน 1 เกริ่น, ท่อน 2 ขยายใจความ, ท่อน 3 ขมวดจบให้ซึ้งหรือโดนใจ'
  },
  {
    id: 'ig-4cards-dark',
    label: '4 การ์ดขอบมน',
    photoCount: 4,
    lineCount: 4,
    preferredMoods: ['sky_sea', 'nature'],
    formatGuide: 'เขียนข้อความเล่าเรื่อง 4 จังหวะสั้น ๆ (จังหวะละ 4-10 คำ) สไตล์ไดอารี่ภาพถ่าย IG ที่อ่านไล่ลงมาจากบนลงล่างแล้วรู้สึกอินและอยากกดเซฟ'
  },
  {
    id: 'ig-moody-single',
    label: 'ฟิล์มหม่นซับล่าง',
    photoCount: 1,
    lineCount: 1,
    preferredMoods: ['nature', 'quiet_mood'],
    formatGuide: 'เขียนประโยคสั้นสไตล์เพจนักเขียน IG (2-3 บรรทัดสั้น ๆ คั่นด้วย \\n รวมไม่เกิน 22 คำ) จริงใจ อ่านจบในพริบตา'
  },
  {
    id: 'ig-sky-minimal',
    label: 'วิวโปร่งกลางภาพ',
    photoCount: 1,
    lineCount: 1,
    preferredMoods: ['sky_sea'],
    formatGuide: 'เขียนถ้อยคำสั้นละมุนใจ (2-3 บรรทัดสั้น ๆ คั่นด้วย \\n รวมไม่เกิน 20 คำ) อ่านแล้วรู้สึกเบาสบายตาและตรงใจ'
  },
  {
    id: 'ig-polaroid-diary',
    label: 'โพลารอยด์ไดอารี่',
    photoCount: 1,
    lineCount: 1,
    preferredMoods: ['nature', 'sky_sea', 'quiet_mood'],
    formatGuide: 'เขียนบันทึกสั้นเหมือนจดไว้ใต้รูปโพลารอยด์ (2 บรรทัดสั้น ๆ คั่นด้วย \\n รวมไม่เกิน 24 คำ) อ่านแล้วอบอุ่นเหมือนไดอารี่'
  },
  {
    id: 'ig-cinema-letterbox',
    label: 'ซับหนังจอกว้าง',
    photoCount: 1,
    lineCount: 1,
    preferredMoods: ['sky_sea', 'nature', 'quiet_mood'],
    formatGuide: 'เขียนประโยคคมคายเหมือนซับไตเติลฉากจบของหนังดี ๆ สักเรื่อง (1-2 บรรทัดสั้น ๆ คั่นด้วย \\n รวมไม่เกิน 20 คำ)'
  }
];

function pickDiverseTheme(usedThemesToday, usedThemesYesterday) {
  const fresh = CONTENT_THEMES.filter((t) => !usedThemesYesterday.has(t.id) && !usedThemesToday.has(t.id));
  const pool = fresh.length > 0
    ? fresh
    : CONTENT_THEMES.filter((t) => !usedThemesToday.has(t.id));
  const finalPool = pool.length > 0 ? pool : CONTENT_THEMES;
  const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
  usedThemesToday.add(picked.id);
  return picked;
}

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
        !/image|audio|tts|live|exp|thinking|embedding|omni|2\.5|2\.0/i.test(m.name)
      )
      .map((m) => m.name.replace(/^models\//, ''))
      .sort((a, b) => {
        const aLatest = a.includes('latest') ? 1 : 0;
        const bLatest = b.includes('latest') ? 1 : 0;
        if (aLatest !== bLatest) return bLatest - aLatest;
        return b.localeCompare(a, undefined, { numeric: true });
      });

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

async function listCustomFbBackgrounds() {
  const { data, error } = await supabase.storage.from('quote-images').list('backgrounds', { limit: 120 });
  if (error || !data) return [];
  return data
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
    .map((f) => ({
      key: `backgrounds:${f.name}`,
      imageUrl: supabase.storage.from('quote-images').getPublicUrl(`backgrounds/${f.name}`).data.publicUrl
    }));
}

async function fetchImageAsDataUri(url) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4000) return null;
    return `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

async function resolveVerifiedScenicPhoto(pool, usedBgKeys7d, width = 1080, height = 1350) {
  const triedLocal = new Set();
  for (let attempt = 0; attempt < 8; attempt++) {
    const searchPool = attempt < 5 ? pool : ALL_SCENIC_IDS;
    const fresh = searchPool.filter((id) => !usedBgKeys7d.has(`photo:${id}`) && !triedLocal.has(id));
    const source = fresh.length > 0 ? fresh : searchPool.filter((id) => !triedLocal.has(id));
    if (source.length === 0) break;

    const photoId = source[Math.floor(Math.random() * source.length)];
    triedLocal.add(photoId);

    const dataUri = await fetchImageAsDataUri(`https://picsum.photos/id/${photoId}/${width}/${height}`);
    if (dataUri) {
      const key = `photo:${photoId}`;
      usedBgKeys7d.add(key);
      return { key, dataUri };
    }
    console.warn(`⚠️ Scenic photo ID ${photoId} unavailable, retrying another...`);
  }
  return { key: 'gradient:fallback', dataUri: null };
}

async function selectFbVisualLook(
  theme, customBgs, usedBgKeys7d, usedFontsToday,
  usedLayoutsToday, usedEffectsToday, usedLangsToday, langWeights
) {
  const moodFonts = FONT_PAIRINGS.filter((f) => f.moods.includes(theme.contentType));
  const pairing = pickUnused(moodFonts.length ? moodFonts : FONT_PAIRINGS, usedFontsToday, (f) => f.id);
  usedFontsToday.add(pairing.id);

  const layout = pickUnused(FB_LAYOUTS, usedLayoutsToday);
  usedLayoutsToday.add(layout);

  const photoEffect = pickUnused(FB_PHOTO_EFFECTS, usedEffectsToday);
  usedEffectsToday.add(photoEffect);

  const langMode = pickLangModeByRatio(langWeights, usedLangsToday);
  usedLangsToday.push(langMode);

  const themeKey = pickUnused(THEME_KEYS, usedBgKeys7d, (k) => `theme:${k}`);

  let bgKey = '';
  let bgImageDataUri = null;

  const unusedCustom = customBgs.filter((b) => !usedBgKeys7d.has(b.key));
  if (unusedCustom.length > 0) {
    const pick = unusedCustom[Math.floor(Math.random() * unusedCustom.length)];
    const uri = await fetchImageAsDataUri(pick.imageUrl);
    if (uri) {
      bgKey = pick.key;
      bgImageDataUri = uri;
      usedBgKeys7d.add(bgKey);
    }
  }

  if (!bgImageDataUri) {
    const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'nature';
    const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;
    const resolved = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1350);
    bgKey = resolved.key;
    bgImageDataUri = resolved.dataUri;
  }

  return {
    bgKey, bgImageDataUri, photoEffect, themeKey, layout, langMode, pairing,
    styleRecord: `fb|${bgKey}|${layout}|${pairing.id}|${langMode}|${photoEffect}|${theme.id}`
  };
}

async function selectIgVisualLook(igTemplate, theme, usedBgKeys7d, usedGradesToday) {
  const grade = pickUnused(IG_FILM_GRADES, usedGradesToday, (g) => g.id);
  usedGradesToday.add(grade.id);

  const langMode = Math.random() < 0.78 ? 'th' : 'mix';

  const preferredMoods = theme.moods?.length ? theme.moods : igTemplate.preferredMoods;
  const moodKey = preferredMoods[Math.floor(Math.random() * preferredMoods.length)];
  const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;
  const imgHeight = igTemplate.photoCount >= 3 ? 640 : 1350;

  const photos = [];
  const bgKeys = [];

  for (let i = 0; i < igTemplate.photoCount; i++) {
    const resolved = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, imgHeight);
    photos.push(resolved.dataUri);
    bgKeys.push(resolved.key);
  }

  const igFonts = ['Prompt', 'Noto Serif Thai', 'Sarabun', 'Anuphan', 'IBM Plex Sans Thai', 'Mitr'];
  const fontFamily = igTemplate.id === 'ig-polaroid-diary'
    ? 'Sriracha'
    : igFonts[Math.floor(Math.random() * igFonts.length)];

  return {
    template: igTemplate,
    grade,
    langMode,
    photos,
    fontFamily,
    styleRecord: `ig|${igTemplate.id}|${grade.id}|${bgKeys[0]}|${langMode}|${theme.id}`
  };
}

function buildFbLangInstruction(langMode) {
  if (langMode === 'en') {
    return 'ภาษาบนภาพ (title, body): เขียนเป็นภาษาอังกฤษล้วนที่สละสลวย ระดับนักเขียนสากล\nภาษาในแคปชัน (caption): เปิดประโยคแรกด้วยการแปล/ตีความข้อความบนภาพเป็นภาษาไทยอย่างสละสลวย แล้วเขียนขยายความต่อเป็นภาษาไทยตามโจทย์แคปชันด้านล่างเพื่อให้คนอ่านชาวไทยเข้าถึงและอินได้ลึกซึ้ง';
  }
  if (langMode === 'mix') {
    return 'ภาษาบนภาพ (title, body): เขียนแบบผสมผสานภาษาไทยกับภาษาอังกฤษอย่างลงตัว (เช่น ประโยคภาษาไทยแทรกวลีภาษาอังกฤษสั้น ๆ ที่คมคาย)\nภาษาในแคปชัน (caption): เขียนเป็นภาษาไทยสละสลวยตามโจทย์แคปชัน โดยสอดแทรกวลีภาษาอังกฤษสั้น ๆ อย่างเป็นธรรมชาติ';
  }
  return 'ภาษาบนภาพและแคปชัน: เขียนเป็นภาษาไทยที่สละสลวย ลึกซึ้ง สะกดถูกต้อง 100% เป็นธรรมชาติเหมือนนักเขียนมืออาชีพ';
}

async function callGeminiRaw(prompt) {
  if (!GEMINI_API_KEY) return null;
  const tried = new Set();
  const baseModels = [...new Set([
    GEMINI_MODEL,
    'gemini-3.6-flash',
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite'
  ])];

  const invokeModel = async (modelName) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.94, responseMimeType: 'application/json' }
          })
        });
        if (!res.ok) {
          const errBody = (await res.text()).slice(0, 180);
          const err = new Error(`Gemini (${modelName}) HTTP ${res.status}: ${errBody}`);
          if (res.status === 404 || res.status === 429) {
            throw Object.assign(err, { skipRetry: true });
          }
          throw err;
        }
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim());
      } catch (err) {
        if (err.skipRetry) {
          console.warn(`⏭️ Skipping ${modelName}: ${err.message.split('\n')[0]}`);
          throw err;
        }
        console.warn(`⏳ Retry ${attempt}/3 on ${modelName}: ${err.message.split('\n')[0]}`);
        if (attempt < 3) await sleep(attempt * 4000);
        else throw err;
      }
    }
    return null;
  };

  let lastError = null;
  for (const modelName of baseModels) {
    tried.add(modelName);
    try { return await invokeModel(modelName); } catch (err) { lastError = err; }
  }

  const discovered = await discoverFlashModels();
  for (const modelName of discovered) {
    if (tried.has(modelName)) continue;
    tried.add(modelName);
    try { return await invokeModel(modelName); } catch (err) { lastError = err; }
  }

  throw lastError || new Error('All Gemini models failed');
}

async function generateFbWithGemini(theme, captionGuide, langMode, recentSamples, defaultCredit) {
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const prompt = `คุณคือนักเขียนความเรียงและเจ้าของเพจ Facebook ชื่อดังระดับหลายแสนผู้ติดตาม ชื่อเพจ "เขียนถึงชีวิต — DEAR LIFE." (โทนอบอุ่น จริงใจ ลึกซึ้ง เข้าถึงง่าย ไม่ประดิษฐ์)

หมวดหมู่ของโพสต์นี้: ${theme.label}
โจทย์ข้อความบนภาพ (body): ${theme.fbPrompt}
โจทย์แคปชันโพสต์ Facebook (caption): ${captionGuide}
${buildFbLangInstruction(langMode)}

กฎสำคัญที่ต้องทำตามอย่างเคร่งครัด:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ห้ามใส่เครดิตหรืออีโมจิรกตาลงในเนื้อหาหลักบนภาพ (body)
3. แคปชัน (caption) ห้ามก๊อปข้อความบนภาพมาวางซ้ำเด็ดขาด แต่ต้องเขียน "ต่อยอด/ขยายความ/เล่าเรื่องเสริม" ให้สื่อสารถึงความหมายเดียวกับข้อความบนภาพ และต้องมีความยาวตามโจทย์แคปชันที่กำหนด
4. ในแคปชันให้เว้นย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัดเพื่อให้อ่านสบายตาบนจอมือถือ ใช้อีโมจิแบบเรียบง่ายได้ไม่เกิน 1-2 ตัว (เช่น 🤍 🌿 ☀️)
5. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "หัวข้อสั้น 3-7 คำ (ถ้าเป็นคำคมสั้นมากสามารถเว้นว่างได้)",
  "body": "เนื้อหาหลักสำหรับวางบนภาพ (ใช้ \\n เพื่อขึ้นบรรทัดใหม่ให้จัดวางสวย)",
  "caption": "แคปชันโพสต์ Facebook ตามโจทย์ความยาวและสไตล์ที่กำหนดด้านบน (ใช้ \\n\\n เว้นย่อหน้าให้สวยงาม)",
  "hashtags": "#เขียนถึงชีวิต #DearLife ตามด้วยแฮชแท็กที่ตรงกับหมวด ${theme.label} อีก 2 คำ (รวมทั้งหมด 4 คำ)"
}`;

  const parsed = await callGeminiRaw(prompt);
  if (!parsed?.body || typeof parsed.body !== 'string') throw new Error('Invalid FB JSON payload');
  return {
    title: (parsed.title || '').trim(),
    body: parsed.body.trim(),
    caption: (parsed.caption || parsed.body).trim(),
    hashtags: (parsed.hashtags || '#เขียนถึงชีวิต #DearLife #คำคมชีวิต #ฮีลใจ').trim(),
    author_credit: defaultCredit
  };
}

async function generateIgWithGemini(igVisual, theme, igIndex, recentSamples, defaultCredit) {
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const { template, langMode } = igVisual;
  const captionGuide = IG_CAPTION_STYLES[igIndex % IG_CAPTION_STYLES.length];
  const langRule = langMode === 'mix'
    ? 'ภาษาบนภาพ (lines): เขียนเป็นภาษาไทยละมุน ๆ ผสมวลีภาษาอังกฤษสั้น ๆ ที่ดูมินิมอลลงตัว\nภาษาในแคปชัน (caption): เขียนเป็นภาษาไทยสละสลวยตามโจทย์แคปชัน โดยสอดแทรกวลีภาษาอังกฤษสั้น ๆ อย่างเป็นธรรมชาติ'
    : 'ภาษาบนภาพและแคปชัน: เขียนเป็นภาษาไทยล้วน สละสลวย อบอุ่น จริงใจ เหมือนเพจนักเขียนความเรียงและบันทึกชีวิตบน Instagram';

  const prompt = `คุณคือครีเอเตอร์สายถ่ายภาพและนักเขียนความเรียงชื่อดังบน Instagram ชื่อเพจ "เขียนถึงชีวิต — DEAR LIFE."
หมวดหมู่ของโพสต์นี้: ${theme.label} (แนวเนื้อหา: ${theme.fbPrompt})
รูปแบบภาพ (${template.label}): ${template.formatGuide}
จำนวนท่อนข้อความที่ต้องส่งกลับมาใน lines: ต้องมีจำนวนตรงเป๊ะ ${template.lineCount} รายการ
โจทย์แคปชันโพสต์ Instagram (caption): ${captionGuide}
${langRule}

กฎสำคัญที่ต้องทำตามอย่างเคร่งครัด:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ข้อความบนภาพ (lines) ต้องสื่อถึงหมวดหมู่ "${theme.label}" อย่างชัดเจน สั้น กระชับ อ่านจบในพริบตา เหมือนซับไตเติลหนังหรือไดอารี่ภาพถ่าย ห้ามใส่เครดิตหรืออีโมจิใน lines
3. แคปชัน Instagram (caption) ห้ามก๊อปข้อความใน lines มาวางซ้ำเฉย ๆ แต่ต้องเขียนเป็นคำสอน เรื่องเล่าสั้น หรือบทความที่ "ขยายความและสื่อสารถึงความหมายเดียวกับข้อความในภาพ" ให้ตรงความยาวตามโจทย์แคปชันด้านบน
4. แบ่งย่อหน้าในแคปชันด้วย \\n\\n ทุก 2-3 บรรทัดให้อ่านสบายตาบนจอมือถือ ใช้อีโมจิเรียบง่ายได้ไม่เกิน 1-2 ตัว (เช่น 🎞️ ☁️ 🤍 🌙)
5. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "ชื่อธีมสั้น ๆ 2-4 คำสำหรับเก็บในคลัง",
  "lines": [${Array.from({ length: template.lineCount }, (_, i) => `"ข้อความท่อนที่ ${i + 1}"`).join(', ')}],
  "caption": "แคปชันโพสต์ Instagram ตามโจทย์ความยาวและสไตล์คำสอน/เรื่องเล่า/บทความที่กำหนดด้านบน (ใช้ \\n\\n คั่นย่อหน้า)",
  "hashtags": "#เขียนถึงชีวิต #DearLife ตามด้วยแฮชแท็ก IG ที่ตรงกับหมวด ${theme.label} อีก 4 คำ"
}`;

  const parsed = await callGeminiRaw(prompt);
  let lines = Array.isArray(parsed?.lines)
    ? parsed.lines.map((s) => String(s || '').trim()).filter(Boolean)
    : [];

  if (lines.length === 0 && typeof parsed?.body === 'string') {
    lines = parsed.body.split('\n').map((s) => s.trim()).filter(Boolean);
  }
  if (lines.length === 0) throw new Error('Invalid IG JSON payload');

  if (template.lineCount === 1) {
    lines = [lines.join('\n')];
  } else {
    while (lines.length < template.lineCount) {
      lines.push(lines[lines.length - 1]);
    }
    lines = lines.slice(0, template.lineCount);
  }

  return {
    title: (parsed.title || template.label).trim(),
    lines,
    body: lines.join('\n'),
    caption: (parsed.caption || lines[0]).trim(),
    hashtags: (parsed.hashtags || '#เขียนถึงชีวิต #DearLife #ความรู้สึก #คำคมชีวิต #บันทึกความรู้สึก #ฮีลใจ').trim(),
    author_credit: defaultCredit
  };
}

async function fallbackFromVault(defaultCredit, lineCount = 1) {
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

  let lines = [pick.body];
  if (lineCount > 1) {
    const rawParts = pick.body.split(/[\n ]+/).filter(Boolean);
    const chunkSize = Math.max(1, Math.ceil(rawParts.length / lineCount));
    lines = [];
    for (let i = 0; i < lineCount; i++) {
      const seg = rawParts.slice(i * chunkSize, (i + 1) * chunkSize).join(' ').trim();
      lines.push(seg || pick.body);
    }
  }

  return {
    existingContentId: pick.id,
    title: pick.title || '',
    lines,
    body: pick.body,
    caption: `บางครั้งชีวิตไม่ได้ต้องการให้เราเก่งกว่าใครในทุกวัน แค่ขอให้เราใจดีกับตัวเองในวันที่เหนื่อยก็พอแล้ว\n\n${pick.body}\n\nขอให้วันนี้เป็นวันที่อ่อนโยนกับหัวใจของคุณนะครับ 🤍`,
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

function buildFbPosterHtml({ visual, title, body, credit, brandName, logoDataUri }) {
  const formattedBody = escapeHtml(body).replace(/\n/g, '<br>');
  const safeTitle = escapeHtml(title);
  const safeCredit = escapeHtml(formatSignatureCredit(credit));
  const safeBrand = escapeHtml(brandName);

  const t = THEMES[visual.themeKey] || THEMES['dark-luxury'];
  const hasPhoto = Boolean(visual.bgImageDataUri);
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
  ${hasPhoto ? `<img class="bg-photo" src="${visual.bgImageDataUri}" alt="" /><div class="photo-overlay"></div>` : ''}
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

function buildIgPosterHtml({ igVisual, lines, brandName, logoDataUri }) {
  const { template, grade, photos, fontFamily } = igVisual;
  const safeBrandFooter = escapeHtml(`${brandName}  •  DEAR LIFE.`);
  const fmtLine = (s = '') => escapeHtml(s).replace(/\n/g, '<br>');
  const fontStack = `'${fontFamily}', 'Prompt', 'Plus Jakarta Sans', sans-serif`;
  const photoTag = (idx, cls = '') =>
    photos[idx] ? `<img class="${cls}" src="${photos[idx]}" alt="" />` : '';

  const commonHead = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1080px; height: 1350px; background: #0d0d0f; color: #ffffff;
      font-family: ${fontStack}; position: relative; overflow: hidden;
    }
    .film-grain {
      position: absolute; inset: 0; z-index: 40; pointer-events: none; opacity: 0.045;
      background-image: radial-gradient(#ffffff 1px, transparent 0);
      background-size: 5px 5px;
    }
    .ig-top-logo {
      position: absolute; z-index: 50; width: 58px; height: 58px; border-radius: 16px;
      overflow: hidden; background: #f5f0e6;
      border: 1.5px solid rgba(255,255,255,0.42);
      box-shadow: 0 8px 24px rgba(0,0,0,0.42);
      opacity: 0.90;
    }
    .ig-top-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ig-bottom-brand {
      position: absolute; left: 0; right: 0; bottom: 22px; z-index: 50;
      text-align: center; font-family: 'Prompt', 'Plus Jakarta Sans', sans-serif;
      font-size: 20px; font-weight: 400; letter-spacing: 0.14em;
      color: rgba(255, 255, 255, 0.48);
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.72);
      pointer-events: none;
    }
  </style>`;

  if (template.id === 'ig-film-3strip') {
    const panels = [0, 1, 2].map((i) => `
      <div class="strip">
        ${photoTag(i)}
        <div class="strip-shade"></div>
        <div class="strip-sub">${fmtLine(lines[i] || '')}</div>
      </div>`).join('');
    return `${commonHead}
    <style>
      .strip-wrap { display: flex; flex-direction: column; width: 100%; height: 100%; background: #0a0a0c; gap: 3px; }
      .strip { position: relative; flex: 1; overflow: hidden; background: ${grade.fallbackBg}; }
      .strip img { width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter}; transform: scale(1.02); }
      .strip-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.12) 55%, rgba(0,0,0,0.58) 100%); }
      .strip-sub {
        position: absolute; left: 56px; right: 56px; bottom: 48px; z-index: 10;
        text-align: center; font-size: 27px; font-weight: 500; line-height: 1.55;
        color: ${grade.subtitleColor};
        text-shadow: 0 2px 10px rgba(0,0,0,0.92), 0 0 22px rgba(0,0,0,0.65);
      }
      .strip:last-child .strip-sub { bottom: 68px; }
      .ig-top-logo { top: 26px; left: 28px; }
    </style>
    </head>
    <body>
      <div class="strip-wrap">${panels}</div>
      <div class="film-grain"></div>
      <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
      <div class="ig-bottom-brand">${safeBrandFooter}</div>
    </body></html>`;
  }

  if (template.id === 'ig-4cards-dark') {
    const cards = [0, 1, 2, 3].map((i) => `
      <div class="card">
        ${photoTag(i)}
        <div class="card-shade"></div>
        <div class="card-sub">${fmtLine(lines[i] || '')}</div>
      </div>`).join('');
    return `${commonHead}
    <style>
      body { background: #0a0a0c; padding: 96px 46px 76px; display: flex; flex-direction: column; }
      .cards-wrap { flex: 1; display: flex; flex-direction: column; gap: 18px; }
      .card { position: relative; flex: 1; border-radius: 22px; overflow: hidden; background: ${grade.fallbackBg}; box-shadow: 0 12px 28px rgba(0,0,0,0.45); }
      .card img { width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter}; transform: scale(1.02); }
      .card-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.18) 55%, rgba(0,0,0,0.66) 100%); }
      .card-sub {
        position: absolute; left: 36px; right: 36px; bottom: 26px; z-index: 10;
        text-align: center; font-size: 25px; font-weight: 500; line-height: 1.48;
        color: ${grade.subtitleColor};
        text-shadow: 0 2px 10px rgba(0,0,0,0.92);
      }
      .ig-top-logo { top: 22px; left: 50%; transform: translateX(-50%); width: 54px; height: 54px; border-radius: 15px; }
    </style>
    </head>
    <body>
      <div class="cards-wrap">${cards}</div>
      <div class="film-grain"></div>
      <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
      <div class="ig-bottom-brand">${safeBrandFooter}</div>
    </body></html>`;
  }

  if (template.id === 'ig-moody-single') {
    return `${commonHead}
    <style>
      body { background: ${grade.fallbackBg}; }
      .full-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: contrast(1.08) saturate(0.86) brightness(0.82); transform: scale(1.02); }
      .vignette { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.08) 42%, rgba(0,0,0,0.72) 100%); }
      .sub-bottom {
        position: absolute; left: 76px; right: 76px; bottom: 118px; z-index: 15;
        text-align: center; font-size: 30px; font-weight: 400; line-height: 1.7;
        color: #f6e7ad;
        text-shadow: 0 2px 12px rgba(0,0,0,0.95), 0 0 24px rgba(0,0,0,0.7);
      }
      .ig-top-logo { top: 34px; right: 34px; }
    </style>
    </head>
    <body>
      ${photoTag(0, 'full-img')}
      <div class="vignette"></div>
      <div class="sub-bottom">${fmtLine(lines[0])}</div>
      <div class="film-grain"></div>
      <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
      <div class="ig-bottom-brand">${safeBrandFooter}</div>
    </body></html>`;
  }

  if (template.id === 'ig-sky-minimal') {
    return `${commonHead}
    <style>
      body { background: ${grade.fallbackBg}; }
      .full-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: contrast(0.98) saturate(1.08) brightness(0.96); transform: scale(1.02); }
      .soft-wash { position: absolute; inset: 0; background: radial-gradient(circle at 50% 48%, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.12) 55%, rgba(0,0,0,0.42) 100%); }
      .center-note {
        position: absolute; inset: 0; z-index: 15;
        display: flex; align-items: center; justify-content: center; padding: 120px 90px;
        text-align: center; font-size: 31px; font-weight: 500; line-height: 1.75;
        color: #fff3b0;
        text-shadow: 0 2px 14px rgba(0,0,0,0.72), 0 0 28px rgba(0,0,0,0.45);
      }
      .ig-top-logo { top: 34px; left: 50%; transform: translateX(-50%); }
    </style>
    </head>
    <body>
      ${photoTag(0, 'full-img')}
      <div class="soft-wash"></div>
      <div class="center-note"><div>${fmtLine(lines[0])}</div></div>
      <div class="film-grain"></div>
      <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
      <div class="ig-bottom-brand">${safeBrandFooter}</div>
    </body></html>`;
  }

  if (template.id === 'ig-polaroid-diary') {
    return `${commonHead}
    <style>
      body { background: ${grade.fallbackBg}; }
      .backdrop { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: blur(22px) brightness(0.45) saturate(0.9); transform: scale(1.12); }
      .stage { position: relative; z-index: 10; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; padding: 120px 84px 104px; }
      .polaroid {
        width: 100%; background: #faf6ef; padding: 34px 34px 48px; border-radius: 10px;
        box-shadow: 0 30px 80px rgba(0,0,0,0.58);
        display: flex; flex-direction: column; gap: 36px;
      }
      .p-photo-box { width: 100%; height: 760px; overflow: hidden; border-radius: 4px; background: ${grade.fallbackBg}; }
      .p-photo-box img { width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter}; }
      .p-note {
        text-align: center; color: #2b2723; padding: 4px 20px;
        font-family: 'Sriracha', 'Noto Serif Thai', sans-serif;
        font-size: 32px; line-height: 1.65;
      }
      .ig-top-logo { top: 32px; left: 36px; }
    </style>
    </head>
    <body>
      ${photoTag(0, 'backdrop')}
      <div class="stage">
        <div class="polaroid">
          <div class="p-photo-box">${photoTag(0)}</div>
          <div class="p-note">${fmtLine(lines[0])}</div>
        </div>
      </div>
      <div class="film-grain"></div>
      <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
      <div class="ig-bottom-brand">${safeBrandFooter}</div>
    </body></html>`;
  }

  return `${commonHead}
  <style>
    body { background: #070709; display: flex; flex-direction: column; justify-content: center; }
    .cinema-frame { position: relative; width: 1080px; height: 760px; overflow: hidden; background: ${grade.fallbackBg}; }
    .cinema-frame img { width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter}; transform: scale(1.02); }
    .cinema-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.06) 55%, rgba(0,0,0,0.68) 100%); }
    .cinema-sub {
      position: absolute; left: 72px; right: 72px; bottom: 42px; z-index: 15;
      text-align: center; font-size: 29px; font-weight: 500; line-height: 1.62;
      color: #ffe885; letter-spacing: 0.01em;
      text-shadow: 0 2px 10px rgba(0,0,0,0.98), 0 0 18px rgba(0,0,0,0.85);
    }
    .ig-top-logo { top: 48px; left: 50%; transform: translateX(-50%); }
    .ig-bottom-brand { bottom: 44px; color: rgba(255,255,255,0.42); }
  </style>
  </head>
  <body>
    <div class="cinema-frame">
      ${photoTag(0)}
      <div class="cinema-shade"></div>
      <div class="cinema-sub">${fmtLine(lines[0])}</div>
    </div>
    <div class="film-grain"></div>
    <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
    <div class="ig-bottom-brand">${safeBrandFooter}</div>
  </body></html>`;
}

async function waitForPageAssets(page, fontList) {
  await page.evaluate(async (fonts) => {
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
        setTimeout(resolve, 6000);
      });
    }));
    for (const f of fonts) {
      if (!f) continue;
      try { await document.fonts.load(`400 36px "${f}"`); } catch {}
      try { await document.fonts.load(`700 36px "${f}"`); } catch {}
    }
    await document.fonts.ready;
  }, fontList);
}

async function main() {
  const today = getBangkokDateString(0);
  const yesterday = getBangkokDateString(-1);
  const sevenDaysAgo = getBangkokDateString(-7);

  const { data: settings } = await supabase.from('app_settings').select('*').eq('id', 1).maybeSingle();
  const totalQuota = FORCE_QUOTA
    ? Math.min(Math.max(FORCE_QUOTA, 1), 10)
    : TOTAL_DEFAULT_QUOTA;
  const fbLimit = FORCE_QUOTA ? Math.min(FB_DEFAULT_QUOTA, totalQuota) : FB_DEFAULT_QUOTA;

  const brandName = settings?.brand_name || 'เขียนถึงชีวิต';
  const defaultCredit = settings?.default_credit || 'Cr.Songsak';
  const langMixRaw = settings?.lang_mix || process.env.LANG_MIX || 'th:60,en:20,mix:20';
  const langWeights = parseLangWeights(langMixRaw);
  const logoDataUri = getBrandLogoDataUri();

  console.log(`🚀 Dear Life Studio (12 Categories) | Date=${today} | Model=${GEMINI_MODEL} | FB=${fbLimit} + IG=${Math.max(0, totalQuota - fbLimit)} | ForceRegen=${FORCE_REGENERATE}`);

  if (FORCE_REGENERATE) {
    console.log(`🔄 Clearing existing drops & storage images for ${today}...`);
    const { data: folderFiles } = await supabase.storage.from('quote-images').list(today, { limit: 100 });
    const pathsToRemove = (folderFiles || [])
      .filter((f) => f.name && !f.name.startsWith('.'))
      .map((f) => `${today}/${f.name}`);
    if (pathsToRemove.length > 0) {
      const { error: rmErr } = await supabase.storage.from('quote-images').remove(pathsToRemove);
      if (rmErr) console.warn('⚠️ Failed to remove today storage files:', rmErr.message);
      else console.log(`🗑️ Removed ${pathsToRemove.length} old image(s) from storage for ${today}`);
    }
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
  const usedIgTemplatesToday = new Set();
  const usedIgGradesToday = new Set();
  const usedThemesToday = new Set();
  const usedThemesYesterday = new Set();

  for (const row of recentDrops || []) {
    if (row.drop_date === today) doneSlots.add(row.slot_number);
    const parts = String(row.template_style || '').split('|');
    const lastPart = parts[parts.length - 1];
    if (THEME_ID_SET.has(lastPart)) {
      if (row.drop_date === today) usedThemesToday.add(lastPart);
      if (row.drop_date === yesterday) usedThemesYesterday.add(lastPart);
    }
    if (parts[0] === 'fb') {
      if (parts[1]) usedBgKeys7d.add(parts[1]);
      if (row.drop_date === today && parts[2]) usedLayoutsToday.add(parts[2]);
      if (row.drop_date === today && parts[3]) usedFontsToday.add(parts[3]);
      if (row.drop_date === today && parts[4]) usedLangsToday.push(parts[4]);
      if (row.drop_date === today && parts[5]) usedEffectsToday.add(parts[5]);
    } else if (parts[0] === 'ig') {
      if (parts[3]) usedBgKeys7d.add(parts[3]);
      if (row.drop_date === today && parts[1]) usedIgTemplatesToday.add(parts[1]);
      if (row.drop_date === today && parts[2]) usedIgGradesToday.add(parts[2]);
    } else if (parts[0]) {
      usedBgKeys7d.add(parts[0]);
    }
  }

  const fbCustomBgs = await listCustomFbBackgrounds();
  const { data: recentRows } = await supabase.from('contents').select('body').order('created_at', { ascending: false }).limit(24);
  const recentSamples = (recentRows || []).map((r) => r.body);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });

  let createdCount = 0;

  try {
    for (let slot = 1; slot <= totalQuota; slot++) {
      if (doneSlots.has(slot)) {
        console.log(`⏭️ Slot ${slot}/${totalQuota} already exists for ${today}, skipping.`);
        continue;
      }

      const isInstagram = slot > fbLimit;
      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);

      if (!isInstagram) {
        const captionGuide = FB_CAPTION_GUIDES[(slot - 1) % FB_CAPTION_GUIDES.length];
        const visual = await selectFbVisualLook(
          theme, fbCustomBgs, usedBgKeys7d, usedFontsToday,
          usedLayoutsToday, usedEffectsToday, usedLangsToday, langWeights
        );
        console.log(`📘 Slot ${slot}/${totalQuota} [FB • ${theme.label} / ${visual.langMode}] -> ${visual.styleRecord}`);

        let generated = null;
        try {
          generated = await generateFbWithGemini(theme, captionGuide, visual.langMode, recentSamples, defaultCredit);
        } catch (err) {
          console.warn(`⚠️ Gemini failed on FB slot ${slot}: ${err.message}. Falling back to vault.`);
        }
        if (!generated) generated = await fallbackFromVault(defaultCredit, 1);
        if (!generated) { console.warn(`⚠️ No content available for slot ${slot}.`); continue; }

        let contentId = generated.existingContentId || null;
        if (!contentId) {
          const { data: inserted, error: insErr } = await supabase
            .from('contents')
            .upsert({
              category_id: theme.dbCategoryId,
              content_type: theme.contentType,
              title: generated.title,
              body: generated.body,
              author_credit: generated.author_credit,
              status: 'queued',
              source: 'ai_auto',
              content_hash: hashText(generated.body)
            }, { onConflict: 'content_hash' })
            .select('id')
            .single();

          if (insErr) { console.error(`❌ Save FB content failed:`, insErr.message); continue; }
          contentId = inserted.id;
          recentSamples.unshift(generated.body);
        }

        const html = buildFbPosterHtml({
          visual, title: generated.title, body: generated.body,
          credit: generated.author_credit, brandName, logoDataUri
        });
        await page.setContent(html, { waitUntil: 'networkidle' });
        await waitForPageAssets(page, [visual.pairing.thai, visual.pairing.latin, 'Great Vibes']);

        const imageBuffer = await page.screenshot({ type: 'jpeg', quality: 92 });
        const imagePath = `${today}/fb-slot-${slot}-${theme.id}-${Date.now().toString().slice(-4)}.jpg`;

        const { error: uploadErr } = await supabase.storage
          .from('quote-images')
          .upload(imagePath, imageBuffer, { contentType: 'image/jpeg', upsert: true });
        if (uploadErr) { console.error(`❌ Upload FB failed:`, uploadErr.message); continue; }

        const { data: pub } = supabase.storage.from('quote-images').getPublicUrl(imagePath);
        const captionReady = [generated.caption, formatSignatureCredit(generated.author_credit), generated.hashtags]
          .filter((s) => Boolean(s && String(s).trim()))
          .join('\n\n')
          .trim();

        const displayTitle = generated.title ? `[FB • ${theme.label}] ${generated.title}` : `[FB • ${theme.label}]`;
        const { error: dropErr } = await supabase.from('daily_drops').insert({
          drop_date: today,
          slot_number: slot,
          content_id: contentId,
          content_type: theme.contentType,
          category_id: theme.dbCategoryId,
          title: displayTitle,
          body: generated.body,
          caption_ready: captionReady,
          hashtags: generated.hashtags,
          template_style: visual.styleRecord,
          image_path: imagePath,
          image_url: pub.publicUrl,
          status: 'ready'
        });
        if (dropErr) { console.error(`❌ Insert FB daily_drop failed:`, dropErr.message); continue; }
        createdCount++;
        console.log(`✅ FB Slot ${slot} ready: ${pub.publicUrl}`);
      } else {
        const igIndex = slot - fbLimit - 1;
        const igTemplate = pickUnused(IG_TEMPLATES, usedIgTemplatesToday, (t) => t.id);
        usedIgTemplatesToday.add(igTemplate.id);

        const igVisual = await selectIgVisualLook(igTemplate, theme, usedBgKeys7d, usedIgGradesToday);
        console.log(`📸 Slot ${slot}/${totalQuota} [IG • ${theme.label} • ${igTemplate.label}] -> ${igVisual.styleRecord}`);

        let generated = null;
        try {
          generated = await generateIgWithGemini(igVisual, theme, igIndex, recentSamples, defaultCredit);
        } catch (err) {
          console.warn(`⚠️ Gemini failed on IG slot ${slot}: ${err.message}. Falling back to vault.`);
        }
        if (!generated) generated = await fallbackFromVault(defaultCredit, igTemplate.lineCount);
        if (!generated) { console.warn(`⚠️ No content available for IG slot ${slot}.`); continue; }

        let contentId = generated.existingContentId || null;
        if (!contentId) {
          const { data: inserted, error: insErr } = await supabase
            .from('contents')
            .upsert({
              category_id: theme.dbCategoryId,
              content_type: theme.contentType,
              title: `[IG • ${theme.label}] ${generated.title || igTemplate.label}`,
              body: generated.body,
              author_credit: generated.author_credit,
              status: 'queued',
              source: 'ai_auto',
              content_hash: hashText(generated.body)
            }, { onConflict: 'content_hash' })
            .select('id')
            .single();

          if (insErr) { console.error(`❌ Save IG content failed:`, insErr.message); continue; }
          contentId = inserted.id;
          recentSamples.unshift(generated.body);
        }

        const html = buildIgPosterHtml({
          igVisual, lines: generated.lines, brandName, logoDataUri
        });
        await page.setContent(html, { waitUntil: 'networkidle' });
        await waitForPageAssets(page, [igVisual.fontFamily, 'Prompt', 'Sriracha']);

        const imageBuffer = await page.screenshot({ type: 'jpeg', quality: 92 });
        const imagePath = `${today}/ig-slot-${slot}-${igTemplate.id}-${Date.now().toString().slice(-4)}.jpg`;

        const { error: uploadErr } = await supabase.storage
          .from('quote-images')
          .upload(imagePath, imageBuffer, { contentType: 'image/jpeg', upsert: true });
        if (uploadErr) { console.error(`❌ Upload IG failed:`, uploadErr.message); continue; }

        const { data: pub } = supabase.storage.from('quote-images').getPublicUrl(imagePath);
        const captionReady = [generated.caption, generated.hashtags]
          .filter((s) => Boolean(s && String(s).trim()))
          .join('\n\n')
          .trim();

        const displayTitle = `[IG • ${igTemplate.label} • ${theme.label}] ${generated.title || ''}`.trim();
        const { error: dropErr } = await supabase.from('daily_drops').insert({
          drop_date: today,
          slot_number: slot,
          content_id: contentId,
          content_type: theme.contentType,
          category_id: theme.dbCategoryId,
          title: displayTitle,
          body: generated.body,
          caption_ready: captionReady,
          hashtags: generated.hashtags,
          template_style: igVisual.styleRecord,
          image_path: imagePath,
          image_url: pub.publicUrl,
          status: 'ready'
        });
        if (dropErr) { console.error(`❌ Insert IG daily_drop failed:`, dropErr.message); continue; }
        createdCount++;
        console.log(`✅ IG Slot ${slot} ready: ${pub.publicUrl}`);
      }
    }
  } finally {
    await browser.close();
  }

  await cleanupOldDrops(90);

  console.log(`🎉 Completed! Created ${createdCount} new visual post(s) for ${today}.`);
}

main().catch((err) => { console.error('❌ Fatal error:', err); process.exit(1); });