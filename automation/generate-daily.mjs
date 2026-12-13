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
const ELEVENLABS_API_KEY = (process.env.ELEVENLABS_API_KEY || '').trim();
const ELEVENLABS_MODEL = (process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2').trim();
const ELEVENLABS_VOICE_OVERRIDE = (process.env.ELEVENLABS_VOICE_OVERRIDE || '').trim();
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;
const FORCE_REGENERATE = String(process.env.FORCE_REGENERATE || '').toLowerCase() === 'true';

// =========================================================
// โครงสร้างรายวัน V5 PRO MOTION CINEMA (รวม 9 สล็อต):
// - Facebook: 3 รูป (สล็อต 1, 2, 3)
// - Instagram Carousel ปัดซ้าย: 3 สไลด์ (สล็อต 4, 5, 6)
// - Pro Cinema Reels 15 วิ 3 ซีน (.mp4): 3 คลิป (สล็อต 7, 8, 9)
//   * คลิปที่ 1 (สล็อต 7): เสียงพากย์ไทยธรรมชาติ + ดนตรี + เสียงบรรยากาศ
//   * คลิปที่ 2 (สล็อต 8): เน้นดนตรี + เสียงบรรยากาศล้วน (ไม่มีคนพูด)
//   * คลิปที่ 3 (สล็อต 9): เน้นดนตรี + เสียงบรรยากาศล้วน (ไม่มีคนพูด)
// =========================================================
const FB_SLOTS = [1, 2, 3];
const IG_CAROUSEL_SLOTS = [4, 5, 6];
const IG_REEL_SLOTS = [7, 8, 9];
const DEFAULT_TOTAL_SLOTS = 9;

// ตั้งค่าโหมดเสียงของคลิป Reels ทั้ง 3 คลิปต่อวัน ('voiceover' หรือ 'ambient-only')
const REEL_AUDIO_PLAN = ['voiceover', 'ambient-only', 'ambient-only'];

const REEL_DURATION_SEC = 15;
const REEL_FPS = 30;

// ไทม์ไลน์ 3 ซีนใน 15 วินาที (ซ้อนละลาย xfade 0.6 วิ ที่ 4.8s และ 9.8s -> รวมพอดี 15.0s)
const SCENE_DURATIONS = [5.4, 5.6, 5.2];
const XFADE_DURATION = 0.6;
const XFADE_OFFSET_1 = 4.8; // 5.4 - 0.6
const XFADE_OFFSET_2 = 9.8; // 4.8 + 5.6 - 0.6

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

const getDayOfYear = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now - start) / 86400000);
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

// ภาพวิวธรรมชาติ ท้องฟ้า ทะเล ภูเขา และบรรยากาศอบอุ่นที่ผ่านการคัดกรอง
const SCENIC_POOLS = {
  nature:     [10, 11, 15, 17, 18, 19, 28, 29, 54, 70, 82, 83, 110, 116, 128, 152, 167, 190, 231, 256],
  sky_sea:    [12, 13, 14, 16, 37, 74, 92, 120, 136, 164, 171, 179, 184, 211, 218, 244],
  quiet_mood: [49, 57, 76, 88, 103, 142, 188, 197, 206, 238]
};
const ALL_SCENIC_IDS = [...SCENIC_POOLS.nature, ...SCENIC_POOLS.sky_sea, ...SCENIC_POOLS.quiet_mood];

const IG_FILM_GRADES = [
  { id: 'sunset-amber',  filter: 'contrast(1.06) saturate(1.18) sepia(0.24) brightness(0.88)', ffmpegEq: 'eq=brightness=-0.06:contrast=1.08:saturation=1.12,colorbalance=rs=0.06:gs=0.02:bs=-0.06', subtitleColor: '#fff3c4', accent: '#f6d186', bokehColor: '255,212,138', leakColor: '255,148,66', fallbackBg: 'linear-gradient(160deg, #3b2216 0%, #7c4427 55%, #1d120c 100%)' },
  { id: 'moody-forest',  filter: 'contrast(1.08) saturate(0.84) brightness(0.84) hue-rotate(-6deg)', ffmpegEq: 'eq=brightness=-0.09:contrast=1.10:saturation=0.82,colorbalance=rs=-0.04:gs=0.04:bs=0.02', subtitleColor: '#f5f5f4', accent: '#d6e3db', bokehColor: '220,245,230', leakColor: '245,175,92', fallbackBg: 'linear-gradient(160deg, #10241d 0%, #244034 55%, #0c1713 100%)' },
  { id: 'sky-pastel',    filter: 'contrast(0.98) saturate(1.08) brightness(0.92)', ffmpegEq: 'eq=brightness=-0.04:contrast=1.02:saturation=1.06,colorbalance=rs=-0.02:gs=0.01:bs=0.05', subtitleColor: '#fff5b8', accent: '#ffe699', bokehColor: '255,244,205', leakColor: '255,186,120', fallbackBg: 'linear-gradient(160deg, #274868 0%, #5b86ad 55%, #1d3247 100%)' },
  { id: 'warm-kodak',    filter: 'contrast(1.05) saturate(1.12) sepia(0.16) brightness(0.90)', ffmpegEq: 'eq=brightness=-0.07:contrast=1.06:saturation=1.08,colorbalance=rs=0.05:gs=0.02:bs=-0.03', subtitleColor: '#ffffff', accent: '#f3d98b', bokehColor: '255,226,168', leakColor: '255,132,58', fallbackBg: 'linear-gradient(160deg, #2b221a 0%, #5c4632 55%, #191410 100%)' },
  { id: 'midnight-blue', filter: 'contrast(1.10) saturate(0.88) brightness(0.80) hue-rotate(6deg)', ffmpegEq: 'eq=brightness=-0.10:contrast=1.12:saturation=0.86,colorbalance=rs=-0.05:gs=-0.01:bs=0.08', subtitleColor: '#f8fafc', accent: '#cbd5e1', bokehColor: '198,224,255', leakColor: '242,158,96', fallbackBg: 'linear-gradient(160deg, #0d1b2a 0%, #1b344d 55%, #09121c 100%)' }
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

const FB_CAPTION_GUIDES = [
  '【แคปชันแบบสั้น-กระชับ 4-6 บรรทัด / 2 ย่อหน้า】เขียนเป็นคำพูดทักทายอบอุ่นที่เชื่อมโยงและขยายความหมายข้อความบนภาพให้ชัดขึ้น เหมือนเพื่อนส่งกำลังใจให้กัน แล้วปิดท้ายด้วยคำถามปลายเปิดสั้น ๆ ชวนลูกเพจคอมเมนต์แบบเป็นกันเอง (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันคำสอน/เรื่องเล่าขนาดกลาง 8-11 บรรทัด / 2-3 ย่อหน้า】เปิดประโยคแรกให้คมคายชวนกด "ดูเพิ่มเติม" จากนั้นขยายความหมายจากข้อความบนภาพเป็นคำสอนหรือเรื่องเล่าสั้นที่คนวัยทำงานอ่านแล้วตรงใจจนอยากกดแชร์ (ห้ามเขียนแบบเทศนา ใช้ภาษาจริงใจเหมือนคุยกับเพื่อน ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันบทความยาวสไตล์เพจหลักแสนไลก์ 12-16 บรรทัด / 3-4 ย่อหน้า】บรรทัดแรกต้องเป็น Hook ที่ตรงใจชวนกด "ดูเพิ่มเติม" ย่อหน้ากลางเล่าสถานการณ์จริงในชีวิตประจำวันที่สื่อถึงความหมายของข้อความบนภาพ แล้วย่อหน้าสุดท้ายขมวดเป็นบทเรียนชีวิตที่อบอุ่นและนำไปใช้ได้จริง (แบ่งย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัด)'
];

// 3 สไตล์ Pro Motion Cinema (ตัดสลับ 3 ซีน + 3 มุมกล้องต่อ 1 คลิป)
const PRO_CINEMA_STYLES = [
  { id: 'cinema-letterbox', label: 'Pro Cinema จอกว้าง 3 ซีน',   mode: 'letterbox', motions: ['zoom-pan-right', 'zoom-out-pan-left', 'handheld-drift'] },
  { id: 'cinema-full',      label: 'Pro Cinema เต็มจอ 3 ซีน',    mode: 'center',    motions: ['handheld-drift', 'zoom-pan-right', 'zoom-out-pan-left'] },
  { id: 'cinema-indie',     label: 'Pro Cinema ซับอินดี้ 3 ซีน', mode: 'bottom',    motions: ['zoom-out-pan-left', 'handheld-drift', 'zoom-pan-right'] }
];

// เสียงบรรยากาศ 5 แบบ (สุ่มไม่ซ้ำกันในแต่ละวัน)
const AMBIENCE_PRESETS = [
  { id: 'rain',      label: 'ฝนตกพรำๆ บนหน้าต่าง', visualFx: 'rain' },
  { id: 'ocean',     label: 'คลื่นทะเลซัดฝั่ง',     visualFx: 'bokeh' },
  { id: 'vinyl',     label: 'แผ่นเสียงไวนิล Lo-Fi',  visualFx: 'bokeh' },
  { id: 'forest',    label: 'สายลมพัดยอดไม้',       visualFx: 'bokeh' },
  { id: 'fireplace', label: 'กองไฟอุ่นยามค่ำ',       visualFx: 'bokeh' }
];

// =========================================================
// ตัวสังเคราะห์ดนตรี + เสียงบรรยากาศ (ฝน/ทะเล/ไวนิล/ป่า/กองไฟ) ฟรี 100%
// =========================================================
const MUSIC_PROGRESSIONS = [
  {
    name: 'Felt Piano Sunset',
    instrument: 'piano',
    chords: [
      [174.61, 220.00, 261.63, 329.63, 392.00], // Fmaj9
      [164.81, 196.00, 246.94, 293.66, 392.00], // Em7
      [146.83, 174.61, 220.00, 261.63, 329.63], // Dm9
      [130.81, 196.00, 246.94, 293.66, 329.63]  // Cmaj9
    ]
  },
  {
    name: 'Acoustic Guitar Breeze',
    instrument: 'guitar',
    chords: [
      [110.00, 164.81, 196.00, 246.94, 261.63], // Am9
      [174.61, 220.00, 261.63, 329.63, 349.23], // Fmaj7
      [130.81, 196.00, 246.94, 293.66, 329.63], // Cmaj9
      [196.00, 246.94, 293.66, 329.63, 392.00]  // G6
    ]
  },
  {
    name: 'Midnight Warm Keys',
    instrument: 'piano',
    chords: [
      [130.81, 164.81, 196.00, 246.94, 293.66], // Cmaj9
      [110.00, 164.81, 196.00, 261.63, 329.63], // Am7
      [146.83, 220.00, 261.63, 329.63, 349.23], // Dm9
      [146.83, 196.00, 246.94, 329.63, 392.00]  // G13
    ]
  },
  {
    name: 'Nostalgia Nylon Pluck',
    instrument: 'guitar',
    chords: [
      [155.56, 196.00, 233.08, 293.66, 349.23], // Ebmaj9
      [130.81, 196.00, 233.08, 293.66, 311.13], // Cm9
      [103.83, 155.56, 196.00, 261.63, 311.13], // Abmaj7
      [116.54, 174.61, 196.00, 293.66, 349.23]  // Bb6
    ]
  },
  {
    name: 'Morning Dew Felt Piano',
    instrument: 'piano',
    chords: [
      [146.83, 185.00, 220.00, 277.18, 329.63], // Dmaj9
      [123.47, 185.00, 220.00, 293.66, 329.63], // Bm7
      [196.00, 246.94, 293.66, 369.99, 440.00], // Gmaj9
      [110.00, 164.81, 220.00, 277.18, 329.63]  // A6
    ]
  }
];

function writeWavBuffer(left, right, sampleRate) {
  const numSamples = left.length;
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

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    const sR = Math.max(-1, Math.min(1, right[i]));
    wav.writeInt16LE(Math.round(sL * 32767), offset);
    wav.writeInt16LE(Math.round(sR * 32767), offset + 2);
    offset += 4;
  }
  return wav;
}

// สังเคราะห์เสียงบรรยากาศสมจริง (ฝน / ทะเล / ไวนิล / ป่าลม / กองไฟ)
function synthesizeAmbienceChannels(ambienceId, numSamples, sampleRate) {
  const ambL = new Float32Array(numSamples);
  const ambR = new Float32Array(numSamples);
  const twoPi = 2 * Math.PI;

  // Paul Kellet pink noise state (Left & Right independent for rich stereo width)
  let b0L = 0, b1L = 0, b2L = 0, b0R = 0, b1R = 0, b2R = 0;
  let lpL = 0, lpR = 0, hpL = 0, hpR = 0;
  let brownL = 0, brownR = 0;
  let dropPhase = 0, dropFreq = 1200, dropEnv = 0, dropPan = 0.5;
  let crackleEnvL = 0, crackleEnvR = 0;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const wL = Math.random() * 2 - 1;
    const wR = Math.random() * 2 - 1;

    // Pink noise approximation
    b0L = 0.99765 * b0L + wL * 0.0990460;
    b1L = 0.96300 * b1L + wL * 0.2965164;
    b2L = 0.57000 * b2L + wL * 1.0526913;
    const pinkL = (b0L + b1L + b2L + wL * 0.1848) * 0.14;

    b0R = 0.99765 * b0R + wR * 0.0990460;
    b1R = 0.96300 * b1R + wR * 0.2965164;
    b2R = 0.57000 * b2R + wR * 1.0526913;
    const pinkR = (b0R + b1R + b2R + wR * 0.1848) * 0.14;

    brownL = (brownL + wL * 0.025) * 0.992;
    brownR = (brownR + wR * 0.025) * 0.992;

    if (ambienceId === 'rain') {
      // ฝนตกพรำ ๆ บนหน้าต่าง + หยดน้ำสุ่มบาง ๆ
      lpL = lpL * 0.84 + pinkL * 0.16;
      lpR = lpR * 0.84 + pinkR * 0.16;
      const rainSwell = 0.82 + 0.18 * Math.sin(twoPi * 0.14 * t);
      if (dropEnv < 0.001 && Math.random() < 0.00018) {
        dropEnv = 0.028 + Math.random() * 0.02;
        dropFreq = 900 + Math.random() * 1400;
        dropPan = 0.15 + Math.random() * 0.7;
        dropPhase = 0;
      }
      let dropSample = 0;
      if (dropEnv > 0.0005) {
        dropPhase += twoPi * dropFreq / sampleRate;
        dropSample = Math.sin(dropPhase) * dropEnv;
        dropEnv *= 0.9965;
      }
      ambL[i] = lpL * 0.62 * rainSwell + brownL * 0.22 + dropSample * (1 - dropPan);
      ambR[i] = lpR * 0.62 * rainSwell + brownR * 0.22 + dropSample * dropPan;
    } else if (ambienceId === 'ocean') {
      // คลื่นทะเลซัดฝั่งช้า ๆ สลับซ้ายขวา
      lpL = lpL * 0.92 + pinkL * 0.08;
      lpR = lpR * 0.92 + pinkR * 0.08;
      const waveL = Math.pow(0.5 + 0.5 * Math.sin(twoPi * t / 6.6 - 0.5), 2.1);
      const waveR = Math.pow(0.5 + 0.5 * Math.sin(twoPi * t / 6.6 - 0.95), 2.1);
      ambL[i] = (lpL * (0.22 + 0.85 * waveL) + brownL * (0.18 + 0.4 * waveL)) * 0.75;
      ambR[i] = (lpR * (0.22 + 0.85 * waveR) + brownR * (0.18 + 0.4 * waveR)) * 0.75;
    } else if (ambienceId === 'vinyl') {
      // แผ่นเสียงไวนิล Lo-Fi อุ่น ๆ + เสียงแคร็กเบา ๆ
      lpL = lpL * 0.94 + pinkL * 0.06;
      lpR = lpR * 0.94 + pinkR * 0.06;
      if (Math.random() < 0.00028) crackleEnvL = (0.04 + Math.random() * 0.07) * (Math.random() < 0.5 ? 1 : -1);
      if (Math.random() < 0.00028) crackleEnvR = (0.04 + Math.random() * 0.07) * (Math.random() < 0.5 ? 1 : -1);
      crackleEnvL *= 0.72;
      crackleEnvR *= 0.72;
      ambL[i] = lpL * 0.24 + crackleEnvL;
      ambR[i] = lpR * 0.24 + crackleEnvR;
    } else if (ambienceId === 'fireplace') {
      // กองไฟอุ่น ๆ + เสียงไม้ลั่นเปรี๊ยะเบา ๆ
      lpL = lpL * 0.96 + brownL * 0.04;
      lpR = lpR * 0.96 + brownR * 0.04;
      if (Math.random() < 0.00022) crackleEnvL = (0.06 + Math.random() * 0.09) * (Math.random() < 0.5 ? 1 : -1);
      if (Math.random() < 0.00022) crackleEnvR = (0.06 + Math.random() * 0.09) * (Math.random() < 0.5 ? 1 : -1);
      crackleEnvL *= 0.82;
      crackleEnvR *= 0.82;
      ambL[i] = lpL * 0.78 + crackleEnvL * 0.9;
      ambR[i] = lpR * 0.78 + crackleEnvR * 0.9;
    } else {
      // forest: สายลมพัดผ่านยอดไม้ยามเย็น
      lpL = lpL * 0.90 + pinkL * 0.10;
      lpR = lpR * 0.90 + pinkR * 0.10;
      hpL = lpL - (hpL * 0.985 + lpL * 0.015);
      hpR = lpR - (hpR * 0.985 + lpR * 0.015);
      const gustL = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(twoPi * t / 5.4), 1.6);
      const gustR = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(twoPi * t / 6.2 + 1.1), 1.6);
      ambL[i] = hpL * 0.65 * gustL + brownL * 0.16;
      ambR[i] = hpR * 0.65 * gustR + brownR * 0.16;
    }
  }
  return { ambL, ambR };
}

function generateCinemaSoundtrackWav(outPath, durationSec, ambienceId, seedIndex = 0, includeMusic = true) {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(numSamples);
  const right = new Float32Array(numSamples);

  const prog = MUSIC_PROGRESSIONS[(seedIndex + Math.floor(Math.random() * MUSIC_PROGRESSIONS.length)) % MUSIC_PROGRESSIONS.length];

  if (includeMusic) {
    const barDur = durationSec / prog.chords.length;
    const isGuitar = prog.instrument === 'guitar';
    const twoPi = 2 * Math.PI;

    const addTone = (startSec, durSec, freq, amp, pan, isPad) => {
      const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
      const endIdx = Math.min(numSamples, Math.floor((startSec + durSec) * sampleRate));
      const gainL = amp * (0.5 + (1 - pan) * 0.5);
      const gainR = amp * (0.5 + pan * 0.5);

      for (let i = startIdx; i < endIdx; i++) {
        const t = (i - startIdx) / sampleRate;
        let env;
        if (isPad) {
          env = Math.min(1, t / 0.9) * Math.min(1, (durSec - t) / 1.2) * (0.86 + 0.14 * Math.sin(twoPi * 0.32 * t));
        } else if (isGuitar) {
          env = Math.min(1, t / 0.012) * Math.min(1, (durSec - t) / 0.35) * Math.exp(-t * 1.15);
        } else {
          env = Math.min(1, t / 0.04) * Math.min(1, (durSec - t) / 0.45) * Math.exp(-t * 0.62);
        }

        let sL, sR;
        if (isPad) {
          sL = Math.sin(twoPi * (freq + 0.28) * t) + 0.12 * Math.sin(twoPi * freq * 2 * t);
          sR = Math.sin(twoPi * (freq - 0.28) * t) + 0.12 * Math.sin(twoPi * freq * 2 * t);
        } else if (isGuitar) {
          const s = Math.sin(twoPi * freq * t)
            + 0.32 * Math.exp(-t * 3.5) * Math.sin(twoPi * freq * 2 * t)
            + 0.12 * Math.exp(-t * 6.5) * Math.sin(twoPi * freq * 3 * t);
          sL = s; sR = s;
        } else {
          const s = Math.sin(twoPi * freq * t)
            + 0.20 * Math.exp(-t * 2.5) * Math.sin(twoPi * freq * 2 * t)
            + 0.04 * Math.exp(-t * 5.0) * Math.sin(twoPi * freq * 3 * t);
          sL = s; sR = s;
        }
        left[i] += sL * env * gainL;
        right[i] += sR * env * gainR;
      }
    };

    for (let b = 0; b < prog.chords.length; b++) {
      const chord = prog.chords[b];
      const barStart = b * barDur;

      addTone(barStart, barDur + 0.9, chord[0], 0.13, 0.5, true);
      addTone(barStart + 0.12, barDur + 0.8, chord[1], 0.075, 0.5, true);

      const stepGap = isGuitar ? 0.28 : 0.18;
      for (let n = 0; n < chord.length; n++) {
        const pan = 0.24 + (n / Math.max(1, chord.length - 1)) * 0.52;
        addTone(barStart + n * stepGap, barDur + 0.85, chord[n], isGuitar ? 0.15 : 0.13, pan, false);
      }

      if (isGuitar) {
        // เกาโน้ตกลับลงมาเบา ๆ กลางห้องเหมือนกีตาร์โปร่ง
        addTone(barStart + barDur * 0.52, 1.8, chord[3], 0.10, 0.62, false);
        addTone(barStart + barDur * 0.68, 1.8, chord[2], 0.09, 0.38, false);
        addTone(barStart + barDur * 0.82, 1.6, chord[4] * 2, 0.055, 0.55, false);
      } else {
        addTone(barStart + barDur * 0.42, 2.2, chord[chord.length - 1] * 2, 0.052, 0.68, false);
        addTone(barStart + barDur * 0.72, 2.0, chord[chord.length - 2] * 2, 0.045, 0.32, false);
      }
    }
  }

  // ผสมเสียงบรรยากาศ (ฝน/ทะเล/ไวนิล/ป่า/กองไฟ)
  const { ambL, ambR } = synthesizeAmbienceChannels(ambienceId, numSamples, sampleRate);
  const fadeInSamples = Math.floor(sampleRate * 1.1);
  const fadeOutSamples = Math.floor(sampleRate * 2.0);
  const ambGain = includeMusic ? 0.55 : 0.85;

  for (let i = 0; i < numSamples; i++) {
    let masterEnv = 1;
    if (i < fadeInSamples) masterEnv = i / fadeInSamples;
    else if (i > numSamples - fadeOutSamples) masterEnv = (numSamples - i) / fadeOutSamples;

    left[i] = Math.tanh((left[i] + ambL[i] * ambGain) * 1.12) * 0.80 * masterEnv;
    right[i] = Math.tanh((right[i] + ambR[i] * ambGain) * 1.12) * 0.80 * masterEnv;
  }

  fs.writeFileSync(outPath, writeWavBuffer(left, right, sampleRate));
  return prog.name;
}

// =========================================================
// V6 CINEMA VOICE PRO ENGINE (10/10):
// 1. แคสติ้งโทนเสียงอัตโนมัติ 4 อารมณ์ ตาม 12 หมวดหมู่คอนเทนต์
// 2. เอนจินหลัก: ElevenLabs (eleven_multilingual_v2 / flash_v2_5) — ฟรี 10,000 ตัวอักษร/เดือน
// 3. ตัวสำรองอัตโนมัติ: Edge-TTS ปรับอารมณ์ 4 สไตล์ (ทำงานแทนทันทีหากยังไม่ใส่คีย์หรือโควต้าหมด)
// =========================================================
const VOICE_CASTING_PROFILES = {
  soft_healing: {
    id: 'soft_healing',
    label: 'นุ่มนวล อบอุ่น พอดแคสต์ดึก',
    preferredIds: ['EXAVITQu4vr4xnSDxMaL', '21m00Tcm4TlvDq8ikWAM', 'XB0fDUnXU5powFXDhCwa'], // Sarah, Rachel, Charlotte
    matchKeywords: ['soft', 'warm', 'calm', 'gentle', 'soothing', 'whisper', 'female', 'sarah', 'rachel', 'bella'],
    elevenSettings: { stability: 0.42, similarity_boost: 0.80, style: 0.36, use_speaker_boost: true },
    speed: 0.90,
    edgeVoice: 'th-TH-PremwadeeNeural',
    edgeRate: '-10%',
    edgePitch: '-3Hz',
    // EQ: อุ่นละมุน ใกล้ไมค์ เน้นลมหายใจนุ่ม ๆ
    eqChain: 'highpass=f=85,equalizer=f=185:width_type=o:width=1.2:g=3.2,equalizer=f=3600:width_type=o:width=1.4:g=2.2,treble=g=2.0:f=8500'
  },
  deep_wisdom: {
    id: 'deep_wisdom',
    label: 'สุขุม นุ่มลึก จริงจัง',
    preferredIds: ['pNInz6obpgDQGcFmaJgB', 'onwK4e9ZLuTAKqWW03F9', 'pqHfZKP75CvOlQylNhV4'], // Adam, Daniel, Bill
    matchKeywords: ['deep', 'authoritative', 'wise', 'resonant', 'narrative', 'male', 'adam', 'daniel', 'bill'],
    elevenSettings: { stability: 0.58, similarity_boost: 0.82, style: 0.28, use_speaker_boost: true },
    speed: 0.92,
    edgeVoice: 'th-TH-NiwatNeural',
    edgeRate: '-10%',
    edgePitch: '-5Hz',
    // EQ: ทุ้มลึก หนักแน่น ชัดถ้อยชัดคำ
    eqChain: 'highpass=f=75,equalizer=f=145:width_type=o:width=1.1:g=4.0,equalizer=f=3000:width_type=o:width=1.3:g=2.6,treble=g=1.2:f=8000'
  },
  bold_fire: {
    id: 'bold_fire',
    label: 'เข้มแข็ง มั่นใจ ปลุกไฟ',
    preferredIds: ['ErXwobaYiN019PkySvjV', 'TxGEqnHWrfWFTfGW9XjX', 'pNInz6obpgDQGcFmaJgB'], // Antoni, Josh, Adam
    matchKeywords: ['confident', 'energetic', 'strong', 'dynamic', 'bold', 'intense', 'antoni', 'josh', 'brian'],
    elevenSettings: { stability: 0.38, similarity_boost: 0.85, style: 0.56, use_speaker_boost: true },
    speed: 1.00,
    edgeVoice: 'th-TH-NiwatNeural',
    edgeRate: '+2%',
    edgePitch: '+2Hz',
    // EQ: คม พุ่ง มีพลังแบบวิดีโอปลุกไฟ
    eqChain: 'highpass=f=90,equalizer=f=210:width_type=o:width=1.1:g=2.5,equalizer=f=4200:width_type=o:width=1.4:g=3.4,treble=g=2.2:f=9000'
  },
  playful_warm: {
    id: 'playful_warm',
    label: 'สดใส ขี้เล่น เป็นกันเอง',
    preferredIds: ['jBpfuIE2acCO8z3wKNLl', 'EXAVITQu4vr4xnSDxMaL', '21m00Tcm4TlvDq8ikWAM'], // Gigi, Sarah, Rachel
    matchKeywords: ['playful', 'bright', 'cheerful', 'expressive', 'friendly', 'young', 'gigi', 'jessica', 'aria'],
    elevenSettings: { stability: 0.35, similarity_boost: 0.80, style: 0.52, use_speaker_boost: true },
    speed: 1.02,
    edgeVoice: 'th-TH-PremwadeeNeural',
    edgeRate: '+4%',
    edgePitch: '+3Hz',
    // EQ: สว่าง สดใส ชัดเจน
    eqChain: 'highpass=f=95,equalizer=f=240:width_type=o:width=1.2:g=1.8,equalizer=f=4500:width_type=o:width=1.4:g=3.0,treble=g=2.5:f=9500'
  }
};

const THEME_TO_VOICE_PROFILE = {
  healing: 'soft_healing',
  love: 'soft_healing',
  moveon: 'soft_healing',
  poetry: 'soft_healing',
  wisdom: 'deep_wisdom',
  philosophy: 'deep_wisdom',
  relationship: 'deep_wisdom',
  work: 'bold_fire',
  mindset: 'bold_fire',
  psychology: 'bold_fire',
  encourage: 'bold_fire',
  humor: 'playful_warm'
};

function getVoiceProfileForTheme(themeId) {
  const key = THEME_TO_VOICE_PROFILE[themeId] || 'soft_healing';
  return VOICE_CASTING_PROFILES[key] || VOICE_CASTING_PROFILES.soft_healing;
}

let elevenLabsVoicesCache = null;

async function fetchElevenLabsVoices() {
  if (!ELEVENLABS_API_KEY) return [];
  if (elevenLabsVoicesCache !== null) return elevenLabsVoicesCache;
  try {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': ELEVENLABS_API_KEY, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) {
      console.warn(`⚠️ ElevenLabs voice list HTTP ${res.status}`);
      elevenLabsVoicesCache = [];
      return [];
    }
    const data = await res.json();
    elevenLabsVoicesCache = Array.isArray(data.voices) ? data.voices : [];
    console.log(`🎙️ ElevenLabs connected: ${elevenLabsVoicesCache.length} voice(s) available`);
    return elevenLabsVoicesCache;
  } catch (err) {
    console.warn(`⚠️ ElevenLabs voice discovery failed: ${err.message}`);
    elevenLabsVoicesCache = [];
    return [];
  }
}

async function pickElevenLabsVoiceForProfile(profile, daySeed = 0) {
  if (ELEVENLABS_VOICE_OVERRIDE) {
    return { voiceId: ELEVENLABS_VOICE_OVERRIDE, voiceName: 'Custom Override' };
  }
  const voices = await fetchElevenLabsVoices();
  if (voices.length === 0) {
    return { voiceId: profile.preferredIds[0], voiceName: profile.id };
  }

  // 1) หากผู้ใช้มีเสียงที่โคลนเอง/สร้างเอง (cloned / generated) ให้เช็กคำค้นก่อน หรือถ้ามีเสียงไทยโดยเฉพาะ
  const customVoices = voices.filter((v) => v.category === 'cloned' || v.category === 'generated');
  if (customVoices.length > 0) {
    const taggedCustom = customVoices.find((v) => {
      const hay = `${v.name || ''} ${JSON.stringify(v.labels || {})}`.toLowerCase();
      return profile.matchKeywords.some((k) => hay.includes(k));
    });
    if (taggedCustom) return { voiceId: taggedCustom.voice_id, voiceName: `${taggedCustom.name} (Custom)` };
  }

  // 2) เลือกจาก Premade Voice IDs ที่คัดมาตรงคาแรกเตอร์ (สลับตามวันเล็กน้อยเพื่อความหลากหลาย)
  const availablePreferred = profile.preferredIds
    .map((id) => voices.find((v) => v.voice_id === id))
    .filter(Boolean);
  if (availablePreferred.length > 0) {
    const pick = availablePreferred[daySeed % availablePreferred.length];
    return { voiceId: pick.voice_id, voiceName: pick.name || pick.voice_id };
  }

  // 3) จับคู่จาก Labels/Description ของเสียงที่มีอยู่ในบัญชีผู้ใช้
  const scored = voices.map((v) => {
    const hay = `${v.name || ''} ${v.description || ''} ${JSON.stringify(v.labels || {})}`.toLowerCase();
    const score = profile.matchKeywords.reduce((acc, kw) => acc + (hay.includes(kw) ? 1 : 0), 0);
    return { v, score };
  }).sort((a, b) => b.score - a.score);

  const top = scored[0]?.v || voices[0];
  return { voiceId: top.voice_id, voiceName: top.name || top.voice_id };
}

async function synthesizeSceneWithElevenLabs(text, voiceId, profile, outMp3) {
  const modelsToTry = [...new Set([ELEVENLABS_MODEL, 'eleven_multilingual_v2', 'eleven_flash_v2_5'])];
  let lastErr = null;

  for (const modelId of modelsToTry) {
    try {
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': ELEVENLABS_API_KEY,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg'
          },
          body: JSON.stringify({
            text,
            model_id: modelId,
            voice_settings: {
              ...profile.elevenSettings,
              speed: profile.speed
            }
          }),
          signal: AbortSignal.timeout(25000)
        }
      );

      if (!res.ok) {
        const errTxt = (await res.text()).slice(0, 160);
        lastErr = new Error(`ElevenLabs (${modelId}) HTTP ${res.status}: ${errTxt}`);
        // 401/402 (คีย์ผิดหรือเครดิตหมด) ไม่ต้องลองรุ่นอื่น หยุดแล้วไป Fallback ทันที
        if (res.status === 401 || res.status === 402 || res.status === 429) throw Object.assign(lastErr, { stopAll: true });
        continue;
      }

      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 1000) {
        fs.writeFileSync(outMp3, buf);
        return { ok: true, modelId };
      }
    } catch (err) {
      if (err.stopAll) throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error('ElevenLabs synthesis failed');
}

async function synthesizeThaiVoiceoverScenes(scenes, tmpDir, themeId, daySeed = 0) {
  const profile = getVoiceProfileForTheme(themeId);
  const delaysMs = [450, 5350, 10300];
  const voTracks = [];

  // 1) ลองเอนจินอันดับ 1: ElevenLabs (10/10 Cinema Voice Casting)
  if (ELEVENLABS_API_KEY) {
    try {
      const { voiceId, voiceName } = await pickElevenLabsVoiceForProfile(profile, daySeed);
      let usedModel = ELEVENLABS_MODEL;
      for (let i = 0; i < Math.min(3, scenes.length); i++) {
        const cleanText = String(scenes[i]?.headline || '')
          .replace(/\n+/g, ' ')
          .replace(/["'“”‘’]/g, '')
          .trim();
        if (!cleanText) continue;

        const outMp3 = path.join(tmpDir, `vo_${i + 1}.mp3`);
        const res = await synthesizeSceneWithElevenLabs(cleanText, voiceId, profile, outMp3);
        usedModel = res.modelId;
        voTracks.push({ path: outMp3, delayMs: delaysMs[i] });
      }
      if (voTracks.length > 0) {
        return {
          voTracks,
          profile,
          engine: 'elevenlabs',
          voiceLabel: `ElevenLabs (${voiceName} • ${profile.label}) [${usedModel}]`
        };
      }
    } catch (err) {
      console.warn(`⚠️ ElevenLabs fallback triggered: ${err.message}`);
      voTracks.length = 0;
    }
  }

  // 2) ตัวสำรองอัตโนมัติ: Edge-TTS ปรับจูน 4 อารมณ์ + มิกซ์ห้องอัด
  for (let i = 0; i < Math.min(3, scenes.length); i++) {
    const cleanText = String(scenes[i]?.headline || '')
      .replace(/\n+/g, ' ')
      .replace(/["'“”‘’]/g, '')
      .trim();
    if (!cleanText) continue;

    const outMp3 = path.join(tmpDir, `vo_${i + 1}.mp3`);
    try {
      await execFileAsync('python3', [
        '-m', 'edge_tts',
        '--voice', profile.edgeVoice,
        `--rate=${profile.edgeRate}`,
        `--pitch=${profile.edgePitch}`,
        '--text', cleanText,
        '--write-media', outMp3
      ], { timeout: 30000 });

      if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 800) {
        voTracks.push({ path: outMp3, delayMs: delaysMs[i] });
      }
    } catch (err) {
      console.warn(`⚠️ Edge-TTS scene ${i + 1} skipped: ${err.message.split('\n')[0]}`);
    }
  }

  return {
    voTracks,
    profile,
    engine: 'edge-tts',
    voiceLabel: `Edge-TTS (${profile.edgeVoice.includes('Premwadee') ? 'หญิง' : 'ชาย'} • ${profile.label})`
  };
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

async function resolveSceneVideoSources(moodKey, tmpDir, customVideoLoops, usedBgKeys7d) {
  // ถ้าผู้ใช้อัปโหลดวิดีโอไว้ในคลัง (แท็บ คลังวิดีโอพื้นหลัง) จะหยิบมาใช้สลับซีน (สูงสุด 3 คลิป)
  const pickedVideos = [];
  if (customVideoLoops.length > 0) {
    const localUsed = new Set();
    for (let s = 0; s < 3; s++) {
      const fresh = customVideoLoops.filter((v) => !usedBgKeys7d.has(v.key) && !localUsed.has(v.key));
      const pool = fresh.length > 0 ? fresh : customVideoLoops.filter((v) => !localUsed.has(v.key));
      const pick = pool.length > 0
        ? pool[Math.floor(Math.random() * pool.length)]
        : customVideoLoops[s % customVideoLoops.length];

      try {
        const res = await fetch(pick.url, { signal: AbortSignal.timeout(25000) });
        if (res.ok) {
          const ext = path.extname(pick.name) || '.mp4';
          const localPath = path.join(tmpDir, `scene-vid-${s + 1}${ext}`);
          fs.writeFileSync(localPath, Buffer.from(await res.arrayBuffer()));
          localUsed.add(pick.key);
          usedBgKeys7d.add(pick.key);
          pickedVideos.push({ videoPath: localPath, key: pick.key, name: pick.name, startOffset: s * 3 });
        }
      } catch (err) {
        console.warn(`⚠️ Custom video download failed (${pick.name}): ${err.message}`);
      }
    }
  }
  return pickedVideos;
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

// =========================================================
// สร้างบทคลิป 3 ซีนสำหรับ Pro Motion Cinema Reels (ซีนละ ~5 วินาที)
// =========================================================
async function generateProCinemaReelWithGemini(reelStyle, theme, audioMode, ambience, reelIndex, recentSamples, defaultCredit) {
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const captionStyles = [
    '【แคปชันคำสอนสั้น-กลาง 5-8 บรรทัด / 2 ย่อหน้า】ขยายความหมายของบทในคลิป Reels ให้ตรงใจคนวัยทำงานหรือคนที่กำลังท้อ ปิดท้ายชวนพิมพ์อีโมจิหรือคอมเมนต์สั้น ๆ',
    '【แคปชันเรื่องเล่าสั้น 8-11 บรรทัด / 2-3 ย่อหน้า】เล่าฉากความรู้สึกในชีวิตประจำวันที่เชื่อมโยงตรงกับทั้ง 3 ซีนในคลิป โทนละมุนเหมือนบันทึกไดอารี่',
    '【แคปชันบทความฮีลใจยาว 11-15 บรรทัด / 3 ย่อหน้า】เปิดประโยคแรกชวนกดดูเพิ่มเติม เล่าเหตุการณ์จริงที่เชื่อมโยงตรงกับคลิป Reels แล้วขมวดจบเป็นคำปลอบใจที่อบอุ่น'
  ];
  const captionStyle = captionStyles[reelIndex % captionStyles.length];
  const voiceHint = audioMode === 'voiceover'
    ? 'คลิปนี้จะมีเสียงพากย์ภาษาไทยอ่านตามแต่ละซีน ดังนั้นข้อความในแต่ละซีนต้องเป็นภาษาไทยล้วน สั้นกระชับ จังหวะพูดลื่นหู อ่านจบภายใน 3.5-4 วินาที (ซีนละ 8-15 คำ)'
    : `คลิปนี้เน้นดนตรีและเสียงบรรยากาศ "${ambience.label}" แบบไม่มีคนพูด ข้อความแต่ละซีนต้องสั้น คม กินใจเหมือนซับไตเติลหนังสั้นอินดี้ (ซีนละ 8-16 คำ)`;

  const prompt = `คุณคือผู้กำกับหนังสั้นและนักเขียนบท Reels สายฮีลใจ/ข้อคิดระดับมืออาชีพ ชื่อเพจ "เขียนถึงชีวิต — DEAR LIFE."
สร้างบทคลิป **Pro Motion Cinema 3 ซีนต่อเนื่อง (ความยาวรวม 15 วินาที ซีนละ 5 วินาที)**

หมวดหมู่ของคลิปนี้: ${theme.label} (${theme.fbPrompt})
สไตล์ภาพ: ${reelStyle.label} | บรรยากาศเสียง: ${ambience.label}
แนวทางจังหวะข้อความ: ${voiceHint}

โครงสร้าง 3 ซีนต่อเนื่อง (ต้องร้อยเรียงเป็นเรื่องเดียวกัน):
- ซีน 1 (วินาที 0-5 — Hook หยุดนิ้ว): ประโยคเปิดที่แทงใจหรือชวนหยุดดูทันที (1-2 บรรทัด ใช้ \\n)
- ซีน 2 (วินาที 5-10 — ขยายความ/จุดเปลี่ยน): ประโยคกลางที่คลี่คลายอารมณ์หรือสะท้อนความจริงในใจ (1-2 บรรทัด ใช้ \\n)
- ซีน 3 (วินาที 10-15 — บทสรุปตราตรึง): ประโยคจบที่อบอุ่น คมคาย ทำให้คนอยากกดเซฟหรือดูวนซ้ำ (1-2 บรรทัด ใช้ \\n)

กฎสำคัญ:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ห้ามใส่เครดิตหรืออีโมจิใน headline ของทั้ง 3 ซีน
3. แต่ละซีนสามารถมี subline สั้น ๆ ภาษาอังกฤษ 3-6 คำ (เฉพาะซีน 1 หรือ 3 เพื่อความเท่แบบซับหนัง หรือเว้นว่างได้)
4. โจทย์แคปชันใต้คลิป (caption): ${captionStyle} (ใช้ \\n\\n คั่นย่อหน้า)
5. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "ชื่อคลิปสั้น ๆ 2-5 คำ",
  "scenes": [
    { "headline": "ข้อความซีนที่ 1 (1-2 บรรทัด)", "subline": "Short English mood phrase (หรือเว้นว่าง)" },
    { "headline": "ข้อความซีนที่ 2 (1-2 บรรทัด)", "subline": "" },
    { "headline": "ข้อความซีนที่ 3 (1-2 บรรทัด)", "subline": "Short closing phrase (หรือเว้นว่าง)" }
  ],
  "caption": "แคปชันใต้คลิป Reels ตามโจทย์ด้านบน",
  "hashtags": "#เขียนถึงชีวิต #DearLife #Reelsไทย #คำคมชีวิต #ฮีลใจ #ความรู้สึก"
}`;

  const parsed = await callGeminiRaw(prompt);
  const rawScenes = Array.isArray(parsed?.scenes) ? parsed.scenes.slice(0, 3) : [];
  if (rawScenes.length < 3) throw new Error('Invalid Pro Cinema Reel JSON payload');

  const scenes = rawScenes.map((s, idx) => ({
    headline: String(s?.headline || '').trim() || `ข้อความซีนที่ ${idx + 1}`,
    subline: String(s?.subline || '').trim()
  }));

  return {
    title: String(parsed.title || theme.label).trim(),
    scenes,
    body: scenes.map((s) => s.headline).join('\n'),
    caption: String(parsed.caption || scenes.map((s) => s.headline).join('\n\n')).trim(),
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
    slides: [
      { headline: pick.title || 'ข้อความถึงหัวใจวันนี้', subtext: 'ค่อย ๆ อ่านทีละหน้า' },
      { headline: pick.body, subtext: '' },
      { headline: 'ขอให้วันนี้ใจดีกับคุณมากกว่าเมื่อวาน', subtext: 'เซฟเก็บไว้อ่านในวันที่เหนื่อย' }
    ],
    scenes: [
      { headline: pick.title || 'บางวันไม่ต้องเก่งกว่าใคร', subline: 'Take a deep breath' },
      { headline: pick.body.slice(0, 75), subline: '' },
      { headline: 'ขอให้วันนี้ใจดีกับหัวใจของคุณนะ', subline: 'Dear Life.' }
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

// =========================================================
// HTML Builders: Facebook + IG Carousel + Pro Cinema VFX/Typography
// =========================================================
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

function buildReelSceneBgHtml({ photoDataUri, grade }) {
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

// เลเยอร์ละอองโบเก้สีทอง / ฝุ่นแสงฟุ้ง (1600x2600 เพื่อเลื่อนลอยได้ตลอด 15 วิ)
function buildBokehLayerHtml({ bokehColor, density = 28, soft = true }) {
  const orbs = [];
  for (let i = 0; i < density; i++) {
    const size = soft ? Math.round(28 + Math.random() * 110) : Math.round(6 + Math.random() * 18);
    const x = Math.round(Math.random() * 1500);
    const y = Math.round(Math.random() * 2480);
    const alpha = soft ? (0.08 + Math.random() * 0.16).toFixed(2) : (0.18 + Math.random() * 0.34).toFixed(2);
    const blur = soft ? Math.round(6 + Math.random() * 18) : Math.round(1 + Math.random() * 4);
    orbs.push(`<div style="position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size}px;border-radius:50%;background:radial-gradient(circle, rgba(${bokehColor},${alpha}) 0%, rgba(${bokehColor},0) 72%);filter:blur(${blur}px);"></div>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>*{margin:0;padding:0}html,body{width:1600px;height:2600px;background:transparent!important;overflow:hidden;position:relative;}</style></head><body>${orbs.join('')}</body></html>`;
}

// เลเยอร์สายฝนเฉียงบาง ๆ (1080x3840 ไร้รอยต่อ 2 รอบสำหรับเลื่อนตกต่อเนื่อง)
function buildRainStreaksLayerHtml() {
  const drops = [];
  for (let i = 0; i < 110; i++) {
    const x = Math.round(Math.random() * 1060);
    const y = Math.round(Math.random() * 1860);
    const h = Math.round(45 + Math.random() * 90);
    const a = (0.09 + Math.random() * 0.16).toFixed(2);
    const el = (yPos) => `<div style="position:absolute;left:${x}px;top:${yPos}px;width:2px;height:${h}px;background:linear-gradient(180deg, rgba(220,236,255,0) 0%, rgba(220,236,255,${a}) 100%);transform:rotate(8deg);"></div>`;
    drops.push(el(y), el(y + 1920));
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>*{margin:0;padding:0}html,body{width:1080px;height:3840px;background:transparent!important;overflow:hidden;position:relative;}</style></head><body>${drops.join('')}</body></html>`;
}

// เลเยอร์แสงฟิล์ม Film Burn / Light Leak (1080x1920 สำหรับสว่างวาบตอนตัดเปลี่ยนซีน)
function buildLightLeakLayerHtml({ leakColor }) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    *{margin:0;padding:0}
    html,body{width:1080px;height:1920px;background:transparent!important;overflow:hidden;position:relative;}
    .leak-a{position:absolute;inset:-120px;background:radial-gradient(ellipse 68% 58% at 82% 28%, rgba(${leakColor},0.72) 0%, rgba(255,112,48,0.36) 42%, rgba(255,112,48,0) 76%);filter:blur(28px);}
    .leak-b{position:absolute;inset:-120px;background:radial-gradient(ellipse 62% 50% at 18% 72%, rgba(255,214,132,0.52) 0%, rgba(${leakColor},0.22) 45%, rgba(255,180,90,0) 78%);filter:blur(34px);}
  </style></head><body><div class="leak-a"></div><div class="leak-b"></div></body></html>`;
}

// เลเยอร์โลโก้ + ชื่อเพจ + มาร์กฟิล์มบาง ๆ (ไม่เบลอ)
function buildReelChromeHtml({ reelStyle, brandName, logoDataUri }) {
  const safeBrandFooter = escapeHtml(`${brandName}  •  DEAR LIFE.`);
  const isLetterbox = reelStyle.mode === 'letterbox';
  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8" />
  <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:1080px;height:1920px;background:transparent!important;overflow:hidden;position:relative;font-family:'Prompt',sans-serif;}
    .ig-top-logo{position:absolute;top:${isLetterbox ? '255px' : '205px'};left:50%;transform:translateX(-50%);width:68px;height:68px;border-radius:18px;overflow:hidden;background:#f5f0e6;border:1.5px solid rgba(255,255,255,0.45);box-shadow:0 10px 26px rgba(0,0,0,0.45);opacity:0.92;}
    .ig-top-logo img{width:100%;height:100%;object-fit:cover;display:block;}
    .ig-bottom-brand{position:absolute;left:0;right:0;bottom:${isLetterbox ? '275px' : '235px'};text-align:center;font-size:22px;font-weight:400;letter-spacing:0.16em;color:rgba(255,255,255,0.48);text-shadow:0 2px 10px rgba(0,0,0,0.78);}
  </style></head><body>
    <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
    <div class="ig-bottom-brand">${safeBrandFooter}</div>
  </body></html>`;
}

// เลเยอร์ข้อความแต่ละซีน (สร้างทั้งแบบ Blur 16px และ Sharp เพื่อทำ Focus Pull Blur-to-Sharp)
function buildReelSceneTextHtml({ reelStyle, scene, grade, fontFamily, blurred = false, withCoverBg = null, brandName = '', logoDataUri = '', badgeText = '' }) {
  const fmtHead = escapeHtml(scene.headline || '').replace(/\n/g, '<br>');
  const fmtSub = escapeHtml(scene.subline || '').replace(/\n/g, '<br>');
  const safeBrandFooter = escapeHtml(`${brandName}  •  DEAR LIFE.`);
  const fontStack = `'${fontFamily}', 'Prompt', 'Plus Jakarta Sans', sans-serif`;
  const isLetterbox = reelStyle.mode === 'letterbox';
  const isBottom = reelStyle.mode === 'bottom';

  const zoneCss = isLetterbox
    ? 'top: 390px; height: 1140px; justify-content: flex-end; padding-bottom: 92px;'
    : isBottom
      ? 'top: 340px; bottom: 320px; justify-content: flex-end; padding-bottom: 64px;'
      : 'top: 360px; bottom: 380px; justify-content: center;';

  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8" />
  <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{
      width:1080px;height:1920px;
      background:${withCoverBg ? (isLetterbox ? '#070709' : grade.fallbackBg) : 'transparent'}!important;
      color:#ffffff;font-family:${fontStack};overflow:hidden;position:relative;
    }
    .cover-bg{position:absolute;left:0;right:0;top:${isLetterbox ? '390px' : '0px'};height:${isLetterbox ? '1140px' : '1920px'};overflow:hidden;}
    .cover-bg img{width:100%;height:100%;object-fit:cover;filter:${grade.filter};transform:scale(1.03);}
    .cover-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.28) 0%,rgba(0,0,0,0.36) 50%,rgba(0,0,0,0.72) 100%);}
    .text-zone{
      position:absolute;left:92px;right:92px;${zoneCss}
      display:flex;flex-direction:column;align-items:center;text-align:center;gap:22px;
      ${blurred ? 'filter:blur(16px);opacity:0.92;transform:scale(1.04);' : ''}
    }
    .headline{
      font-size:${isLetterbox ? '44px' : isBottom ? '42px' : '48px'};font-weight:500;line-height:1.66;
      color:${isLetterbox ? '#ffe885' : grade.subtitleColor};
      text-shadow:0 4px 18px rgba(0,0,0,0.96), 0 0 30px rgba(0,0,0,0.72);
    }
    .subline{
      font-family:'Prompt','Plus Jakarta Sans',sans-serif;font-size:25px;font-weight:400;
      letter-spacing:0.05em;color:rgba(255,255,255,0.84);
      text-shadow:0 2px 12px rgba(0,0,0,0.92);
    }
    .ig-top-logo{position:absolute;top:${isLetterbox ? '255px' : '205px'};left:50%;transform:translateX(-50%);width:68px;height:68px;border-radius:18px;overflow:hidden;background:#f5f0e6;border:1.5px solid rgba(255,255,255,0.45);box-shadow:0 10px 26px rgba(0,0,0,0.45);opacity:0.92;}
    .ig-top-logo img{width:100%;height:100%;object-fit:cover;display:block;}
    .ig-bottom-brand{position:absolute;left:0;right:0;bottom:${isLetterbox ? '275px' : '235px'};text-align:center;font-family:'Prompt',sans-serif;font-size:22px;font-weight:400;letter-spacing:0.16em;color:rgba(255,255,255,0.48);text-shadow:0 2px 10px rgba(0,0,0,0.78);}
    .reel-badge{position:absolute;top:44px;right:44px;font-family:'Prompt',sans-serif;font-size:21px;font-weight:600;color:#fff;background:rgba(200,90,50,0.92);padding:8px 18px;border-radius:999px;letter-spacing:0.05em;}
  </style></head><body>
    ${withCoverBg ? `<div class="cover-bg"><img src="${withCoverBg}" alt="" /><div class="cover-shade"></div></div>` : ''}
    ${withCoverBg ? `<div class="reel-badge">${escapeHtml(badgeText)}</div><div class="ig-top-logo"><img src="${logoDataUri}" alt="" /></div><div class="ig-bottom-brand">${safeBrandFooter}</div>` : ''}
    <div class="text-zone">
      <div class="headline">${fmtHead}</div>
      ${fmtSub ? `<div class="subline">${fmtSub}</div>` : ''}
    </div>
  </body></html>`;
}

function buildSceneCameraMotionFilter(motionType, durationSec, fps) {
  const N = Math.round(durationSec * fps);
  if (motionType === 'zoom-out-pan-left') {
    return `scale=1920:3414,zoompan=z='1.20-0.14*on/${N}':x='(iw-iw/zoom)*(0.82-0.64*on/${N})':y='(ih-ih/zoom)*(0.45+0.10*on/${N})':d=${N}:s=1080x1920:fps=${fps}`;
  }
  if (motionType === 'handheld-drift') {
    return `scale=1920:3414,zoompan=z='1.06+0.12*on/${N}':x='(iw-iw/zoom)*(0.50+0.26*sin(2*PI*on/${N}))':y='(ih-ih/zoom)*(0.50+0.20*cos(2*PI*on/${N}))':d=${N}:s=1080x1920:fps=${fps}`;
  }
  return `scale=1920:3414,zoompan=z='1.05+0.14*on/${N}':x='(iw-iw/zoom)*(0.18+0.64*on/${N})':y='(ih-ih/zoom)*(0.54-0.08*on/${N})':d=${N}:s=1080x1920:fps=${fps}`;
}

// =========================================================
// PRO MOTION CINEMA RENDERER (2-Stage FFmpeg Pipeline)
// Stage 1: 3 ซีน + กล้องเคลื่อนไหว + ละลายเปลี่ยนซีน + โบเก้/ฝน + แสงฟิล์ม Film Burn
// Stage 2: ตัวอักษร Blur-to-Sharp 3 ซีน + โลโก้ + เสียงพากย์ไทย + ดนตรี/บรรยากาศ
// =========================================================
async function renderProCinemaReelMp4({
  page, reelStyle, themeId, moodKey, scenePhotos, grade, scenes, fontFamily, brandName, logoDataUri,
  audioMode, ambience, customMusicTracks, customVideoLoops, usedBgKeys7d, reelIndex, daySeed
}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dearlife-pro-reel-'));
  const baseMp4 = path.join(tmpDir, 'base.mp4');
  const outMp4 = path.join(tmpDir, 'reel.mp4');

  const fps = REEL_FPS;
  const durStr = String(REEL_DURATION_SEC);

  try {
    // 1) เตรียมฟุตเทจพื้นหลัง 3 ซีน (วิดีโอจริงจากคลังผู้ใช้งาน หรือภาพวิว 3 ใบ + 3 มุมกล้อง)
    const customVids = await resolveSceneVideoSources(moodKey, tmpDir, customVideoLoops, usedBgKeys7d);
    const useRealVideos = customVids.length > 0;
    const bgPaths = [];

    if (!useRealVideos) {
      await page.setViewportSize({ width: 1080, height: 1920 });
      for (let i = 0; i < 3; i++) {
        const bgFile = path.join(tmpDir, `bg_${i + 1}.jpg`);
        await page.setContent(buildReelSceneBgHtml({ photoDataUri: scenePhotos[i]?.dataUri, grade }), { waitUntil: 'networkidle' });
        await waitForPageAssets(page, []);
        await page.screenshot({ path: bgFile, type: 'jpeg', quality: 92 });
        bgPaths.push(bgFile);
      }
    }

    // 2) เรนเดอร์เลเยอร์ VFX (โบเก้สีทอง + สายฝน/ฝุ่นประกาย + แสงฟิล์ม Film Burn)
    const bokehPath = path.join(tmpDir, 'bokeh.png');
    await page.setViewportSize({ width: 1600, height: 2600 });
    await page.setContent(buildBokehLayerHtml({ bokehColor: grade.bokehColor, density: 26, soft: true }));
    await page.screenshot({ path: bokehPath, type: 'png', omitBackground: true });

    const weatherPath = path.join(tmpDir, 'weather.png');
    if (ambience.visualFx === 'rain') {
      await page.setViewportSize({ width: 1080, height: 3840 });
      await page.setContent(buildRainStreaksLayerHtml());
      await page.screenshot({ path: weatherPath, type: 'png', omitBackground: true });
    } else {
      await page.setViewportSize({ width: 1600, height: 2600 });
      await page.setContent(buildBokehLayerHtml({ bokehColor: grade.bokehColor, density: 34, soft: false }));
      await page.screenshot({ path: weatherPath, type: 'png', omitBackground: true });
    }

    const leakPath = path.join(tmpDir, 'lightleak.png');
    await page.setViewportSize({ width: 1080, height: 1920 });
    await page.setContent(buildLightLeakLayerHtml({ leakColor: grade.leakColor }));
    await page.screenshot({ path: leakPath, type: 'png', omitBackground: true });

    // 3) เรนเดอร์เลเยอร์โลโก้ + ข้อความ 3 ซีน (ทั้งแบบ Blur 16px และ Sharp สำหรับ Focus Pull)
    const chromePath = path.join(tmpDir, 'chrome.png');
    await page.setContent(buildReelChromeHtml({ reelStyle, brandName, logoDataUri }), { waitUntil: 'networkidle' });
    await waitForPageAssets(page, ['Prompt']);
    await page.screenshot({ path: chromePath, type: 'png', omitBackground: true });

    const textPairs = [];
    for (let i = 0; i < 3; i++) {
      const blurP = path.join(tmpDir, `s${i + 1}_blur.png`);
      const sharpP = path.join(tmpDir, `s${i + 1}_sharp.png`);

      await page.setContent(buildReelSceneTextHtml({ reelStyle, scene: scenes[i], grade, fontFamily, blurred: true }), { waitUntil: 'networkidle' });
      await waitForPageAssets(page, [fontFamily, 'Prompt']);
      await page.screenshot({ path: blurP, type: 'png', omitBackground: true });

      await page.setContent(buildReelSceneTextHtml({ reelStyle, scene: scenes[i], grade, fontFamily, blurred: false }), { waitUntil: 'networkidle' });
      await waitForPageAssets(page, [fontFamily, 'Prompt']);
      await page.screenshot({ path: sharpP, type: 'png', omitBackground: true });

      textPairs.push({ blurP, sharpP });
    }

    // 4) ภาพหน้าปกสำหรับแสดงบนเว็บ Netlify
    let coverBgUri = scenePhotos[0]?.dataUri || null;
    if (useRealVideos) {
      const thumbPath = path.join(tmpDir, 'vid_cover.jpg');
      try {
        await execFileAsync('ffmpeg', [
          '-y', '-ss', '1', '-i', customVids[0].videoPath, '-vframes', '1',
          '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', thumbPath
        ], { timeout: 30000 });
        if (fs.existsSync(thumbPath)) {
          coverBgUri = `data:image/jpeg;base64,${fs.readFileSync(thumbPath).toString('base64')}`;
        }
      } catch {}
    }

    const badgeText = audioMode === 'voiceover'
      ? `▶ PRO CINEMA ${REEL_DURATION_SEC}s • 🎙️ พากย์ไทย`
      : `▶ PRO CINEMA ${REEL_DURATION_SEC}s • ♫ ${ambience.id.toUpperCase()}`;

    await page.setContent(buildReelSceneTextHtml({
      reelStyle, scene: scenes[0], grade, fontFamily, blurred: false,
      withCoverBg: coverBgUri, brandName, logoDataUri, badgeText
    }), { waitUntil: 'networkidle' });
    await waitForPageAssets(page, [fontFamily, 'Prompt']);
    const coverBuffer = await page.screenshot({ type: 'jpeg', quality: 90 });

    // 5) STAGE 1 FFmpeg: รวม 3 ซีน + xfade + โบเก้ + ฝน/ฝุ่น + แสงฟิล์ม Film Burn
    const stage1Inputs = [];
    const sceneFilterLines = [];

    for (let i = 0; i < 3; i++) {
      const sDur = SCENE_DURATIONS[i];
      if (useRealVideos) {
        const cv = customVids[i % customVids.length];
        stage1Inputs.push('-stream_loop', '-1', '-ss', String(cv.startOffset), '-t', String(sDur), '-i', cv.videoPath);
        sceneFilterLines.push(
          `[${i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,${grade.ffmpegEq},fps=${fps},format=yuv420p,settb=1/${fps},setpts=PTS-STARTPTS[s${i}]`
        );
      } else {
        stage1Inputs.push('-i', bgPaths[i]);
        const camFilter = buildSceneCameraMotionFilter(reelStyle.motions[i], sDur, fps);
        sceneFilterLines.push(
          `[${i}:v]${camFilter},fps=${fps},format=yuv420p,settb=1/${fps},setpts=PTS-STARTPTS[s${i}]`
        );
      }
    }

    stage1Inputs.push(
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', bokehPath,   // input 3
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', leakPath,    // input 4
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', weatherPath  // input 5
    );

    const weatherOverlayExpr = ambience.visualFx === 'rain'
      ? `overlay=x=0:y='-1920+mod(t*960,1920)':shortest=1`
      : `overlay=x='-420+24*t':y='-80-30*t':shortest=1`;

    const letterboxAfter = reelStyle.mode === 'letterbox'
      ? ',drawbox=x=0:y=0:w=iw:h=390:color=black:t=fill,drawbox=x=0:y=1530:w=iw:h=390:color=black:t=fill'
      : '';

    const stage1Filter = [
      ...sceneFilterLines,
      `[s0][s1]xfade=transition=dissolve:duration=${XFADE_DURATION}:offset=${XFADE_OFFSET_1}[s01]`,
      `[s01][s2]xfade=transition=dissolve:duration=${XFADE_DURATION}:offset=${XFADE_OFFSET_2},noise=alls=4:allf=t,format=rgba[base]`,
      '[3:v]format=rgba[bk]',
      `[base][bk]overlay=x='-100-22*t':y='-450+26*t':shortest=1[v_bk]`,
      '[5:v]format=rgba[wx]',
      `[v_bk][wx]${weatherOverlayExpr}[v_wx]`,
      '[4:v]format=rgba,split=2[ll1a][ll2a]',
      '[ll1a]fade=t=in:st=4.60:d=0.38:alpha=1,fade=t=out:st=5.05:d=0.48:alpha=1[ll1]',
      '[ll2a]fade=t=in:st=9.60:d=0.38:alpha=1,fade=t=out:st=10.05:d=0.48:alpha=1[ll2]',
      `[v_wx][ll1]overlay=x='(t-5.0)*140':y=0:shortest=1[v_l1]`,
      `[v_l1][ll2]overlay=x='-(t-10.0)*140':y=0:shortest=1${letterboxAfter},format=yuv420p[vbase]`
    ].join(';');

    await execFileAsync('ffmpeg', [
      '-y',
      ...stage1Inputs,
      '-filter_complex', stage1Filter,
      '-map', '[vbase]',
      '-an',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-t', durStr,
      baseMp4
    ], { timeout: 240000 });

    // 6) เตรียมเสียง: ดนตรี + บรรยากาศ (ฝน/ทะเล/ไวนิล/ป่า/กองไฟ) + เสียงพากย์ไทย (เฉพาะคลิปโหมด voiceover)
    const soundtrackPath = path.join(tmpDir, 'soundtrack.wav');
    let customMusicPath = null;
    let musicLabel = '';

    if (customMusicTracks.length > 0) {
      const pick = customMusicTracks[Math.floor(Math.random() * customMusicTracks.length)];
      try {
        const res = await fetch(pick.url, { signal: AbortSignal.timeout(15000) });
        if (res.ok) {
          customMusicPath = path.join(tmpDir, `custom_bgm${path.extname(pick.name) || '.mp3'}`);
          fs.writeFileSync(customMusicPath, Buffer.from(await res.arrayBuffer()));
          musicLabel = pick.name;
        }
      } catch {}
    }

    if (customMusicPath) {
      // สร้างเฉพาะเสียงบรรยากาศ (ฝน/ทะเล/ไวนิล) แล้วนำไปมิกซ์คู่กับเพลง MP3 ของผู้ใช้
      generateCinemaSoundtrackWav(soundtrackPath, REEL_DURATION_SEC, ambience.id, reelIndex, false);
    } else {
      musicLabel = generateCinemaSoundtrackWav(soundtrackPath, REEL_DURATION_SEC, ambience.id, reelIndex, true);
    }

    let voTracks = [];
    let voProfile = getVoiceProfileForTheme(themeId);
    let voiceLabel = 'ไม่มีเสียงคนพูด (Music + Ambience)';
    let voiceEngine = 'none';
    if (audioMode === 'voiceover') {
      const voRes = await synthesizeThaiVoiceoverScenes(scenes, tmpDir, themeId, daySeed + reelIndex);
      voTracks = voRes.voTracks;
      voProfile = voRes.profile || voProfile;
      if (voTracks.length > 0) {
        voiceLabel = voRes.voiceLabel;
        voiceEngine = voRes.engine;
      } else {
        console.warn('⚠️ Voiceover unavailable this run, falling back gracefully to Music + Ambience.');
      }
    }

    console.log(`🎵 Pro Cinema Audio -> ${voiceLabel} | Music=${musicLabel} | Ambience=${ambience.label}`);

    // 7) STAGE 2 FFmpeg: วางตัวอักษร Blur-to-Sharp Focus Pull ทั้ง 3 ซีน + โลโก้ + มิกซ์เสียงทั้งหมด
    const stage2Inputs = [
      '-i', baseMp4,                                                              // 0
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', chromePath,    // 1
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', textPairs[0].blurP,  // 2
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', textPairs[0].sharpP, // 3
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', textPairs[1].blurP,  // 4
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', textPairs[1].sharpP, // 5
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', textPairs[2].blurP,  // 6
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', textPairs[2].sharpP, // 7
      '-i', soundtrackPath                                                        // 8
    ];

    let nextInputIdx = 9;
    let customMusicIdx = null;
    if (customMusicPath) {
      stage2Inputs.push('-stream_loop', '-1', '-t', durStr, '-i', customMusicPath);
      customMusicIdx = nextInputIdx++;
    }

    const voInputIndices = [];
    for (const vo of voTracks) {
      stage2Inputs.push('-i', vo.path);
      voInputIndices.push({ idx: nextInputIdx++, delayMs: vo.delayMs });
    }

    const videoGraph = [
      '[0:v]format=rgba[b0]',
      '[1:v]format=rgba,fade=t=in:st=0.25:d=0.6:alpha=1[ch]',
      '[b0][ch]overlay=0:0:shortest=1[v0]',

      // ซีน 1 Blur-to-Sharp (0.40s -> 4.75s)
      '[2:v]format=rgba,fade=t=in:st=0.40:d=0.45:alpha=1,fade=t=out:st=0.85:d=0.55:alpha=1[s1b]',
      '[3:v]format=rgba,fade=t=in:st=0.65:d=0.65:alpha=1,fade=t=out:st=4.30:d=0.48:alpha=1[s1s]',
      `[v0][s1b]overlay=x=0:y='26*(1-min(max(t-0.40,0)/0.95,1))':shortest=1[v1a]`,
      `[v1a][s1s]overlay=x=0:y='26*(1-min(max(t-0.40,0)/0.95,1))':shortest=1[v1]`,

      // ซีน 2 Blur-to-Sharp (5.25s -> 9.75s)
      '[4:v]format=rgba,fade=t=in:st=5.25:d=0.45:alpha=1,fade=t=out:st=5.70:d=0.55:alpha=1[s2b]',
      '[5:v]format=rgba,fade=t=in:st=5.50:d=0.65:alpha=1,fade=t=out:st=9.30:d=0.48:alpha=1[s2s]',
      `[v1][s2b]overlay=x=0:y='26*(1-min(max(t-5.25,0)/0.95,1))':shortest=1[v2a]`,
      `[v2a][s2s]overlay=x=0:y='26*(1-min(max(t-5.25,0)/0.95,1))':shortest=1[v2]`,

      // ซีน 3 Blur-to-Sharp (10.25s -> 14.65s)
      '[6:v]format=rgba,fade=t=in:st=10.25:d=0.45:alpha=1,fade=t=out:st=10.70:d=0.55:alpha=1[s3b]',
      '[7:v]format=rgba,fade=t=in:st=10.50:d=0.65:alpha=1,fade=t=out:st=14.15:d=0.55:alpha=1[s3s]',
      `[v2][s3b]overlay=x=0:y='26*(1-min(max(t-10.25,0)/0.95,1))':shortest=1[v3a]`,
      `[v3a][s3s]overlay=x=0:y='26*(1-min(max(t-10.25,0)/0.95,1))':shortest=1,fade=t=in:st=0:d=0.45,fade=t=out:st=14.20:d=0.80,format=yuv420p[vout]`
    ];

    // =========================================================
    // STUDIO CINEMA AUDIO MASTERING (EQ + Compression + Room Space + Auto Sidechain Ducking)
    // =========================================================
    const audioGraph = [];
    const hasVo = voInputIndices.length > 0;

    // 1) สร้างบัสดนตรี + บรรยากาศความยาวเป๊ะ 15 วินาที ([bgm_full])
    if (customMusicIdx !== null) {
      audioGraph.push(
        `[8:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,volume=0.45[ambbed]`,
        `[${customMusicIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.2,afade=t=out:st=13.0:d=2.0,volume=0.72[musbed]`,
        `[ambbed][musbed]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[bgm_full]`
      );
    } else {
      audioGraph.push(
        `[8:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,lowpass=f=3800,volume=${hasVo ? 0.82 : 0.96}[bgm_full]`
      );
    }

    if (!hasVo) {
      // โหมดดนตรี + เสียงบรรยากาศล้วน (ไม่มีคนพูด): มาสเตอร์ให้เสียงอิ่มกว้าง
      audioGraph.push(`[bgm_full]alimiter=limit=0.93[aout]`);
    } else {
      // 2) รวมเสียงพากย์ทั้ง 3 ซีนเป็นบัสเดียวความยาวเป๊ะ 15 วินาที + แต่งเสียงระดับห้องอัด
      const voBusLabels = [];
      for (let k = 0; k < voInputIndices.length; k++) {
        const { idx, delayMs } = voInputIndices[k];
        audioGraph.push(
          `[${idx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:4.45,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.05,afade=t=out:st=4.15:d=0.30,adelay=${delayMs}|${delayMs},apad=whole_dur=${durStr},atrim=0:${durStr},asetpts=PTS-STARTPTS[vo${k}]`
        );
        voBusLabels.push(`[vo${k}]`);
      }

      const voMixStep = voBusLabels.length === 1
        ? `${voBusLabels[0]}anull[vo_raw]`
        : `${voBusLabels.join('')}amix=inputs=${voBusLabels.length}:duration=first:dropout_transition=0:normalize=0[vo_raw]`;

      audioGraph.push(
        voMixStep,
        // Cinema Voice EQ (ตามอารมณ์ของหมวด) + Studio Compressor + ห้องสะท้อนบาง 7%
        `[vo_raw]${voProfile.eqChain},acompressor=threshold=-18dB:ratio=3:attack=8:release=120:makeup=3,aecho=0.88:0.9:26:0.07,volume=1.28,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[vo_out][vo_sc]`,
        // Auto Sidechain Ducking: ดนตรีหลบลงอัตโนมัติตอนพูด และค่อย ๆ ดังโอบขึ้นตอนเว้นวรรค
        `[bgm_full][vo_sc]sidechaincompress=threshold=0.025:ratio=6:attack=25:release=420:makeup=1[bgm_ducked]`,
        // รวมเสียงมาสเตอร์สุดท้ายพร้อม Limiter ป้องกันเสียงแตก
        `[bgm_ducked][vo_out]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.93[aout]`
      );
    }

    const stage2Filter = [...videoGraph, ...audioGraph].join(';');

    await execFileAsync('ffmpeg', [
      '-y',
      ...stage2Inputs,
      '-filter_complex', stage2Filter,
      '-map', '[vout]',
      '-map', '[aout]',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      '-t', durStr,
      outMp4
    ], { timeout: 240000 });

    const videoBuffer = fs.readFileSync(outMp4);
    return {
      videoBuffer,
      coverBuffer,
      trackLabel: `${musicLabel} + ${ambience.label}`,
      voiceLabel,
      hasVo: voInputIndices.length > 0,
      voiceEngine,
      voiceMoodLabel: voProfile.label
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
  const daySeed = getDayOfYear();

  const { data: settings } = await supabase.from('app_settings').select('*').eq('id', 1).maybeSingle();
  const maxSlot = FORCE_QUOTA
    ? Math.min(Math.max(FORCE_QUOTA, 1), 9)
    : DEFAULT_TOTAL_SLOTS;

  const brandName = settings?.brand_name || 'เขียนถึงชีวิต';
  const defaultCredit = settings?.default_credit || 'Cr.Songsak';
  const langMixRaw = settings?.lang_mix || process.env.LANG_MIX || 'th:60,en:20,mix:20';
  const langWeights = parseLangWeights(langMixRaw);
  const logoDataUri = getBrandLogoDataUri();

  console.log(`🚀 Dear Life Studio V6 CINEMA VOICE PRO (ElevenLabs + Sidechain Ducking) (FB 3 + IG 3 + Pro Reels 3x15s) | Date=${today} | Model=${GEMINI_MODEL} | MaxSlot=${maxSlot} | ForceRegen=${FORCE_REGENERATE}`);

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
  const usedAmbienceToday = new Set();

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
    // 3) PRO MOTION CINEMA REELS: สล็อต 7-9 (3 คลิป 15 วิ 3 ซีน + แสงฟิล์ม + โบเก้/ฝน + Blur-to-Sharp)
    // =========================================================
    for (let rIdx = 0; rIdx < IG_REEL_SLOTS.length; rIdx++) {
      const slot = IG_REEL_SLOTS[rIdx];
      if (slot > maxSlot) break;
      if (doneSlots.has(slot)) {
        console.log(`⏭️ Pro Reel Slot ${slot} already exists for ${today}, skipping.`);
        continue;
      }

      const reelStyle = PRO_CINEMA_STYLES[rIdx % PRO_CINEMA_STYLES.length];
      const audioMode = REEL_AUDIO_PLAN[rIdx % REEL_AUDIO_PLAN.length];
      const ambience = pickUnused(AMBIENCE_PRESETS, usedAmbienceToday, (a) => a.id);
      usedAmbienceToday.add(ambience.id);

      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
      const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
      usedIgGradesToday.add(grade.id);

      const reelFonts = ['Prompt', 'Noto Serif Thai', 'Sarabun', 'Anuphan', 'Mitr'];
      const fontFamily = reelFonts[Math.floor(Math.random() * reelFonts.length)];
      const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
      const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

      console.log(`🎬 Slot ${slot}/${maxSlot} [Pro Cinema #${rIdx + 1} • ${reelStyle.label} • ${audioMode} • ${ambience.label} • ${theme.label}]`);

      let reelData = null;
      try {
        reelData = await generateProCinemaReelWithGemini(reelStyle, theme, audioMode, ambience, rIdx, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on Pro Reel slot ${slot}: ${err.message}. Falling back to vault.`);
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
            title: `[Pro Reel • ${theme.label}] ${reelData.title}`,
            body: reelData.body,
            author_credit: reelData.author_credit,
            status: 'queued',
            source: 'ai_auto',
            content_hash: hashText(reelData.body)
          }, { onConflict: 'content_hash' })
          .select('id')
          .single();

        if (!insErr && inserted) {
          contentId = inserted.id;
          recentSamples.unshift(reelData.body);
        }
      }

      // เตรียมภาพวิว 3 ซีนไม่ซ้ำกัน
      const scenePhotos = [];
      for (let s = 0; s < 3; s++) {
        scenePhotos.push(await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1920));
      }

      const { videoBuffer, coverBuffer, trackLabel, voiceLabel, hasVo, voiceEngine, voiceMoodLabel } = await renderProCinemaReelMp4({
        page,
        reelStyle,
        themeId: theme.id,
        moodKey,
        scenePhotos,
        grade,
        scenes: reelData.scenes,
        fontFamily,
        brandName,
        logoDataUri,
        audioMode,
        ambience,
        customMusicTracks,
        customVideoLoops,
        usedBgKeys7d,
        reelIndex: rIdx,
        daySeed
      });

      const ts = Date.now().toString().slice(-4);
      const tagAudio = hasVo ? 'vo' : ambience.id;
      const videoPath = `${today}/pro-reel-${rIdx + 1}-slot-${slot}-${tagAudio}-${ts}.mp4`;
      const coverPath = `${today}/pro-reel-${rIdx + 1}-slot-${slot}-cover-${ts}.jpg`;

      const { error: vidUploadErr } = await supabase.storage
        .from('quote-images')
        .upload(videoPath, videoBuffer, { contentType: 'video/mp4', upsert: true });
      if (vidUploadErr) {
        console.error(`❌ Upload Pro Reel MP4 failed:`, vidUploadErr.message);
        continue;
      }

      const { error: covUploadErr } = await supabase.storage
        .from('quote-images')
        .upload(coverPath, coverBuffer, { contentType: 'image/jpeg', upsert: true });
      if (covUploadErr) {
        console.error(`❌ Upload Pro Reel Cover failed:`, covUploadErr.message);
        continue;
      }

      const { data: pubVideo } = supabase.storage.from('quote-images').getPublicUrl(videoPath);
      const { data: pubCover } = supabase.storage.from('quote-images').getPublicUrl(coverPath);

      const captionReady = [reelData.caption, reelData.hashtags]
        .filter((s) => Boolean(s && String(s).trim()))
        .join('\n\n')
        .trim();

      const styleRecord = `ig-reel|${reelStyle.id}|${grade.id}|${scenePhotos[0]?.key || 'vid'}|${tagAudio}|${theme.id}`;
      const audioBadge = hasVo ? `🎙️ ${voiceEngine === 'elevenlabs' ? 'ElevenLabs' : 'พากย์ไทย'} (${voiceMoodLabel})` : `♫ ${ambience.label}`;
      const displayTitle = `[Pro Reel #${rIdx + 1} (${audioBadge}) • ${theme.label}] ${reelData.title}`;

      const { error: dropErr } = await supabase.from('daily_drops').insert({
        drop_date: today,
        slot_number: slot,
        content_id: contentId,
        content_type: 'quote',
        category_id: theme.dbCategoryId,
        title: displayTitle,
        body: reelData.body,
        caption_ready: captionReady,
        hashtags: reelData.hashtags,
        template_style: styleRecord,
        image_path: coverPath,
        image_url: pubCover.publicUrl,
        status: 'ready'
      });
      if (dropErr) { console.error(`❌ Insert Pro Reel daily_drop failed:`, dropErr.message); continue; }
      createdCount++;
      console.log(`✅ Pro Reel #${rIdx + 1} (Slot ${slot}, ${voiceLabel}, ♫ ${trackLabel}) ready: ${pubVideo.publicUrl}`);
    }
  } finally {
    await browser.close();
  }

  await cleanupOldDrops(45);

  console.log(`🎉 Completed! Created ${createdCount} new item(s) for ${today}.`);
}

main().catch((err) => { console.error('❌ Fatal error:', err); process.exit(1); });
