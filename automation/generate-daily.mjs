import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

// ================= 1. ตรวจสอบตัวแปรสภาพแวดล้อม =================
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const FORCE_QUOTA = process.env.FORCE_QUOTA ? parseInt(process.env.FORCE_QUOTA, 10) : null;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false }
});

// วันที่ปัจจุบันตามเวลาประเทศไทย (YYYY-MM-DD)
const getBangkokDateString = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

const hashText = (text) =>
  crypto.createHash('sha256').update(text.trim().replace(/\s+/g, ' ')).digest('hex');

const escapeHtml = (str = '') =>
  String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

// ================= 2. รูปแบบคอนเทนต์และสไตล์ภาพ 5 แบบ =================
const SLOT_BLUEPRINTS = [
  {
    type: 'quote',
    label: 'คำคมพลังใจ',
    categoryId: 'encourage',
    style: 'dark-luxury',
    promptGuide: 'เขียนคำคมภาษาไทยสั้นกระชับแต่ทรงพลัง 1-2 ประโยค แนวให้กำลังใจ/ฮีลใจคนเหนื่อยล้า ใช้ภาษาสละสลวย มีอุปมาอุปไมย ไม่ซ้ำซาก'
  },
  {
    type: 'philosopher',
    label: 'ข้อคิดนักปราชญ์',
    categoryId: 'brainflow',
    style: 'moody-film',
    promptGuide: 'เขียนข้อคิดเชิงปรัชญาหรือสัจธรรมชีวิตสไตล์นักปราชญ์ (เช่น สโตอิก / เซน / ปราชญ์ตะวันออก) 2-3 ประโยค อ่านแล้วได้ฉุกคิดลึกซึ้ง'
  },
  {
    type: 'poem',
    label: 'บทกวี / กลอนร่วมสมัย',
    categoryId: 'poem',
    style: 'midnight-emerald',
    promptGuide: 'แต่งบทกวีหรือกลอนเปล่าร่วมสมัยภาษาไทย 4 บรรทัด (ขึ้นบรรทัดใหม่ด้วย \\n) จังหวะนุ่มนวล ปลอบโยนหัวใจ สัมผัสคล้องจองอย่างเป็นธรรมชาติ'
  },
  {
    type: 'teaching',
    label: 'คำสอนเตือนสติ',
    categoryId: 'stoic',
    style: 'minimal-paper',
    promptGuide: 'เขียนคำสอนเตือนสติเรื่องการใช้ชีวิต การปล่อยวาง หรือความสัมพันธ์ เป็นย่อหน้าสั้นที่อบอุ่น ตรงไปตรงมา ประมาณ 35-55 คำ'
  },
  {
    type: 'article',
    label: 'บทความสั้นพัฒนาชีวิต',
    categoryId: 'growth',
    style: 'editorial-card',
    promptGuide: 'เขียนมินิบทความที่มีหัวข้อสั้นดึงดูดใจ (title) และเนื้อหา 2 ย่อหน้าสั้น ๆ (รวมไม่เกิน 75 คำ) เรื่องการเติบโต วินัย หรือการรักตัวเอง'
  }
];

// ================= 3. เรียก Gemini API สร้างคอนเทนต์สดใหม่ =================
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

// ================= 4. Fallback ดึงข้อความที่ยังไม่เคยใช้จากคลัง =================
async function fallbackFromVault(blueprint, defaultCredit) {
  const { data } = await supabase
    .from('contents')
    .select('id, title, body, author_credit, category_id')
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

// ================= 5. เทมเพลต HTML/CSS 5 สไตล์ (1080x1350px) =================
function buildPosterHtml({ style, badge, title, body, credit, brandName, dateLabel }) {
  const formattedBody = escapeHtml(body).replace(/\n/g, '<br>');
  const safeTitle = escapeHtml(title);
  const safeBadge = escapeHtml(badge);
  const safeCredit = escapeHtml(credit);
  const safeBrand = escapeHtml(brandName);
  const safeDate = escapeHtml(dateLabel);

  // ปรับขนาดฟอนต์อัตโนมัติตามความยาวข้อความ
  const len = body.length;
  const bodySize =
    style === 'editorial-card'
      ? (len > 220 ? '34px' : '38px')
      : len < 70
        ? '56px'
        : len < 140
          ? '46px'
          : len < 220
            ? '38px'
            : '32px';

  const themes = {
    'dark-luxury': {
      bg: 'radial-gradient(circle at 20% 15%, rgba(212,175,55,0.16), transparent 45%), radial-gradient(circle at 85% 85%, rgba(212,175,55,0.10), transparent 50%), linear-gradient(160deg, #09090b 0%, #13151a 100%)',
      text: '#f4f4f5',
      muted: '#a1a1aa',
      accent: '#d4af37',
      border: 'rgba(212,175,55,0.35)',
      cardBg: 'rgba(18, 20, 26, 0.65)',
      font: "'Noto Serif Thai', serif"
    },
    'moody-film': {
      bg: 'radial-gradient(circle at 50% 30%, rgba(245,158,11,0.12), transparent 55%), linear-gradient(180deg, #111010 0%, #1c1917 55%, #0c0a09 100%)',
      text: '#f5f0e6',
      muted: '#a8a29e',
      accent: '#e5b869',
      border: 'rgba(245,240,230,0.14)',
      cardBg: 'rgba(28, 25, 23, 0.45)',
      font: "'Noto Serif Thai', serif"
    },
    'midnight-emerald': {
      bg: 'radial-gradient(circle at 80% 20%, rgba(52,211,153,0.16), transparent 45%), linear-gradient(155deg, #041310 0%, #0a241e 55%, #05110e 100%)',
      text: '#ecfdf5',
      muted: '#94b8ad',
      accent: '#6ee7b7',
      border: 'rgba(110,231,183,0.25)',
      cardBg: 'rgba(6, 30, 24, 0.55)',
      font: "'Prompt', sans-serif"
    },
    'minimal-paper': {
      bg: 'radial-gradient(circle at 15% 15%, rgba(180,150,100,0.10), transparent 45%), linear-gradient(180deg, #f8f4ec 0%, #efe8da 100%)',
      text: '#1f1d1a',
      muted: '#6b655c',
      accent: '#9a7228',
      border: 'rgba(31,29,26,0.14)',
      cardBg: 'rgba(255, 252, 246, 0.72)',
      font: "'Noto Serif Thai', serif"
    },
    'editorial-card': {
      bg: 'radial-gradient(circle at 90% 10%, rgba(99,102,241,0.18), transparent 45%), linear-gradient(160deg, #0b1020 0%, #12182b 60%, #090d18 100%)',
      text: '#f1f5f9',
      muted: '#94a3b8',
      accent: '#818cf8',
      border: 'rgba(129,140,248,0.28)',
      cardBg: 'rgba(15, 23, 42, 0.65)',
      font: "'Prompt', sans-serif"
    }
  };

  const t = themes[style] || themes['dark-luxury'];
  const isLeftAligned = style === 'editorial-card' || style === 'minimal-paper';

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+Thai:wght@400;600;700&family=Prompt:wght@300;400;500;600&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1080px;
      height: 1350px;
      background: ${t.bg};
      color: ${t.text};
      font-family: 'Prompt', sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 76px;
      position: relative;
      overflow: hidden;
    }
    .grain {
      position: absolute;
      inset: 0;
      opacity: 0.04;
      background-image: radial-gradient(#ffffff 1px, transparent 0);
      background-size: 6px 6px;
      pointer-events: none;
    }
    .frame {
      position: relative;
      width: 100%;
      height: 100%;
      border: 1.5px solid ${t.border};
      border-radius: 36px;
      background: ${t.cardBg};
      padding: 72px 76px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.35);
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
      border: 1px solid ${t.border};
      color: ${t.accent};
      font-size: 22px;
      font-weight: 500;
      letter-spacing: 0.04em;
    }
    .date-tag {
      font-size: 20px;
      color: ${t.muted};
      letter-spacing: 0.08em;
    }
    .content-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      text-align: ${isLeftAligned ? 'left' : 'center'};
      gap: 32px;
      padding: 36px 0;
    }
    .quote-mark {
      font-family: Georgia, serif;
      font-size: 96px;
      line-height: 0.5;
      color: ${t.accent};
      opacity: 0.45;
      margin-bottom: -8px;
    }
    .title {
      font-family: ${t.font};
      font-size: 44px;
      font-weight: 700;
      color: ${t.accent};
      line-height: 1.4;
    }
    .body {
      font-family: ${t.font};
      font-size: ${bodySize};
      font-weight: 400;
      line-height: 1.75;
      color: ${t.text};
      word-break: keep-all;
    }
    .divider {
      width: 84px;
      height: 3px;
      background: ${t.accent};
      opacity: 0.7;
      margin: ${isLeftAligned ? '0' : '0 auto'};
      border-radius: 999px;
    }
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-top: 1px solid ${t.border};
      padding-top: 28px;
      font-size: 22px;
      color: ${t.muted};
    }
    .credit {
      color: ${t.accent};
      font-weight: 500;
    }
  </style>
</head>
<body>
  <div class="grain"></div>
  <div class="frame">
    <div class="top-bar">
      <div class="badge">✦ ${safeBadge}</div>
      <div class="date-tag">${safeDate}</div>
    </div>

    <div class="content-wrap">
      ${!isLeftAligned ? '<div class="quote-mark">“</div>' : ''}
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

// ================= 6. รันกระบวนการผลิต 3-5 รูปต่อวัน =================
async function main() {
  const today = getBangkokDateString();
  console.log(`🚀 PrimeVault Auto Studio starting for ${today} (ICT)`);

  // ดึงการตั้งค่าจาก Supabase
  const { data: settings } = await supabase
    .from('app_settings')
    .select('*')
    .eq('id', 1)
    .single();

  const targetQuota = Math.min(Math.max(FORCE_QUOTA || settings?.daily_quota || 5, 1), 5);
  const brandName = settings?.brand_name || 'PrimeVault';
  const defaultCredit = settings?.default_credit || 'cr.Songsak';

  // เช็กว่าวันนี้สร้างไปแล้วกี่สล็อต (กันรันซ้ำ)
  const { data: existingDrops } = await supabase
    .from('daily_drops')
    .select('slot_number')
    .eq('drop_date', today);

  const doneSlots = new Set((existingDrops || []).map((d) => d.slot_number));

  // ดึงข้อความล่าสุดเพื่อกัน AI เขียนซ้ำ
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
      console.log(`✨ Generating slot ${slot}/${targetQuota} [${blueprint.type} / ${blueprint.style}]...`);

      let generated = null;
      try {
        generated = await generateWithGemini(blueprint, recentSamples, defaultCredit);
      } catch (err) {
        console.warn(`⚠️ Gemini failed on slot ${slot}: ${err.message}. Falling back to vault.`);
      }

      if (!generated) {
        generated = await fallbackFromVault(blueprint, defaultCredit);
      }

      if (!generated) {
        console.warn(`⚠️ No content available for slot ${slot}. Skipping.`);
        continue;
      }

      // บันทึกเนื้อหาใหม่ลงตาราง contents (หากไม่ได้ดึงมาจากของเดิม)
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

      // เรนเดอร์เป็นภาพ PNG ความละเอียดสูง (1080x1350)
      const html = buildPosterHtml({
        style: blueprint.style,
        badge: blueprint.label,
        title: generated.title,
        body: generated.body,
        credit: generated.author_credit,
        brandName,
        dateLabel: today
      });

      await page.setContent(html, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const imageBuffer = await page.screenshot({ type: 'png' });

      // อัปโหลดรูปขึ้น Supabase Storage
      const imagePath = `${today}/slot-${slot}-${blueprint.type}.png`;
      const { error: uploadErr } = await supabase.storage
        .from('quote-images')
        .upload(imagePath, imageBuffer, {
          contentType: 'image/png',
          upsert: true
        });

      if (uploadErr) {
        console.error(`❌ Storage upload failed on slot ${slot}:`, uploadErr.message);
        continue;
      }

      const { data: publicUrlData } = supabase.storage
        .from('quote-images')
        .getPublicUrl(imagePath);

      const captionReady = [
        generated.caption,
        '',
        generated.author_credit,
        '',
        generated.hashtags
      ]
        .filter((line) => line !== null && line !== undefined)
        .join('\n')
        .trim();

      // บันทึกคิวประจำวันลง daily_drops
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
        template_style: blueprint.style,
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