import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const PEXELS_API_KEY = process.env.PEXELS_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;
const FORCE_REGENERATE = String(process.env.FORCE_REGENERATE || '').toLowerCase() === 'true';

// =========================================================
// โครงสร้างรายวันใหม่ (รวม 9 สล็อต):
// - Facebook: 3 รูป (สล็อต 1, 2, 3)
// - Instagram รูป (Carousel ปัดซ้าย 3 สไลด์): 3 รูป (สล็อต 4, 5, 6)
// - Instagram/FB Reels คลิป 15 วินาที (.mp4): 3 คลิป (สล็อต 7, 8, 9)
// =========================================================
const FB_SLOTS = [1, 2, 3];
const IG_CAROUSEL_SLOTS = [4, 5, 6];
const IG_REEL_SLOTS = [7, 8, 9];
const DEFAULT_TOTAL_SLOTS = 9;

// ตั้งค่า Reels 15 วินาที
const REEL_DURATION_SEC = 15;
const REEL_FPS = 30;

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

// คำค้นวิดีโอเคลื่อนไหวธรรมชาติฟรีจาก Pexels (ใช้เมื่อตั้งค่า PEXELS_API_KEY)
const PEXELS_MOOD_QUERIES = {
  nature:     ['misty forest trees wind', 'mountain sunrise clouds', 'green nature leaves breeze', 'calm river forest'],
  sky_sea:    ['ocean waves sunset beach', 'moving clouds blue sky', 'sea horizon golden hour', 'calm ocean twilight'],
  quiet_mood: ['rain drops window night', 'cozy coffee morning light', 'city night lights bokeh', 'sunset road aesthetic']
};

const IG_FILM_GRADES = [
  { id: 'sunset-amber',  filter: 'contrast(1.06) saturate(1.18) sepia(0.24) brightness(0.90)', ffmpegEq: 'eq=brightness=-0.06:contrast=1.08:saturation=1.12,colorbalance=rs=0.06:gs=0.02:bs=-0.06', subtitleColor: '#fff3c4', accent: '#f6d186', fallbackBg: 'linear-gradient(160deg, #3b2216 0%, #7c4427 55%, #1d120c 100%)' },
  { id: 'moody-forest',  filter: 'contrast(1.08) saturate(0.84) brightness(0.84) hue-rotate(-6deg)', ffmpegEq: 'eq=brightness=-0.09:contrast=1.10:saturation=0.82,colorbalance=rs=-0.04:gs=0.04:bs=0.02', subtitleColor: '#f5f5f4', accent: '#d6e3db', fallbackBg: 'linear-gradient(160deg, #10241d 0%, #244034 55%, #0c1713 100%)' },
  { id: 'sky-pastel',    filter: 'contrast(0.98) saturate(1.08) brightness(0.95)', ffmpegEq: 'eq=brightness=-0.04:contrast=1.02:saturation=1.06,colorbalance=rs=-0.02:gs=0.01:bs=0.05', subtitleColor: '#fff5b8', accent: '#ffe699', fallbackBg: 'linear-gradient(160deg, #274868 0%, #5b86ad 55%, #1d3247 100%)' },
  { id: 'warm-kodak',    filter: 'contrast(1.05) saturate(1.12) sepia(0.16) brightness(0.92)', ffmpegEq: 'eq=brightness=-0.07:contrast=1.06:saturation=1.08,colorbalance=rs=0.05:gs=0.02:bs=-0.03', subtitleColor: '#ffffff', accent: '#f3d98b', fallbackBg: 'linear-gradient(160deg, #2b221a 0%, #5c4632 55%, #191410 100%)' },
  { id: 'midnight-blue', filter: 'contrast(1.10) saturate(0.88) brightness(0.82) hue-rotate(6deg)', ffmpegEq: 'eq=brightness=-0.10:contrast=1.12:saturation=0.86,colorbalance=rs=-0.05:gs=-0.01:bs=0.08', subtitleColor: '#f8fafc', accent: '#cbd5e1', fallbackBg: 'linear-gradient(160deg, #0d1b2a 0%, #1b344d 55%, #09121c 100%)' }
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
// คลัง 12 หมวดหมู่คอนเทนต์ (สุ่มไม่ซ้ำวันและเว้นเมื่อวาน)
// =========================================================
const CONTENT_THEMES = [
  { id: 'healing',      label: 'ฮีลใจ & พักผ่อนใจ',              dbCategoryId: 'encourage', contentType: 'poem',        moods: ['sky_sea', 'quiet_mood'], fbPrompt: 'เขียนข้อความปลอบโยนและฮีลใจคนเหนื่อยล้า อนุญาตให้ตัวเองอ่อนแอ วันธรรมดาที่ไม่ต้องเก่ง หรือคำปลอบใจก่อนนอน (2-3 บรรทัด อบอุ่นละมุน)' },
  { id: 'encourage',    label: 'ให้กำลังใจ & พลังบวก',            dbCategoryId: 'encourage', contentType: 'quote',       moods: ['sky_sea', 'nature'],     fbPrompt: 'เขียนคำให้กำลังใจและมุมมองคิดบวกที่ไม่โลกสวยเกินจริง เติมพลังให้คนที่กำลังพยายามอย่างหนักและมองเห็นแสงเล็ก ๆ ในวันธรรมดา (1-2 ประโยค)' },
  { id: 'love',         label: 'ความรัก & ความสัมพันธ์',           dbCategoryId: 'poem',      contentType: 'quote',       moods: ['sky_sea', 'quiet_mood'], fbPrompt: 'เขียนถ้อยคำเรื่องความรักที่เติบโต โรแมนติกอย่างเรียบง่าย ความสัมพันธ์ที่ไม่ต้องฝืน หรือความสบายใจในการอยู่กับตัวเอง (1-3 ประโยค ละมุนไม่เลี่ยน)' },
  { id: 'moveon',       label: 'อกหัก มูฟออน & ความทรงจำ',        dbCategoryId: 'encourage', contentType: 'quote',       moods: ['quiet_mood', 'sky_sea'], fbPrompt: 'เขียนข้อความปลอบใจคนอกหัก การยอมรับการจากลา การเก็บอดีตและความทรงจำไว้เป็นบทเรียนแล้วเดินต่ออย่างสง่างาม (2-3 ประโยค)' },
  { id: 'relationship', label: 'ครอบครัว & มิตรภาพ',              dbCategoryId: 'encourage', contentType: 'quote',       moods: ['nature', 'quiet_mood'],  fbPrompt: 'เขียนข้อคิดเรื่องครอบครัวและมิตรภาพที่ดี การรักษาคนที่รักเราจริง และการยอมรับคนที่ค่อย ๆ เดินออกจากชีวิตเมื่อโตขึ้น (2 ประโยค)' },
  { id: 'work',         label: 'การงาน & ชีวิตวัยทำงาน',           dbCategoryId: 'growth',    contentType: 'teaching',    moods: ['quiet_mood', 'sky_sea'], fbPrompt: 'เขียนข้อความเข้าใจหัวอกคนวัยทำงาน คนสู้ชีวิต ภาวะหมดไฟ (Burnout) ความกดดันในที่ทำงาน และการไม่เปรียบเทียบชีวิตตัวเองกับใคร (2-3 ประโยค)' },
  { id: 'mindset',      label: 'การเงิน ธุรกิจ & การเติบโต',       dbCategoryId: 'growth',    contentType: 'article',     moods: ['nature', 'quiet_mood'],  fbPrompt: 'เขียนข้อคิดเรื่องการเงิน วิธีคิดความสำเร็จ ธุรกิจ วินัยเงียบ ๆ การค่อย ๆ เติบโต และการใช้ชีวิตให้คุ้มค่า (25-50 คำ คมคาย)' },
  { id: 'psychology',   label: 'จิตวิทยา ขอบเขต & กฎเหล็ก',       dbCategoryId: 'stoic',     contentType: 'teaching',    moods: ['quiet_mood', 'nature'],  fbPrompt: 'เขียนข้อคิดจิตวิทยาและกฎเหล็กการใช้ชีวิต เรื่องการตั้งขอบเขต การปฏิเสธคนให้เป็น การปกป้องพลังงานใจ และเลิกแคร์สายตาคนอื่น (2-3 ประโยค หนักแน่น)' },
  { id: 'wisdom',       label: 'เตือนสติ สัจธรรม & คำสอนจากพ่อ',   dbCategoryId: 'stoic',     contentType: 'teaching',    moods: ['nature', 'quiet_mood'],  fbPrompt: 'เขียนคำเตือนสติเรื่องสัจธรรมชีวิต การปล่อยวาง ความอดทน ศักดิ์ศรี หรือน้ำเสียงอบอุ่นเปี่ยมปัญญาเหมือนคำสอนจากพ่อ (2-3 ประโยค)' },
  { id: 'philosophy',   label: 'ปรัชญา & คำคมโดนๆ',              dbCategoryId: 'brainflow', contentType: 'philosopher', moods: ['quiet_mood', 'nature'],  fbPrompt: 'เขียนข้อคิดเชิงปรัชญาชีวิตหรือคำคมสั้นเฉียบคม สมองไหลชวนฉุกคิด แทงใจคนอ่านจนอยากหยุดนิ้วกดแชร์ (1-3 ประโยค)' },
  { id: 'poetry',       label: 'บทกวี ธรรมชาติ & การเดินทาง',     dbCategoryId: 'poem',      contentType: 'poem',        moods: ['nature', 'sky_sea'],     fbPrompt: 'แต่งบทกวีหรือกลอนสั้น 3-4 บรรทัด (คั่นด้วย \\n) ที่เปรียบเทียบชีวิตกับธรรมชาติ ท้องฟ้า ฤดูกาล หรือการเดินทาง ชวนใช้ชีวิตช้าลง' },
  { id: 'humor',        label: 'ตลก & แคปชั่นกวนๆ',              dbCategoryId: 'encourage', contentType: 'quote',       moods: ['sky_sea', 'nature'],     fbPrompt: 'เขียนแคปชันกวน ๆ มีอารมณ์ขันแบบผู้ใหญ่ แซวชีวิตวัยทำงาน การนอน การเงิน หรือความรักแบบน่ารักมีคลาส อ่านแล้วยิ้มมุมปาก (1-2 ประโยค ไม่หยาบ)' }
];

const THEME_ID_SET = new Set(CONTENT_THEMES.map((t) => t.id));

// แคปชันฝั่ง Facebook สลับสั้น-กลาง-ยาวครบทั้ง 3 โพสต์
const FB_CAPTION_GUIDES = [
  '【แคปชันแบบสั้น-กระชับ 4-6 บรรทัด / 2 ย่อหน้า】เขียนเป็นคำพูดทักทายอบอุ่นที่เชื่อมโยงและขยายความหมายข้อความบนภาพให้ชัดขึ้น เหมือนเพื่อนส่งกำลังใจให้กัน แล้วปิดท้ายด้วยคำถามปลายเปิดสั้น ๆ ชวนลูกเพจคอมเมนต์แบบเป็นกันเอง (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันคำสอน/เรื่องเล่าขนาดกลาง 8-11 บรรทัด / 2-3 ย่อหน้า】เปิดประโยคแรกให้คมคายชวนกด "ดูเพิ่มเติม" จากนั้นขยายความหมายจากข้อความบนภาพเป็นคำสอนหรือเรื่องเล่าสั้นที่คนวัยทำงานอ่านแล้วตรงใจจนอยากกดแชร์ (ห้ามเขียนแบบเทศนา ใช้ภาษาจริงใจเหมือนคุยกับเพื่อน ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันบทความยาวสไตล์เพจหลักแสนไลก์ 12-16 บรรทัด / 3-4 ย่อหน้า】บรรทัดแรกต้องเป็น Hook ที่ตรงใจชวนกด "ดูเพิ่มเติม" ย่อหน้ากลางเล่าสถานการณ์จริงในชีวิตประจำวันที่สื่อถึงความหมายของข้อความบนภาพ แล้วย่อหน้าสุดท้ายขมวดเป็นบทเรียนชีวิตที่อบอุ่นและนำไปใช้ได้จริง (แบ่งย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัด)'
];

// 3 สไตล์ Reels + 3 รูปแบบการเคลื่อนไหวกล้องแบบธรรมชาติ (ไม่นิ่งแข็ง!)
const IG_REEL_STYLES = [
  { id: 'reel-cinema',       label: `ซับหนังจอกว้าง ${REEL_DURATION_SEC} วิ`,    mode: 'letterbox', motion: 'zoom-pan-right' },
  { id: 'reel-moody-full',   label: `ฟิล์มเต็มจอกลาง ${REEL_DURATION_SEC} วิ`,   mode: 'center',    motion: 'zoom-out-pan-left' },
  { id: 'reel-indie-bottom', label: `ฟิล์มซับล่างอินดี้ ${REEL_DURATION_SEC} วิ`, mode: 'bottom',    motion: 'handheld-drift' }
];

// =========================================================
// ตัวสร้างดนตรี Ambient Piano / Lo-Fi ฟรี 100% ไม่ติดลิขสิทธิ์
// =========================================================
const AMBIENT_PROGRESSIONS = [
  {
    name: 'Warm Sunset Piano',
    chords: [
      [174.61, 220.00, 261.63, 329.63, 392.00],
      [164.81, 196.00, 246.94, 293.66, 392.00],
      [146.83, 174.61, 220.00, 261.63, 329.63],
      [130.81, 196.00, 246.94, 293.66, 329.63]
    ]
  },
  {
    name: 'Midnight Healing Pad',
    chords: [
      [110.00, 164.81, 196.00, 246.94, 261.63],
      [174.61, 220.00, 261.63, 329.63, 349.23],
      [130.81, 196.00, 246.94, 293.66, 329.63],
      [196.00, 246.94, 293.66, 329.63, 392.00]
    ]
  },
  {
    name: 'Morning Breeze Keys',
    chords: [
      [130.81, 164.81, 196.00, 246.94, 293.66],
      [110.00, 164.81, 196.00, 261.63, 329.63],
      [146.83, 220.00, 261.63, 329.63, 349.23],
      [146.83, 196.00, 246.94, 329.63, 392.00]
    ]
  },
  {
    name: 'Gentle Nostalgia Lo-Fi',
    chords: [
      [155.56, 196.00, 233.08, 293.66, 349.23],
      [130.81, 196.00, 233.08, 293.66, 311.13],
      [103.83, 155.56, 196.00, 261.63, 311.13],
      [116.54, 174.61, 196.00, 293.66, 349.23]
    ]
  }
];

function generateCopyrightFreeAmbientWav(outPath, durationSec, seedIndex = 0) {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(numSamples);
  const right = new Float32Array(numSamples);

  const prog = AMBIENT_PROGRESSIONS[(seedIndex + Math.floor(Math.random() * AMBIENT_PROGRESSIONS.length)) % AMBIENT_PROGRESSIONS.length];
  const barDur = durationSec / prog.chords.length;

  const addTone = (startSec, durSec, freq, amp, pan, isPad) => {
    const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
    const endIdx = Math.min(numSamples, Math.floor((startSec + durSec) * sampleRate));
    const gainL = amp * (0.5 + (1 - pan) * 0.5);
    const gainR = amp * (0.5 + pan * 0.5);
    const twoPi = 2 * Math.PI;

    for (let i = startIdx; i < endIdx; i++) {
      const t = (i - startIdx) / sampleRate;
      let env;
      if (isPad) {
        const atk = Math.min(1, t / 0.85);
        const rel = Math.min(1, (durSec - t) / 1.15);
        env = atk * rel * (0.85 + 0.15 * Math.sin(twoPi * 0.35 * t));
      } else {
        const atk = Math.min(1, t / 0.035);
        const rel = Math.min(1, (durSec - t) / 0.45);
        env = atk * rel * Math.exp(-t * 0.62);
      }

      if (isPad) {
        const sL = Math.sin(twoPi * (freq + 0.3) * t) + 0.14 * Math.sin(twoPi * freq * 2 * t);
        const sR = Math.sin(twoPi * (freq - 0.3) * t) + 0.14 * Math.sin(twoPi * freq * 2 * t);
        left[i] += sL * env * gainL;
        right[i] += sR * env * gainR;
      } else {
        const h2 = 0.22 * Math.exp(-t * 2.4);
        const h3 = 0.05 * Math.exp(-t * 5.0);
        const s = Math.sin(twoPi * freq * t) + h2 * Math.sin(twoPi * freq * 2 * t) + h3 * Math.sin(twoPi * freq * 3 * t);
        left[i] += s * env * gainL;
        right[i] += s * env * gainR;
      }
    }
  };

  for (let b = 0; b < prog.chords.length; b++) {
    const chord = prog.chords[b];
    const barStart = b * barDur;

    addTone(barStart, barDur + 0.9, chord[0], 0.14, 0.5, true);
    addTone(barStart + 0.1, barDur + 0.8, chord[1], 0.08, 0.5, true);

    for (let n = 0; n < chord.length; n++) {
      const pan = 0.22 + (n / Math.max(1, chord.length - 1)) * 0.56;
      addTone(barStart + n * 0.17, barDur + 0.85, chord[n], 0.135, pan, false);
    }

    const hi1 = chord[chord.length - 1] * 2;
    const hi2 = chord[chord.length - 2] * 2;
    addTone(barStart + barDur * 0.42, 2.2, hi1, 0.055, 0.68, false);
    addTone(barStart + barDur * 0.72, 2.0, hi2, 0.048, 0.32, false);
  }

  const dataSize = numSamples * 4;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);

  let lpL = 0;
  let lpR = 0;
  let offset = 44;
  const fadeInSamples = Math.floor(sampleRate * 1.2);
  const fadeOutSamples = Math.floor(sampleRate * 2.2);

  for (let i = 0; i < numSamples; i++) {
    lpL = lpL * 0.96 + (Math.random() * 2 - 1) * 0.04;
    lpR = lpR * 0.96 + (Math.random() * 2 - 1) * 0.04;

    let masterEnv = 1;
    if (i < fadeInSamples) masterEnv = i / fadeInSamples;
    else if (i > numSamples - fadeOutSamples) masterEnv = (numSamples - i) / fadeOutSamples;

    const sL = Math.tanh((left[i] + lpL * 0.035) * 1.15) * 0.78 * masterEnv;
    const sR = Math.tanh((right[i] + lpR * 0.035) * 1.15) * 0.78 * masterEnv;

    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sL * 32767))), offset);
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sR * 32767))), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(outPath, wav);
  return prog.name;
}

async function listCustomMusicTracks() {
  const { data, error } = await supabase.storage.from('quote-images').list('music', { limit: 60 });
  if (error || !data) return [];
  return data
    .filter((f) => /\.(mp3|wav|m4a|aac|ogg)$/i.test(f.name))
    .map((f) => ({
      name: f.name,
      url: supabase.storage.from('quote-images').getPublicUrl(`music/${f.name}`).data.publicUrl
    }));
}

async function listCustomVideoLoops() {
  const { data, error } = await supabase.storage.from('quote-images').list('videos', { limit: 60 });
  if (error || !data) return [];
  return data
    .filter((f) => /\.(mp4|mov|webm)$/i.test(f.name))
    .map((f) => ({
      key: `video:${f.name}`,
      name: f.name,
      url: supabase.storage.from('quote-images').getPublicUrl(`videos/${f.name}`).data.publicUrl
    }));
}

// ดึงวิดีโอเคลื่อนไหวธรรมชาติจริงฟรีจาก Pexels (เมื่อตั้งค่า PEXELS_API_KEY ใน GitHub Secrets)
async function fetchPexelsVideoToFile(moodKey, tmpDir, usedBgKeys7d) {
  if (!PEXELS_API_KEY) return null;
  const queries = PEXELS_MOOD_QUERIES[moodKey] || PEXELS_MOOD_QUERIES.sky_sea;
  const query = queries[Math.floor(Math.random() * queries.length)];

  try {
    const res = await fetch(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&size=medium&per_page=12`,
      {
        headers: { Authorization: PEXELS_API_KEY },
        signal: AbortSignal.timeout(12000)
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const videos = (data.videos || []).filter((v) => v.duration >= 5 && !usedBgKeys7d.has(`pexels:${v.id}`));
    const pool = videos.length > 0 ? videos : (data.videos || []);
    if (pool.length === 0) return null;

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    const files = (chosen.video_files || [])
      .filter((f) => f.file_type === 'video/mp4' && f.width >= 720 && f.width <= 1440)
      .sort((a, b) => Math.abs(a.width - 1080) - Math.abs(b.width - 1080));
    const bestFile = files[0] || chosen.video_files?.[0];
    if (!bestFile?.link) return null;

    const vidRes = await fetch(bestFile.link, { signal: AbortSignal.timeout(25000) });
    if (!vidRes.ok) return null;
    const localPath = path.join(tmpDir, `pexels-${chosen.id}.mp4`);
    fs.writeFileSync(localPath, Buffer.from(await vidRes.arrayBuffer()));

    const key = `pexels:${chosen.id}`;
    usedBgKeys7d.add(key);
    console.log(`🎥 Downloaded real moving Pexels video (${query}): ${key}`);
    return { videoPath: localPath, key, sourceLabel: `Pexels #${chosen.id}` };
  } catch (err) {
    console.warn(`⚠️ Pexels video fetch skipped: ${err.message}`);
    return null;
  }
}

async function resolveReelVideoSource(moodKey, tmpDir, customVideoLoops, usedBgKeys7d) {
  // 1) ถ้าผู้ใช้อัปโหลดคลิปพื้นหลังลงโฟลเดอร์ videos/ ใน Supabase Storage -> ใช้ก่อนเลย
  if (customVideoLoops.length > 0) {
    const pick = pickUnused(customVideoLoops, usedBgKeys7d, (v) => v.key);
    try {
      const res = await fetch(pick.url, { signal: AbortSignal.timeout(25000) });
      if (res.ok) {
        const ext = path.extname(pick.name) || '.mp4';
        const localPath = path.join(tmpDir, `custom-bg${ext}`);
        fs.writeFileSync(localPath, Buffer.from(await res.arrayBuffer()));
        usedBgKeys7d.add(pick.key);
        console.log(`🎥 Using custom Supabase background video: ${pick.name}`);
        return { videoPath: localPath, key: pick.key, sourceLabel: pick.name };
      }
    } catch (err) {
      console.warn(`⚠️ Custom video download failed (${pick.name}): ${err.message}`);
    }
  }

  // 2) ถ้ามี PEXELS_API_KEY -> ดึงวิดีโอธรรมชาติเคลื่อนไหวจริงจาก Pexels ฟรี
  if (PEXELS_API_KEY) {
    const pexels = await fetchPexelsVideoToFile(moodKey, tmpDir, usedBgKeys7d);
    if (pexels) return pexels;
  }

  // 3) ไม่มีทั้งสองอย่าง -> คืน null เพื่อให้ใช้โหมดภาพวิว + กล้องเคลื่อนไหวธรรมชาติ (Pan + Zoom + Handheld Drift)
  return null;
}

async function resolveReelAudioTrack(tmpDir, customTracks, reelIndex) {
  if (customTracks.length > 0) {
    const pick = customTracks[Math.floor(Math.random() * customTracks.length)];
    try {
      const res = await fetch(pick.url, { signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const ext = path.extname(pick.name) || '.mp3';
        const customPath = path.join(tmpDir, `bgm${ext}`);
        fs.writeFileSync(customPath, Buffer.from(await res.arrayBuffer()));
        return { audioPath: customPath, isCustom: true, trackLabel: pick.name };
      }
    } catch (err) {
      console.warn(`⚠️ Failed to download custom music ${pick.name}, using built-in ambient track.`);
    }
  }
  const wavPath = path.join(tmpDir, 'bgm.wav');
  const trackLabel = generateCopyrightFreeAmbientWav(wavPath, REEL_DURATION_SEC, reelIndex);
  return { audioPath: wavPath, isCustom: false, trackLabel };
}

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

async function generateIgCarouselWithGemini(theme, recentSamples, defaultCredit) {
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const prompt = `คุณคือครีเอเตอร์สายงานเขียนและภาพถ่ายฟิล์มบน Instagram ชื่อเพจ "เขียนถึงชีวิต — DEAR LIFE."
สร้างคอนเทนต์แบบ Instagram Carousel (ปัดซ้าย 3 สไลด์ต่อเนื่อง) เพื่อดึงให้คนปัดอ่านจนจบและกดเซฟ

หมวดหมู่ของโพสต์นี้: ${theme.label} (${theme.fbPrompt})

โครงสร้าง 3 สไลด์:
- สไลด์ 1 (หน้าปก Hook): ประโยคเปิดที่ตรงใจ หยุดนิ้วคนไถฟีด อยากรู้ต่อจนต้องปัดซ้าย (สั้น 1-2 บรรทัด ไม่เกิน 16 คำ) + subtext สั้น ๆ 4-8 คำ
- สไลด์ 2 (เนื้อหา/จุดเปลี่ยน): ขยายความหรือเล่าความจริงในใจที่คนส่วนใหญ่กำลังเจอ (2-3 บรรทัด ไม่เกิน 26 คำ) + subtext สั้น ๆ
- สไลด์ 3 (บทสรุปฮีลใจ): ข้อคิดปิดท้ายที่อบอุ่น กินใจ ทำให้คนอยากกดเซฟหรือแชร์ลงสตอรี่ (2 บรรทัด ไม่เกิน 22 คำ) + subtext ชวนเซฟเบา ๆ เช่น "เซฟเก็บไว้อ่านในวันที่เหนื่อย"

กฎสำคัญ:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ห้ามใส่เครดิตหรืออีโมจิรกตาใน headline
3. แคปชันใต้โพสต์ (caption) เขียนเป็นเรื่องเล่าสั้นหรือบทความขนาดกลาง-ยาว (8-13 บรรทัด แบ่งย่อหน้าด้วย \\n\\n) ขยายความจากทั้ง 3 สไลด์ และทิ้งประโยคชวนคุยท้ายโพสต์เบา ๆ
4. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "ชื่อธีมสั้น ๆ 3-6 คำ",
  "slides": [
    { "headline": "ข้อความหลักสไลด์ 1", "subtext": "คำเกริ่นรองสั้น ๆ สไลด์ 1" },
    { "headline": "ข้อความหลักสไลด์ 2", "subtext": "คำเสริมสั้น ๆ สไลด์ 2" },
    { "headline": "ข้อความหลักสไลด์ 3", "subtext": "เซฟเก็บไว้อ่านในวันที่เหนื่อย" }
  ],
  "caption": "แคปชันเรื่องเล่า/คำสอนขนาดกลาง-ยาวที่สื่อสารต่อยอดจากทั้ง 3 สไลด์ (ใช้ \\n\\n คั่นย่อหน้า)",
  "hashtags": "#เขียนถึงชีวิต #DearLife #คำคมชีวิต #ฮีลใจ #ความรู้สึก #บันทึกความรู้สึก"
}`;

  const parsed = await callGeminiRaw(prompt);
  const slides = Array.isArray(parsed?.slides) ? parsed.slides.slice(0, 3) : [];
  if (slides.length < 3) throw new Error('Invalid IG Carousel JSON payload');

  const normalized = slides.map((s, idx) => ({
    headline: String(s?.headline || '').trim() || `ข้อความสไลด์ ${idx + 1}`,
    subtext: String(s?.subtext || '').trim()
  }));

  return {
    title: String(parsed.title || theme.label).trim(),
    slides: normalized,
    body: normalized.map((s) => s.headline).join('\n'),
    caption: String(parsed.caption || normalized.map((s) => s.headline).join('\n\n')).trim(),
    hashtags: String(parsed.hashtags || '#เขียนถึงชีวิต #DearLife #คำคมชีวิต #ฮีลใจ #ความรู้สึก #บันทึกความรู้สึก').trim(),
    author_credit: defaultCredit
  };
}

async function generateIgReelWithGemini(reelStyle, theme, reelIndex, recentSamples, defaultCredit) {
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const captionStyles = [
    '【แคปชันคำสอนสั้น-กลาง 5-8 บรรทัด / 2 ย่อหน้า】ขยายความหมายของประโยคในคลิป Reels ให้ตรงใจคนวัยทำงานหรือคนที่กำลังท้อ ปิดท้ายชวนพิมพ์อีโมจิหรือคอมเมนต์สั้น ๆ',
    '【แคปชันเรื่องเล่าสั้น 8-11 บรรทัด / 2-3 ย่อหน้า】เล่าฉากความรู้สึกในชีวิตประจำวันที่เชื่อมโยงตรงกับประโยคในคลิป โทนละมุนเหมือนบันทึกไดอารี่',
    '【แคปชันบทความฮีลใจยาว 11-15 บรรทัด / 3 ย่อหน้า】เปิดประโยคแรกชวนกดดูเพิ่มเติม เล่าเหตุการณ์จริงที่เชื่อมโยงตรงกับประโยคในคลิป Reels แล้วขมวดจบเป็นคำปลอบใจที่อบอุ่น'
  ];
  const captionStyle = captionStyles[reelIndex % captionStyles.length];

  const prompt = `คุณคือครีเอเตอร์สายทำคลิปสั้น Instagram Reels / Facebook Reels แนวภาพยนตร์/คำคมฮีลใจ ชื่อเพจ "เขียนถึงชีวิต — DEAR LIFE."
หมวดหมู่ของคลิปนี้: ${theme.label} (${theme.fbPrompt})
สไตล์คลิป: ${reelStyle.label} (ความยาว ${REEL_DURATION_SEC} วินาที พร้อมดนตรีบรรเลงและภาพเคลื่อนไหว)

กฎสำคัญ:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ข้อความหลักบนคลิป (hook): คม กินใจ ความยาว 2-4 บรรทัด (คั่นด้วย \\n รวมประมาณ 18-32 คำ) อ่านละเลียดคู่กับดนตรีบรรเลงได้พอดีใน ${REEL_DURATION_SEC} วินาที ห้ามใส่เครดิตหรืออีโมจิ
3. ข้อความรองสั้น ๆ ด้านล่าง (subline): ภาษาอังกฤษสั้น ๆ 4-8 คำ หรือวลีไทยสั้น ๆ เสริมอารมณ์
4. โจทย์แคปชันใต้คลิป (caption): ${captionStyle} (ใช้ \\n\\n คั่นย่อหน้า)
5. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "ชื่อคลิปสั้น ๆ 2-5 คำ",
  "hook": "ข้อความหลักบนคลิป 2-4 บรรทัด (ใช้ \\n ขึ้นบรรทัดใหม่)",
  "subline": "วลีสั้น ๆ เสริมอารมณ์ด้านล่างข้อความหลัก",
  "caption": "แคปชันใต้คลิป Reels ตามโจทย์ด้านบน",
  "hashtags": "#เขียนถึงชีวิต #DearLife #Reelsไทย #คำคมชีวิต #ฮีลใจ #ความรู้สึก"
}`;

  const parsed = await callGeminiRaw(prompt);
  if (!parsed?.hook || typeof parsed.hook !== 'string') throw new Error('Invalid IG Reel JSON payload');

  return {
    title: String(parsed.title || theme.label).trim(),
    hook: parsed.hook.trim(),
    subline: String(parsed.subline || '').trim(),
    body: parsed.hook.trim(),
    caption: String(parsed.caption || parsed.hook).trim(),
    hashtags: String(parsed.hashtags || '#เขียนถึงชีวิต #DearLife #Reelsไทย #คำคมชีวิต #ฮีลใจ #ความรู้สึก').trim(),
    author_credit: defaultCredit
  };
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
    hook: pick.body,
    subline: 'Take a breath, you are doing fine.',
    slides: [
      { headline: pick.title || 'ข้อความถึงหัวใจวันนี้', subtext: 'ค่อย ๆ อ่านทีละหน้า' },
      { headline: pick.body, subtext: '' },
      { headline: 'ขอให้วันนี้ใจดีกับคุณมากกว่าเมื่อวาน', subtext: 'เซฟเก็บไว้อ่านในวันที่เหนื่อย' }
    ],
    caption: `บางครั้งชีวิตไม่ได้ต้องการให้เราเก่งกว่าใครในทุกวัน แค่ขอให้เราใจดีกับตัวเองในวันที่เหนื่อยก็พอแล้ว\n\n${pick.body}\n\nขอให้วันนี้เป็นวันที่อ่อนโยนกับหัวใจของคุณนะครับ 🤍`,
    hashtags: '#เขียนถึงชีวิต #DearLife #คำคมชีวิต #ฮีลใจ',
    author_credit: pick.author_credit || defaultCredit
  };
}

async function cleanupOldDrops(retainDays = 45) {
  const cutoffDate = getBangkokDateString(-retainDays);
  const { data: oldDrops, error } = await supabase
    .from('daily_drops')
    .select('id, drop_date, image_path')
    .lt('drop_date', cutoffDate);

  if (error || !oldDrops || oldDrops.length === 0) return;

  const oldDates = [...new Set(oldDrops.map((d) => d.drop_date).filter(Boolean))];
  for (const oldDate of oldDates) {
    const { data: files } = await supabase.storage.from('quote-images').list(oldDate, { limit: 100 });
    const folderPaths = (files || [])
      .filter((f) => f.name && !f.name.startsWith('.'))
      .map((f) => `${oldDate}/${f.name}`);
    if (folderPaths.length > 0) {
      const { error: rmErr } = await supabase.storage.from('quote-images').remove(folderPaths);
      if (rmErr) console.warn(`⚠️ Failed to remove storage folder ${oldDate}:`, rmErr.message);
    }
  }

  const { error: delErr } = await supabase
    .from('daily_drops')
    .delete()
    .in('id', oldDrops.map((d) => d.id));

  if (delErr) console.warn('⚠️ Failed to delete old daily_drops rows:', delErr.message);
  else console.log(`🧹 Auto-cleaned ${oldDrops.length} old drop(s) & media before ${cutoffDate}`);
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

function buildIgCarouselSlideHtml({ slideIndex, totalSlides, slide, photoDataUri, grade, fontFamily, brandName, logoDataUri }) {
  const safeBrandFooter = escapeHtml(`${brandName}  •  DEAR LIFE.`);
  const headline = escapeHtml(slide.headline).replace(/\n/g, '<br>');
  const subtext = escapeHtml(slide.subtext || '').replace(/\n/g, '<br>');
  const fontStack = `'${fontFamily}', 'Prompt', 'Plus Jakarta Sans', sans-serif`;
  const isFirst = slideIndex === 0;
  const isLast = slideIndex === totalSlides - 1;

  const dots = Array.from({ length: totalSlides }, (_, i) =>
    `<span class="dot ${i === slideIndex ? 'active' : ''}"></span>`
  ).join('');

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
      width: 1080px; height: 1350px; background: ${grade.fallbackBg}; color: #ffffff;
      font-family: ${fontStack}; position: relative; overflow: hidden;
    }
    .bg-img {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; filter: ${grade.filter}; transform: scale(1.03);
    }
    .shade {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(6,8,12,0.34) 0%, rgba(6,8,12,0.44) 48%, rgba(6,8,12,0.78) 100%);
    }
    .grain {
      position: absolute; inset: 0; z-index: 5; pointer-events: none; opacity: 0.045;
      background-image: radial-gradient(#ffffff 1px, transparent 0); background-size: 5px 5px;
    }
    .top-bar {
      position: absolute; top: 44px; left: 48px; right: 48px; z-index: 20;
      display: flex; align-items: center; justify-content: space-between;
    }
    .ig-top-logo {
      width: 60px; height: 60px; border-radius: 16px; overflow: hidden; background: #f5f0e6;
      border: 1.5px solid rgba(255,255,255,0.42); box-shadow: 0 8px 24px rgba(0,0,0,0.4); opacity: 0.92;
    }
    .ig-top-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .slide-counter {
      font-family: 'Prompt', sans-serif; font-size: 22px; font-weight: 500;
      letter-spacing: 0.14em; color: rgba(255,255,255,0.82);
      background: rgba(10,12,16,0.38); padding: 8px 18px; border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.22); backdrop-filter: blur(6px);
    }
    .center-stage {
      position: absolute; inset: 0; z-index: 15;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 160px 88px 180px; text-align: center; gap: 28px;
    }
    .headline {
      font-size: ${isFirst ? '50px' : '42px'}; font-weight: ${isFirst ? '600' : '500'};
      line-height: 1.62; color: ${isFirst ? grade.subtitleColor : '#ffffff'};
      text-shadow: 0 4px 20px rgba(0,0,0,0.85), 0 0 32px rgba(0,0,0,0.45);
    }
    .line-accent { width: 64px; height: 3px; border-radius: 999px; background: ${grade.accent}; opacity: 0.85; }
    .subtext {
      font-family: 'Prompt', sans-serif; font-size: 27px; font-weight: 400; line-height: 1.6;
      color: rgba(255,255,255,0.84); text-shadow: 0 2px 12px rgba(0,0,0,0.85);
    }
    .bottom-nav {
      position: absolute; left: 56px; right: 56px; bottom: 76px; z-index: 20;
      display: flex; align-items: center; justify-content: space-between;
    }
    .dots { display: flex; gap: 10px; align-items: center; }
    .dot { width: 10px; height: 10px; border-radius: 999px; background: rgba(255,255,255,0.34); }
    .dot.active { width: 28px; background: ${grade.accent}; }
    .swipe-pill {
      font-family: 'Prompt', sans-serif; font-size: 22px; font-weight: 500;
      color: ${grade.subtitleColor}; background: rgba(10,12,16,0.44);
      padding: 8px 20px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.24);
    }
    .ig-bottom-brand {
      position: absolute; left: 0; right: 0; bottom: 24px; z-index: 20;
      text-align: center; font-family: 'Prompt', sans-serif; font-size: 20px; font-weight: 400;
      letter-spacing: 0.14em; color: rgba(255,255,255,0.48);
      text-shadow: 0 2px 10px rgba(0,0,0,0.72);
    }
  </style>
</head>
<body>
  ${photoDataUri ? `<img class="bg-img" src="${photoDataUri}" alt="" />` : ''}
  <div class="shade"></div>
  <div class="grain"></div>
  <div class="top-bar">
    <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
    <div class="slide-counter">0${slideIndex + 1} / 0${totalSlides}</div>
  </div>
  <div class="center-stage">
    <div class="headline">${headline}</div>
    ${subtext ? `<div class="line-accent"></div><div class="subtext">${subtext}</div>` : ''}
  </div>
  <div class="bottom-nav">
    <div class="dots">${dots}</div>
    <div class="swipe-pill">${isLast ? 'เซฟเก็บไว้อ่าน 🤍' : 'ปัดซ้าย →'}</div>
  </div>
  <div class="ig-bottom-brand">${safeBrandFooter}</div>
</body>
</html>`;
}

function buildReelBgHtml({ photoDataUri, grade }) {
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { width: 1080px; height: 1920px; background: ${grade.fallbackBg}; position: relative; overflow: hidden; }
    .bg-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter}; transform: scale(1.02); }
    .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.34) 48%, rgba(0,0,0,0.72) 100%); }
  </style>
</head>
<body>
  ${photoDataUri ? `<img class="bg-img" src="${photoDataUri}" alt="" />` : ''}
  <div class="shade"></div>
</body>
</html>`;
}

function buildReelOverlayHtml({ reelStyle, hook, subline, grade, fontFamily, brandName, logoDataUri, withSolidCover = false, photoDataUri = null, layer = 'all' }) {
  const safeBrandFooter = escapeHtml(`${brandName}  •  DEAR LIFE.`);
  const fmtHook = escapeHtml(hook).replace(/\n/g, '<br>');
  const fmtSub = escapeHtml(subline || '').replace(/\n/g, '<br>');
  const fontStack = `'${fontFamily}', 'Prompt', 'Plus Jakarta Sans', sans-serif`;
  const isLetterbox = reelStyle.mode === 'letterbox';
  const isBottom = reelStyle.mode === 'bottom';

  const showBrand = layer === 'all' || layer === 'chrome';
  const showHook = layer === 'all' || layer === 'hook';
  const showSub = layer === 'all' || layer === 'sub';

  const zoneCss = isLetterbox
    ? 'top: 390px; height: 1140px; justify-content: flex-end; padding-bottom: 92px;'
    : isBottom
      ? 'top: 340px; bottom: 320px; justify-content: flex-end; padding-bottom: 60px;'
      : 'top: 360px; bottom: 380px; justify-content: center;';

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px; height: 1920px;
      background: ${withSolidCover ? (isLetterbox ? '#070709' : grade.fallbackBg) : 'transparent'} !important;
      color: #ffffff; font-family: ${fontStack}; position: relative; overflow: hidden;
    }
    .cover-bg {
      position: absolute; left: 0; right: 0;
      top: ${isLetterbox ? '390px' : '0px'};
      height: ${isLetterbox ? '1140px' : '1920px'};
      overflow: hidden;
    }
    .cover-bg img { width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter}; transform: scale(1.03); }
    .cover-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.36) 50%, rgba(0,0,0,0.72) 100%); }
    .ig-top-logo {
      position: absolute; top: ${isLetterbox ? '260px' : '210px'}; left: 50%; transform: translateX(-50%);
      z-index: 30; width: 68px; height: 68px; border-radius: 18px; overflow: hidden;
      background: #f5f0e6; border: 1.5px solid rgba(255,255,255,0.45);
      box-shadow: 0 10px 26px rgba(0,0,0,0.45); opacity: 0.92;
      visibility: ${showBrand ? 'visible' : 'hidden'};
    }
    .ig-top-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .text-safe-zone {
      position: absolute; left: 96px; right: 96px;
      ${zoneCss}
      z-index: 25; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 24px;
    }
    .hook {
      font-size: ${isLetterbox ? '42px' : isBottom ? '40px' : '46px'}; font-weight: 500; line-height: 1.66;
      color: ${isLetterbox ? '#ffe885' : grade.subtitleColor};
      text-shadow: 0 3px 16px rgba(0,0,0,0.96), 0 0 28px rgba(0,0,0,0.72);
      visibility: ${showHook ? 'visible' : 'hidden'};
    }
    .subline {
      font-family: 'Prompt', 'Plus Jakarta Sans', sans-serif;
      font-size: 25px; font-weight: 400; letter-spacing: 0.04em;
      color: rgba(255,255,255,0.84);
      text-shadow: 0 2px 12px rgba(0,0,0,0.92);
      visibility: ${showSub ? 'visible' : 'hidden'};
    }
    .ig-bottom-brand {
      position: absolute; left: 0; right: 0; bottom: ${isLetterbox ? '275px' : '240px'}; z-index: 30;
      text-align: center; font-family: 'Prompt', sans-serif; font-size: 22px; font-weight: 400;
      letter-spacing: 0.16em; color: rgba(255,255,255,0.48);
      text-shadow: 0 2px 10px rgba(0,0,0,0.78);
      visibility: ${showBrand ? 'visible' : 'hidden'};
    }
    .reel-badge {
      position: absolute; top: 44px; right: 44px; z-index: 40;
      font-family: 'Prompt', sans-serif; font-size: 22px; font-weight: 600;
      color: #ffffff; background: rgba(200,90,50,0.9);
      padding: 8px 18px; border-radius: 999px; letter-spacing: 0.06em;
    }
  </style>
</head>
<body>
  ${withSolidCover ? `<div class="cover-bg">${photoDataUri ? `<img src="${photoDataUri}" alt="" />` : ''}<div class="cover-shade"></div></div>` : ''}
  ${withSolidCover ? `<div class="reel-badge">▶ REEL ${REEL_DURATION_SEC}s • ♫</div>` : ''}
  <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
  <div class="text-safe-zone">
    <div class="hook">${fmtHook}</div>
    ${fmtSub ? `<div class="subline">${fmtSub}</div>` : ''}
  </div>
  <div class="ig-bottom-brand">${safeBrandFooter}</div>
</body>
</html>`;
}

// สร้างสูตรการเคลื่อนไหวกล้องแบบธรรมชาติ (Zoom + Pan + Handheld Drift)
function buildCameraMotionFilter(motionType, totalFrames, fps) {
  const N = totalFrames;
  if (motionType === 'zoom-out-pan-left') {
    // ซูมออกช้า ๆ (1.22 -> 1.06) พร้อมแพลนกล้องจากขวาไปซ้าย
    return `scale=1920:3414,zoompan=z='1.22-0.16*on/${N}':x='(iw-iw/zoom)*(0.85-0.70*on/${N})':y='(ih-ih/zoom)*(0.45+0.10*on/${N})':d=${N}:s=1080x1920:fps=${fps}`;
  }
  if (motionType === 'handheld-drift') {
    // ซูมเข้า (1.06 -> 1.20) พร้อมขยับลอยนุ่ม ๆ เหมือนกล้อง Handheld/Gimbal
    return `scale=1920:3414,zoompan=z='1.06+0.14*on/${N}':x='(iw-iw/zoom)*(0.50+0.30*sin(2*PI*on/${N}))':y='(ih-ih/zoom)*(0.50+0.24*cos(2*PI*on/${N}))':d=${N}:s=1080x1920:fps=${fps}`;
  }
  // Default: zoom-pan-right — ซูมเข้า (1.05 -> 1.20) พร้อมแพลนกล้องซ้ายไปขวา
  return `scale=1920:3414,zoompan=z='1.05+0.15*on/${N}':x='(iw-iw/zoom)*(0.15+0.70*on/${N})':y='(ih-ih/zoom)*(0.55-0.10*on/${N})':d=${N}:s=1080x1920:fps=${fps}`;
}

// =========================================================
// FFmpeg เรนเดอร์วิดีโอ Reels 15 วินาที (รองรับทั้งวิดีโอพื้นหลังเคลื่อนไหวจริง & กล้อง Pan/Zoom ธรรมชาติ)
// =========================================================
async function renderReelMp4WithFfmpeg({
  page, reelStyle, moodKey, photoDataUri, grade, hook, subline, fontFamily, brandName, logoDataUri,
  customMusicTracks, customVideoLoops, usedBgKeys7d, reelIndex
}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dearlife-reel-'));
  const bgPath = path.join(tmpDir, 'bg.jpg');
  const chromePath = path.join(tmpDir, 'chrome.png');
  const hookPath = path.join(tmpDir, 'hook.png');
  const subPath = path.join(tmpDir, 'sub.png');
  const outPath = path.join(tmpDir, 'reel.mp4');

  const fps = REEL_FPS;
  const totalFrames = REEL_DURATION_SEC * fps;
  const fadeOutStart = Math.max(1, REEL_DURATION_SEC - 0.85).toFixed(2);
  const audioFadeOutStart = Math.max(1, REEL_DURATION_SEC - 2.0).toFixed(2);
  const durationStr = String(REEL_DURATION_SEC);

  try {
    await page.setViewportSize({ width: 1080, height: 1920 });

    // 1) ตรวจสอบว่ามีวิดีโอพื้นหลังเคลื่อนไหวจริง (จากโฟลเดอร์ videos/ หรือ Pexels API) หรือไม่
    const realVideo = await resolveReelVideoSource(moodKey, tmpDir, customVideoLoops, usedBgKeys7d);

    let coverPhotoDataUri = photoDataUri;
    if (realVideo) {
      // แคปเฟรมจากวิดีโอจริงมาทำภาพหน้าปกบนเว็บ Netlify
      const thumbPath = path.join(tmpDir, 'video-thumb.jpg');
      try {
        await execFileAsync('ffmpeg', [
          '-y', '-ss', '1', '-i', realVideo.videoPath,
          '-vframes', '1',
          '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920',
          thumbPath
        ], { timeout: 30000 });
        if (fs.existsSync(thumbPath)) {
          coverPhotoDataUri = `data:image/jpeg;base64,${fs.readFileSync(thumbPath).toString('base64')}`;
        }
      } catch {}
    } else {
      // ไม่มีวิดีโอพื้นหลัง -> เรนเดอร์ภาพวิวความละเอียดสูงไว้ทำ Pan/Zoom/Handheld Drift
      await page.setContent(buildReelBgHtml({ photoDataUri, grade }), { waitUntil: 'networkidle' });
      await waitForPageAssets(page, []);
      await page.screenshot({ path: bgPath, type: 'jpeg', quality: 92 });
    }

    // 2) แยกเรนเดอร์เลเยอร์โลโก้ + ข้อความหลัก + ข้อความรอง เพื่อให้ค่อย ๆ ปรากฏเป็น 2 จังหวะดูมีชีวิต
    await page.setContent(
      buildReelOverlayHtml({ reelStyle, hook, subline, grade, fontFamily, brandName, logoDataUri, layer: 'chrome' }),
      { waitUntil: 'networkidle' }
    );
    await waitForPageAssets(page, ['Prompt']);
    await page.screenshot({ path: chromePath, type: 'png', omitBackground: true });

    await page.setContent(
      buildReelOverlayHtml({ reelStyle, hook, subline, grade, fontFamily, brandName, logoDataUri, layer: 'hook' }),
      { waitUntil: 'networkidle' }
    );
    await waitForPageAssets(page, [fontFamily, 'Prompt']);
    await page.screenshot({ path: hookPath, type: 'png', omitBackground: true });

    await page.setContent(
      buildReelOverlayHtml({ reelStyle, hook, subline, grade, fontFamily, brandName, logoDataUri, layer: 'sub' }),
      { waitUntil: 'networkidle' }
    );
    await waitForPageAssets(page, [fontFamily, 'Prompt']);
    await page.screenshot({ path: subPath, type: 'png', omitBackground: true });

    // 3) ภาพหน้าปกสำหรับแสดงบนเว็บ Netlify
    await page.setContent(
      buildReelOverlayHtml({ reelStyle, hook, subline, grade, fontFamily, brandName, logoDataUri, withSolidCover: true, photoDataUri: coverPhotoDataUri, layer: 'all' }),
      { waitUntil: 'networkidle' }
    );
    await waitForPageAssets(page, [fontFamily, 'Prompt']);
    const coverBuffer = await page.screenshot({ type: 'jpeg', quality: 90 });

    // 4) เสียงดนตรีบรรเลงฟรีไม่ติดลิขสิทธิ์
    const { audioPath, isCustom, trackLabel } = await resolveReelAudioTrack(tmpDir, customMusicTracks, reelIndex);
    console.log(`🎵 Audio ready (${isCustom ? 'Custom' : 'Copyright-Free'}): ${trackLabel} | Bg=${realVideo ? realVideo.sourceLabel : reelStyle.motion}`);

    // 5) ประกอบวิดีโอ 15 วินาทีด้วย FFmpeg (ภาพเคลื่อนไหว + เกรนฟิล์มบาง ๆ + ข้อความ 2 จังหวะ + ดนตรี)
    const letterboxFilter = reelStyle.mode === 'letterbox'
      ? ',drawbox=x=0:y=0:w=iw:h=390:color=black:t=fill,drawbox=x=0:y=1530:w=iw:h=390:color=black:t=fill'
      : '';

    const bgFilterChain = realVideo
      ? `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=${fps},${grade.ffmpegEq},noise=alls=4:allf=t${letterboxFilter},format=rgba[bg]`
      : `[0:v]${buildCameraMotionFilter(reelStyle.motion, totalFrames, fps)},noise=alls=5:allf=t${letterboxFilter},format=rgba[bg]`;

    const audioFilter = isCustom
      ? `[4:a]atrim=0:${durationStr},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.2,afade=t=out:st=${audioFadeOutStart}:d=2.0,volume=0.72[a]`
      : `[4:a]lowpass=f=2800,volume=0.92[a]`;

    const filterComplex = [
      bgFilterChain,
      '[1:v]format=rgba,fade=t=in:st=0.2:d=0.6:alpha=1[ch]',
      '[2:v]format=rgba,fade=t=in:st=0.55:d=1.0:alpha=1[hk]',
      '[3:v]format=rgba,fade=t=in:st=2.0:d=1.1:alpha=1[sb]',
      '[bg][ch]overlay=0:0:shortest=1[v1]',
      '[v1][hk]overlay=0:0:shortest=1[v2]',
      `[v2][sb]overlay=0:0:shortest=1,fade=t=in:st=0:d=0.45,fade=t=out:st=${fadeOutStart}:d=0.85,format=yuv420p[v]`,
      audioFilter
    ].join(';');

    const bgInputArgs = realVideo
      ? ['-stream_loop', '-1', '-t', durationStr, '-i', realVideo.videoPath]
      : ['-i', bgPath];

    const audioInputArgs = isCustom
      ? ['-stream_loop', '-1', '-t', durationStr, '-i', audioPath]
      : ['-i', audioPath];

    await execFileAsync('ffmpeg', [
      '-y',
      ...bgInputArgs,
      '-loop', '1', '-framerate', String(fps), '-t', durationStr, '-i', chromePath,
      '-loop', '1', '-framerate', String(fps), '-t', durationStr, '-i', hookPath,
      '-loop', '1', '-framerate', String(fps), '-t', durationStr, '-i', subPath,
      ...audioInputArgs,
      '-filter_complex', filterComplex,
      '-map', '[v]',
      '-map', '[a]',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '24',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      '-t', durationStr,
      outPath
    ], { timeout: 240000 });

    const videoBuffer = fs.readFileSync(outPath);
    return {
      videoBuffer,
      coverBuffer,
      trackLabel,
      motionLabel: realVideo ? realVideo.sourceLabel : reelStyle.motion
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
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
  const maxSlot = FORCE_QUOTA
    ? Math.min(Math.max(FORCE_QUOTA, 1), 9)
    : DEFAULT_TOTAL_SLOTS;

  const brandName = settings?.brand_name || 'เขียนถึงชีวิต';
  const defaultCredit = settings?.default_credit || 'Cr.Songsak';
  const langMixRaw = settings?.lang_mix || process.env.LANG_MIX || 'th:60,en:20,mix:20';
  const langWeights = parseLangWeights(langMixRaw);
  const logoDataUri = getBrandLogoDataUri();

  console.log(`🚀 Dear Life Studio (FB 3 + IG 3 + Reels ${REEL_DURATION_SEC}s x3) | Date=${today} | Model=${GEMINI_MODEL} | MaxSlot=${maxSlot} | Pexels=${Boolean(PEXELS_API_KEY)} | ForceRegen=${FORCE_REGENERATE}`);

  if (FORCE_REGENERATE) {
    console.log(`🔄 Clearing existing drops & storage media for ${today}...`);
    const { data: folderFiles } = await supabase.storage.from('quote-images').list(today, { limit: 100 });
    const pathsToRemove = (folderFiles || [])
      .filter((f) => f.name && !f.name.startsWith('.'))
      .map((f) => `${today}/${f.name}`);
    if (pathsToRemove.length > 0) {
      const { error: rmErr } = await supabase.storage.from('quote-images').remove(pathsToRemove);
      if (rmErr) console.warn('⚠️ Failed to remove today storage files:', rmErr.message);
      else console.log(`🗑️ Removed ${pathsToRemove.length} old file(s) from storage for ${today}`);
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
    } else if (parts[0] === 'ig' || parts[0] === 'ig-carousel' || parts[0] === 'ig-reel') {
      if (parts[3]) usedBgKeys7d.add(parts[3]);
      if (row.drop_date === today && parts[2]) usedIgGradesToday.add(parts[2]);
    } else if (parts[0]) {
      usedBgKeys7d.add(parts[0]);
    }
  }

  const [fbCustomBgs, customMusicTracks, customVideoLoops] = await Promise.all([
    listCustomFbBackgrounds(),
    listCustomMusicTracks(),
    listCustomVideoLoops()
  ]);

  const { data: recentRows } = await supabase.from('contents').select('body').order('created_at', { ascending: false }).limit(24);
  const recentSamples = (recentRows || []).map((r) => r.body);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });

  let createdCount = 0;

  try {
    // =========================================================
    // 1) FACEBOOK: สล็อต 1-3 (3 รูป แนวเดิม 100%)
    // =========================================================
    await page.setViewportSize({ width: 1080, height: 1350 });
    for (const slot of FB_SLOTS.filter((s) => s <= maxSlot)) {
      if (doneSlots.has(slot)) {
        console.log(`⏭️ FB Slot ${slot} already exists for ${today}, skipping.`);
        continue;
      }

      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
      const captionGuide = FB_CAPTION_GUIDES[(slot - 1) % FB_CAPTION_GUIDES.length];
      const visual = await selectFbVisualLook(
        theme, fbCustomBgs, usedBgKeys7d, usedFontsToday,
        usedLayoutsToday, usedEffectsToday, usedLangsToday, langWeights
      );
      console.log(`📘 Slot ${slot}/${maxSlot} [FB • ${theme.label} / ${visual.langMode}] -> ${visual.styleRecord}`);

      let generated = null;
      try {
        generated = await generateFbWithGemini(theme, captionGuide, visual.langMode, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on FB slot ${slot}: ${err.message}. Falling back to vault.`);
      }
      if (!generated) generated = await fallbackFromVault(defaultCredit);
      if (!generated) continue;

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
    }

    // =========================================================
    // 2) IG CAROUSEL: สล็อต 4-6 (3 รูป ปัดซ้าย 3 สไลด์ต่อเนื่อง)
    // =========================================================
    const activeCarouselSlots = IG_CAROUSEL_SLOTS.filter((s) => s <= maxSlot);
    const missingCarouselSlots = activeCarouselSlots.filter((s) => !doneSlots.has(s));

    if (missingCarouselSlots.length > 0) {
      await page.setViewportSize({ width: 1080, height: 1350 });
      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
      const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
      usedIgGradesToday.add(grade.id);

      const carouselFonts = ['Prompt', 'Noto Serif Thai', 'Anuphan', 'IBM Plex Sans Thai', 'Mitr'];
      const fontFamily = carouselFonts[Math.floor(Math.random() * carouselFonts.length)];
      const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
      const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

      console.log(`🎠 Generating IG Carousel (3 slides) [หมวด: ${theme.label} / โทน: ${grade.id}]`);

      let carousel = null;
      try {
        carousel = await generateIgCarouselWithGemini(theme, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on IG Carousel: ${err.message}. Falling back to vault.`);
      }
      if (!carousel) carousel = await fallbackFromVault(defaultCredit);

      if (carousel) {
        let contentId = carousel.existingContentId || null;
        if (!contentId) {
          const { data: inserted, error: insErr } = await supabase
            .from('contents')
            .upsert({
              category_id: theme.dbCategoryId,
              content_type: 'article',
              title: `[IG Carousel • ${theme.label}] ${carousel.title}`,
              body: carousel.body,
              author_credit: carousel.author_credit,
              status: 'queued',
              source: 'ai_auto',
              content_hash: hashText(carousel.body)
            }, { onConflict: 'content_hash' })
            .select('id')
            .single();

          if (!insErr && inserted) {
            contentId = inserted.id;
            recentSamples.unshift(carousel.body);
          }
        }

        const captionReady = [carousel.caption, carousel.hashtags]
          .filter((s) => Boolean(s && String(s).trim()))
          .join('\n\n')
          .trim();

        for (let idx = 0; idx < activeCarouselSlots.length; idx++) {
          const slot = activeCarouselSlots[idx];
          if (doneSlots.has(slot)) continue;

          const slide = carousel.slides[idx] || carousel.slides[0];
          const photo = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1350);

          const html = buildIgCarouselSlideHtml({
            slideIndex: idx,
            totalSlides: activeCarouselSlots.length,
            slide,
            photoDataUri: photo.dataUri,
            grade,
            fontFamily,
            brandName,
            logoDataUri
          });

          await page.setContent(html, { waitUntil: 'networkidle' });
          await waitForPageAssets(page, [fontFamily, 'Prompt']);

          const imageBuffer = await page.screenshot({ type: 'jpeg', quality: 92 });
          const imagePath = `${today}/ig-carousel-s${idx + 1}-slot-${slot}-${Date.now().toString().slice(-4)}.jpg`;

          const { error: uploadErr } = await supabase.storage
            .from('quote-images')
            .upload(imagePath, imageBuffer, { contentType: 'image/jpeg', upsert: true });
          if (uploadErr) { console.error(`❌ Upload Carousel slide ${idx + 1} failed:`, uploadErr.message); continue; }

          const { data: pub } = supabase.storage.from('quote-images').getPublicUrl(imagePath);
          const styleRecord = `ig-carousel|slide-${idx + 1}|${grade.id}|${photo.key}|th|${theme.id}`;
          const displayTitle = `[IG ปัดซ้าย ${idx + 1}/${activeCarouselSlots.length} • ${theme.label}] ${carousel.title}`;

          const { error: dropErr } = await supabase.from('daily_drops').insert({
            drop_date: today,
            slot_number: slot,
            content_id: contentId,
            content_type: 'article',
            category_id: theme.dbCategoryId,
            title: displayTitle,
            body: slide.headline,
            caption_ready: captionReady,
            hashtags: carousel.hashtags,
            template_style: styleRecord,
            image_path: imagePath,
            image_url: pub.publicUrl,
            status: 'ready'
          });
          if (dropErr) { console.error(`❌ Insert Carousel slide ${idx + 1} failed:`, dropErr.message); continue; }
          createdCount++;
          console.log(`✅ IG Carousel Slide ${idx + 1}/${activeCarouselSlots.length} (Slot ${slot}) ready: ${pub.publicUrl}`);
        }
      }
    }

    // =========================================================
    // 3) IG/FB REELS: สล็อต 7-9 (3 คลิป .mp4 15 วิ เคลื่อนไหวธรรมชาติ + ดนตรีฟรี)
    // =========================================================
    for (let rIdx = 0; rIdx < IG_REEL_SLOTS.length; rIdx++) {
      const slot = IG_REEL_SLOTS[rIdx];
      if (slot > maxSlot) break;
      if (doneSlots.has(slot)) {
        console.log(`⏭️ Reel Slot ${slot} already exists for ${today}, skipping.`);
        continue;
      }

      const reelStyle = IG_REEL_STYLES[rIdx % IG_REEL_STYLES.length];
      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
      const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
      usedIgGradesToday.add(grade.id);

      const reelFonts = ['Prompt', 'Noto Serif Thai', 'Sarabun', 'Anuphan', 'Mitr'];
      const fontFamily = reelFonts[Math.floor(Math.random() * reelFonts.length)];
      const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
      const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

      console.log(`🎬 Slot ${slot}/${maxSlot} [Reel #${rIdx + 1} • ${reelStyle.label} • ${theme.label}]`);

      let reelData = null;
      try {
        reelData = await generateIgReelWithGemini(reelStyle, theme, rIdx, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on Reel slot ${slot}: ${err.message}. Falling back to vault.`);
      }
      if (!reelData) reelData = await fallbackFromVault(defaultCredit);
      if (!reelData) continue;

      let contentId = reelData.existingContentId || null;
      if (!contentId) {
        const { data: inserted, error: insErr } = await supabase
          .from('contents')
          .upsert({
            category_id: theme.dbCategoryId,
            content_type: 'quote',
            title: `[Reel • ${theme.label}] ${reelData.title}`,
            body: reelData.hook,
            author_credit: reelData.author_credit,
            status: 'queued',
            source: 'ai_auto',
            content_hash: hashText(reelData.hook)
          }, { onConflict: 'content_hash' })
          .select('id')
          .single();

        if (!insErr && inserted) {
          contentId = inserted.id;
          recentSamples.unshift(reelData.hook);
        }
      }

      const photo = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1920);
      const { videoBuffer, coverBuffer, trackLabel, motionLabel } = await renderReelMp4WithFfmpeg({
        page,
        reelStyle,
        moodKey,
        photoDataUri: photo.dataUri,
        grade,
        hook: reelData.hook,
        subline: reelData.subline,
        fontFamily,
        brandName,
        logoDataUri,
        customMusicTracks,
        customVideoLoops,
        usedBgKeys7d,
        reelIndex: rIdx
      });

      const ts = Date.now().toString().slice(-4);
      const videoPath = `${today}/ig-reel-${rIdx + 1}-slot-${slot}-${ts}.mp4`;
      const coverPath = `${today}/ig-reel-${rIdx + 1}-slot-${slot}-cover-${ts}.jpg`;

      const { error: vidUploadErr } = await supabase.storage
        .from('quote-images')
        .upload(videoPath, videoBuffer, { contentType: 'video/mp4', upsert: true });
      if (vidUploadErr) {
        console.error(`❌ Upload Reel MP4 failed:`, vidUploadErr.message);
        continue;
      }

      const { error: covUploadErr } = await supabase.storage
        .from('quote-images')
        .upload(coverPath, coverBuffer, { contentType: 'image/jpeg', upsert: true });
      if (covUploadErr) {
        console.error(`❌ Upload Reel Cover failed:`, covUploadErr.message);
        continue;
      }

      const { data: pubVideo } = supabase.storage.from('quote-images').getPublicUrl(videoPath);
      const { data: pubCover } = supabase.storage.from('quote-images').getPublicUrl(coverPath);

      const captionReady = [reelData.caption, reelData.hashtags]
        .filter((s) => Boolean(s && String(s).trim()))
        .join('\n\n')
        .trim();

      const styleRecord = `ig-reel|${reelStyle.id}|${grade.id}|${photo.key}|mp4|${theme.id}`;
      const displayTitle = `[Reel #${rIdx + 1} (${REEL_DURATION_SEC} วิ ♫) • ${theme.label}] ${reelData.title}`;

      const { error: dropErr } = await supabase.from('daily_drops').insert({
        drop_date: today,
        slot_number: slot,
        content_id: contentId,
        content_type: 'quote',
        category_id: theme.dbCategoryId,
        title: displayTitle,
        body: reelData.hook,
        caption_ready: captionReady,
        hashtags: reelData.hashtags,
        template_style: styleRecord,
        image_path: coverPath,
        image_url: pubCover.publicUrl,
        status: 'ready'
      });
      if (dropErr) { console.error(`❌ Insert Reel daily_drop failed:`, dropErr.message); continue; }
      createdCount++;
      console.log(`✅ Reel #${rIdx + 1} (Slot ${slot}, ${REEL_DURATION_SEC}s, 🎥 ${motionLabel}, ♫ ${trackLabel}) ready: ${pubVideo.publicUrl}`);
    }
  } finally {
    await browser.close();
  }

  await cleanupOldDrops(45);

  console.log(`🎉 Completed! Created ${createdCount} new item(s) for ${today}.`);
}

main().catch((err) => { console.error('❌ Fatal error:', err); process.exit(1); });
