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
const PIXABAY_API_KEY = (process.env.PIXABAY_API_KEY || '').trim();
const ELEVENLABS_API_KEY = (process.env.ELEVENLABS_API_KEY || '').trim();
const ELEVENLABS_MODEL = (process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2').trim();
const ELEVENLABS_VOICE_OVERRIDE = (process.env.ELEVENLABS_VOICE_OVERRIDE || '').trim();
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_TTS_MODEL = (process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts').trim();
const GEMINI_TTS_VOICE_OVERRIDE = (process.env.GEMINI_TTS_VOICE_OVERRIDE || '').trim();
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;
const FORCE_REGENERATE = String(process.env.FORCE_REGENERATE || '').toLowerCase() === 'true';
const CHANNEL_SCOPE = String(process.env.CHANNEL_SCOPE || 'all').trim().toLowerCase();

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
const IG_SINGLE_SLOTS = [4, 5];
const IG_CAROUSEL_SLOTS = [6, 7, 8];
const IG_REEL_SLOTS = [9, 10, 11];
const TIKTOK_PHOTO_SLOTS = [12, 13];
const TIKTOK_VIDEO_SLOTS = [14, 15];
const DEFAULT_TOTAL_SLOTS = 15;

// ตั้งค่าโหมดเสียงของคลิป Reels ทั้ง 3 คลิปต่อวัน: หญิงพากย์ 1 + ชายพากย์ 1 + ดนตรีบรรยากาศล้วน 1
const REEL_AUDIO_PLAN = ['voiceover-male', 'voiceover-female', 'voiceover-male'];

const REEL_DURATION_SEC = 15;
const REEL_FPS = 24;

// โควต้าความยาวบทความ 3 ระดับต่อวัน (กระชับ อ่านสบายตาบนมือถือ ฟอนต์ใหญ่ชัด)
const REEL_LENGTH_TIERS = [
  { id: 'short',  label: 'บทความสั้นกระชับ',  targetSec: 15, wordGuide: '26-40 คำ (2-3 ประโยคสั้นคม เป็น 1 ย่อหน้ากระชับ)' },
  { id: 'medium', label: 'บทความขนาดกลาง',   targetSec: 18, wordGuide: '45-65 คำ (4-5 ประโยค แบ่งเป็น 2 ย่อหน้าสั้นๆ อ่านเพลิน)' },
  { id: 'long',   label: 'บทความยาวละเมียด',  targetSec: 20, wordGuide: '65-90 คำ (5-7 ประโยค สั้น-ยาวสลับจังหวะ แบ่ง 2 ย่อหน้าไม่ยืดเยื้อ)' }
];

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

// โทนฟิล์มซิกเนเจอร์ของ Dear Life (คุมโทนอุ่น-มืดนุ่ม + ขาวครีม/ทองอำพัน ให้หน้าฟีดเป็นทีมเดียวกัน)
const IG_FILM_GRADES = [
  { id: 'warm-espresso',  filter: 'contrast(1.06) saturate(0.92) sepia(0.22) brightness(0.80)', ffmpegEq: 'eq=brightness=-0.08:contrast=1.08:saturation=0.92,colorbalance=rs=0.05:gs=0.02:bs=-0.05', subtitleColor: '#FAF3E3', accent: '#F2C97D', bokehColor: '255,214,142', leakColor: '224,132,76', fallbackBg: 'linear-gradient(160deg, #241812 0%, #3d281c 55%, #120c09 100%)' },
  { id: 'amber-dusk',     filter: 'contrast(1.07) saturate(1.04) sepia(0.20) brightness(0.82)', ffmpegEq: 'eq=brightness=-0.07:contrast=1.08:saturation=1.04,colorbalance=rs=0.06:gs=0.02:bs=-0.06', subtitleColor: '#FFF5DD', accent: '#F4CE85', bokehColor: '255,216,146', leakColor: '238,144,72', fallbackBg: 'linear-gradient(160deg, #2d1b14 0%, #5c3422 55%, #170f0b 100%)' },
  { id: 'moody-pine',     filter: 'contrast(1.08) saturate(0.78) sepia(0.08) brightness(0.78)', ffmpegEq: 'eq=brightness=-0.10:contrast=1.10:saturation=0.78,colorbalance=rs=-0.02:gs=0.03:bs=-0.01', subtitleColor: '#F8F4EC', accent: '#E8C589', bokehColor: '232,238,218', leakColor: '232,168,96', fallbackBg: 'linear-gradient(160deg, #101f1a 0%, #20362d 55%, #0b1411 100%)' },
  { id: 'velvet-night',   filter: 'contrast(1.10) saturate(0.82) brightness(0.76) hue-rotate(4deg)', ffmpegEq: 'eq=brightness=-0.11:contrast=1.12:saturation=0.82,colorbalance=rs=-0.03:gs=-0.01:bs=0.06', subtitleColor: '#F7F5F0', accent: '#ECC884', bokehColor: '214,226,245', leakColor: '230,152,96', fallbackBg: 'linear-gradient(160deg, #0d1624 0%, #1a2a40 55%, #080e17 100%)' },
  { id: 'vintage-kodak',  filter: 'contrast(1.05) saturate(0.98) sepia(0.18) brightness(0.82)', ffmpegEq: 'eq=brightness=-0.08:contrast=1.06:saturation=0.98,colorbalance=rs=0.04:gs=0.02:bs=-0.03', subtitleColor: '#FAF5EB', accent: '#F0C87C', bokehColor: '255,222,162', leakColor: '228,136,68', fallbackBg: 'linear-gradient(160deg, #241d17 0%, #48382a 55%, #14100d 100%)' }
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
  '【แคปชันสั้นเฉียบ 1-3 บรรทัด】เขียนสั้นกระชับ จริงใจ ตรงใจทันทีใน 1-2 ประโยค (อ่านจบใน 3 วินาที ไม่ยืดเยื้อ) ปิดท้ายด้วยคำถามสั้น ๆ หรืออิโมจิเรียบง่าย 1 ตัว',
  '【แคปชันขนาดกลางชวนคุย 4-7 บรรทัด / 2 ย่อหน้า】ขยายความจากข้อความบนภาพด้วยน้ำเสียงอบอุ่นเหมือนเพื่อนคุยกัน อ่านเพลินไม่ยาวเกินไป แล้วชวนลูกเพจคอมเมนต์เบา ๆ (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชันเล่าเรื่องกินใจ 9-13 บรรทัด / 2-3 ย่อหน้า】เปิดประโยคแรกให้ชวนกด "ดูเพิ่มเติม" เล่าเหตุการณ์จริงในชีวิตประจำวันที่เชื่อมกับภาพ แล้วขมวดจบเป็นข้อคิดอบอุ่น (แบ่งย่อหน้าด้วย \\n\\n ทุก 2-3 บรรทัด)'
];

const IG_CAPTION_GUIDES = [
  '【แคปชัน IG สั้นมินิมอล 1-3 บรรทัด】ประโยคสั้นคมกินใจ 1-2 บรรทัด อ่านจบไว เหมาะกับคนไถฟีด IG พร้อมอิโมจิเรียบง่าย 1 ตัว',
  '【แคปชัน IG ขนาดกลางอบอุ่น 4-6 บรรทัด / 2 ย่อหน้า】เขียนขยายความรู้สึกจากภาพแบบอบอุ่นเป็นกันเอง ชวนกดเซฟเก็บไว้อ่านในวันที่เหนื่อย (ใช้ \\n\\n คั่นย่อหน้า)',
  '【แคปชัน IG เรื่องเล่าขนาดยาว 8-11 บรรทัด / 2-3 ย่อหน้า】เล่าเรื่องสั้นที่สื่อถึงใจความของภาพอย่างลึกซึ้ง แล้วทิ้งประโยคชวนคุยท้ายโพสต์เบา ๆ (ใช้ \\n\\n คั่นย่อหน้า)'
];

// 5 ดีไซน์หน้าบทความเคลื่อนไหว (ทุกแบบหลบโซนปุ่ม UI ของ IG Reels และนำสูตรคลิป 193 วิวมาใช้)
const EDITORIAL_REEL_LAYOUTS = [
  { id: 'editorial-center-card', label: 'การ์ดกลางจอหยุดนิ้ว',     motion: 'organic-dolly-in',    rackFocusSigma: 3.0 },
  { id: 'editorial-magazine',    label: 'หน้าหนังสือความเรียง',    motion: 'organic-dolly-in',    rackFocusSigma: 3.4 },
  { id: 'frosted-letter',        label: 'การ์ดจดหมายกระจกฝ้า',     motion: 'gentle-drift-right',  rackFocusSigma: 2.2 },
  { id: 'cinema-essay',          label: 'สารคดีบทความจอกว้าง',     motion: 'slow-pull-back',      rackFocusSigma: 3.0 },
  { id: 'highlight-insight',     label: 'บทความไฮไลต์คำสำคัญ',    motion: 'breathing-handheld',  rackFocusSigma: 3.2 }
];

// 6 แนวการเขียนบทความ (1 บทความต่อเนื่องต่อ 1 คลิป — ไม่ใช่กลอนหรือคำคม 3 ภาพ)
const EDITORIAL_WRITING_STYLES = [
  {
    id: 'editorial-essay',
    label: 'ความเรียงสไตล์หนังสือ',
    instruction: 'เขียนเป็นความเรียง (Essay) ภาษาสละสลวย อบอุ่น ลึกซึ้ง เหมือนเปิดอ่านหน้าหนึ่งของหนังสือพัฒนาใจขายดี ใช้ประโยคสั้น-ยาวสลับจังหวะอย่างเป็นธรรมชาติ ไม่เขียนเป็นกลอนสัมผัส'
  },
  {
    id: 'micro-story',
    label: 'เรื่องเล่าฉากชีวิตจริง',
    instruction: 'เขียนเป็นเรื่องเล่าสั้น (Micro-Story) จากฉากชีวิตประจำวันจริง ๆ เช่น มองฝนริมหน้าต่าง นั่งรถกลับบ้านตอนค่ำ หรือจิบกาแฟเงียบ ๆ แล้วคลี่คลายสู่ข้อคิดชีวิตที่กินใจ'
  },
  {
    id: 'letter-reader',
    label: 'จดหมายถึงคนอ่าน',
    instruction: 'เขียนในรูปแบบจดหมายสั้นถึงคนอ่าน ขึ้นต้นอบอุ่นเป็นกันเอง (เช่น ถึงคุณที่กำลังเหนื่อยในวันนี้) เล่าความเข้าใจและโอบกอดหัวใจด้วยภาษาจริงใจเหมือนเพื่อนสนิทเขียนส่งให้'
  },
  {
    id: 'psychology-note',
    label: 'บทความจิตวิทยาชีวิต',
    instruction: 'เขียนเป็นบทความจิตวิทยาอ่านง่าย อธิบายให้เห็นภาพว่าทำไมใจเราถึงเหนื่อย คิดมาก หรือติดกับดักบางอย่าง แล้วให้มุมมองหรือทางออกที่จับต้องได้จริงในชีวิตประจำวัน'
  },
  {
    id: 'late-monologue',
    label: 'บทสนทนากับตัวเองยามดึก',
    instruction: 'เขียนเหมือนเสียงความคิดที่กำลังคุยกับตัวเองเงียบ ๆ ในคืนที่โลกเงียบสงบ ใช้ประโยคเรียบง่าย จริงใจ มีจังหวะหยุดคิด สั้น-ยาวสลับกันอย่างมีอารมณ์'
  },
  {
    id: 'modern-perspective',
    label: 'บทความมุมมองชีวิต',
    instruction: 'เขียนบทความชวนฉุกคิดในมุมมองใหม่เกี่ยวกับชีวิต การเติบโต ความสัมพันธ์ หรือความสำเร็จ ตั้งคำถามเบา ๆ แล้วพาคนอ่านมองเห็นคำตอบที่เรียบง่ายและหนักแน่น'
  }
];

// คำค้นวิดีโอธรรมชาติ HD เคลื่อนไหวจริงฟรีจาก Pixabay / Pexels (ตามอารมณ์ฉาก)
const STOCK_VIDEO_QUERIES = {
  nature:     ['forest wind trees', 'mountain clouds sunrise', 'nature leaves sunlight', 'calm river forest'],
  sky_sea:    ['ocean waves sunset', 'clouds moving sky', 'sea beach golden hour', 'calm ocean horizon'],
  quiet_mood: ['rain window drops', 'coffee morning steam', 'night city bokeh lights', 'sunset road aesthetic']
};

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
// V7.3 GEMINI TTS CINEMA VOICE ENGINE (ฟรีด้วย GEMINI_API_KEY เดิม + แคสติ้ง 4 อารมณ์):
// 1. เอนจินหลัก: Gemini TTS (ค้นหารุ่น TTS ล่าสุดอัตโนมัติ — 1 API call/คลิป พากย์ต่อเนื่องเป็นธรรมชาติ)
// 2. ตัวสำรอง 1: ElevenLabs (หากใส่ ELEVENLABS_API_KEY ไว้และ Gemini TTS ติดโควต้า)
// 3. ตัวสำรอง 2: Edge-TTS 4 อารมณ์ + Retry 3 รอบ (ฟรีไม่จำกัด งานตอน 06:00 น. ไม่มีวันล่ม)
// =========================================================
const VOICE_CASTING_PROFILES = {
  soft_healing: {
    id: 'soft_healing',
    label: 'นุ่มนวล อบอุ่น พอดแคสต์ดึก',
    geminiVoices: {
      female: ['Sulafat', 'Vindemiatrix', 'Achernar'],
      male: ['Enceladus', 'Charon', 'Achird']
    },
    geminiTempo: 0.93,
    preferredIds: {
      female: ['EXAVITQu4vr4xnSDxMaL', '21m00Tcm4TlvDq8ikWAM', 'XB0fDUnXU5powFXDhCwa'],
      male: ['pNInz6obpgDQGcFmaJgB', 'onwK4e9ZLuTAKqWW03F9', 'pqHfZKP75CvOlQylNhV4']
    },
    matchKeywords: {
      female: ['soft', 'warm', 'calm', 'gentle', 'soothing', 'female', 'sarah', 'rachel'],
      male: ['soft', 'warm', 'calm', 'gentle', 'deep', 'male', 'adam', 'daniel']
    },
    elevenSettings: { stability: 0.70, similarity_boost: 0.78, style: 0.20, use_speaker_boost: true },
    speed: 0.80,
    edgeRate: '-18%',
    edgePitch: { female: '-1Hz', male: '-2Hz' },
    eqChain: {
      female: 'highpass=f=90,equalizer=f=195:width_type=o:width=1.2:g=3.0,equalizer=f=3600:width_type=o:width=1.4:g=2.2,treble=g=2.0:f=8500',
      male:   'highpass=f=75,equalizer=f=150:width_type=o:width=1.1:g=3.6,equalizer=f=3100:width_type=o:width=1.3:g=2.4,treble=g=1.4:f=8000'
    }
  },
  deep_wisdom: {
    id: 'deep_wisdom',
    label: 'สุขุม นุ่มลึก จริงจัง',
    geminiVoices: {
      female: ['Vindemiatrix', 'Gacrux', 'Kore'],
      male: ['Charon', 'Enceladus', 'Algenib']
    },
    geminiTempo: 0.94,
    preferredIds: {
      female: ['XB0fDUnXU5powFXDhCwa', '21m00Tcm4TlvDq8ikWAM', 'EXAVITQu4vr4xnSDxMaL'],
      male: ['pNInz6obpgDQGcFmaJgB', 'onwK4e9ZLuTAKqWW03F9', 'pqHfZKP75CvOlQylNhV4']
    },
    matchKeywords: {
      female: ['calm', 'mature', 'wise', 'narrative', 'female', 'charlotte', 'rachel'],
      male: ['deep', 'authoritative', 'wise', 'resonant', 'narrative', 'male', 'adam', 'daniel']
    },
    elevenSettings: { stability: 0.74, similarity_boost: 0.80, style: 0.16, use_speaker_boost: true },
    speed: 0.82,
    edgeRate: '-16%',
    edgePitch: { female: '-2Hz', male: '-3Hz' },
    eqChain: {
      female: 'highpass=f=88,equalizer=f=190:width_type=o:width=1.2:g=3.2,equalizer=f=3400:width_type=o:width=1.3:g=2.4,treble=g=1.6:f=8200',
      male:   'highpass=f=75,equalizer=f=145:width_type=o:width=1.1:g=4.0,equalizer=f=3000:width_type=o:width=1.3:g=2.6,treble=g=1.2:f=8000'
    }
  },
  bold_fire: {
    id: 'bold_fire',
    label: 'เข้มแข็ง มั่นใจ ปลุกไฟ',
    geminiVoices: {
      female: ['Kore', 'Aoede', 'Zephyr'],
      male: ['Fenrir', 'Alnilam', 'Orus']
    },
    geminiTempo: 0.97,
    preferredIds: {
      female: ['21m00Tcm4TlvDq8ikWAM', 'EXAVITQu4vr4xnSDxMaL', 'XB0fDUnXU5powFXDhCwa'],
      male: ['ErXwobaYiN019PkySvjV', 'TxGEqnHWrfWFTfGW9XjX', 'pNInz6obpgDQGcFmaJgB']
    },
    matchKeywords: {
      female: ['confident', 'strong', 'clear', 'expressive', 'female', 'rachel', 'sarah'],
      male: ['confident', 'energetic', 'strong', 'dynamic', 'bold', 'male', 'antoni', 'josh']
    },
    elevenSettings: { stability: 0.66, similarity_boost: 0.82, style: 0.28, use_speaker_boost: true },
    speed: 0.86,
    edgeRate: '-12%',
    edgePitch: { female: '+0Hz', male: '+0Hz' },
    eqChain: {
      female: 'highpass=f=95,equalizer=f=220:width_type=o:width=1.1:g=2.4,equalizer=f=4200:width_type=o:width=1.4:g=3.0,treble=g=2.0:f=9000',
      male:   'highpass=f=85,equalizer=f=200:width_type=o:width=1.1:g=2.8,equalizer=f=4000:width_type=o:width=1.4:g=3.2,treble=g=1.8:f=9000'
    }
  },
  playful_warm: {
    id: 'playful_warm',
    label: 'สบายๆ อบอุ่น เป็นกันเอง',
    geminiVoices: {
      female: ['Aoede', 'Zephyr', 'Leda'],
      male: ['Puck', 'Achird', 'Fenrir']
    },
    geminiTempo: 0.97,
    preferredIds: {
      female: ['EXAVITQu4vr4xnSDxMaL', '21m00Tcm4TlvDq8ikWAM', 'jBpfuIE2acCO8z3wKNLl'],
      male: ['ErXwobaYiN019PkySvjV', 'TxGEqnHWrfWFTfGW9XjX', 'onwK4e9ZLuTAKqWW03F9']
    },
    matchKeywords: {
      female: ['friendly', 'warm', 'bright', 'conversational', 'female', 'sarah', 'gigi'],
      male: ['friendly', 'warm', 'casual', 'conversational', 'male', 'antoni', 'josh']
    },
    elevenSettings: { stability: 0.66, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true },
    speed: 0.86,
    edgeRate: '-12%',
    edgePitch: { female: '+0Hz', male: '+0Hz' },
    eqChain: {
      female: 'highpass=f=95,equalizer=f=225:width_type=o:width=1.2:g=2.0,equalizer=f=4300:width_type=o:width=1.4:g=2.6,treble=g=2.0:f=9000',
      male:   'highpass=f=82,equalizer=f=185:width_type=o:width=1.2:g=2.6,equalizer=f=3800:width_type=o:width=1.4:g=2.6,treble=g=1.6:f=8500'
    }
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

function getVoiceProfileForTheme(themeId, gender = 'female') {
  const g = gender === 'male' ? 'male' : 'female';
  const key = THEME_TO_VOICE_PROFILE[themeId] || 'soft_healing';
  const base = VOICE_CASTING_PROFILES[key] || VOICE_CASTING_PROFILES.soft_healing;
  return {
    id: base.id,
    gender: g,
    genderLabel: g === 'male' ? 'ชาย' : 'หญิง',
    label: base.label,
    geminiVoices: base.geminiVoices[g],
    geminiTempo: base.geminiTempo || 0.95,
    preferredIds: base.preferredIds[g],
    matchKeywords: base.matchKeywords[g],
    elevenSettings: base.elevenSettings,
    speed: base.speed,
    edgeVoice: g === 'male' ? 'th-TH-NiwatNeural' : 'th-TH-PremwadeeNeural',
    edgeRate: base.edgeRate,
    edgePitch: base.edgePitch[g],
    eqChain: base.eqChain[g]
  };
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

async function probeMediaDurationSec(filePath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath
    ], { timeout: 15000 });
    const val = parseFloat(String(stdout || '').trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function cleanNarrationSegment(text) {
  return String(text || '')
    .replace(/\n+/g, ' ')
    .replace(/["'“”‘’()[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function synthesizeSingleBeatAudio(text, outMp3, profile, elevenVoice, useElevenLabs) {
  if (useElevenLabs && ELEVENLABS_API_KEY && elevenVoice?.voiceId) {
    const res = await synthesizeSceneWithElevenLabs(text, elevenVoice.voiceId, profile, outMp3);
    if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 900) {
      return { ok: true, engine: 'elevenlabs', modelId: res.modelId };
    }
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await execFileAsync('python3', [
        '-m', 'edge_tts',
        '--voice', profile.edgeVoice,
        `--rate=${profile.edgeRate}`,
        `--pitch=${profile.edgePitch}`,
        '--text', text,
        '--write-media', outMp3
      ], { timeout: 40000 });

      if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 800) {
        return { ok: true, engine: 'edge-tts', modelId: profile.edgeVoice };
      }
    } catch (err) {
      lastErr = err;
      if (attempt < 3) await sleep(attempt * 1500);
    }
  }
  if (lastErr) throw lastErr;
  return { ok: false };
}

let discoveredTtsModelsCache = null;

async function discoverGeminiTtsModels() {
  if (!GEMINI_API_KEY) return [];
  if (discoveredTtsModelsCache !== null) return discoveredTtsModelsCache;
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': GEMINI_API_KEY },
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) {
      discoveredTtsModelsCache = [];
      return [];
    }
    const data = await res.json();
    const models = (data.models || [])
      .filter((m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        /gemini-.*tts/i.test(m.name)
      )
      .map((m) => m.name.replace(/^models\//, ''))
      .sort((a, b) => {
        const aFlash = a.includes('flash') ? 1 : 0;
        const bFlash = b.includes('flash') ? 1 : 0;
        if (aFlash !== bFlash) return bFlash - aFlash;
        return b.localeCompare(a, undefined, { numeric: true });
      });

    discoveredTtsModelsCache = models.slice(0, 8);
    if (discoveredTtsModelsCache.length > 0) {
      console.log(`🎙️ Discovered Gemini TTS model(s): ${discoveredTtsModelsCache.join(', ')}`);
    }
    return discoveredTtsModelsCache;
  } catch (err) {
    console.warn(`⚠️ Gemini TTS model discovery failed: ${err.message}`);
    discoveredTtsModelsCache = [];
    return [];
  }
}

// ห่อหุ้มข้อมูลเสียง PCM ดิบ (audio/L16;rate=24000) จาก Gemini TTS เป็นไฟล์ WAV มาตรฐาน 100%
function wrapRawPcmToWavBuffer(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeEssayWithGeminiTts(essayData, tmpDir, profile, daySeed = 0) {
  if (!GEMINI_API_KEY) return null;

  const introText = cleanNarrationSegment(essayData.spokenIntro || '');
  const hText = cleanNarrationSegment(essayData.headline);
  const p1Text = cleanNarrationSegment(essayData.paragraphs?.[0] || '');
  const p2Text = cleanNarrationSegment(essayData.paragraphs?.[1] || '');
  const cText = cleanNarrationSegment(essayData.closing || '');

  // ส่งเฉพาะบทพูดภาษาไทยล้วน (ประโยคเกริ่นนำที่มีความหมาย + ข้อความบนภาพ) ไม่มีคำสั่งกำกับปะปนเด็ดขาด
  const scriptBlocks = [introText, hText, p1Text, p2Text, cText].filter(Boolean);
  if (scriptBlocks.length === 0) return null;

  const geminiVoice = GEMINI_TTS_VOICE_OVERRIDE
    || (profile.geminiVoices?.[daySeed % profile.geminiVoices.length] || 'Sulafat');

  const promptText = scriptBlocks.join('\n\n');

  // ลำดับรุ่นโมเดล: ค้นหาจาก API จริงก่อน + รุ่นที่กำหนดในตัวแปร + รุ่นสำรองมาตรฐาน
  const discovered = await discoverGeminiTtsModels();
  const candidateModels = [...new Set([
    GEMINI_TTS_MODEL,
    ...discovered,
    'gemini-3.8-flash-tts',
    'gemini-3.6-flash-tts',
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts'
  ].filter(Boolean))];

  for (const modelName of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': GEMINI_API_KEY
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: geminiVoice }
                }
              }
            }
          }),
          signal: AbortSignal.timeout(45000)
        });

        if (!res.ok) {
          const errBody = (await res.text()).slice(0, 180);
          if (res.status === 404 || res.status === 400 || res.status === 429) {
            console.warn(`⏭️ Gemini TTS skipping ${modelName} (HTTP ${res.status}): ${errBody.split('\n')[0]}`);
            break;
          }
          if (attempt < 2) {
            await sleep(2500);
            continue;
          }
          break;
        }

        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const audioPart = parts.find((p) => p?.inlineData?.data);
        if (!audioPart?.inlineData?.data) {
          console.warn(`⚠️ Gemini TTS (${modelName}) returned no audio payload`);
          break;
        }

        const mimeType = String(audioPart.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000');
        const rawBuf = Buffer.from(audioPart.inlineData.data, 'base64');
        if (rawBuf.length < 2000) break;

        let outPath;
        let exactPcmDur = 0;
        if (/audio\/(l16|pcm)/i.test(mimeType)) {
          const rateMatch = mimeType.match(/rate=(\d+)/i);
          const chMatch = mimeType.match(/channels=(\d+)/i);
          const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
          const channels = chMatch ? parseInt(chMatch[1], 10) : 1;
          exactPcmDur = rawBuf.length / (sampleRate * channels * 2);
          outPath = path.join(tmpDir, 'vo_gemini.wav');
          fs.writeFileSync(outPath, wrapRawPcmToWavBuffer(rawBuf, sampleRate, channels, 16));
        } else {
          const ext = mimeType.includes('mpeg') || mimeType.includes('mp3') ? '.mp3'
            : mimeType.includes('ogg') ? '.ogg'
            : '.wav';
          outPath = path.join(tmpDir, `vo_gemini${ext}`);
          fs.writeFileSync(outPath, rawBuf);
        }

        const probedDur = await probeMediaDurationSec(outPath);
        const dur = Math.max(probedDur, exactPcmDur);
        if (dur > 0.5) {
          const tempo = profile.geminiTempo || 0.95;
          const effectiveDur = dur / tempo;

          // คำนวณเวลาขึ้นข้อความ Beat 1 / 2 / 3 ให้นำหน้าจังหวะเสียงอ่านเล็กน้อย (~0.55 วิ) เพื่อให้ข้อความทุกตัวขึ้นครบและจบพร้อมเสียงอ่าน
          const l0 = introText.length;
          const l1 = Math.max(8, hText.length);
          const l2 = Math.max(12, p1Text.length);
          const l3 = Math.max(0, p2Text.length + cText.length);
          const totalChars = l0 + l1 + l2 + l3;

          const startSec = 0.55;
          // โชว์หัวข้อบนจอทันทีที่ 0.45s ระหว่างพูดเกริ่นนำ เพื่อให้คนไถฟีดหยุดดูตั้งแต่วินาทีแรก
          const b1Start = 0.45;
          const b2Start = Math.max(1.60, startSec + effectiveDur * ((l0 + l1) / totalChars) - 0.55);
          const b3Start = l3 > 0
            ? Math.max(b2Start + 1.40, startSec + effectiveDur * ((l0 + l1 + l2) / totalChars) - 0.65)
            : Math.max(b2Start + 2.0, 4.4);

          return {
            segments: [{
              path: outPath,
              startSec,
              delayMs: Math.round(startSec * 1000),
              duration: effectiveDur,
              tempo,
              beat: 1
            }],
            totalDuration: startSec + effectiveDur,
            beatStartSec: { 1: b1Start, 2: b2Start, 3: b3Start },
            profile,
            engine: 'gemini-tts',
            voiceLabel: `Gemini TTS ${profile.genderLabel} (${geminiVoice} • ${profile.label}) [${modelName}]`
          };
        }
      } catch (err) {
        console.warn(`⚠️ Gemini TTS error on ${modelName}: ${err.message.split('\n')[0]}`);
        if (attempt < 2) await sleep(2000);
      }
    }
  }

  return null;
}

// ลำดับการพากย์ V7.3:
// 1) Gemini TTS (1 API call/คลิป ฟรีด้วย GEMINI_API_KEY เดิม + อารมณ์พอดแคสต์ธรรมชาติ)
// 2) ElevenLabs / Edge-TTS แบบพากย์ทีละจังหวะเว้นลมหายใจ (ตัวสำรองอัตโนมัติ ไม่มีวันล่ม)
async function synthesizeBeatSyncedEssayVoiceover(essayData, tmpDir, themeId, daySeed = 0, gender = 'female') {
  const profile = getVoiceProfileForTheme(themeId, gender);

  // ขั้นที่ 1: ใช้ Gemini TTS เป็นตัวหลัก (ฟรีด้วยคีย์เดิมที่มีอยู่แล้ว)
  if (GEMINI_API_KEY) {
    try {
      const geminiRes = await synthesizeEssayWithGeminiTts(essayData, tmpDir, profile, daySeed);
      if (geminiRes && geminiRes.segments.length > 0) {
        return geminiRes;
      }
      console.warn('⚠️ Gemini TTS unavailable this run, falling back to ElevenLabs / Edge-TTS.');
    } catch (err) {
      console.warn(`⚠️ Gemini TTS failed (${err.message}), falling back to ElevenLabs / Edge-TTS.`);
    }
  }

  // ขั้นที่ 2: ตัวสำรองอัตโนมัติ (ElevenLabs -> Edge-TTS 4 อารมณ์ทีละจังหวะ)
  const rawBeats = [
    { beat: 1, text: cleanNarrationSegment(essayData.spokenIntro || ''), pauseAfter: 0.65 },
    { beat: 1, text: cleanNarrationSegment(essayData.headline), pauseAfter: 0.75 },
    { beat: 2, text: cleanNarrationSegment(essayData.paragraphs?.[0] || ''), pauseAfter: 0.85 },
    { beat: 3, text: cleanNarrationSegment(essayData.paragraphs?.[1] || ''), pauseAfter: 0.75 },
    { beat: 3, text: cleanNarrationSegment(essayData.closing || ''), pauseAfter: 0.0 }
  ].filter((b) => Boolean(b.text));

  if (rawBeats.length === 0) {
    return { segments: [], totalDuration: 0, beatStartSec: { 1: 0.5, 2: 1.8, 3: 4.5 }, profile, engine: 'none', voiceLabel: 'ไม่มีเสียงคนพูด (Music + Ambience)' };
  }

  let useEleven = Boolean(ELEVENLABS_API_KEY);
  let elevenVoice = null;
  if (useEleven) {
    try {
      elevenVoice = await pickElevenLabsVoiceForProfile(profile, daySeed);
    } catch {
      useEleven = false;
    }
  }

  const segments = [];
  const beatStartSec = { 1: 0.55, 2: null, 3: null };
  let cursorSec = 0.65;
  let actualEngine = 'none';
  let actualModel = '';

  for (let i = 0; i < rawBeats.length; i++) {
    if (i > 0) await sleep(450);
    const item = rawBeats[i];
    const outMp3 = path.join(tmpDir, `vo_seg_${i + 1}.mp3`);
    let res = { ok: false };

    try {
      res = await synthesizeSingleBeatAudio(item.text, outMp3, profile, elevenVoice, useEleven);
    } catch (err) {
      if (useEleven) {
        console.warn(`⚠️ ElevenLabs beat ${i + 1} fallback to Edge-TTS: ${err.message}`);
        useEleven = false;
        try {
          res = await synthesizeSingleBeatAudio(item.text, outMp3, profile, null, false);
        } catch (err2) {
          console.warn(`⚠️ Edge-TTS beat ${i + 1} skipped: ${err2.message.split('\n')[0]}`);
        }
      } else {
        console.warn(`⚠️ Voiceover beat ${i + 1} skipped: ${err.message.split('\n')[0]}`);
      }
    }

    if (res.ok) {
      const dur = await probeMediaDurationSec(outMp3);
      if (dur > 0.2) {
        if (beatStartSec[item.beat] === null) {
          beatStartSec[item.beat] = Math.max(0.45, cursorSec - 0.12);
        }
        segments.push({
          path: outMp3,
          startSec: cursorSec,
          delayMs: Math.round(cursorSec * 1000),
          duration: dur,
          beat: item.beat
        });
        actualEngine = res.engine;
        actualModel = res.modelId || '';
        cursorSec += dur + item.pauseAfter;
      }
    }
  }

  if (segments.length === 0) {
    return { segments: [], totalDuration: 0, beatStartSec: { 1: 0.45, 2: 1.45, 3: 4.2 }, profile, engine: 'none', voiceLabel: 'ไม่มีเสียงคนพูด (Music + Ambience)' };
  }

  if (beatStartSec[2] === null) beatStartSec[2] = 1.6;
  if (beatStartSec[3] === null) beatStartSec[3] = Math.max(beatStartSec[2] + 2.2, 4.4);

  const voiceLabel = actualEngine === 'elevenlabs'
    ? `ElevenLabs ${profile.genderLabel} (${elevenVoice?.voiceName || profile.id} • ${profile.label}) [${actualModel}]`
    : `Edge-TTS (${profile.edgeVoice.includes('Premwadee') ? 'หญิง' : 'ชาย'} • ${profile.label})`;

  return {
    segments,
    totalDuration: cursorSec,
    beatStartSec,
    profile,
    engine: actualEngine,
    voiceLabel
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

async function fetchPixabayVideoToFile(moodKey, tmpDir, usedBgKeys7d) {
  if (!PIXABAY_API_KEY) return null;
  const queries = STOCK_VIDEO_QUERIES[moodKey] || STOCK_VIDEO_QUERIES.sky_sea;
  const query = queries[Math.floor(Math.random() * queries.length)];

  try {
    const res = await fetch(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(PIXABAY_API_KEY)}&q=${encodeURIComponent(query)}&per_page=15&safesearch=true`,
      { signal: AbortSignal.timeout(12000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const hits = (data.hits || []).filter((v) => v.duration >= 5 && !usedBgKeys7d.has(`pixabay:${v.id}`));
    const pool = hits.length > 0 ? hits : (data.hits || []);
    if (pool.length === 0) return null;

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    const candidate = chosen.videos?.large?.url || chosen.videos?.medium?.url || chosen.videos?.small?.url;
    if (!candidate) return null;

    const vidRes = await fetch(candidate, { signal: AbortSignal.timeout(25000) });
    if (!vidRes.ok) return null;
    const localPath = path.join(tmpDir, `pixabay-${chosen.id}.mp4`);
    fs.writeFileSync(localPath, Buffer.from(await vidRes.arrayBuffer()));

    const key = `pixabay:${chosen.id}`;
    usedBgKeys7d.add(key);
    console.log(`🎥 Downloaded real moving Pixabay HD video (${query}): ${key}`);
    return { videoPath: localPath, key, sourceLabel: `Pixabay #${chosen.id}` };
  } catch (err) {
    console.warn(`⚠️ Pixabay video fetch skipped: ${err.message}`);
    return null;
  }
}

async function fetchPexelsVideoToFile(moodKey, tmpDir, usedBgKeys7d) {
  if (!PEXELS_API_KEY) return null;
  const queries = STOCK_VIDEO_QUERIES[moodKey] || STOCK_VIDEO_QUERIES.sky_sea;
  const query = queries[Math.floor(Math.random() * queries.length)];

  try {
    const res = await fetch(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&size=medium&per_page=12`,
      { headers: { Authorization: PEXELS_API_KEY }, signal: AbortSignal.timeout(12000) }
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
    console.log(`🎥 Downloaded real moving Pexels HD video (${query}): ${key}`);
    return { videoPath: localPath, key, sourceLabel: `Pexels #${chosen.id}` };
  } catch (err) {
    console.warn(`⚠️ Pexels video fetch skipped: ${err.message}`);
    return null;
  }
}

async function resolveLivingBackgroundVideo(moodKey, tmpDir, customVideoLoops, usedBgKeys7d) {
  // 1) คลิปวิดีโอที่ผู้ใช้อัปโหลดไว้ในหน้าแอพ (Supabase quote-images/videos/)
  if (customVideoLoops.length > 0) {
    const pick = pickUnused(customVideoLoops, usedBgKeys7d, (v) => v.key);
    try {
      const res = await fetch(pick.url, { signal: AbortSignal.timeout(25000) });
      if (res.ok) {
        const ext = path.extname(pick.name) || '.mp4';
        const localPath = path.join(tmpDir, `custom-living${ext}`);
        fs.writeFileSync(localPath, Buffer.from(await res.arrayBuffer()));
        usedBgKeys7d.add(pick.key);
        console.log(`🎥 Using custom Supabase living video: ${pick.name}`);
        return { videoPath: localPath, key: pick.key, sourceLabel: pick.name };
      }
    } catch (err) {
      console.warn(`⚠️ Custom video download failed (${pick.name}): ${err.message}`);
    }
  }

  // 2) วิดีโอธรรมชาติ HD ฟรีจาก Pixabay (ถ้าใส่ PIXABAY_API_KEY)
  if (PIXABAY_API_KEY) {
    const pb = await fetchPixabayVideoToFile(moodKey, tmpDir, usedBgKeys7d);
    if (pb) return pb;
  }

  // 3) วิดีโอธรรมชาติ HD ฟรีจาก Pexels (ถ้าใส่ PEXELS_API_KEY)
  if (PEXELS_API_KEY) {
    const px = await fetchPexelsVideoToFile(moodKey, tmpDir, usedBgKeys7d);
    if (px) return px;
  }

  // 4) ไม่มีฟุตเทจวิดีโอ -> ใช้ระบบ 2.5D Living Cinema Scene (Rack Focus + ลำแสงแดด + หมอกลอย + Parallax 2 ระยะ)
  return null;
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

let stickyWorkingGeminiModel = '';

async function callGeminiRaw(prompt) {
  if (!GEMINI_API_KEY) return null;
  const tried = new Set();
  const baseModels = [...new Set([
    stickyWorkingGeminiModel,
    GEMINI_MODEL,
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemini-3.6-flash',
    'gemini-3.8-flash'
  ].filter(Boolean))];

  const invokeModel = async (modelName) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.94, responseMimeType: 'application/json' }
          }),
          signal: AbortSignal.timeout(30000)
        });
        if (!res.ok) {
          const errBody = (await res.text()).slice(0, 140);
          const err = new Error(`Gemini (${modelName}) HTTP ${res.status}: ${errBody}`);
          if (res.status === 404 || res.status === 429 || res.status === 503) {
            // 404/429 ข้ามทันที, 503 ลองซ้ำแค่ 1 ครั้งสั้นๆ แล้วสลับรุ่นที่ว่างเลยไม่เสียเวลา
            if (res.status !== 503 || attempt >= 2) throw Object.assign(err, { skipRetry: true });
          }
          throw err;
        }
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim());
        stickyWorkingGeminiModel = modelName;
        return parsed;
      } catch (err) {
        if (err.skipRetry) {
          console.warn(`⏭️ Fast-switching past ${modelName}: ${err.message.split('\n')[0]}`);
          throw err;
        }
        console.warn(`⏳ Retry ${attempt}/2 on ${modelName}: ${err.message.split('\n')[0]}`);
        if (attempt < 2) await sleep(1200);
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

async function generateIgSingleWithGemini(theme, captionGuide, recentSamples, defaultCredit) {
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const prompt = `คุณคือครีเอเตอร์สายงานเขียนมินิมอลบน Instagram ชื่อช่อง "เขียนถึงชีวิต — DEAR LIFE."
สร้าง "โพสต์ภาพเดี่ยว Instagram (Quote Card)" ที่คนอ่านแล้วหยุดนิ้วและอยากกดแชร์ลง IG Story หรือกดเซฟทันที

หมวดหมู่ของโพสต์นี้: ${theme.label} (${theme.fbPrompt})
โจทย์แคปชันใต้ภาพ (caption): ${captionGuide}

กฎเหล็กสำหรับ IG โพสต์เดี่ยว:
1. ข้อความบนภาพ (body) ต้องสั้น คม ลึกซึ้ง **เพียง 2-3 บรรทัด (รวมไม่เกิน 18-24 คำ)** ห้ามเขียนยาวเป็นเรียงความเด็ดขาด ใช้ \\n แบ่งบรรทัดให้จังหวะสวย
2. เขียนในมุมมองที่คนอยากแชร์แทนความในใจ (เช่น ความสัมพันธ์ที่สบายใจ, การรักตัวเอง, การพักใจจากวันที่เหนื่อย)
3. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
4. ห้ามใส่เครดิตหรืออีโมจิใน body
5. แคปชัน (caption) ให้ขยายความอบอุ่นตามโจทย์ และปิดท้ายด้วยคำชวนเซฟหรือส่งต่อแบบจริงใจไม่ยัดเยียด (เช่น "เซฟไว้เตือนใจในวันที่เหนื่อย 🤎" หรือ "ส่งให้คนที่อยากให้เขาสบายใจนะ")
6. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "คำโปรยสั้น 3-6 คำสำหรับแสดงรองด้านล่าง (เช่น พื้นที่ปลอดภัยของหัวใจ)",
  "body": "ข้อความหลักสั้นคม 2-3 บรรทัด ไม่เกิน 24 คำ (คั่นด้วย \\n)",
  "caption": "แคปชัน IG อบอุ่นพร้อม CTA ปิดท้ายเนียนๆ (ใช้ \\n\\n คั่นย่อหน้า)",
  "hashtags": "#เขียนถึงชีวิต #DearLife #ข้อคิดชีวิต #ฮีลใจ #ความรู้สึก"
}`;

  const parsed = await callGeminiRaw(prompt);
  if (!parsed?.body || typeof parsed.body !== 'string') throw new Error('Invalid IG Single JSON payload');
  return {
    title: (parsed.title || '').trim(),
    body: parsed.body.trim(),
    caption: (parsed.caption || parsed.body).trim(),
    hashtags: (parsed.hashtags || '#เขียนถึงชีวิต #DearLife #ข้อคิดชีวิต #ฮีลใจ #ความรู้สึก').trim(),
    author_credit: defaultCredit
  };
}

async function generateIgCarouselWithGemini(theme, recentSamples, defaultCredit, daySeed = 0) {
  const igCapGuide = IG_CAPTION_GUIDES[daySeed % IG_CAPTION_GUIDES.length];
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const prompt = `คุณคือครีเอเตอร์สายงานเขียนและภาพถ่ายฟิล์มบน Instagram ชื่อช่อง "เขียนถึงชีวิต — DEAR LIFE."
สร้างคอนเทนต์แบบ Instagram Carousel (ปัดซ้าย 3 สไลด์ต่อเนื่อง) ที่คนเห็นสไลด์แรกแล้วต้องหยุดนิ้วปัดอ่านจนจบและกดเซฟ

หมวดหมู่ของโพสต์นี้: ${theme.label} (${theme.fbPrompt})

โครงสร้าง 3 สไลด์ (บังคับกระชับ อ่านจบใน 2 วินาทีต่อหน้า):
- สไลด์ 1 (Hook หยุดนิ้ว): ประโยคเปิดที่แทงใจทันที **1-2 บรรทัดสั้นๆ (6-12 คำเท่านั้น)** ให้เกิดความอยากรู้จนต้องปัดซ้าย + subtext สั้น 3-6 คำ
- สไลด์ 2 (ความจริง/จุดเปลี่ยน): ขยี้ความรู้สึกหรือความจริงที่คนส่วนใหญ่กำลังเจอ **2-3 บรรทัด (14-22 คำ)** ใช้ \\n แบ่งบรรทัดสวยๆ + subtext สั้นๆ
- สไลด์ 3 (บทสรุปที่อยากแชร์): ข้อคิดปิดท้ายที่โอบกอดหัวใจ **2 บรรทัด (12-18 คำ)** ทำให้คนอยากกดเซฟหรือแชร์ลงสตอรี่ + subtext ชวนเซฟ/ส่งต่อ

กฎสำคัญ:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ห้ามใส่เครดิตหรืออีโมจิรกตาใน headline
3. โจทย์แคปชันใต้โพสต์ (caption): ${igCapGuide} พร้อมปิดท้ายด้วย CTA ธรรมชาติ (เช่น ชวนเซฟเก็บไว้อ่าน หรือส่งให้คนที่นึกถึง)
4. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "ชื่อธีมสั้น ๆ 3-6 คำ",
  "slides": [
    { "headline": "Hook สั้นคม 6-12 คำ (ใช้ \\n แบ่ง 1-2 บรรทัด)", "subtext": "คำโปรยสั้นๆ ชวนปัดซ้าย" },
    { "headline": "เนื้อหา 14-22 คำ (ใช้ \\n แบ่ง 2-3 บรรทัด)", "subtext": "คำเสริมสั้นๆ" },
    { "headline": "บทสรุปฮีลใจ 12-18 คำ (ใช้ \\n แบ่ง 2 บรรทัด)", "subtext": "เซฟไว้เตือนใจในวันที่เหนื่อย" }
  ],
  "caption": "แคปชันต่อยอดจากทั้ง 3 สไลด์ พร้อม CTA ปิดท้าย (ใช้ \\n\\n คั่นย่อหน้า)",
  "hashtags": "#เขียนถึงชีวิต #DearLife #ข้อคิดชีวิต #ฮีลใจ #ความรู้สึก #บันทึกความรู้สึก"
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
    hashtags: String(parsed.hashtags || '#เขียนถึงชีวิต #DearLife #ข้อคิดชีวิต #ฮีลใจ #ความรู้สึก #บันทึกความรู้สึก').trim(),
    author_credit: defaultCredit
  };
}

// =========================================================
// สร้างบทความ / ความเรียง / เรื่องเล่า 1 บทเต็มต่อ 1 คลิป (สั้น-กลาง-ยาว หลากหลายสไตล์)
// =========================================================
async function generateEditorialEssayReelWithGemini(
  layoutStyle, writingStyle, lengthTier, theme, audioMode, ambience, reelIndex, recentSamples, defaultCredit
) {
  const avoidList = recentSamples.slice(0, 12).map((t, i) => `${i + 1}. ${t.slice(0, 80)}`).join('\n');
  const captionStyles = [
    '【แคปชันสั้นคมหยุดนิ้ว 1-3 บรรทัด】สรุปใจความหรือตั้งคำถามสั้น ๆ แค่ 1-2 ประโยคที่โดนใจทันที อ่านจบใน 3 วินาที ไม่ต้องยาว',
    '【แคปชันขนาดกลางชวนคุย 4-7 บรรทัด / 2 ย่อหน้า】เขียนต่อยอดจากบทความในคลิปด้วยน้ำเสียงจริงใจเหมือนเพื่อนคุยกัน แล้วปิดท้ายด้วยคำถามเบา ๆ ชวนคอมเมนต์ (ใช้ \\n\\n คั่นย่อหน้า)',
    '【แคปชันบทความขยายเรื่อง 8-12 บรรทัด / 2-3 ย่อหน้า】เปิดประโยคแรกให้ชวนกดดูเพิ่มเติม ขยายเหตุการณ์ในชีวิตจริงที่เชื่อมกับคลิป แล้วขมวดจบอย่างอบอุ่น (ใช้ \\n\\n คั่นย่อหน้า)'
  ];
  const captionStyle = captionStyles[reelIndex % captionStyles.length];
  const paragraphRule = lengthTier.id === 'short'
    ? 'paragraphs ต้องมีจำนวน 1 ย่อหน้ากระชับ (3-4 ประโยคต่อเนื่องเป็นบทความสั้น ไม่ใช่กลอน)'
    : 'paragraphs ต้องมีจำนวน 2 ย่อหน้า (ย่อหน้าละ 2-4 ประโยค ร้อยเรียงเป็นบทความเดียวต่อเนื่องกัน สั้น-ยาวสลับจังหวะ)';
  const isVoMode = String(audioMode || '').startsWith('voiceover');
  const voGender = audioMode === 'voiceover-male' ? 'male' : 'female';
  const voiceHint = isVoMode
    ? (voGender === 'male'
      ? 'คลิปนี้จะมีนักพากย์ผู้ชายอ่านออกเสียงภาษาไทยต่อเนื่องรวดเดียวตั้งแต่ต้นจนจบ ให้ใช้ภาษาไทยล้วนที่อ่านลื่นหูเหมือนพอดแคสต์คุณภาพสูง (หากมีคำลงท้ายให้ใช้ภาษาผู้ชาย เช่น ครับ/นะครับ หรือใช้ภาษากลางสุภาพ)'
      : 'คลิปนี้จะมีนักพากย์ผู้หญิงอ่านออกเสียงภาษาไทยต่อเนื่องรวดเดียวตั้งแต่ต้นจนจบ ให้ใช้ภาษาไทยล้วนที่อ่านลื่นหูเหมือนพอดแคสต์คุณภาพสูง (หากมีคำลงท้ายให้ใช้ภาษาผู้หญิง เช่น ค่ะ/นะคะ หรือใช้ภาษากลางสุภาพ)')
    : `คลิปนี้เน้นดนตรีและเสียงบรรยากาศ "${ambience.label}" แบบไม่มีคนพูด ให้เขียนด้วยภาษาความเรียงที่ละเมียดและอ่านสบายตาบนจอมือถือ`;

  const prompt = `คุณคือนักเขียนความเรียงและบรรณาธิการนิตยสารชีวิตชื่อดัง ชื่อเพจ "เขียนถึงชีวิต — DEAR LIFE."
สร้างเนื้อหาประเภท **"1 บทความ / เรื่องเล่า ต่อ 1 คลิปวิดีโอ"** (ห้ามเขียนเป็นกลอนคล้องจอง และห้ามแยกเป็นคำคม 3 ท่อนไม่ปะติดปะต่อ!)

หมวดหมู่เนื้อหา: ${theme.label} (${theme.fbPrompt})
สไตล์การเขียนของคลิปนี้: ${writingStyle.label} — ${writingStyle.instruction}
ระดับความยาวของบทความ: ${lengthTier.label} — ${lengthTier.wordGuide}
การจัดย่อหน้า: ${paragraphRule}
แนวทางเสียง: ${voiceHint}

กฎสำคัญที่ต้องทำตามอย่างเคร่งครัด:
1. ห้ามซ้ำหรือคล้ายกับข้อความล่าสุดเหล่านี้:
${avoidList || '(ยังไม่มี)'}
2. ห้ามเขียนเป็นบทกลอนสัมผัสคล้องจอง ให้เขียนเป็น **"ประโยคบทความ / ความเรียง / เรื่องเล่า"** ที่เป็นธรรมชาติเหมือนอ่านหนังสือจริง ๆ
3. ห้ามใส่เครดิตหรืออีโมจิในเนื้อหาบทความ (kicker, headline, paragraphs, closing)
4. ระบุ "highlight_phrase" คือวลีสั้น ๆ 1 วลีที่ปรากฏอยู่จริงในย่อหน้าแรกหรือย่อหน้าสอง (ความยาว 5-14 คำ) ที่เป็นใจความสำคัญที่สุด เพื่อนำไปทำไฮไลต์สีทองบนภาพ
5. ระบุ "spoken_intro": ${isVoMode
    ? `ประโยคพูดเกริ่นนำสั้น ๆ ที่มีความหมาย 1 ประโยค (10-18 คำ) สำหรับให้นักพากย์${voGender === 'male' ? 'ผู้ชาย (ลงท้ายครับ/นะครับ หรือภาษากลาง)' : 'ผู้หญิง (ลงท้ายค่ะ/นะคะ หรือภาษากลาง)'} พูดเปิดคลิปก่อนจะเริ่มอ่านข้อความบนภาพ โดยเนื้อหาต้องเชื่อมโยงกับหัวข้อบทความนี้โดยตรง เช่น คำถามชวนคิด หรือคำทักทายอบอุ่นที่เข้ากับเรื่อง (ห้ามใช้คำสั่งระบบ เช่น อ่านออกเสียง / บทความต่อไปนี้ / พอดแคสต์ / น้ำเสียง เด็ดขาด)`
    : 'ใส่เป็นค่าว่าง "" ได้เลยเพราะคลิปนี้เป็นดนตรีบรรยากาศล้วน'}
6. โจทย์แคปชันใต้คลิป (caption): ${captionStyle} (ห้ามก๊อปบทความในคลิปมาวางซ้ำเฉย ๆ ใช้ \\n\\n คั่นย่อหน้า พร้อมปิดท้ายด้วย CTA สั้นๆ ชวนกดเซฟหรือส่งให้คนที่นึกถึง)
7. ตอบกลับเป็น JSON เท่านั้น:
{
  "spoken_intro": "${isVoMode ? (voGender === 'male' ? 'ประโยคเกริ่นนำอบอุ่นที่เข้ากับเรื่อง 1 ประโยคสั้น ๆ เช่น เคยรู้สึกไหมครับว่าบางวันใจเราเหนื่อยกว่าที่คิด ลองฟังเรื่องนี้ดูนะครับ' : 'ประโยคเกริ่นนำอบอุ่นที่เข้ากับเรื่อง 1 ประโยคสั้น ๆ เช่น เคยรู้สึกไหมคะว่าบางคืนใจเรายังไม่เคยได้พักเลย ลองฟังเรื่องนี้ดูนะคะ') : ''}",
  "kicker": "หมวด/คำโปรยสั้น ๆ 2-4 คำ เช่น บันทึกคืนวันจันทร์ หรือ จดหมายถึงตัวเอง",
  "headline": "พาดหัว Hook สั้นแทงใจ 4-8 คำ ที่คนเห็นบนหน้าปกแล้วต้องหยุดดูทันที เช่น ความสัมพันธ์ที่สบายใจคือบ้าน",
  "paragraphs": [${lengthTier.id === 'short' ? '"ย่อหน้าบทความสั้นกระชับ 3-4 ประโยค"' : '"ย่อหน้าที่ 1 (2-4 ประโยค)", "ย่อหน้าที่ 2 (2-4 ประโยค)"'}],
  "highlight_phrase": "วลีใจความสำคัญที่คัดมาตรงตัวจากใน paragraphs",
  "closing": "ประโยคปิดท้ายสั้น ๆ 1 ประโยคที่อบอุ่นหรือคมคาย",
  "caption": "แคปชันใต้คลิป Reels ตามโจทย์ด้านบน",
  "hashtags": "#เขียนถึงชีวิต #DearLife #บทความชีวิต #Reelsไทย #ฮีลใจ #ความรู้สึก"
}`;

  const parsed = await callGeminiRaw(prompt);
  const rawParas = Array.isArray(parsed?.paragraphs)
    ? parsed.paragraphs.map((p) => String(p || '').trim()).filter(Boolean)
    : [];
  if (rawParas.length === 0 && typeof parsed?.body === 'string') {
    rawParas.push(parsed.body.trim());
  }
  if (rawParas.length === 0) throw new Error('Invalid Editorial Essay Reel JSON payload');

  const paragraphs = lengthTier.id === 'short' ? [rawParas[0]] : rawParas.slice(0, 2);
  const headline = String(parsed.headline || theme.label).trim();
  const kicker = String(parsed.kicker || writingStyle.label).trim();
  const closing = String(parsed.closing || '').trim();
  const highlightPhrase = String(parsed.highlight_phrase || '').trim();
  let spokenIntro = isVoMode ? String(parsed.spoken_intro || '').trim() : '';
  if (/อ่านออกเสียง|ห้ามอ่านคำสั่ง|บทความภาษาไทยต่อไปนี้|พอดแคสต์ยามดึก/.test(spokenIntro)) {
    spokenIntro = '';
  }
  const fullBody = [headline, ...paragraphs, closing].filter(Boolean).join('\n\n');

  return {
    title: headline,
    spokenIntro,
    kicker,
    headline,
    paragraphs,
    highlightPhrase,
    closing,
    body: fullBody,
    caption: String(parsed.caption || fullBody).trim(),
    hashtags: String(parsed.hashtags || '#เขียนถึงชีวิต #DearLife #บทความชีวิต #Reelsไทย #ฮีลใจ #ความรู้สึก').trim(),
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
    spokenIntro: 'ก่อนจะผ่านวันนี้ไป ลองหยุดพักใจสักครู่แล้วฟังข้อความสั้นๆ นี้ดูนะ',
    kicker: 'บันทึกถึงชีวิต',
    headline: pick.title || 'อนุญาตให้ตัวเองได้พักบ้างในวันธรรมดา',
    paragraphs: [
      pick.body,
      'บางครั้งความก้าวหน้าไม่ได้วัดจากความเร็วที่เราก้าวเดิน แต่อยู่ที่เรายังรักษาความอ่อนโยนต่อหัวใจตัวเองไว้ได้แม้ในวันที่เหนื่อยล้าที่สุด'
    ],
    highlightPhrase: '',
    closing: 'ขอให้วันนี้ใจดีกับคุณมากกว่าเมื่อวานนะครับ',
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

  const rawLen = String(slide.headline || '').replace(/\s+/g, '').length;
  const headSize = isFirst
    ? (rawLen <= 32 ? '54px' : rawLen <= 55 ? '46px' : rawLen <= 85 ? '40px' : '34px')
    : (rawLen <= 40 ? '46px' : rawLen <= 75 ? '40px' : rawLen <= 115 ? '35px' : '31px');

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
      background:
        radial-gradient(ellipse at 50% 48%, rgba(6,8,12,0.58) 0%, rgba(6,8,12,0.34) 58%, rgba(6,8,12,0.78) 100%),
        linear-gradient(180deg, rgba(6,8,12,0.44) 0%, rgba(6,8,12,0.22) 45%, rgba(6,8,12,0.82) 100%);
    }
    .grain {
      position: absolute; inset: 0; z-index: 5; pointer-events: none; opacity: 0.05;
      background-image: radial-gradient(#ffffff 1px, transparent 0); background-size: 5px 5px;
    }
    .safe-frame {
      position: absolute; top: 56px; bottom: 56px; left: 92px; right: 92px; z-index: 6;
      border: 1px solid rgba(250, 243, 227, 0.14); border-radius: 28px; pointer-events: none;
    }
    .top-bar {
      position: absolute; top: 84px; left: 122px; right: 122px; z-index: 20;
      display: flex; align-items: center; justify-content: space-between;
    }
    .ig-top-logo {
      width: 56px; height: 56px; border-radius: 15px; overflow: hidden; background: #f5f0e6;
      border: 1.5px solid rgba(255,255,255,0.42); box-shadow: 0 8px 24px rgba(0,0,0,0.45); opacity: 0.94;
    }
    .ig-top-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .slide-counter {
      font-family: 'Prompt', sans-serif; font-size: 20px; font-weight: 500;
      letter-spacing: 0.14em; color: rgba(250,243,227,0.88);
      background: rgba(10,12,16,0.44); padding: 8px 18px; border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.22); backdrop-filter: blur(6px);
    }
    .center-stage {
      position: absolute; inset: 0; z-index: 15;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 190px 150px 210px; text-align: center; gap: 26px;
    }
    .headline {
      max-width: 780px; width: 100%;
      font-size: ${headSize}; font-weight: ${isFirst ? '600' : '500'};
      line-height: 1.56; color: ${isFirst ? grade.subtitleColor : '#FAF6EE'};
      overflow-wrap: break-word; word-break: break-word;
      text-shadow: 0 4px 22px rgba(0,0,0,0.92), 0 0 34px rgba(0,0,0,0.55);
    }
    .line-accent { width: 68px; height: 3px; border-radius: 999px; background: ${grade.accent}; opacity: 0.90; }
    .subtext {
      max-width: 740px;
      font-family: 'Prompt', sans-serif; font-size: 25px; font-weight: 400; line-height: 1.6;
      color: rgba(250,243,227,0.86); text-shadow: 0 2px 14px rgba(0,0,0,0.90);
    }
    .bottom-nav {
      position: absolute; left: 122px; right: 122px; bottom: 112px; z-index: 20;
      display: flex; align-items: center; justify-content: space-between;
    }
    .dots { display: flex; gap: 10px; align-items: center; }
    .dot { width: 10px; height: 10px; border-radius: 999px; background: rgba(255,255,255,0.34); }
    .dot.active { width: 28px; background: ${grade.accent}; }
    .swipe-pill {
      font-family: 'Prompt', sans-serif; font-size: 21px; font-weight: 500;
      color: ${grade.subtitleColor}; background: rgba(10,12,16,0.48);
      padding: 8px 20px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.24);
    }
    .ig-bottom-brand {
      position: absolute; left: 0; right: 0; bottom: 68px; z-index: 20;
      text-align: center; font-family: 'Prompt', sans-serif; font-size: 19px; font-weight: 400;
      letter-spacing: 0.16em; color: rgba(250,243,227,0.58);
      text-shadow: 0 2px 10px rgba(0,0,0,0.78);
    }
  </style>
</head>
<body>
  ${photoDataUri ? `<img class="bg-img" src="${photoDataUri}" alt="" />` : ''}
  <div class="shade"></div>
  <div class="grain"></div>
  <div class="safe-frame"></div>
  <div class="top-bar">
    <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
    <div class="slide-counter">${totalSlides > 1 ? `0${slideIndex + 1} / 0${totalSlides}` : 'DEAR LIFE.'}</div>
  </div>
  <div class="center-stage">
    <div class="headline">${headline}</div>
    ${subtext ? `<div class="line-accent"></div><div class="subtext">${subtext}</div>` : ''}
  </div>
  <div class="bottom-nav">
    <div class="dots">${totalSlides > 1 ? dots : ''}</div>
    <div class="swipe-pill">${isLast ? 'เซฟเก็บไว้อ่าน 🤎' : 'ปัดซ้าย →'}</div>
  </div>
  <div class="ig-bottom-brand">${safeBrandFooter}</div>
</body>
</html>`;
}

function buildLivingSceneBgHtml({ photoDataUri, grade }) {
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { width: 1080px; height: 1920px; background: ${grade.fallbackBg}; position: relative; overflow: hidden; }
    .bg-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter}; transform: scale(1.02); }
    .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(6,8,12,0.34) 0%, rgba(6,8,12,0.46) 46%, rgba(6,8,12,0.78) 100%); }
  </style>
</head>
<body>
  ${photoDataUri ? `<img class="bg-img" src="${photoDataUri}" alt="" />` : ''}
  <div class="shade"></div>
</body>
</html>`;
}

// เลเยอร์หมอก/เมฆบางโปร่งแสงลอยเอื่อย (2160x1920 สำหรับเลื่อนผ่านฉากสมจริง)
function buildDriftingMistLayerHtml({ bokehColor }) {
  const puffs = [];
  for (let i = 0; i < 16; i++) {
    const w = Math.round(420 + Math.random() * 560);
    const h = Math.round(180 + Math.random() * 240);
    const x = Math.round(Math.random() * 1700);
    const y = Math.round(220 + Math.random() * 1350);
    const a = (0.045 + Math.random() * 0.055).toFixed(3);
    puffs.push(`<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:50%;background:radial-gradient(ellipse at center, rgba(${bokehColor},${a}) 0%, rgba(${bokehColor},0) 70%);filter:blur(46px);"></div>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>*{margin:0;padding:0}html,body{width:2160px;height:1920px;background:transparent!important;overflow:hidden;position:relative;}</style></head><body>${puffs.join('')}</body></html>`;
}

// เลเยอร์ลำแสงแดด Volumetric God-Rays เฉียงนุ่ม (1600x2200)
function buildVolumetricRaysLayerHtml({ leakColor }) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    *{margin:0;padding:0}
    html,body{width:1600px;height:2200px;background:transparent!important;overflow:hidden;position:relative;}
    .ray1{position:absolute;top:-220px;left:180px;width:420px;height:2400px;transform:rotate(24deg);background:linear-gradient(90deg, rgba(${leakColor},0) 0%, rgba(${leakColor},0.14) 48%, rgba(${leakColor},0) 100%);filter:blur(34px);}
    .ray2{position:absolute;top:-260px;left:640px;width:300px;height:2400px;transform:rotate(26deg);background:linear-gradient(90deg, rgba(255,232,180,0) 0%, rgba(255,232,180,0.11) 50%, rgba(255,232,180,0) 100%);filter:blur(28px);}
    .ray3{position:absolute;top:-200px;left:980px;width:520px;height:2400px;transform:rotate(22deg);background:linear-gradient(90deg, rgba(${leakColor},0) 0%, rgba(${leakColor},0.10) 50%, rgba(${leakColor},0) 100%);filter:blur(44px);}
  </style></head><body><div class="ray1"></div><div class="ray2"></div><div class="ray3"></div></body></html>`;
}

// เลเยอร์โบเก้/ฝุ่นแสง 2 ระยะความลึก (Far = เม็ดเล็กละเอียด, Near = โบเก้ใหญ่ฟุ้ง 3D Parallax)
function buildParallaxBokehLayerHtml({ bokehColor, depth = 'far' }) {
  const isNear = depth === 'near';
  const count = isNear ? 18 : 38;
  const orbs = [];
  for (let i = 0; i < count; i++) {
    const size = isNear ? Math.round(52 + Math.random() * 120) : Math.round(6 + Math.random() * 16);
    const x = Math.round(Math.random() * 1500);
    const y = Math.round(Math.random() * 2480);
    const alpha = isNear ? (0.07 + Math.random() * 0.11).toFixed(2) : (0.16 + Math.random() * 0.28).toFixed(2);
    const blur = isNear ? Math.round(12 + Math.random() * 20) : Math.round(1 + Math.random() * 3);
    orbs.push(`<div style="position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size}px;border-radius:50%;background:radial-gradient(circle, rgba(${bokehColor},${alpha}) 0%, rgba(${bokehColor},0) 72%);filter:blur(${blur}px);"></div>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>*{margin:0;padding:0}html,body{width:1600px;height:2600px;background:transparent!important;overflow:hidden;position:relative;}</style></head><body>${orbs.join('')}</body></html>`;
}

// เลเยอร์สายฝน 2 ระยะความลึก (Far = ฝนไกลละเอียด, Near = ฝนใกล้เบลอเคลื่อนเร็ว)
function buildParallaxRainLayerHtml({ depth = 'far' }) {
  const isNear = depth === 'near';
  const count = isNear ? 55 : 115;
  const drops = [];
  for (let i = 0; i < count; i++) {
    const x = Math.round(Math.random() * 1060);
    const y = Math.round(Math.random() * 1860);
    const w = isNear ? 3 : 1.5;
    const h = isNear ? Math.round(80 + Math.random() * 110) : Math.round(32 + Math.random() * 58);
    const a = isNear ? (0.10 + Math.random() * 0.14).toFixed(2) : (0.07 + Math.random() * 0.11).toFixed(2);
    const blurCss = isNear ? 'filter:blur(1.5px);' : '';
    const el = (yPos) => `<div style="position:absolute;left:${x}px;top:${yPos}px;width:${w}px;height:${h}px;background:linear-gradient(180deg, rgba(220,236,255,0) 0%, rgba(220,236,255,${a}) 100%);transform:rotate(8deg);${blurCss}"></div>`;
    drops.push(el(y), el(y + 1920));
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>*{margin:0;padding:0}html,body{width:1080px;height:3840px;background:transparent!important;overflow:hidden;position:relative;}</style></head><body>${drops.join('')}</body></html>`;
}

// สูตรการเคลื่อนไหวกล้องแบบภาพยนตร์ 1 ช็อตต่อเนื่อง (Organic Breathing + Smooth Dolly — ไม่มีรอยตัดแข็ง)
function buildOrganicLivingCameraFilter(motionType, durationSec, fps) {
  const N = Math.round(durationSec * fps);
  // ใช้ภาพ oversample 1920x3414 เพื่อความลื่นระดับกล้อง Gimbal
  if (motionType === 'slow-pull-back') {
    return `scale=1180:2100,zoompan=z='1.18-0.12*on/${N}':x='(iw-iw/zoom)*(0.52+0.12*sin(PI*on/${N}))':y='(ih-ih/zoom)*(0.50-0.08*on/${N})':d=${N}:s=1080x1920:fps=${fps}`;
  }
  if (motionType === 'gentle-drift-right') {
    return `scale=1180:2100,zoompan=z='1.08+0.09*on/${N}':x='(iw-iw/zoom)*(0.26+0.48*on/${N})':y='(ih-ih/zoom)*(0.48+0.08*sin(2*PI*on/${N}))':d=${N}:s=1080x1920:fps=${fps}`;
  }
  if (motionType === 'breathing-handheld') {
    return `scale=1180:2100,zoompan=z='1.06+0.10*on/${N}+0.012*sin(4*PI*on/${N})':x='(iw-iw/zoom)*(0.50+0.20*sin(2*PI*on/${N}))':y='(ih-ih/zoom)*(0.50+0.16*cos(2*PI*on/${N}))':d=${N}:s=1080x1920:fps=${fps}`;
  }
  // organic-dolly-in
  return `scale=1180:2100,zoompan=z='1.04+0.13*on/${N}':x='(iw-iw/zoom)*(0.50+0.14*sin(1.5*PI*on/${N}))':y='(ih-ih/zoom)*(0.54-0.10*on/${N})':d=${N}:s=1080x1920:fps=${fps}`;
}

function formatParagraphWithHighlight(text, highlightPhrase, enableHighlight, accentColor) {
  const raw = String(text || '');
  if (!enableHighlight || !highlightPhrase || highlightPhrase.length < 4) {
    return escapeHtml(raw).replace(/\n/g, '<br>');
  }
  const idx = raw.indexOf(highlightPhrase);
  if (idx === -1) return escapeHtml(raw).replace(/\n/g, '<br>');
  const before = escapeHtml(raw.slice(0, idx)).replace(/\n/g, '<br>');
  const mid = escapeHtml(raw.slice(idx, idx + highlightPhrase.length)).replace(/\n/g, '<br>');
  const after = escapeHtml(raw.slice(idx + highlightPhrase.length)).replace(/\n/g, '<br>');
  return `${before}<span class="hl-span" style="color:${accentColor};background:rgba(243,217,139,0.14);padding:2px 8px;border-radius:8px;font-weight:600;">${mid}</span>${after}`;
}

// =========================================================
// เรนเดอร์หน้าบทความ Editorial 5 สไตล์ (แยกเลเยอร์ Beat 1 / Beat 2 / Beat 3 สำหรับ Progressive Focus Pull)
// layer: 'chrome' | 'beat1' | 'beat2' | 'beat3' | 'all'
// =========================================================
// หน้าปก Reels สูตรคลิป 193 วิว: พาดหัวใหญ่ 1-2 บรรทัดกลางจอ Safe Zone 1:1 ชัดทั้งบน Grid และแท็บ Reels
function buildReelStopScrollCoverHtml({ essayData, grade, fontFamily, brandName, logoDataUri, coverBgUri }) {
  const safeBrand = escapeHtml(`${brandName}  —  DEAR LIFE.`);
  const kicker = escapeHtml(essayData.kicker || 'DEAR LIFE.');
  const headline = escapeHtml(essayData.headline || '').replace(/\n/g, '<br>');
  const teaser = escapeHtml(essayData.closing || '').replace(/\n/g, '<br>');
  const fontStack = `'${fontFamily}', 'Prompt', 'Plus Jakarta Sans', sans-serif`;
  const hLen = String(essayData.headline || '').replace(/\s+/g, '').length;
  const headSize = hLen <= 22 ? '64px' : hLen <= 38 ? '56px' : '48px';

  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8" />
  <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px; height: 1920px; background: ${grade.fallbackBg};
      color: #FAF6EE; font-family: ${fontStack}; overflow: hidden; position: relative;
    }
    .cover-bg { position: absolute; inset: 0; }
    .cover-bg img { width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter} blur(2px); transform: scale(1.04); }
    .cover-shade {
      position: absolute; inset: 0;
      background:
        radial-gradient(ellipse at 50% 50%, rgba(8,10,14,0.68) 0%, rgba(8,10,14,0.44) 55%, rgba(8,10,14,0.84) 100%),
        linear-gradient(180deg, rgba(6,8,12,0.52) 0%, rgba(6,8,12,0.28) 50%, rgba(6,8,12,0.84) 100%);
    }
    .safe-box {
      position: absolute; top: 440px; bottom: 440px; left: 120px; right: 120px;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; gap: 28px;
      background: rgba(10,12,16,0.34);
      border: 1.5px solid rgba(242,201,125,0.26);
      border-radius: 34px; padding: 56px 52px;
      box-shadow: 0 28px 80px rgba(0,0,0,0.45);
    }
    .logo-wrap {
      width: 68px; height: 68px; border-radius: 18px; overflow: hidden; background: #f5f0e6;
      border: 1.5px solid rgba(255,255,255,0.45); box-shadow: 0 8px 24px rgba(0,0,0,0.45);
    }
    .logo-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .kicker {
      font-family: 'Prompt', sans-serif; font-size: 24px; font-weight: 500;
      letter-spacing: 0.14em; color: ${grade.accent};
      padding: 6px 20px; border-radius: 999px;
      background: rgba(242,201,125,0.12); border: 1px solid rgba(242,201,125,0.30);
    }
    .headline {
      font-size: ${headSize}; font-weight: 700; line-height: 1.42;
      color: ${grade.subtitleColor}; max-width: 740px;
      text-shadow: 0 5px 24px rgba(0,0,0,0.92);
    }
    .rule { width: 76px; height: 3.5px; border-radius: 999px; background: ${grade.accent}; }
    .teaser {
      font-family: 'Prompt', sans-serif; font-size: 26px; font-weight: 400; line-height: 1.55;
      color: rgba(250,246,238,0.84); max-width: 700px;
      text-shadow: 0 2px 14px rgba(0,0,0,0.90);
    }
    .brand-foot {
      font-family: 'Prompt', sans-serif; font-size: 20px; font-weight: 500;
      letter-spacing: 0.16em; color: rgba(250,243,227,0.62); margin-top: 6px;
    }
  </style></head><body>
    ${coverBgUri ? `<div class="cover-bg"><img src="${coverBgUri}" alt="" /><div class="cover-shade"></div></div>` : '<div class="cover-shade"></div>'}
    <div class="safe-box">
      <div class="logo-wrap"><img src="${logoDataUri}" alt="Logo" /></div>
      <div class="kicker">${kicker}</div>
      <div class="headline">${headline}</div>
      <div class="rule"></div>
      ${teaser ? `<div class="teaser">${teaser}</div>` : ''}
      <div class="brand-foot">${safeBrand}</div>
    </div>
  </body></html>`;
}

function buildEditorialEssayLayerHtml({
  layoutStyle, essayData, grade, fontFamily, brandName, logoDataUri,
  layer = 'all', blurred = false, withCoverBg = null, badgeText = ''
}) {
  const safeBrandFooter = escapeHtml(`${brandName}  •  DEAR LIFE.`);
  const kicker = escapeHtml(essayData.kicker || '');
  const headline = escapeHtml(essayData.headline || '').replace(/\n/g, '<br>');
  const p1Raw = essayData.paragraphs?.[0] || '';
  const p2Raw = essayData.paragraphs?.[1] || '';
  const closing = escapeHtml(essayData.closing || '').replace(/\n/g, '<br>');

  const isHighlightMode = layoutStyle.id === 'highlight-insight';
  const p1Html = formatParagraphWithHighlight(p1Raw, essayData.highlightPhrase, isHighlightMode, grade.accent);
  const p2Html = formatParagraphWithHighlight(p2Raw, essayData.highlightPhrase, isHighlightMode, grade.accent);

  const fontStack = `'${fontFamily}', 'Prompt', 'Plus Jakarta Sans', sans-serif`;
  const isLetterbox = layoutStyle.id === 'cinema-essay';
  const isFrosted = layoutStyle.id === 'frosted-letter' || layoutStyle.id === 'editorial-center-card';
  const isLeftAligned = layoutStyle.id === 'editorial-magazine' || layoutStyle.id === 'frosted-letter' || layoutStyle.id === 'highlight-insight';

  const totalChars = (essayData.headline || '').length + p1Raw.length + p2Raw.length + (essayData.closing || '').length;
  const bodyFontSize = totalChars > 300 ? '33px' : totalChars > 210 ? '36px' : totalChars > 140 ? '39px' : '42px';
  const headFontSize = totalChars > 260 ? '46px' : '52px';

  const showChrome = layer === 'all' || layer === 'chrome';
  const showBeat1 = layer === 'all' || layer === 'beat1';
  const showBeat2 = layer === 'all' || layer === 'beat2';
  const showBeat3 = layer === 'all' || layer === 'beat3';

  const stageStyle = isLetterbox
    ? 'top: 320px; bottom: 390px; justify-content: center; padding: 0 115px;'
    : 'top: 280px; bottom: 390px; justify-content: center; padding: 0 120px 0 96px;';

  const blurCss = blurred ? 'filter: blur(11px); opacity: 0.90; transform: scale(1.015);' : '';

  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8" />
  <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px; height: 1920px;
      background: ${withCoverBg ? (isLetterbox ? '#070709' : grade.fallbackBg) : 'transparent'} !important;
      color: #FAF6EE; font-family: ${fontStack}; overflow: hidden; position: relative;
    }
    .cover-bg { position: absolute; left: 0; right: 0; top: ${isLetterbox ? '260px' : '0px'}; height: ${isLetterbox ? '1400px' : '1920px'}; overflow: hidden; }
    .cover-bg img { width: 100%; height: 100%; object-fit: cover; filter: ${grade.filter} blur(2.5px); transform: scale(1.04); }
    .cover-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(6,8,12,0.44) 0%, rgba(6,8,12,0.56) 48%, rgba(6,8,12,0.84) 100%); }
    .ig-top-logo {
      position: absolute; top: ${isLetterbox ? '155px' : '168px'};
      ${isLeftAligned ? 'left: 96px;' : 'left: 50%; transform: translateX(-50%);'}
      width: 64px; height: 64px; border-radius: 17px; overflow: hidden; background: #f5f0e6;
      border: 1.5px solid rgba(255,255,255,0.45); box-shadow: 0 10px 26px rgba(0,0,0,0.45); opacity: 0.92;
      visibility: ${showChrome ? 'visible' : 'hidden'};
    }
    .ig-top-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ig-top-brand {
      position: absolute; top: ${isLetterbox ? '174px' : '188px'}; right: 120px;
      font-family: 'Prompt', sans-serif; font-size: 21px; font-weight: 500;
      letter-spacing: 0.08em; color: rgba(250,243,227,0.72);
      text-shadow: 0 2px 10px rgba(0,0,0,0.75);
      display: ${isLeftAligned ? 'block' : 'none'};
      visibility: ${showChrome ? 'visible' : 'hidden'};
    }
    .essay-stage {
      position: absolute; left: 0; right: 0; ${stageStyle}
      display: flex; flex-direction: column;
    }
    .essay-card {
      width: 100%; display: flex; flex-direction: column;
      text-align: ${isLeftAligned ? 'left' : 'center'}; gap: 24px;
      ${isFrosted
        ? `background: rgba(12, 14, 20, ${showChrome ? '0.52' : '0'}); border: ${showChrome ? '1.5px solid rgba(242,201,125,0.24)' : '1.5px solid transparent'}; border-radius: 32px; padding: 48px 50px; box-shadow: ${showChrome ? '0 26px 70px rgba(0,0,0,0.45)' : 'none'};`
        : isLeftAligned
          ? `border-left: ${showChrome ? `4px solid ${grade.accent}` : '4px solid transparent'}; padding-left: 32px;`
          : ''}
    }
    .beat1 { display: flex; flex-direction: column; gap: 14px; visibility: ${showBeat1 ? 'visible' : 'hidden'}; ${showBeat1 ? blurCss : ''} }
    .kicker {
      font-family: 'Prompt', sans-serif; font-size: 22px; font-weight: 500;
      letter-spacing: 0.14em; color: ${grade.accent}; opacity: 0.94;
      text-shadow: 0 2px 12px rgba(0,0,0,0.85);
    }
    .headline {
      font-size: ${headFontSize}; font-weight: 700; line-height: 1.40;
      color: ${grade.subtitleColor};
      text-shadow: 0 4px 20px rgba(0,0,0,0.92), 0 0 28px rgba(0,0,0,0.62);
    }
    .rule { width: 72px; height: 3px; border-radius: 999px; background: ${grade.accent}; opacity: 0.88; margin: ${isLeftAligned ? '4px 0 0' : '4px auto 0'}; }
    .beat2 { visibility: ${showBeat2 ? 'visible' : 'hidden'}; ${showBeat2 ? blurCss : ''} }
    .beat3 { display: flex; flex-direction: column; gap: 20px; visibility: ${showBeat3 ? 'visible' : 'hidden'}; ${showBeat3 ? blurCss : ''} }
    .para {
      font-size: ${bodyFontSize}; font-weight: 400; line-height: 1.74;
      color: rgba(250, 246, 238, 0.96);
      text-shadow: 0 3px 16px rgba(0,0,0,0.92), 0 0 24px rgba(0,0,0,0.60);
      word-break: break-word;
    }
    .closing {
      font-family: 'Prompt', sans-serif; font-size: 26px; font-weight: 500;
      line-height: 1.58; color: ${grade.accent}; padding-top: 6px;
      text-shadow: 0 3px 14px rgba(0,0,0,0.90);
    }
    .ig-bottom-brand {
      position: absolute; left: 0; right: 0; bottom: 335px;
      text-align: center; font-family: 'Prompt', sans-serif; font-size: 20px; font-weight: 400;
      letter-spacing: 0.16em; color: rgba(250,243,227,0.56);
      text-shadow: 0 2px 10px rgba(0,0,0,0.82);
      visibility: ${showChrome ? 'visible' : 'hidden'};
    }
  </style></head><body>
    ${withCoverBg ? `<div class="cover-bg"><img src="${withCoverBg}" alt="" /><div class="cover-shade"></div></div>` : ''}
    <div class="ig-top-logo"><img src="${logoDataUri}" alt="Logo" /></div>
    <div class="ig-top-brand">${escapeHtml(brandName)}</div>
    <div class="essay-stage">
      <div class="essay-card">
        <div class="beat1">
          ${kicker ? `<div class="kicker">${kicker}</div>` : ''}
          <div class="headline">${headline}</div>
          <div class="rule"></div>
        </div>
        <div class="beat2"><p class="para">${p1Html}</p></div>
        ${(p2Raw || closing) ? `<div class="beat3">
          ${p2Raw ? `<p class="para">${p2Html}</p>` : ''}
          ${closing ? `<div class="closing">— ${closing}</div>` : ''}
        </div>` : ''}
      </div>
    </div>
    <div class="ig-bottom-brand">${safeBrandFooter}</div>
  </body></html>`;
}

// =========================================================
// V7 EDITORIAL LIVING CINEMA RENDERER (2-Stage FFmpeg)
// 1 บทความต่อเนื่อง + 1 ฉากหลังเคลื่อนไหวสมจริง (Rack Focus + ลำแสงแดด + หมอกลอย + Parallax 2 ระยะ)
// =========================================================
async function renderEditorialCinemaReelMp4({
  page, layoutStyle, writingStyle, lengthTier, themeId, moodKey, bgPhoto, grade, essayData,
  fontFamily, brandName, logoDataUri, audioMode, ambience, customMusicTracks, customVideoLoops,
  usedBgKeys7d, reelIndex, daySeed
}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dearlife-v7-reel-'));
  const baseMp4 = path.join(tmpDir, 'base.mp4');
  const outMp4 = path.join(tmpDir, 'reel.mp4');
  const fps = REEL_FPS;

  try {
    // 1) สร้างเสียงพากย์ทีละจังหวะพร้อมเว้นลมหายใจจริง (ถ้าเป็นโหมด voiceover) + ซิงก์เวลาขึ้นข้อความ
    let voSegments = [];
    let voTotalDuration = 0;
    let beatStartSec = { 1: 0.45, 2: 1.55, 3: lengthTier.id === 'long' ? 4.8 : 4.0 };
    const isVoMode = String(audioMode || '').startsWith('voiceover');
    const voGender = audioMode === 'voiceover-male' ? 'male' : 'female';
    let voProfile = getVoiceProfileForTheme(themeId, voGender);
    let voiceLabel = 'ไม่มีเสียงคนพูด (Music + Ambience)';
    let voiceEngine = 'none';

    if (isVoMode) {
      const voRes = await synthesizeBeatSyncedEssayVoiceover(essayData, tmpDir, themeId, daySeed + reelIndex, voGender);
      voSegments = voRes.segments || [];
      voTotalDuration = voRes.totalDuration || 0;
      voProfile = voRes.profile || voProfile;
      if (voSegments.length > 0) {
        beatStartSec = voRes.beatStartSec;
        voiceLabel = voRes.voiceLabel;
        voiceEngine = voRes.engine;
      } else {
        console.warn('⚠️ Voiceover unavailable this run, falling back gracefully to Music + Ambience.');
      }
    }

    // คำนวณความยาวคลิปจริงแบบไดนามิก (สูงสุด 120 วิ) ไม่มีวันตัดจบก่อนอ่านข้อความหมด!
    // จบเสียงคำสุดท้าย + พักอ่านข้อความเต็ม ~2 วิ + ค่อยๆ เฟดเอาท์ดนตรีและภาพอย่างละมุน
    const hasVo = voSegments.length > 0;
    const clipDurationSec = hasVo && voTotalDuration > 1
      ? Math.max(lengthTier.targetSec, Math.min(120, Math.ceil(voTotalDuration + 2.8)))
      : lengthTier.targetSec;
    const durStr = String(clipDurationSec);
    const fadeOutStart = Math.max(1, clipDurationSec - 0.90).toFixed(2);
    const musicFadeStart = Math.max(1, clipDurationSec - 2.20).toFixed(2);

    // 2) เตรียมพื้นหลังเคลื่อนไหวจริง (วิดีโอจากคลังผู้ใช้งาน / Pixabay / Pexels หรือ 2.5D Living Scene)
    const livingVideo = await resolveLivingBackgroundVideo(moodKey, tmpDir, customVideoLoops, usedBgKeys7d);
    const bgFile = path.join(tmpDir, 'bg.jpg');
    let coverBgUri = bgPhoto?.dataUri || null;

    if (livingVideo) {
      const thumbPath = path.join(tmpDir, 'vid_cover.jpg');
      try {
        await execFileAsync('ffmpeg', [
          '-y', '-ss', '1', '-i', livingVideo.videoPath, '-vframes', '1',
          '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', thumbPath
        ], { timeout: 30000 });
        if (fs.existsSync(thumbPath)) {
          coverBgUri = `data:image/jpeg;base64,${fs.readFileSync(thumbPath).toString('base64')}`;
        }
      } catch {}
    } else {
      await page.setViewportSize({ width: 1080, height: 1920 });
      await page.setContent(buildLivingSceneBgHtml({ photoDataUri: bgPhoto?.dataUri, grade }), { waitUntil: 'domcontentloaded' });
      await waitForPageAssets(page, []);
      await page.screenshot({ path: bgFile, type: 'jpeg', quality: 92 });
    }

    // 3) เรนเดอร์เลเยอร์บรรยากาศสมจริง (หมอกลอย + ลำแสงแดด + Parallax 2 ระยะความลึก)
    const mistPath = path.join(tmpDir, 'mist.png');
    await page.setViewportSize({ width: 2160, height: 1920 });
    await page.setContent(buildDriftingMistLayerHtml({ bokehColor: grade.bokehColor }));
    await page.screenshot({ path: mistPath, type: 'png', omitBackground: true });

    const raysPath = path.join(tmpDir, 'sunrays.png');
    await page.setViewportSize({ width: 1600, height: 2200 });
    await page.setContent(buildVolumetricRaysLayerHtml({ leakColor: grade.leakColor }));
    await page.screenshot({ path: raysPath, type: 'png', omitBackground: true });

    const fxFarPath = path.join(tmpDir, 'fx_far.png');
    const fxNearPath = path.join(tmpDir, 'fx_near.png');
    if (ambience.visualFx === 'rain') {
      await page.setViewportSize({ width: 1080, height: 3840 });
      await page.setContent(buildParallaxRainLayerHtml({ depth: 'far' }));
      await page.screenshot({ path: fxFarPath, type: 'png', omitBackground: true });
      await page.setContent(buildParallaxRainLayerHtml({ depth: 'near' }));
      await page.screenshot({ path: fxNearPath, type: 'png', omitBackground: true });
    } else {
      await page.setViewportSize({ width: 1600, height: 2600 });
      await page.setContent(buildParallaxBokehLayerHtml({ bokehColor: grade.bokehColor, depth: 'far' }));
      await page.screenshot({ path: fxFarPath, type: 'png', omitBackground: true });
      await page.setContent(buildParallaxBokehLayerHtml({ bokehColor: grade.bokehColor, depth: 'near' }));
      await page.screenshot({ path: fxNearPath, type: 'png', omitBackground: true });
    }

    // 4) เรนเดอร์เลเยอร์บทความ Editorial 3 จังหวะต่อเนื่อง (Chrome + Beat 1 Title + Beat 2 Para 1 + Beat 3 Para 2/Closing)
    await page.setViewportSize({ width: 1080, height: 1920 });
    const chromePath = path.join(tmpDir, 'chrome.png');
    const b1SharpPath = path.join(tmpDir, 'b1_sharp.png');
    const b2BlurPath = path.join(tmpDir, 'b2_blur.png');
    const b2SharpPath = path.join(tmpDir, 'b2_sharp.png');
    const b3BlurPath = path.join(tmpDir, 'b3_blur.png');
    const b3SharpPath = path.join(tmpDir, 'b3_sharp.png');

    const renderTextLayer = async (layerName, blurredFlag, outFile) => {
      await page.setContent(
        buildEditorialEssayLayerHtml({
          layoutStyle, essayData, grade, fontFamily, brandName, logoDataUri,
          layer: layerName, blurred: blurredFlag
        }),
        { waitUntil: 'domcontentloaded' }
      );
      await waitForPageAssets(page, [fontFamily, 'Prompt']);
      await page.screenshot({ path: outFile, type: 'png', omitBackground: true });
    };

    await renderTextLayer('chrome', false, chromePath);
    await renderTextLayer('beat1', false, b1SharpPath);
    await renderTextLayer('beat2', true, b2BlurPath);
    await renderTextLayer('beat2', false, b2SharpPath);

    const hasBeat3 = Boolean((essayData.paragraphs && essayData.paragraphs[1]) || essayData.closing);
    if (hasBeat3) {
      await renderTextLayer('beat3', true, b3BlurPath);
      await renderTextLayer('beat3', false, b3SharpPath);
    }

    // ภาพหน้าปก Reels (สูตรคลิป 193 วิว: พาดหัวใหญ่กลาง Safe Zone 1:1)
    await page.setContent(
      buildReelStopScrollCoverHtml({
        essayData, grade, fontFamily, brandName, logoDataUri, coverBgUri
      }),
      { waitUntil: 'domcontentloaded' }
    );
    await waitForPageAssets(page, [fontFamily, 'Prompt']);
    const coverBuffer = await page.screenshot({ type: 'jpeg', quality: 92 });

    // 5) STAGE 1 FFmpeg: สร้างฉากหลังเคลื่อนไหวสมจริง (Rack Focus + หมอก + ลำแสงแดด + Parallax 2 ระยะ + Vignette + เกรนฟิล์ม)
    const stage1Inputs = livingVideo
      ? ['-stream_loop', '-1', '-t', durStr, '-i', livingVideo.videoPath]
      : ['-i', bgFile];

    stage1Inputs.push(
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', mistPath,   // 1
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', raysPath,   // 2
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', fxFarPath,  // 3
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', fxNearPath  // 4
    );

    const bgMotionChain = livingVideo
      ? `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,${grade.ffmpegEq},fps=${fps},format=yuv420p[bg_cam]`
      : `[0:v]${buildOrganicLivingCameraFilter(layoutStyle.motion, clipDurationSec, fps)},fps=${fps},format=yuv420p[bg_cam]`;

    const farOverlayExpr = ambience.visualFx === 'rain'
      ? `overlay=x=0:y='-1920+mod(t*720,1920)':shortest=1`
      : `overlay=x='-180-14*t':y='-380+18*t':shortest=1`;

    const nearOverlayExpr = ambience.visualFx === 'rain'
      ? `overlay=x=0:y='-1920+mod(t*1280,1920)':shortest=1`
      : `overlay=x='-360+28*t':y='-180-34*t':shortest=1`;

    const letterboxAfter = layoutStyle.id === 'cinema-essay'
      ? ',drawbox=x=0:y=0:w=iw:h=260:color=black:t=fill,drawbox=x=0:y=1660:w=iw:h=260:color=black:t=fill'
      : '';

    const stage1Filter = [
      bgMotionChain,
      // Real Cinema Rack Focus: เริ่มคลิปคมชัด 1.1 วิ แล้วค่อย ๆ ดึงโฟกัสละลายหลังนุ่ม ๆ รับตัวบทความ
      `[bg_cam]split=2[bg_sharp][bg_blur_src]`,
      `[bg_blur_src]gblur=sigma=${layoutStyle.rackFocusSigma},format=rgba,fade=t=in:st=0.25:d=0.9:alpha=1[bg_soft]`,
      `[bg_sharp]format=rgba[bg_base]`,
      `[bg_base][bg_soft]overlay=0:0:shortest=1[v_rf]`,
      // Drifting Mist + Volumetric Sunrays + Dual-Depth Parallax
      `[1:v]format=rgba[mist]`,
      `[v_rf][mist]overlay=x='-160-20*t':y=0:shortest=1[v_mist]`,
      `[2:v]format=rgba,fade=t=in:st=0.4:d=1.5:alpha=1[rays]`,
      `[v_mist][rays]overlay=x='-260+18*t':y='-100+6*t':shortest=1[v_rays]`,
      `[3:v]format=rgba[fxf]`,
      `[v_rays][fxf]${farOverlayExpr}[v_fxf]`,
      `[4:v]format=rgba[fxn]`,
      `[v_fxf][fxn]${nearOverlayExpr},vignette=angle=PI/5${letterboxAfter},format=yuv420p[vbase]`
    ].join(';');

    await execFileAsync('ffmpeg', [
      '-y',
      ...stage1Inputs,
      '-filter_complex', stage1Filter,
      '-map', '[vbase]',
      '-an',
      '-threads', '0',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-t', durStr,
      baseMp4
    ], { timeout: 360000 });

    // 6) เตรียมเสียงดนตรี + บรรยากาศความยาวตรงกับ clipDurationSec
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
      generateCinemaSoundtrackWav(soundtrackPath, clipDurationSec, ambience.id, reelIndex, false);
    } else {
      musicLabel = generateCinemaSoundtrackWav(soundtrackPath, clipDurationSec, ambience.id, reelIndex, true);
    }

    console.log(`🎵 V7 Editorial Audio -> ${voiceLabel} | ${clipDurationSec}s | Bg=${livingVideo ? livingVideo.sourceLabel : '2.5D Living Cinema'} | Music=${musicLabel} | Ambience=${ambience.label}`);

    // 7) STAGE 2 FFmpeg: Beat 1 คมชัดตั้งแต่เฟรมแรก t=0.00 -> Beat 2 & Beat 3 Progressive Blur-to-Sharp + Studio Sidechain Mastering
    const stage2Inputs = [
      '-i', baseMp4,                                                              // 0
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', chromePath,    // 1
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', b1SharpPath,   // 2
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', b2BlurPath,    // 3
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', b2SharpPath    // 4
    ];

    let nextIdx = 5;
    let b3BlurIdx = null, b3SharpIdx = null;
    if (hasBeat3) {
      stage2Inputs.push(
        '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', b3BlurPath,
        '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', b3SharpPath
      );
      b3BlurIdx = nextIdx++;
      b3SharpIdx = nextIdx++;
    }

    const soundtrackIdx = nextIdx++;
    stage2Inputs.push('-i', soundtrackPath);

    let customMusicIdx = null;
    if (customMusicPath) {
      stage2Inputs.push('-stream_loop', '-1', '-t', durStr, '-i', customMusicPath);
      customMusicIdx = nextIdx++;
    }

    const voInputRefs = [];
    for (const seg of voSegments) {
      stage2Inputs.push('-i', seg.path);
      voInputRefs.push({ idx: nextIdx++, delayMs: seg.delayMs, tempo: seg.tempo || 1.0 });
    }

    const b1Start = '0.00';

    const b2Start = Math.min(clipDurationSec - 6.0, Math.max(1.20, beatStartSec[2] || 1.55)).toFixed(2);
    const b2BlurOut = (parseFloat(b2Start) + 0.45).toFixed(2);
    const b2SharpIn = (parseFloat(b2Start) + 0.25).toFixed(2);

    const b3Start = Math.min(clipDurationSec - 4.2, Math.max(parseFloat(b2Start) + 1.2, beatStartSec[3] || 4.40)).toFixed(2);
    const b3BlurOut = (parseFloat(b3Start) + 0.45).toFixed(2);
    const b3SharpIn = (parseFloat(b3Start) + 0.25).toFixed(2);

    const videoGraph = [
      '[0:v]format=rgba[b0]',
      '[1:v]format=rgba[ch]',
      '[b0][ch]overlay=0:0:shortest=1[v0]',

      // Beat 1: หัวข้อ Hook ปรากฏคมชัดทันทีตั้งแต่เฟรมแรก t=0.00 หยุดนิ้วคนไถฟีดทันที
      '[2:v]format=rgba[b1s]',
      '[v0][b1s]overlay=0:0:shortest=1[v1]',

      // Beat 2: ย่อหน้าแรก (ซิงก์ตรงเสียงอ่าน + Focus Pull อยู่ค้างจนจบคลิป)
      `[3:v]format=rgba,fade=t=in:st=${b2Start}:d=0.45:alpha=1,fade=t=out:st=${b2BlurOut}:d=0.55:alpha=1[b2b]`,
      `[4:v]format=rgba,fade=t=in:st=${b2SharpIn}:d=0.70:alpha=1[b2s]`,
      `[v1][b2b]overlay=x=0:y='24*(1-min(max(t-${b2Start},0)/1.0,1))':shortest=1[v2a]`,
      `[v2a][b2s]overlay=x=0:y='24*(1-min(max(t-${b2Start},0)/1.0,1))':shortest=1[v2]`
    ];

    if (hasBeat3) {
      videoGraph.push(
        `[${b3BlurIdx}:v]format=rgba,fade=t=in:st=${b3Start}:d=0.45:alpha=1,fade=t=out:st=${b3BlurOut}:d=0.55:alpha=1[b3b]`,
        `[${b3SharpIdx}:v]format=rgba,fade=t=in:st=${b3SharpIn}:d=0.75:alpha=1[b3s]`,
        `[v2][b3b]overlay=x=0:y='24*(1-min(max(t-${b3Start},0)/1.0,1))':shortest=1[v3a]`,
        `[v3a][b3s]overlay=x=0:y='24*(1-min(max(t-${b3Start},0)/1.0,1))':shortest=1,fade=t=out:st=${fadeOutStart}:d=0.85,format=yuv420p[vout]`
      );
    } else {
      videoGraph.push(
        `[v2]fade=t=out:st=${fadeOutStart}:d=0.85,format=yuv420p[vout]`
      );
    }

    // STUDIO CINEMA AUDIO MASTERING + AUTO SIDECHAIN DUCKING (Beat-Synced Multi-Segment)
    const audioGraph = [];

    if (customMusicIdx !== null) {
      audioGraph.push(
        `[${soundtrackIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,volume=0.45[ambbed]`,
        `[${customMusicIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.2,afade=t=out:st=${musicFadeStart}:d=2.0,volume=0.72[musbed]`,
        `[ambbed][musbed]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[bgm_full]`
      );
    } else {
      audioGraph.push(
        `[${soundtrackIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,lowpass=f=3800,volume=${hasVo ? 0.84 : 0.96}[bgm_full]`
      );
    }

    if (!hasVo) {
      audioGraph.push(`[bgm_full]alimiter=limit=0.93[aout]`);
    } else {
      const segLabels = [];
      for (let k = 0; k < voInputRefs.length; k++) {
        const { idx, delayMs, tempo } = voInputRefs[k];
        const tempoChain = tempo && Math.abs(tempo - 1.0) > 0.005 ? `,atempo=${tempo.toFixed(2)}` : '';
        audioGraph.push(
          `[${idx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo${tempoChain},afade=t=in:st=0:d=0.04,adelay=${delayMs}|${delayMs},apad=whole_dur=${durStr},atrim=0:${durStr},asetpts=PTS-STARTPTS[voseg${k}]`
        );
        segLabels.push(`[voseg${k}]`);
      }

      const voCombine = segLabels.length === 1
        ? `${segLabels[0]}anull[vo_raw]`
        : `${segLabels.join('')}amix=inputs=${segLabels.length}:duration=first:dropout_transition=0:normalize=0[vo_raw]`;

      audioGraph.push(
        voCombine,
        `[vo_raw]${voProfile.eqChain},acompressor=threshold=-18dB:ratio=3:attack=8:release=120:makeup=3,aecho=0.88:0.9:26:0.07,volume=1.28,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[vo_out][vo_sc]`,
        `[bgm_full][vo_sc]sidechaincompress=threshold=0.022:ratio=6:attack=25:release=480:makeup=1[bgm_ducked]`,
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
      '-threads', '0',
      '-c:v', 'libx264',
      '-preset', 'superfast',
      '-tune', 'fastdecode',
      '-crf', '23',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      '-t', durStr,
      outMp4
    ], { timeout: 360000 });

    const videoBuffer = fs.readFileSync(outMp4);
    return {
      videoBuffer,
      coverBuffer,
      clipDurationSec,
      trackLabel: `${musicLabel} + ${ambience.label}`,
      voiceLabel,
      hasVo,
      voiceEngine,
      voiceGenderLabel: voProfile.genderLabel,
      voiceMoodLabel: voProfile.label
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}


// =========================================================
// V8.0 TIKTOK INDIE FILM ENGINE (2 Photos + 2 Videos/Day)
// แรงบันดาลใจสไตล์ฟิล์มหม่น-อินดี้ มินิมอล อ่านง่าย หยุดนิ้วบน TikTok
// - Slot 12: ภาพชุดแบ่งช่องฟิล์ม (2-Panel Split / 3-Panel Stack / 2x2 Grid)
// - Slot 13: ภาพฟิล์มเดี่ยว 9:16 คำคมสั้น + ซับอังกฤษมินิมอลด้านล่าง
// - Slot 14: คลิปวิดีโอ Monologue พูดคุยจริงใจสไตล์พอดแคสต์/วิทยุอุ่นๆ + ซับ 1 บรรทัดทีละท่อน
// - Slot 15: คลิปวิดีโอ Moody Film Cinema สั้น 12-16 วิ (ลงได้เลย หรือเปลี่ยนเพลงฮิตใน TikTok ง่ายมาก)
// =========================================================
const TIKTOK_PHOTO_LAYOUTS = ['split2', 'stack3', 'grid4'];

async function generateTikTokPhotoWithGemini(layoutType, theme, recentSamples, brandName) {
  const avoidList = recentSamples.slice(0, 10).map((t, i) => `${i + 1}. ${t.slice(0, 65)}`).join('\n');
  let spec = '';
  let jsonShape = '';

  if (layoutType === 'split2') {
    spec = 'สร้างข้อความแบ่ง 2 ท่อนสำหรับภาพแบ่งครึ่งบน-ล่าง (สไตล์เพจฟิล์มอินดี้ เช่น ท่อนบน: "สถานที่ที่ไม่มีใครรู้จักเรา" / ท่อนล่าง: "กลับทำให้เราเป็นตัวเองมากที่สุด" หรือ "อย่างที่ผู้ใหญ่เคยกล่าวไว้.." / "โตขึ้นเดี๋ยวก็รู้เอง") สั้น กระชับ กินใจ ท่อนละ 4-10 คำ';
    jsonShape = `{
  "title": "ชื่อธีมสั้นๆ 3-5 คำ",
  "lines": ["ประโยคท่อนบนสั้นๆ", "ประโยคท่อนล่างหักมุมหรือกินใจ"],
  "sub_en": "Short poetic English line (optional, 4-8 words)",
  "caption": "แคปชัน TikTok สั้นๆ จริงใจ 1-2 บรรทัด ชวนคอมเมนต์เบาๆ",
  "hashtags": "#สตอรี่ความรู้สึก #ข้อคิดชีวิต #วันว่างๆ #เขียนถึงชีวิต #TikTokฮีลใจ"
}`;
  } else if (layoutType === 'stack3') {
    spec = 'สร้างคำ 3 ขั้นตอนสำหรับภาพซ้อน 3 ช่อง (เช่น ["ทบทวน", "ตั้งหลัก", "เริ่มใหม่..."] หรือ ["เหนื่อยก็พัก", "หายแล้วค่อยเดิน", "ไม่ต้องรีบ..."]) สั้น คม ทรงพลัง ช่องละ 1-4 คำ';
    jsonShape = `{
  "title": "ชื่อธีมสั้นๆ 3-5 คำ",
  "lines": ["คำสั้นช่องบน 1-4 คำ", "คำสั้นช่องกลาง 1-4 คำ", "คำสั้นช่องล่าง 1-4 คำ"],
  "sub_en": "Short English subtitle (3-6 words)",
  "caption": "แคปชัน TikTok สั้นๆ อบอุ่น 1-2 บรรทัด",
  "hashtags": "#สตอรี่ความรู้สึก #ฮีลใจ #เตือนสติ #เขียนถึงชีวิต #ฟีดเถอะ"
}`;
  } else if (layoutType === 'grid4') {
    spec = 'สร้างคำ 4 ช่องสำหรับภาพตาราง 2x2 (เช่น ["บางสิ่ง", "จบลง", "บางสิ่ง...", "เริ่มใหม่"] หรือ ["ยอมรับ", "ปล่อยวาง", "เข้าใจ", "เติบโต"]) ช่องละ 1-3 คำ เรียงจังหวะเหมือนบทกวีสั้น + ประโยคขยายจิ๋ว 1 บรรทัด';
    jsonShape = `{
  "title": "ชื่อธีมสั้นๆ 3-5 คำ",
  "lines": ["คำช่อง 1", "คำช่อง 2", "คำช่อง 3", "คำช่อง 4"],
  "sub_note": "ประโยคขยายสั้นๆ 3-6 คำ (เช่น ฉันเรียกมันว่าการเติบโต..)",
  "caption": "แคปชัน TikTok สั้นๆ อบอุ่น 1-2 บรรทัด",
  "hashtags": "#สตอรี่ความรู้สึก #ข้อคิดชีวิต #ฮีลใจ #เขียนถึงชีวิต #คำคม"
}`;
  } else {
    spec = 'สร้างคำคม/ประโยคความรู้สึกสั้นๆ สำหรับภาพฟิล์มเดี่ยว 9:16 มินิมอล (1-2 บรรทัด สั้นกระชับไม่เกิน 14 คำ เช่น "ปีหน้าฉันจะทำทุกอย่างเพื่อตัวเอง..." หรือ "บางทีการไม่ต้องพยายามเป็นใครเลย คือความสุขที่เงียบที่สุด") พร้อมคำแปลอังกฤษสั้นๆ ด้านล่าง';
    jsonShape = `{
  "title": "ชื่อธีมสั้นๆ 3-5 คำ",
  "lines": ["ประโยคหลักภาษาไทยสั้นๆ 1-2 บรรทัด"],
  "sub_en": "CLEAN ENGLISH TRANSLATION IN UPPERCASE",
  "caption": "แคปชัน TikTok สั้นๆ 1-2 บรรทัดพร้อมอิโมจิ 1-2 ตัว",
  "hashtags": "#สตอรี่ความรู้สึก #เขียนถึงชีวิต #ฮีลใจ #คำคมชีวิต #TikTokThailand"
}`;
  }

  const prompt = `คุณคือครีเอเตอร์สายฟิล์มอินดี้บน TikTok ชื่อช่อง "${brandName}" (สไตล์ภาพฟิล์มธรรมชาติหม่นๆ อุ่นๆ แบบเพจวันว่างๆ)
หมวดหมู่: ${theme.label}
โจทย์: ${spec}
ห้ามซ้ำกับข้อความล่าสุด:
${avoidList || '(ยังไม่มี)'}
กฎ: ใช้ภาษาพูดที่จริงใจ ธรรมชาติ ไม่ดูเป็นคำคมเก่าๆ ไม่ใส่อีโมจิใน lines ตอบกลับเป็น JSON เท่านั้น:
${jsonShape}`;

  const parsed = await callGeminiRaw(prompt);
  const lines = Array.isArray(parsed?.lines)
    ? parsed.lines.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  if (lines.length === 0) throw new Error('Invalid TikTok photo JSON');

  return {
    title: String(parsed.title || theme.label).trim(),
    lines,
    sub_en: String(parsed.sub_en || '').trim(),
    sub_note: String(parsed.sub_note || '').trim(),
    caption: String(parsed.caption || lines.join(' ')).trim(),
    hashtags: String(parsed.hashtags || '#สตอรี่ความรู้สึก #เขียนถึงชีวิต #ฮีลใจ #ข้อคิดชีวิต').trim()
  };
}

async function generateTikTokVideoScriptWithGemini(videoKind, theme, recentSamples, brandName, gender = 'male') {
  const avoidList = recentSamples.slice(0, 10).map((t, i) => `${i + 1}. ${t.slice(0, 65)}`).join('\n');

  if (videoKind === 'monologue') {
    const speakerStyle = gender === 'male'
      ? 'ผู้ชายพูดคุยเปิดใจแบบเป็นกันเองและจริงใจ (ใช้ภาษาพูดธรรมชาติเหมือนคุยกับเพื่อนสนิทหรือเล่าในรายการพอดแคสต์กลางคืน เช่น ผม / นะครับ / ว่ะ แบบสุภาพอบอุ่นไม่หยาบคาย)'
      : 'ผู้หญิงพูดคุยเปิดใจแบบอบอุ่นเป็นกันเอง (ใช้ภาษาพูดธรรมชาติเหมือนเพื่อนคุยกันตอนดึก เช่น เรา / นะคะ / เคยเป็นไหม)';

    const prompt = `คุณคือครีเอเตอร์ TikTok สายเล่าเรื่องชีวิตและพอดแคสต์ฟิล์มอินดี้ ช่อง "${brandName}"
หมวดหมู่: ${theme.label}
สไตล์ผู้พูด: ${speakerStyle}
ตัวอย่างอารมณ์ที่ต้องการ: เปิดประโยคแรกให้หยุดนิ้วทันที (Hook ภายใน 2 วิ เช่น "โตขึ้นเรื่อยๆ แล้วถึงรู้ว่าสิ่งที่น่ากลัวที่สุดไม่ใช่ความมืดหรอก แต่คือเวลาที่เดินไม่เคยรอใคร") แล้วเล่าต่ออีก 4-5 ท่อนสั้นๆ ที่ฟังแล้วจุกอกหรืออบอุ่นใจ

กฎสำคัญ:
1. ห้ามซ้ำกับข้อความล่าสุด:
${avoidList || '(ยังไม่มี)'}
2. แบ่งบทพูดเป็น "phrases" จำนวน 5-6 ท่อนสั้นๆ (ท่อนละ 8-18 คำ) เพื่อนำไปขึ้นซับไตเติ้ลทีละบรรทัดกลางจอแบบหนังอินดี้
3. ห้ามมีคำสั่งระบบหรือคำอธิบายน้ำเสียงใน phrases ให้มีเฉพาะคำพูดจริงที่จะออกเสียงเท่านั้น
4. ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "ชื่อคลิปสั้นๆ 3-6 คำ",
  "phrases": [
    "ท่อนที่ 1 (Hook หยุดนิ้วทันที)",
    "ท่อนที่ 2 (เล่าความจริงที่คนดูเคยเจอ)",
    "ท่อนที่ 3 (ขยี้ความรู้สึกแบบเรียบง่าย)",
    "ท่อนที่ 4 (มุมมองที่ทำให้สะอึกหรือเข้าใจชีวิต)",
    "ท่อนที่ 5 (ประโยคปิดท้ายให้คนกดเซฟ/แชร์)"
  ],
  "caption": "แคปชัน TikTok สั้นๆ 1-3 บรรทัด ชวนคนดูคอมเมนต์เล่าเรื่องตัวเอง",
  "hashtags": "#สตอรี่ความรู้สึก #ข้อคิดชีวิต #พอดแคสต์ชีวิต #เขียนถึงชีวิต #ฮีลใจ"
}`;

    const parsed = await callGeminiRaw(prompt);
    const phrases = Array.isArray(parsed?.phrases)
      ? parsed.phrases.map((s) => cleanNarrationSegment(s)).filter(Boolean)
      : [];
    if (phrases.length < 3) throw new Error('Invalid TikTok monologue JSON');
    return {
      title: String(parsed.title || theme.label).trim(),
      phrases: phrases.slice(0, 6),
      sub_en: '',
      caption: String(parsed.caption || phrases[0]).trim(),
      hashtags: String(parsed.hashtags || '#สตอรี่ความรู้สึก #ข้อคิดชีวิต #เขียนถึงชีวิต #ฮีลใจ').trim()
    };
  }

  // Silent / Lo-Fi Moody Cinema Clip (2-3 crisp minimal beats)
  const prompt = `คุณคือครีเอเตอร์ TikTok สายฟิล์มมู้ดอินดี้ ช่อง "${brandName}"
หมวดหมู่: ${theme.label}
โจทย์: สร้างบทซับไตเติ้ลหนังอินดี้สั้น 3 ท่อน สำหรับคลิปความยาว 14 วินาที (ไม่มีเสียงคนพูด เน้นภาพธรรมชาติหม่นๆ + เพลงคลอ)
ตัวอย่างจังหวะ: ท่อน 1 ("ขว้างทิ้งก็ได้นะ...") -> ท่อน 2 ("ของบางอย่างมันหนักเกินไป...") -> ท่อน 3 ("เราถือไว้ตลอดไปไม่ได้หรอก")
ห้ามซ้ำกับข้อความล่าสุด:
${avoidList || '(ยังไม่มี)'}
ตอบกลับเป็น JSON เท่านั้น:
{
  "title": "ชื่อคลิปสั้นๆ 3-5 คำ",
  "phrases": ["ท่อนที่ 1 (4-10 คำ)", "ท่อนที่ 2 (5-12 คำ)", "ท่อนที่ 3 ปิดท้ายกินใจ (5-12 คำ)"],
  "sub_en": "Short poetic English line for bottom cinema subtitle",
  "caption": "แคปชัน TikTok สั้นๆ 1-2 บรรทัด (พร้อมโน้ตว่าเปลี่ยนเพลงฮิตใน TikTok ได้)",
  "hashtags": "#สตอรี่ความรู้สึก #ฟิล์มมู้ด #เขียนถึงชีวิต #ฮีลใจ #TikTokThailand"
}`;

  const parsed = await callGeminiRaw(prompt);
  const phrases = Array.isArray(parsed?.phrases)
    ? parsed.phrases.map((s) => cleanNarrationSegment(s)).filter(Boolean)
    : [];
  if (phrases.length < 2) throw new Error('Invalid TikTok mood clip JSON');
  return {
    title: String(parsed.title || theme.label).trim(),
    phrases: phrases.slice(0, 3),
    sub_en: String(parsed.sub_en || '').trim(),
    caption: String(parsed.caption || phrases[0]).trim(),
    hashtags: String(parsed.hashtags || '#สตอรี่ความรู้สึก #เขียนถึงชีวิต #ฮีลใจ #คำคมชีวิต').trim()
  };
}

function buildTikTokFilmPhotoHtml({ layoutType, data, photos, grade, brandName, logoDataUri }) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = data.lines || [];
  const p0 = photos[0]?.dataUri || '';
  const p1 = photos[1]?.dataUri || p0;
  const p2 = photos[2]?.dataUri || p0;
  const p3 = photos[3]?.dataUri || p1;

  const commonCss = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 1080px; height: 1920px; overflow: hidden; background: #090b0e; font-family: 'Prompt', 'Kanit', sans-serif; color: #f6f4ef; }
    .grain { position: fixed; inset: 0; pointer-events: none; opacity: 0.12; background-image: radial-gradient(rgba(255,255,255,0.22) 1px, transparent 0); background-size: 4px 4px; mix-blend-mode: overlay; z-index: 30; }
    .brand-pill { position: fixed; top: 52px; left: 48px; z-index: 45; display: flex; align-items: center; gap: 14px; padding: 10px 22px 10px 12px; border-radius: 999px; background: rgba(10,12,16,0.52); border: 1.5px solid rgba(255,255,255,0.24); backdrop-filter: blur(8px); box-shadow: 0 10px 26px rgba(0,0,0,0.42); }
    .brand-pill img { width: 52px; height: 52px; border-radius: 14px; object-fit: cover; background: #f5f0e6; border: 1px solid rgba(255,255,255,0.35); display: block; }
    .brand-pill-txt { display: flex; flex-direction: column; line-height: 1.15; }
    .brand-pill-name { font-size: 23px; font-weight: 600; color: #ffffff; letter-spacing: 0.03em; }
    .brand-pill-sub { font-size: 13px; font-weight: 500; color: rgba(243,217,139,0.88); letter-spacing: 0.16em; }
    .brand-foot { position: fixed; bottom: 34px; left: 0; right: 0; z-index: 45; text-align: center; font-size: 19px; letter-spacing: 0.16em; color: rgba(255,255,255,0.56); text-shadow: 0 2px 10px rgba(0,0,0,0.9); }
    .panel { position: relative; width: 100%; height: 100%; overflow: hidden; }
    .panel img { width: 100%; height: 100%; object-fit: cover; filter: brightness(0.74) contrast(1.08) saturate(0.84); }
    .panel::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(6,8,12,0.38) 0%, rgba(6,8,12,0.18) 45%, rgba(6,8,12,0.56) 100%); }
    .txt { position: absolute; left: 64px; right: 64px; top: 50%; transform: translateY(-50%); z-index: 10; text-align: center; font-size: 46px; font-weight: 500; line-height: 1.55; color: #f8f6f0; text-shadow: 0 4px 24px rgba(0,0,0,0.92), 0 1px 4px rgba(0,0,0,0.9); }
  `;

  let inner = '';
  if (layoutType === 'split2') {
    inner = `
      <div style="display:grid;grid-template-rows:1fr 1fr;gap:8px;width:1080px;height:1920px;background:#08090c;">
        <div class="panel"><img src="${p0}" /><div class="txt" style="top:54%;">${esc(lines[0] || '')}</div></div>
        <div class="panel"><img src="${p1}" /><div class="txt" style="top:46%;">${esc(lines[1] || '')}</div></div>
      </div>
      ${data.sub_en ? `<div style="position:fixed;bottom:86px;left:64px;right:64px;z-index:40;text-align:center;font-size:23px;letter-spacing:0.14em;color:rgba(255,255,255,0.78);text-shadow:0 2px 12px rgba(0,0,0,0.9);">${esc(data.sub_en)}</div>` : ''}
    `;
  } else if (layoutType === 'stack3') {
    inner = `
      <div style="display:grid;grid-template-rows:1fr 1fr 1fr;gap:8px;width:1080px;height:1920px;background:#08090c;">
        <div class="panel"><img src="${p0}" /><div class="txt" style="font-size:56px;font-weight:600;letter-spacing:0.04em;">${esc(lines[0] || '')}</div></div>
        <div class="panel"><img src="${p1}" /><div class="txt" style="font-size:56px;font-weight:600;letter-spacing:0.04em;">${esc(lines[1] || '')}</div></div>
        <div class="panel"><img src="${p2}" /><div class="txt" style="font-size:56px;font-weight:600;letter-spacing:0.04em;">${esc(lines[2] || '')}</div></div>
      </div>
    `;
  } else if (layoutType === 'grid4') {
    inner = `
      <div style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:8px;width:1080px;height:1920px;background:#08090c;">
        <div class="panel"><img src="${p0}" /><div class="txt" style="font-size:48px;font-weight:600;">${esc(lines[0] || '')}</div></div>
        <div class="panel"><img src="${p1}" /><div class="txt" style="font-size:48px;font-weight:600;">${esc(lines[1] || '')}</div></div>
        <div class="panel"><img src="${p2}" /><div class="txt" style="font-size:48px;font-weight:600;">${esc(lines[2] || '')}</div></div>
        <div class="panel"><img src="${p3}" /><div class="txt" style="font-size:48px;font-weight:600;">${esc(lines[3] || '')}${data.sub_note ? `<div style="margin-top:14px;font-size:24px;font-weight:400;opacity:0.86;">${esc(data.sub_note)}</div>` : ''}</div></div>
      </div>
    `;
  } else {
    inner = `
      <div class="panel" style="width:1080px;height:1920px;">
        <img src="${p0}" style="filter:brightness(0.76) contrast(1.06) saturate(0.86);" />
        <div class="txt" style="top:52%;font-size:44px;padding:0 30px;">${esc(lines[0] || '')}</div>
        ${data.sub_en ? `<div style="position:absolute;bottom:145px;left:64px;right:64px;z-index:20;text-align:center;font-size:24px;font-weight:400;letter-spacing:0.12em;color:rgba(255,255,255,0.84);text-shadow:0 2px 12px rgba(0,0,0,0.95);">${esc(data.sub_en)}</div>` : ''}
      </div>
    `;
  }

  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;500;600&display=swap" rel="stylesheet">
    <style>${commonCss}</style></head><body>
    <div class="brand-pill">
      ${logoDataUri ? `<img src="${logoDataUri}" alt="Logo" />` : ''}
      <div class="brand-pill-txt">
        <span class="brand-pill-name">${esc(brandName)}</span>
        <span class="brand-pill-sub">DEAR LIFE.</span>
      </div>
    </div>
    ${inner}
    <div class="brand-foot">${esc(brandName)}  •  DEAR LIFE.</div>
    <div class="grain"></div>
  </body></html>`;
}

// เลเยอร์โลโก้ + ชื่อแบรนด์โปร่งใสสำหรับฝังถาวรบนทุกเฟรมของวิดีโอ TikTok (V8.1)
function buildTikTokBrandOverlayHtml({ brandName, logoDataUri }) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8">
    <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;500;600&display=swap" rel="stylesheet">
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 1080px; height: 1920px; overflow: hidden; background: transparent !important; font-family: 'Prompt', sans-serif; }
      .brand-pill { position: fixed; top: 118px; left: 52px; display: flex; align-items: center; gap: 14px; padding: 8px 22px 8px 10px; border-radius: 999px; background: rgba(14,16,22,0.68); border: 1.5px solid rgba(255,255,255,0.22); box-shadow: 0 8px 22px rgba(0,0,0,0.45); }
      .brand-pill img { width: 48px; height: 48px; border-radius: 12px; object-fit: cover; background: #f5f0e6; display: block; }
      .brand-pill-txt { display: flex; flex-direction: column; line-height: 1.15; }
      .brand-pill-name { font-size: 22px; font-weight: 600; color: #ffffff; letter-spacing: 0.03em; }
      .brand-pill-sub { font-size: 12px; font-weight: 500; color: rgba(243,217,139,0.88); letter-spacing: 0.16em; }
      .brand-foot { position: fixed; bottom: 160px; left: 0; right: 0; text-align: center; font-size: 20px; letter-spacing: 0.16em; color: rgba(255,255,255,0.58); text-shadow: 0 2px 10px rgba(0,0,0,0.9); }
    </style></head><body>
    <div class="brand-pill">
      ${logoDataUri ? `<img src="${logoDataUri}" alt="Logo" />` : ''}
      <div class="brand-pill-txt">
        <span class="brand-pill-name">${esc(brandName)}</span>
        <span class="brand-pill-sub">DEAR LIFE.</span>
      </div>
    </div>
    <div class="brand-foot">${esc(brandName)}  •  DEAR LIFE.</div>
  </body></html>`;
}

function buildTikTokSubtitleOverlayHtml({ phrase, subEn, brandName, logoDataUri = '', isCover = false, bgDataUri = '' }) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const bgStyle = isCover && bgDataUri
    ? `background: #0a0c10 url('${bgDataUri}') center/cover no-repeat;`
    : `background: transparent;`;
  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;500;600&display=swap" rel="stylesheet">
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 1080px; height: 1920px; overflow: hidden; ${bgStyle} font-family: 'Prompt', sans-serif; color: #f8f6f0; }
      ${isCover ? `.veil { position:fixed;inset:0;background:linear-gradient(180deg,rgba(8,10,14,0.48) 0%,rgba(8,10,14,0.34) 50%,rgba(8,10,14,0.68) 100%); }` : ''}
      .bar-top { position: fixed; top: 0; left: 0; right: 0; height: 220px; background: rgba(6,7,10,0.88); z-index: 5; }
      .bar-bot { position: fixed; bottom: 0; left: 0; right: 0; height: 280px; background: rgba(6,7,10,0.88); z-index: 5; }
      .brand-pill { position: fixed; top: 118px; left: 52px; z-index: 25; display: flex; align-items: center; gap: 14px; padding: 8px 22px 8px 10px; border-radius: 999px; background: rgba(14,16,22,0.68); border: 1.5px solid rgba(255,255,255,0.22); }
      .brand-pill img { width: 48px; height: 48px; border-radius: 12px; object-fit: cover; background: #f5f0e6; display: block; }
      .brand-pill-txt { display: flex; flex-direction: column; line-height: 1.15; }
      .brand-pill-name { font-size: 22px; font-weight: 600; color: #ffffff; }
      .brand-pill-sub { font-size: 12px; font-weight: 500; color: rgba(243,217,139,0.88); letter-spacing: 0.16em; }
      .brand-foot { position: fixed; bottom: 160px; left: 0; right: 0; z-index: 25; text-align: center; font-size: 20px; letter-spacing: 0.16em; color: rgba(255,255,255,0.58); }
      .sub-wrap { position: fixed; left: 82px; right: 82px; top: 50%; transform: translateY(-50%); z-index: 20; text-align: center; }
      .sub-main { font-size: 40px; font-weight: 500; line-height: 1.58; color: #ffffff; text-shadow: 0 4px 24px rgba(0,0,0,0.95), 0 1px 4px rgba(0,0,0,0.95); }
      .sub-en { position: fixed; bottom: 320px; left: 80px; right: 80px; z-index: 20; text-align: center; font-size: 22px; letter-spacing: 0.14em; color: rgba(255,255,255,0.76); text-shadow: 0 2px 12px rgba(0,0,0,0.95); }
    </style></head><body>
    ${isCover ? `<div class="veil"></div><div class="bar-top"></div><div class="bar-bot"></div><div class="brand-pill">${logoDataUri ? `<img src="${logoDataUri}" alt="Logo" />` : ''}<div class="brand-pill-txt"><span class="brand-pill-name">${esc(brandName)}</span><span class="brand-pill-sub">DEAR LIFE.</span></div></div><div class="brand-foot">${esc(brandName)}  •  DEAR LIFE.</div>` : ''}
    <div class="sub-wrap"><div class="sub-main">${esc(phrase)}</div></div>
    ${subEn ? `<div class="sub-en">${esc(subEn)}</div>` : ''}
  </body></html>`;
}

async function synthesizeTikTokPodcastVoiceover(phrases, tmpDir, themeId, daySeed = 0, gender = 'male') {
  const fullScript = phrases.join('\n\n');
  const fakeEssay = {
    spokenIntro: '',
    headline: phrases[0] || '',
    paragraphs: [phrases.slice(1, -1).join(' '), phrases.length > 2 ? phrases[phrases.length - 1] : ''].filter(Boolean),
    closing: ''
  };
  const profile = getVoiceProfileForTheme(themeId, gender);

  // 1) Try Gemini TTS first (1 single natural monologue take — zero meta prompt!)
  if (GEMINI_API_KEY) {
    try {
      const geminiVoice = GEMINI_TTS_VOICE_OVERRIDE
        || (gender === 'male'
          ? ['Charon', 'Enceladus', 'Puck', 'Achird'][daySeed % 4]
          : ['Sulafat', 'Aoede', 'Vindemiatrix'][daySeed % 3]);
      const discovered = await discoverGeminiTtsModels();
      const candidateModels = [...new Set([
        GEMINI_TTS_MODEL, ...discovered, 'gemini-3.8-flash-tts', 'gemini-3.6-flash-tts', 'gemini-2.5-flash-preview-tts'
      ].filter(Boolean))];

      for (const modelName of candidateModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: fullScript }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: geminiVoice } } }
              }
            }),
            signal: AbortSignal.timeout(45000)
          });
          if (!res.ok) continue;
          const data = await res.json();
          const audioPart = (data?.candidates?.[0]?.content?.parts || []).find((p) => p?.inlineData?.data);
          if (!audioPart?.inlineData?.data) continue;
          const mimeType = String(audioPart.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000');
          const rawBuf = Buffer.from(audioPart.inlineData.data, 'base64');
          if (rawBuf.length < 2000) continue;

          let outPath;
          let exactPcmDur = 0;
          if (/audio\/(l16|pcm)/i.test(mimeType)) {
            const rateMatch = mimeType.match(/rate=(\d+)/i);
            const chMatch = mimeType.match(/channels=(\d+)/i);
            const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
            const channels = chMatch ? parseInt(chMatch[1], 10) : 1;
            exactPcmDur = rawBuf.length / (sampleRate * channels * 2);
            outPath = path.join(tmpDir, 'tt_vo_gemini.wav');
            fs.writeFileSync(outPath, wrapRawPcmToWavBuffer(rawBuf, sampleRate, channels, 16));
          } else {
            outPath = path.join(tmpDir, 'tt_vo_gemini.mp3');
            fs.writeFileSync(outPath, rawBuf);
          }
          const dur = Math.max(await probeMediaDurationSec(outPath), exactPcmDur);
          if (dur > 0.8) {
            const tempo = 0.96;
            const effectiveDur = dur / tempo;
            return {
              path: outPath,
              duration: effectiveDur,
              tempo,
              engine: 'gemini-tts',
              voiceLabel: `Gemini Podcast ${gender === 'male' ? 'ชาย' : 'หญิง'} (${geminiVoice}) [${modelName}]`
            };
          }
        } catch {}
      }
    } catch {}
  }

  // 2) Fallback: Edge-TTS single continuous file
  const outMp3 = path.join(tmpDir, 'tt_vo_edge.mp3');
  try {
    await execFileAsync('python3', [
      '-m', 'edge_tts',
      '--voice', profile.edgeVoice,
      '--rate=-10%',
      `--pitch=${profile.edgePitch}`,
      '--text', phrases.join(' ... '),
      '--write-media', outMp3
    ], { timeout: 45000 });
    const dur = await probeMediaDurationSec(outMp3);
    if (dur > 0.8) {
      return {
        path: outMp3,
        duration: dur,
        tempo: 1.0,
        engine: 'edge-tts',
        voiceLabel: `Edge Podcast (${gender === 'male' ? 'ชาย' : 'หญิง'})`
      };
    }
  } catch {}
  return null;
}

async function renderTikTokIndieFilmVideoMp4({
  page, videoKind, scriptData, themeId, moodKey, bgPhoto, grade, brandName, logoDataUri,
  ambience, customMusicTracks, customVideoLoops, usedBgKeys7d, clipIdx, daySeed
}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dearlife-tt-'));
  const baseMp4 = path.join(tmpDir, 'tt_base.mp4');
  const outMp4 = path.join(tmpDir, 'tt_final.mp4');
  const fps = REEL_FPS;

  try {
    const phrases = scriptData.phrases || ['บางวันแค่ได้หายใจเบาๆ ก็เก่งมากแล้ว'];
    let voRes = null;
    if (videoKind === 'monologue') {
      const gender = clipIdx === 0 ? 'male' : 'female'; // คลิป 1 เสียงชาย, คลิป 2 เสียงหญิง
      voRes = await synthesizeTikTokPodcastVoiceover(phrases, tmpDir, themeId, daySeed + clipIdx, gender);
    }

    const hasVo = Boolean(voRes && voRes.duration > 0.8);
    const startVoSec = 0.50;
    const clipDurationSec = hasVo
      ? Math.max(14, Math.min(95, Math.ceil(startVoSec + voRes.duration + 2.4)))
      : Math.max(12, phrases.length * 4 + 2);
    const durStr = String(clipDurationSec);
    const fadeOutStart = Math.max(1, clipDurationSec - 0.85).toFixed(2);
    const musicFadeStart = Math.max(1, clipDurationSec - 2.0).toFixed(2);

    // 1) Background moving video or 2.5D film pan
    const livingVideo = await resolveLivingBackgroundVideo(moodKey, tmpDir, customVideoLoops, usedBgKeys7d);
    const bgFile = path.join(tmpDir, 'tt_bg.jpg');
    let coverBgUri = bgPhoto?.dataUri || '';

    if (livingVideo) {
      const thumbPath = path.join(tmpDir, 'tt_thumb.jpg');
      try {
        await execFileAsync('ffmpeg', [
          '-y', '-ss', '1', '-i', livingVideo.videoPath, '-vframes', '1',
          '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920', thumbPath
        ], { timeout: 30000 });
        if (fs.existsSync(thumbPath)) {
          coverBgUri = `data:image/jpeg;base64,${fs.readFileSync(thumbPath).toString('base64')}`;
        }
      } catch {}
    } else {
      await page.setViewportSize({ width: 1080, height: 1920 });
      await page.setContent(buildLivingSceneBgHtml({ photoDataUri: coverBgUri, grade }), { waitUntil: 'domcontentloaded' });
      await waitForPageAssets(page, []);
      await page.screenshot({ path: bgFile, type: 'jpeg', quality: 92 });
    }

    // 2) Render cover image, permanent logo+brand watermark overlay, and phrase-by-phrase subtitles
    await page.setViewportSize({ width: 1080, height: 1920 });
    await page.setContent(
      buildTikTokSubtitleOverlayHtml({ phrase: phrases[0], subEn: scriptData.sub_en, brandName, logoDataUri, isCover: true, bgDataUri: coverBgUri }),
      { waitUntil: 'domcontentloaded' }
    );
    await waitForPageAssets(page, ['Prompt']);
    const coverBuffer = await page.screenshot({ type: 'jpeg', quality: 90 });

    const brandOverlayPath = path.join(tmpDir, 'tt_brand.png');
    await page.setContent(
      buildTikTokBrandOverlayHtml({ brandName, logoDataUri }),
      { waitUntil: 'domcontentloaded' }
    );
    await waitForPageAssets(page, ['Prompt']);
    await page.screenshot({ path: brandOverlayPath, type: 'png', omitBackground: true });

    const subPaths = [];
    for (let i = 0; i < phrases.length; i++) {
      const p = path.join(tmpDir, `tt_sub_${i}.png`);
      await page.setContent(
        buildTikTokSubtitleOverlayHtml({
          phrase: phrases[i],
          subEn: i === phrases.length - 1 ? scriptData.sub_en : '',
          brandName,
          isCover: false
        }),
        { waitUntil: 'domcontentloaded' }
      );
      await waitForPageAssets(page, ['Prompt']);
      await page.screenshot({ path: p, type: 'png', omitBackground: true });
      subPaths.push(p);
    }

    // 3) Stage 1: Moody Indie Film Background with subtle cinema letterbox bars & vintage grain
    const stage1Inputs = livingVideo
      ? ['-stream_loop', '-1', '-t', durStr, '-i', livingVideo.videoPath]
      : ['-i', bgFile];
    const bgChain = livingVideo
      ? `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,eq=brightness=-0.08:contrast=1.08:saturation=0.82,fps=${fps},vignette=angle=PI/4.5,drawbox=x=0:y=0:w=iw:h=220:color=black@0.88:t=fill,drawbox=x=0:y=1640:w=iw:h=280:color=black@0.88:t=fill,format=yuv420p[vbase]`
      : `[0:v]${buildOrganicLivingCameraFilter('slow-zoom-in', clipDurationSec, fps)},eq=brightness=-0.08:contrast=1.08:saturation=0.82,fps=${fps},vignette=angle=PI/4.5,drawbox=x=0:y=0:w=iw:h=220:color=black@0.88:t=fill,drawbox=x=0:y=1640:w=iw:h=280:color=black@0.88:t=fill,format=yuv420p[vbase]`;

    await execFileAsync('ffmpeg', [
      '-y', ...stage1Inputs,
      '-filter_complex', bgChain,
      '-map', '[vbase]', '-an',
      '-threads', '0', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-t', durStr, baseMp4
    ], { timeout: 300000 });

    // 4) Soundtrack bed (softer indie lo-fi bed)
    const soundtrackPath = path.join(tmpDir, 'tt_bgm.wav');
    let customMusicPath = null;
    if (customMusicTracks.length > 0) {
      const pick = customMusicTracks[Math.floor(Math.random() * customMusicTracks.length)];
      try {
        const res = await fetch(pick.url, { signal: AbortSignal.timeout(15000) });
        if (res.ok) {
          customMusicPath = path.join(tmpDir, `tt_music${path.extname(pick.name) || '.mp3'}`);
          fs.writeFileSync(customMusicPath, Buffer.from(await res.arrayBuffer()));
        }
      } catch {}
    }
    generateCinemaSoundtrackWav(soundtrackPath, clipDurationSec, ambience.id, daySeed + clipIdx + 3, !customMusicPath);

    // 5) Compute phrase timing windows (proportional to Thai char count for voiceover, or even beats for mood clip)
    const charLens = phrases.map((p) => Math.max(6, p.length));
    const totalChars = charLens.reduce((a, b) => a + b, 0);
    const activeSpan = hasVo ? voRes.duration : (clipDurationSec - 1.6);
    let tCursor = hasVo ? startVoSec : 0.65;
    const windows = [];
    for (let i = 0; i < phrases.length; i++) {
      const span = activeSpan * (charLens[i] / totalChars);
      const tStart = tCursor;
      const tEnd = i === phrases.length - 1 ? Math.min(clipDurationSec - 0.5, tStart + span + 1.6) : (tStart + span);
      windows.push({ start: tStart.toFixed(2), end: Math.max(tStart + 0.8, tEnd).toFixed(2) });
      tCursor = tEnd;
    }

    // 6) Stage 2: Overlay permanent Logo+Brand + phrase-by-phrase subtitles + Lo-Fi Indie Podcast Mastering
    const stage2Inputs = [
      '-i', baseMp4, // 0
      '-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', brandOverlayPath // 1 (permanent brand logo+name)
    ];
    const subIdxs = [];
    let nextIdx = 2;
    for (const sp of subPaths) {
      stage2Inputs.push('-loop', '1', '-framerate', String(fps), '-t', durStr, '-i', sp);
      subIdxs.push(nextIdx++);
    }
    const bgmIdx = nextIdx++;
    stage2Inputs.push('-i', soundtrackPath);

    let customMusicIdx = null;
    if (customMusicPath) {
      stage2Inputs.push('-stream_loop', '-1', '-t', durStr, '-i', customMusicPath);
      customMusicIdx = nextIdx++;
    }

    let voIdx = null;
    if (hasVo) {
      stage2Inputs.push('-i', voRes.path);
      voIdx = nextIdx++;
    }

    const vGraph = ['[0:v]format=rgba[v_base0]', '[1:v]format=rgba[v_brand]', '[v_base0][v_brand]overlay=0:0:shortest=1[v_0]'];
    for (let i = 0; i < subIdxs.length; i++) {
      const sIdx = subIdxs[i];
      const w = windows[i];
      const prev = `[v_${i}]`;
      const next = i === subIdxs.length - 1 ? '[v_pre]' : `[v_${i + 1}]`;
      vGraph.push(`${prev}[${sIdx}:v]overlay=0:0:enable='between(t,${w.start},${w.end})':shortest=1${next}`);
    }
    vGraph.push(`[v_pre]fade=t=in:st=0:d=0.45,fade=t=out:st=${fadeOutStart}:d=0.85,format=yuv420p[vout]`);

    const aGraph = [];
    if (customMusicIdx !== null) {
      aGraph.push(
        `[${bgmIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,volume=0.32[amb_t]`,
        `[${customMusicIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.0,afade=t=out:st=${musicFadeStart}:d=2.0,volume=${hasVo ? 0.50 : 0.72}[mus_t]`,
        `[amb_t][mus_t]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[bgm_tt]`
      );
    } else {
      aGraph.push(
        `[${bgmIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,lowpass=f=3200,volume=${hasVo ? 0.58 : 0.85}[bgm_tt]`
      );
    }

    if (!hasVo) {
      aGraph.push(`[bgm_tt]afade=t=out:st=${musicFadeStart}:d=1.8,alimiter=limit=0.92[aout]`);
    } else {
      const tempoChain = voRes.tempo && Math.abs(voRes.tempo - 1.0) > 0.005 ? `,atempo=${voRes.tempo.toFixed(2)}` : '';
      const delayMs = Math.round(startVoSec * 1000);
      // Warm Intimate Indie Podcast EQ (warm chest resonance + clean vocal presence + soft lo-fi air)
      const indiePodcastEq = 'highpass=f=95,lowpass=f=7600,equalizer=f=185:width_type=o:width=1.2:g=3.6,equalizer=f=2800:width_type=o:width=1.3:g=2.4';
      aGraph.push(
        `[${voIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo${tempoChain},afade=t=in:st=0:d=0.04,adelay=${delayMs}|${delayMs},apad=whole_dur=${durStr},atrim=0:${durStr},asetpts=PTS-STARTPTS,${indiePodcastEq},acompressor=threshold=-18dB:ratio=3.2:attack=8:release=110:makeup=3.2,aecho=0.88:0.9:22:0.06,volume=1.32,asplit=2[vo_out][vo_sc]`,
        `[bgm_tt][vo_sc]sidechaincompress=threshold=0.020:ratio=6.5:attack=22:release=420:makeup=1[bgm_duck]`,
        `[bgm_duck][vo_out]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.93[aout]`
      );
    }

    await execFileAsync('ffmpeg', [
      '-y', ...stage2Inputs,
      '-filter_complex', [...vGraph, ...aGraph].join(';'),
      '-map', '[vout]', '-map', '[aout]',
      '-threads', '0', '-c:v', 'libx264', '-preset', 'superfast', '-tune', 'fastdecode', '-crf', '23', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
      '-t', durStr, outMp4
    ], { timeout: 360000 });

    const videoBuffer = fs.readFileSync(outMp4);
    return {
      videoBuffer,
      coverBuffer,
      clipDurationSec,
      hasVo,
      voiceLabel: hasVo ? voRes.voiceLabel : `♫ ${ambience.label} (เปลี่ยนเพลงฮิตใน TikTok ได้)`
    };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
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
    ? Math.min(Math.max(FORCE_QUOTA, 1), 15)
    : DEFAULT_TOTAL_SLOTS;
  const runFbIgReels = CHANNEL_SCOPE === 'all' || CHANNEL_SCOPE === 'fb-ig-reels';
  const runTikTok = CHANNEL_SCOPE === 'all' || CHANNEL_SCOPE === 'tiktok';

  const brandName = settings?.brand_name || 'เขียนถึงชีวิต';
  const defaultCredit = settings?.default_credit || 'Cr.Songsak';
  const langMixRaw = settings?.lang_mix || process.env.LANG_MIX || 'th:60,en:20,mix:20';
  const langWeights = parseLangWeights(langMixRaw);
  const logoDataUri = getBrandLogoDataUri();

  console.log(`🚀 Dear Life Studio V8.1 PRO TURBO (Branded Logo+Name Everywhere + Fast Pipeline + Dynamic Captions) (FB 3 + IG 3 + Reels 3 + TikTok 2 Photos & 2 Videos) | Scope=${CHANNEL_SCOPE} | Date=${today} | Model=${GEMINI_MODEL} | MaxSlot=${maxSlot} | ForceRegen=${FORCE_REGENERATE}`);

  if (FORCE_REGENERATE) {
    console.log(`🔄 Clearing existing drops & storage media for ${today} (Scope=${CHANNEL_SCOPE})...`);
    const { data: folderFiles } = await supabase.storage.from('quote-images').list(today, { limit: 100 });
    const pathsToRemove = (folderFiles || [])
      .filter((f) => {
        if (!f.name || f.name.startsWith('.')) return false;
        const isTt = f.name.startsWith('tiktok-');
        if (CHANNEL_SCOPE === 'tiktok') return isTt;
        if (CHANNEL_SCOPE === 'fb-ig-reels') return !isTt;
        return true;
      })
      .map((f) => `${today}/${f.name}`);
    if (pathsToRemove.length > 0) {
      const { error: rmErr } = await supabase.storage.from('quote-images').remove(pathsToRemove);
      if (rmErr) console.warn('⚠️ Failed to remove today storage files:', rmErr.message);
      else console.log(`🗑️ Removed ${pathsToRemove.length} old file(s) from storage for ${today}`);
    }
    let delQuery = supabase.from('daily_drops').delete().eq('drop_date', today);
    if (CHANNEL_SCOPE === 'tiktok') {
      delQuery = delQuery.in('slot_number', [...TIKTOK_PHOTO_SLOTS, ...TIKTOK_VIDEO_SLOTS]);
    } else if (CHANNEL_SCOPE === 'fb-ig-reels') {
      delQuery = delQuery.in('slot_number', [...FB_SLOTS, ...IG_SINGLE_SLOTS, ...IG_CAROUSEL_SLOTS, ...IG_REEL_SLOTS]);
    }
    const { error: delErr } = await delQuery;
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
    if (runFbIgReels) {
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
      const captionGuide = FB_CAPTION_GUIDES[(daySeed + slot - 1) % FB_CAPTION_GUIDES.length];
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
      await page.setContent(html, { waitUntil: 'domcontentloaded' });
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
    // 2A) IG SINGLE POSTS: สล็อต 4-5 (โพสต์เดี่ยว 2 โพสต์ ขนาด 4:5 Portrait)
    // =========================================================
    const activeIgSingleSlots = IG_SINGLE_SLOTS.filter((s) => s <= maxSlot);
    if (activeIgSingleSlots.length > 0) {
      await page.setViewportSize({ width: 1080, height: 1350 });
    }
    for (const slot of activeIgSingleSlots) {
      if (doneSlots.has(slot)) {
        console.log(`⏭️ IG Single Slot ${slot} already exists for ${today}, skipping.`);
        continue;
      }

      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
      const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
      usedIgGradesToday.add(grade.id);
      const captionGuide = IG_CAPTION_GUIDES[(daySeed + slot) % IG_CAPTION_GUIDES.length];
      const igFonts = ['Prompt', 'Noto Serif Thai', 'Anuphan', 'IBM Plex Sans Thai'];
      const fontFamily = igFonts[Math.floor(Math.random() * igFonts.length)];
      const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
      const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

      console.log(`📸 Slot ${slot}/${maxSlot} [IG Single • ${theme.label} / โทน: ${grade.id}]`);

      let generated = null;
      try {
        generated = await generateIgSingleWithGemini(theme, captionGuide, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on IG Single slot ${slot}: ${err.message}. Falling back to vault.`);
      }
      if (!generated) generated = await fallbackFromVault(defaultCredit);
      if (!generated) continue;

      let contentId = generated.existingContentId || null;
      if (!contentId) {
        const { data: inserted, error: insErr } = await supabase
          .from('contents')
          .upsert({
            category_id: theme.dbCategoryId,
            content_type: theme.contentType || 'article',
            title: `[IG เดี่ยว • ${theme.label}] ${generated.title}`,
            body: generated.body,
            author_credit: generated.author_credit,
            status: 'queued',
            source: 'ai_auto',
            content_hash: hashText(generated.body)
          }, { onConflict: 'content_hash' })
          .select('id')
          .single();

        if (!insErr && inserted) {
          contentId = inserted.id;
          recentSamples.unshift(generated.body);
        }
      }

      const photo = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1350);
      const html = buildIgCarouselSlideHtml({
        slideIndex: 0,
        totalSlides: 1,
        slide: { headline: generated.body, subtext: generated.title || 'เซฟเก็บไว้อ่านในวันที่เหนื่อย' },
        photoDataUri: photo.dataUri,
        grade,
        fontFamily,
        brandName,
        logoDataUri
      });

      await page.setContent(html, { waitUntil: 'domcontentloaded' });
      await waitForPageAssets(page, [fontFamily, 'Prompt']);

      const imageBuffer = await page.screenshot({ type: 'jpeg', quality: 92 });
      const imagePath = `${today}/ig-single-slot-${slot}-${Date.now().toString().slice(-4)}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from('quote-images')
        .upload(imagePath, imageBuffer, { contentType: 'image/jpeg', upsert: true });
      if (uploadErr) { console.error(`❌ Upload IG Single slot ${slot} failed:`, uploadErr.message); continue; }

      const { data: pub } = supabase.storage.from('quote-images').getPublicUrl(imagePath);
      const captionReady = [generated.caption, generated.hashtags]
        .filter((s) => Boolean(s && String(s).trim()))
        .join('\n\n')
        .trim();
      const styleRecord = `ig-single|single|${grade.id}|${photo.key}|th|${theme.id}`;
      const displayTitle = `[IG โพสต์เดี่ยว • ${theme.label}] ${generated.title}`;

      const { error: dropErr } = await supabase.from('daily_drops').insert({
        drop_date: today,
        slot_number: slot,
        content_id: contentId,
        content_type: theme.contentType || 'article',
        category_id: theme.dbCategoryId,
        title: displayTitle,
        body: generated.body,
        caption_ready: captionReady,
        hashtags: generated.hashtags,
        template_style: styleRecord,
        image_path: imagePath,
        image_url: pub.publicUrl,
        status: 'ready'
      });
      if (dropErr) { console.error(`❌ Insert IG Single slot ${slot} failed:`, dropErr.message); continue; }
      createdCount++;
      console.log(`✅ IG Single (Slot ${slot}) ready: ${pub.publicUrl}`);
    }

    // =========================================================
    // 2B) IG CAROUSEL: สล็อต 6-8 (1 โพสต์ชุด 3 รูป ปัดซ้ายต่อเนื่อง + แคปชันเดียว)
    // =========================================================
    const activeCarouselSlots = IG_CAROUSEL_SLOTS.filter((s) => s <= maxSlot);
    const missingCarouselSlots = activeCarouselSlots.filter((s) => !doneSlots.has(s));

    if (missingCarouselSlots.length > 0) {
      await page.setViewportSize({ width: 1080, height: 1350 });
      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
      const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
      usedIgGradesToday.add(grade.id);

      const carouselFonts = ['Prompt', 'Noto Serif Thai', 'Anuphan', 'IBM Plex Sans Thai'];
      const fontFamily = carouselFonts[Math.floor(Math.random() * carouselFonts.length)];
      const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
      const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

      console.log(`🎠 Generating IG Carousel (3 slides) [หมวด: ${theme.label} / โทน: ${grade.id}]`);

      let carousel = null;
      try {
        carousel = await generateIgCarouselWithGemini(theme, recentSamples, defaultCredit, daySeed);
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

          await page.setContent(html, { waitUntil: 'domcontentloaded' });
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
    // 3) V7 EDITORIAL LIVING CINEMA REELS: สล็อต 7-9 (1 บทความ/คลิป • สั้น-กลาง-ยาว • ฉากหลังเคลื่อนไหวสมจริง)
    // =========================================================
    const usedReelLayoutsToday = new Set();
    const usedWritingStylesToday = new Set();

    for (let rIdx = 0; rIdx < IG_REEL_SLOTS.length; rIdx++) {
      const slot = IG_REEL_SLOTS[rIdx];
      if (slot > maxSlot) break;
      if (doneSlots.has(slot)) {
        console.log(`⏭️ Editorial Reel Slot ${slot} already exists for ${today}, skipping.`);
        continue;
      }

      const lengthTier = REEL_LENGTH_TIERS[rIdx % REEL_LENGTH_TIERS.length];
      const layoutStyle = pickUnused(EDITORIAL_REEL_LAYOUTS, usedReelLayoutsToday, (x) => x.id);
      usedReelLayoutsToday.add(layoutStyle.id);

      const writingStyle = pickUnused(EDITORIAL_WRITING_STYLES, usedWritingStylesToday, (x) => x.id);
      usedWritingStylesToday.add(writingStyle.id);

      const audioMode = REEL_AUDIO_PLAN[rIdx % REEL_AUDIO_PLAN.length];
      const ambience = pickUnused(AMBIENCE_PRESETS, usedAmbienceToday, (a) => a.id);
      usedAmbienceToday.add(ambience.id);

      const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
      const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
      usedIgGradesToday.add(grade.id);

      const reelFonts = ['Prompt', 'Noto Serif Thai', 'Anuphan', 'IBM Plex Sans Thai'];
      const fontFamily = reelFonts[Math.floor(Math.random() * reelFonts.length)];
      const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
      const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

      console.log(`🎬 Slot ${slot}/${maxSlot} [V7 Editorial #${rIdx + 1} • ${lengthTier.label} • ${writingStyle.label} • ${layoutStyle.label} • ${theme.label}]`);

      let essayData = null;
      try {
        essayData = await generateEditorialEssayReelWithGemini(
          layoutStyle, writingStyle, lengthTier, theme, audioMode, ambience, rIdx, recentSamples, defaultCredit
        );
      } catch (err) {
        console.warn(`⚠️ Gemini failed on Editorial Reel slot ${slot}: ${err.message}. Falling back to vault.`);
      }
      if (!essayData) essayData = await fallbackFromVault(defaultCredit);
      if (!essayData) continue;

      let contentId = essayData.existingContentId || null;
      if (!contentId) {
        const { data: inserted, error: insErr } = await supabase
          .from('contents')
          .upsert({
            category_id: theme.dbCategoryId,
            content_type: 'article',
            title: `[Reel ${writingStyle.label} • ${theme.label}] ${essayData.title}`,
            body: essayData.body,
            author_credit: essayData.author_credit,
            status: 'queued',
            source: 'ai_auto',
            content_hash: hashText(essayData.body)
          }, { onConflict: 'content_hash' })
          .select('id')
          .single();

        if (!insErr && inserted) {
          contentId = inserted.id;
          recentSamples.unshift(essayData.body);
        }
      }

      // เตรียมภาพวิวความละเอียดสูง 1 ฉากต่อเนื่อง (ใช้เมื่อไม่มีวิดีโอจากคลังหรือ Pixabay)
      const bgPhoto = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1920);

      const { videoBuffer, coverBuffer, clipDurationSec, trackLabel, voiceLabel, hasVo, voiceEngine, voiceGenderLabel, voiceMoodLabel } =
        await renderEditorialCinemaReelMp4({
          page,
          layoutStyle,
          writingStyle,
          lengthTier,
          themeId: theme.id,
          moodKey,
          bgPhoto,
          grade,
          essayData,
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
      const tagAudio = hasVo ? (audioMode === 'voiceover-male' ? 'vo-m' : 'vo-f') : ambience.id;
      const baseSlug = `pro-reel-${rIdx + 1}-slot-${slot}-${tagAudio}-${ts}`;
      const videoPath = `${today}/${baseSlug}.mp4`;
      const coverPath = `${today}/${baseSlug}-cover.jpg`;

      const { error: vidUploadErr } = await supabase.storage
        .from('quote-images')
        .upload(videoPath, videoBuffer, { contentType: 'video/mp4', upsert: true });
      if (vidUploadErr) {
        console.error(`❌ Upload Editorial Reel MP4 failed:`, vidUploadErr.message);
        continue;
      }

      const { error: covUploadErr } = await supabase.storage
        .from('quote-images')
        .upload(coverPath, coverBuffer, { contentType: 'image/jpeg', upsert: true });
      if (covUploadErr) {
        console.error(`❌ Upload Editorial Reel Cover failed:`, covUploadErr.message);
        continue;
      }

      const { data: pubVideo } = supabase.storage.from('quote-images').getPublicUrl(videoPath);
      const { data: pubCover } = supabase.storage.from('quote-images').getPublicUrl(coverPath);

      const captionReady = [essayData.caption, essayData.hashtags]
        .filter((s) => Boolean(s && String(s).trim()))
        .join('\n\n')
        .trim();

      const styleRecord = `ig-reel|${layoutStyle.id}|${grade.id}|${bgPhoto?.key || 'vid'}|${tagAudio}|${theme.id}`;
      const engineTag = voiceEngine === 'gemini-tts'
        ? 'Gemini TTS'
        : voiceEngine === 'elevenlabs'
          ? 'ElevenLabs'
          : 'พากย์ไทย';
      const audioBadge = hasVo
        ? `🎙️ ${engineTag} เสียง${voiceGenderLabel} • ${voiceMoodLabel}`
        : `♫ ${ambience.label}`;
      const displayTitle = `[Reel #${rIdx + 1} • ${writingStyle.label} ${clipDurationSec} วิ (${audioBadge})] ${essayData.title}`;

      const { error: dropErr } = await supabase.from('daily_drops').insert({
        drop_date: today,
        slot_number: slot,
        content_id: contentId,
        content_type: 'article',
        category_id: theme.dbCategoryId,
        title: displayTitle,
        body: essayData.body,
        caption_ready: captionReady,
        hashtags: essayData.hashtags,
        template_style: styleRecord,
        image_path: coverPath,
        image_url: pubCover.publicUrl,
        status: 'ready'
      });
      if (dropErr) { console.error(`❌ Insert Editorial Reel daily_drop failed:`, dropErr.message); continue; }
      createdCount++;
      console.log(`✅ Editorial Reel #${rIdx + 1} (Slot ${slot}, ${clipDurationSec}s, ${voiceLabel}, ♫ ${trackLabel}) ready: ${pubVideo.publicUrl}`);
    }
    } // end if (runFbIgReels)

    // =========================================================
    // 4) TIKTOK INDIE FILM STUDIO: สล็อต 12-13 (2 รูป) + สล็อต 14-15 (2 คลิป)
    // =========================================================
    if (runTikTok) {
      const activeTtPhotoSlots = TIKTOK_PHOTO_SLOTS.filter((s) => s <= maxSlot);
      if (activeTtPhotoSlots.length > 0) {
        await page.setViewportSize({ width: 1080, height: 1920 });
      }
      for (let pIdx = 0; pIdx < activeTtPhotoSlots.length; pIdx++) {
        const slot = activeTtPhotoSlots[pIdx];
        if (doneSlots.has(slot)) {
          console.log(`⏭️ TikTok Photo Slot ${slot} already exists for ${today}, skipping.`);
          continue;
        }

        const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
        const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
        usedIgGradesToday.add(grade.id);
        const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
        const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

        // รูปที่ 1: Multi-Panel Film Strip (สลับ 2-Panel / 3-Panel / 2x2 Grid ตามวัน)
        // รูปที่ 2: Single Minimalist Vintage Film Quote + English Sub
        const layoutType = pIdx === 0
          ? TIKTOK_PHOTO_LAYOUTS[daySeed % TIKTOK_PHOTO_LAYOUTS.length]
          : 'minimal';

        console.log(`🎵 Slot ${slot}/${maxSlot} [TikTok Photo #${pIdx + 1} • ${layoutType} • ${theme.label}]`);

        let ttData = null;
        try {
          ttData = await generateTikTokPhotoWithGemini(layoutType, theme, recentSamples, brandName);
        } catch (err) {
          console.warn(`⚠️ Gemini failed on TikTok Photo slot ${slot}: ${err.message}`);
          ttData = {
            title: 'พักใจในวันธรรมดา',
            lines: layoutType === 'stack3' ? ['ทบทวน', 'ตั้งหลัก', 'เริ่มใหม่...']
              : layoutType === 'grid4' ? ['บางสิ่ง', 'จบลง', 'บางสิ่ง...', 'เริ่มใหม่']
              : layoutType === 'split2' ? ['สถานที่ที่ไม่มีใครรู้จักเรา', 'กลับทำให้เราเป็นตัวเองมากที่สุด']
              : ['บางวันแค่ได้หายใจเบาๆ โดยไม่ต้องพิสูจน์อะไร ก็เก่งมากแล้ว'],
            sub_en: 'PEACE BEGINS WHEN WE SLOW DOWN',
            sub_note: '',
            caption: 'วันไหนเหนื่อยเกินไป แวะมาพักใจตรงนี้ก่อนนะ 🌻',
            hashtags: '#สตอรี่ความรู้สึก #เขียนถึงชีวิต #ฮีลใจ #TikTokThailand'
          };
        }

        const needPhotos = layoutType === 'grid4' ? 4 : layoutType === 'stack3' ? 3 : layoutType === 'split2' ? 2 : 1;
        const photos = [];
        for (let k = 0; k < needPhotos; k++) {
          const ph = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1920);
          photos.push(ph);
        }

        const html = buildTikTokFilmPhotoHtml({ layoutType, data: ttData, photos, grade, brandName, logoDataUri });
        await page.setContent(html, { waitUntil: 'domcontentloaded' });
        await waitForPageAssets(page, ['Prompt']);
        const imgBuf = await page.screenshot({ type: 'jpeg', quality: 92 });
        const imgPath = `${today}/tiktok-photo-${pIdx + 1}-slot-${slot}-${Date.now().toString().slice(-4)}.jpg`;

        const { error: upErr } = await supabase.storage
          .from('quote-images')
          .upload(imgPath, imgBuf, { contentType: 'image/jpeg', upsert: true });
        if (upErr) { console.error(`❌ Upload TikTok Photo slot ${slot} failed:`, upErr.message); continue; }

        const { data: pub } = supabase.storage.from('quote-images').getPublicUrl(imgPath);
        const captionReady = [ttData.caption, ttData.hashtags].filter(Boolean).join('\n\n').trim();
        const layoutLabel = layoutType === 'split2' ? 'ฟิล์มแบ่ง 2 ช่อง'
          : layoutType === 'stack3' ? 'ฟิล์มเรียง 3 ช่อง'
          : layoutType === 'grid4' ? 'ฟิล์มกริด 4 ช่อง'
          : 'ฟิล์มเดี่ยวมินิมอล';

        const { error: dropErr } = await supabase.from('daily_drops').insert({
          drop_date: today,
          slot_number: slot,
          content_id: null,
          content_type: 'article',
          category_id: theme.dbCategoryId,
          title: `[TikTok รูป #${pIdx + 1} • ${layoutLabel}] ${ttData.title}`,
          body: ttData.lines.join(' / '),
          caption_ready: captionReady,
          hashtags: ttData.hashtags,
          template_style: `tiktok-photo|${layoutType}|${grade.id}|${photos[0]?.key || 'scenic'}|th|${theme.id}`,
          image_path: imgPath,
          image_url: pub.publicUrl,
          status: 'ready'
        });
        if (dropErr) { console.error(`❌ Insert TikTok Photo slot ${slot} failed:`, dropErr.message); continue; }
        createdCount++;
        console.log(`✅ TikTok Photo #${pIdx + 1} (Slot ${slot}, ${layoutType}) ready: ${pub.publicUrl}`);
      }

      // TikTok Videos (Slot 14: Candid Podcast Monologue | Slot 15: Moody Film Cinema Clip)
      const activeTtVideoSlots = TIKTOK_VIDEO_SLOTS.filter((s) => s <= maxSlot);
      for (let vIdx = 0; vIdx < activeTtVideoSlots.length; vIdx++) {
        const slot = activeTtVideoSlots[vIdx];
        if (doneSlots.has(slot)) {
          console.log(`⏭️ TikTok Video Slot ${slot} already exists for ${today}, skipping.`);
          continue;
        }

        const videoKind = 'monologue';
        const theme = pickDiverseTheme(usedThemesToday, usedThemesYesterday);
        const grade = pickUnused(IG_FILM_GRADES, usedIgGradesToday, (g) => g.id);
        usedIgGradesToday.add(grade.id);
        const ambience = pickUnused(AMBIENCE_PRESETS, usedAmbienceToday, (a) => a.id);
        usedAmbienceToday.add(ambience.id);
        const moodKey = theme.moods?.[Math.floor(Math.random() * theme.moods.length)] || 'sky_sea';
        const pool = SCENIC_POOLS[moodKey] || ALL_SCENIC_IDS;

        console.log(`🎬 Slot ${slot}/${maxSlot} [TikTok Video #${vIdx + 1} • ${videoKind} • ${theme.label}]`);

        let scriptData = null;
        try {
          const gender = vIdx === 0 ? 'male' : 'female';
          scriptData = await generateTikTokVideoScriptWithGemini(videoKind, theme, recentSamples, brandName, gender);
        } catch (err) {
          console.warn(`⚠️ Gemini failed on TikTok Video slot ${slot}: ${err.message}`);
          scriptData = videoKind === 'monologue'
            ? {
                title: 'เวลาไม่เคยรอใคร',
                phrases: [
                  'ตอนเด็กผมเคยคิดว่าสิ่งที่น่ากลัวที่สุดคือความมืด',
                  'แต่พอโตขึ้นถึงได้รู้ว่า สิ่งที่น่ากลัวที่สุดคือเวลาต่างหาก',
                  'เพราะเวลามันยุติธรรมเกินไป มันเดินเท่ากันทุกวัน และไม่เคยรอให้ใครพร้อม',
                  'บางเรื่องที่เรามัวแต่ผลัดไปวันพรุ่งนี้ สุดท้ายมันอาจไม่มีวันพรุ่งนี้ให้แก้ตัว',
                  'วันนี้ถ้ายังพอมีเวลา อย่าลืมใจดีกับตัวเองและคนที่อยู่ข้างๆ นะครับ'
                ],
                sub_en: '',
                caption: 'โตขึ้นแล้วกลัวอะไรมากที่สุด มาแชร์กันหน่อย 🌻',
                hashtags: '#สตอรี่ความรู้สึก #ข้อคิดชีวิต #พอดแคสต์ชีวิต #เขียนถึงชีวิต'
              }
            : {
                title: 'วางลงบ้างก็ได้นะ',
                phrases: ['วางทิ้งบ้างก็ได้นะ...', 'ของบางอย่างมันหนักเกินไป', 'เราถือไว้ตลอดไปไม่ได้หรอก'],
                sub_en: 'IT IS OKAY TO LET GO TODAY',
                caption: 'วางลงแล้วพักหายใจก่อนนะ 🌿 (สามารถเพิ่มเพลงฮิตใน TikTok ได้เลย)',
                hashtags: '#สตอรี่ความรู้สึก #ฮีลใจ #เขียนถึงชีวิต #TikTokThailand'
              };
        }

        const bgPhoto = await resolveVerifiedScenicPhoto(pool, usedBgKeys7d, 1080, 1920);
        const rendered = await renderTikTokIndieFilmVideoMp4({
          page,
          videoKind,
          scriptData,
          themeId: theme.id,
          moodKey,
          bgPhoto,
          grade,
          brandName,
          logoDataUri,
          ambience,
          customMusicTracks,
          customVideoLoops,
          usedBgKeys7d,
          clipIdx: vIdx,
          daySeed
        });

        const ts = Date.now().toString().slice(-4);
        const slug = `tiktok-video-${vIdx + 1}-slot-${slot}-${videoKind}-${ts}`;
        const videoPath = `${today}/${slug}.mp4`;
        const coverPath = `${today}/${slug}-cover.jpg`;

        const { error: vUpErr } = await supabase.storage
          .from('quote-images')
          .upload(videoPath, rendered.videoBuffer, { contentType: 'video/mp4', upsert: true });
        if (vUpErr) { console.error(`❌ Upload TikTok MP4 failed:`, vUpErr.message); continue; }

        const { error: cUpErr } = await supabase.storage
          .from('quote-images')
          .upload(coverPath, rendered.coverBuffer, { contentType: 'image/jpeg', upsert: true });
        if (cUpErr) { console.error(`❌ Upload TikTok Cover failed:`, cUpErr.message); continue; }

        const { data: pubVideo } = supabase.storage.from('quote-images').getPublicUrl(videoPath);
        const { data: pubCover } = supabase.storage.from('quote-images').getPublicUrl(coverPath);
        const captionReady = [scriptData.caption, scriptData.hashtags].filter(Boolean).join('\n\n').trim();
        const kindBadge = videoKind === 'monologue' ? '🎙️ พากย์พอดแคสต์อินดี้' : '🎬 ฟิล์มมู้ด (ใส่เพลงฮิตเพิ่มได้)';

        const { error: dropErr } = await supabase.from('daily_drops').insert({
          drop_date: today,
          slot_number: slot,
          content_id: null,
          content_type: 'article',
          category_id: theme.dbCategoryId,
          title: `[TikTok คลิป #${vIdx + 1} • ${kindBadge} ${rendered.clipDurationSec} วิ] ${scriptData.title}`,
          body: scriptData.phrases.join('\n'),
          caption_ready: captionReady,
          hashtags: scriptData.hashtags,
          template_style: `tiktok-video|${videoKind}|${grade.id}|${bgPhoto?.key || 'vid'}|${rendered.hasVo ? 'vo' : ambience.id}|${theme.id}`,
          image_path: coverPath,
          image_url: pubCover.publicUrl,
          status: 'ready'
        });
        if (dropErr) { console.error(`❌ Insert TikTok Video slot ${slot} failed:`, dropErr.message); continue; }
        createdCount++;
        console.log(`✅ TikTok Video #${vIdx + 1} (Slot ${slot}, ${rendered.clipDurationSec}s, ${rendered.voiceLabel}) ready: ${pubVideo.publicUrl}`);
      }
    } // end if (runTikTok)

  } finally {
    await browser.close();
  }

  if (runFbIgReels) await cleanupOldDrops(45);

  console.log(`🎉 Completed! Created ${createdCount} new item(s) for ${today}.`);
}

main().catch((err) => { console.error('❌ Fatal error:', err); process.exit(1); });
