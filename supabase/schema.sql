-- =====================================================================
-- PrimeVault v2.0 — Complete Database Schema, Storage & Security (RLS)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ตารางหมวดหมู่ (Categories)
CREATE TABLE IF NOT EXISTS public.categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'fa-folder',
    color TEXT NOT NULL DEFAULT 'text-amber-400',
    default_hashtags TEXT DEFAULT '',
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. ตารางคลังเนื้อหาทั้งหมด (Contents: คำคม, กลอน, บทความ, คำสอน, นักปราชญ์)
CREATE TABLE IF NOT EXISTS public.contents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id TEXT NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
    content_type TEXT NOT NULL DEFAULT 'quote'
        CHECK (content_type IN ('quote', 'poem', 'article', 'teaching', 'philosopher', 'business')),
    title TEXT DEFAULT '',
    body TEXT NOT NULL,
    author_credit TEXT DEFAULT 'cr.Songsak',
    tags TEXT[] NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'unused'
        CHECK (status IN ('unused', 'queued', 'used')),
    used_count INT NOT NULL DEFAULT 0,
    last_used_at TIMESTAMPTZ,
    is_favorite BOOLEAN NOT NULL DEFAULT false,
    source TEXT NOT NULL DEFAULT 'manual'
        CHECK (source IN ('manual', 'seed', 'ai_auto')),
    content_hash TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contents_category ON public.contents(category_id);
CREATE INDEX IF NOT EXISTS idx_contents_status ON public.contents(status);
CREATE INDEX IF NOT EXISTS idx_contents_type ON public.contents(content_type);
CREATE INDEX IF NOT EXISTS idx_contents_created ON public.contents(created_at DESC);

-- 3. ตารางคิวรูปภาพอัตโนมัติรายวัน (Daily Auto Drops: 3-5 รูป/วัน)
CREATE TABLE IF NOT EXISTS public.daily_drops (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drop_date DATE NOT NULL,
    slot_number INT NOT NULL CHECK (slot_number BETWEEN 1 AND 10),
    content_id UUID REFERENCES public.contents(id) ON DELETE SET NULL,
    content_type TEXT NOT NULL,
    category_id TEXT REFERENCES public.categories(id) ON DELETE SET NULL,
    title TEXT DEFAULT '',
    body TEXT NOT NULL,
    caption_ready TEXT NOT NULL,
    hashtags TEXT DEFAULT '',
    template_style TEXT NOT NULL DEFAULT 'dark-luxury',
    image_path TEXT NOT NULL,
    image_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready'
        CHECK (status IN ('ready', 'posted', 'archived')),
    posted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (drop_date, slot_number)
);

CREATE INDEX IF NOT EXISTS idx_daily_drops_date ON public.daily_drops(drop_date DESC, slot_number ASC);

-- 4. ตารางตั้งค่าระบบและแบรนด์ (Singleton Row: id = 1)
CREATE TABLE IF NOT EXISTS public.app_settings (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    brand_name TEXT NOT NULL DEFAULT 'PrimeVault',
    default_credit TEXT NOT NULL DEFAULT 'cr.Songsak',
    default_footer TEXT NOT NULL DEFAULT '',
    daily_quota INT NOT NULL DEFAULT 5 CHECK (daily_quota BETWEEN 1 AND 10),
    enabled_types TEXT[] NOT NULL DEFAULT ARRAY['quote', 'poem', 'article', 'teaching', 'philosopher'],
    auto_mark_used_on_copy BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Trigger อัปเดต updated_at อัตโนมัติ
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_contents_updated ON public.contents;
CREATE TRIGGER trg_contents_updated
    BEFORE UPDATE ON public.contents
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_settings_updated ON public.app_settings;
CREATE TRIGGER trg_settings_updated
    BEFORE UPDATE ON public.app_settings
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 5. เปิดใช้งาน Row Level Security (ปลอดภัย: อนุญาตเฉพาะเจ้าของที่ล็อกอินแล้ว)
-- หมายเหตุ: GitHub Actions ใช้ SERVICE_ROLE_KEY ซึ่งข้าม RLS ได้เฉพาะฝั่ง Server เท่านั้น
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_drops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_all_categories" ON public.categories;
CREATE POLICY "owner_all_categories" ON public.categories
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "owner_all_contents" ON public.contents;
CREATE POLICY "owner_all_contents" ON public.contents
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "owner_all_daily_drops" ON public.daily_drops;
CREATE POLICY "owner_all_daily_drops" ON public.daily_drops
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "owner_all_settings" ON public.app_settings;
CREATE POLICY "owner_all_settings" ON public.app_settings
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 6. สร้าง Storage Bucket สำหรับเก็บรูปภาพที่สร้างอัตโนมัติ (ฟรี 1GB)
INSERT INTO storage.buckets (id, name, public)
VALUES ('quote-images', 'quote-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "public_read_quote_images" ON storage.objects;
CREATE POLICY "public_read_quote_images" ON storage.objects
    FOR SELECT TO public USING (bucket_id = 'quote-images');

DROP POLICY IF EXISTS "auth_write_quote_images" ON storage.objects;
CREATE POLICY "auth_write_quote_images" ON storage.objects
    FOR INSERT TO authenticated WITH CHECK (bucket_id = 'quote-images');

DROP POLICY IF EXISTS "auth_delete_quote_images" ON storage.objects;
CREATE POLICY "auth_delete_quote_images" ON storage.objects
    FOR DELETE TO authenticated USING (bucket_id = 'quote-images');

-- 7. หมวดหมู่ตั้งต้น 20 หมวด (อ้างอิงจากคลังเดิม + เพิ่ม Hashtag พื้นฐาน)
INSERT INTO public.categories (id, name, icon, color, default_hashtags, sort_order) VALUES
('encourage',  'พลังใจ / ปลอบโยน',        'fa-hand-holding-heart',       'text-pink-400',    '#พลังใจ #กำลังใจ #ฮีลใจ', 1),
('success',    'ธุรกิจ / ความสำเร็จ',       'fa-rocket',                   'text-amber-400',   '#ข้อคิดธุรกิจ #ความสำเร็จ #พัฒนาตัวเอง', 2),
('stoic',      'เตือนสติ / สัจธรรม',        'fa-scale-balanced',           'text-slate-300',   '#เตือนสติ #สัจธรรม #ข้อคิดชีวิต', 3),
('romance',    'ความรัก / โรแมนติก',        'fa-gem',                      'text-rose-400',    '#ความรัก #แคปชั่นความรัก', 4),
('moveon',     'อกหัก / มูฟออน',           'fa-person-walking-arrow-right','text-orange-400', '#มูฟออน #บทเรียนความรัก', 5),
('comedy',     'ตลก / แคปชั่นกวนๆ',        'fa-masks-theater',            'text-yellow-400',  '#แคปชั่นกวนๆ #คลายเครียด', 6),
('poem',       'บทกวีกวีศิลป์',             'fa-feather',                  'text-purple-400',  '#บทกวี #กลอนชีวิต #นักเขียน', 7),
('positive',   'คิดบวก / พลังบวก',          'fa-sun',                      'text-amber-300',   '#พลังบวก #คิดบวก', 8),
('nature',     'ธรรมชาติ / การใช้ชีวิต',     'fa-leaf',                     'text-emerald-400', '#ใช้ชีวิต #ความเรียบง่าย', 9),
('sharp',      'คำคม/กลอน เด็ดๆ โดนๆ',      'fa-fire',                     'text-red-400',     '#คำคมโดนๆ #คำคมชีวิต', 10),
('cheerup',    'ให้กำลังใจ',               'fa-star',                     'text-yellow-300',  '#ให้กำลังใจ #สู้ต่อไป', 11),
('growth',     'การเติบโต',                'fa-seedling',                 'text-emerald-300', '#การเติบโต #พัฒนาตนเอง', 12),
('friendship', 'มิตรภาพ',                  'fa-user-group',               'text-indigo-300',  '#มิตรภาพ #เพื่อนแท้', 13),
('working',    'ชีวิตวัยทำงาน / สู้ชีวิต',    'fa-briefcase',                'text-slate-400',   '#มนุษย์เงินเดือน #สู้ชีวิต', 14),
('heal',       'ฮีลใจ',                    'fa-heart-circle-check',       'text-teal-300',    '#ฮีลใจ #พักใจ', 15),
('journey',    'การเดินทาง',               'fa-route',                    'text-sky-400',     '#การเดินทาง #ชีวิตคือการเดินทาง', 16),
('memory',     'อดีต / ความทรงจำ',         'fa-clock-rotate-left',        'text-amber-500',   '#ความทรงจำ #วันวาน', 17),
('rule',       'กฎเหล็ก',                  'fa-gavel',                    'text-red-500',     '#กฎเหล็กชีวิต #วินัย', 18),
('brainflow',  'สมองไหล / ปรัชญา',         'fa-brain',                    'text-indigo-400',  '#ปรัชญาชีวิต #นักปราชญ์', 19),
('father',     'คำสอนจากพ่อ',              'fa-hands-holding-child',      'text-amber-300',   '#คำสอน #ข้อคิดเตือนใจ', 20)
ON CONFLICT (id) DO NOTHING;