// PrimeVault v2.5 Flagship — Main Application Controller

const CONTENT_TYPES = {
  quote:       { label: 'คำคม',        badge: 'bg-amber-500/12 text-amber-300 border-amber-400/25' },
  poem:        { label: 'บทกวี/กลอน',   badge: 'bg-purple-500/12 text-purple-300 border-purple-400/25' },
  article:     { label: 'บทความสั้น',   badge: 'bg-sky-500/12 text-sky-300 border-sky-400/25' },
  teaching:    { label: 'คำสอน',       badge: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25' },
  philosopher: { label: 'นักปราชญ์',    badge: 'bg-indigo-500/12 text-indigo-300 border-indigo-400/25' },
  business:    { label: 'ธุรกิจ',       badge: 'bg-rose-500/12 text-rose-300 border-rose-400/25' }
};

const ICON_OPTIONS = [
  'fa-folder', 'fa-hand-holding-heart', 'fa-rocket', 'fa-scale-balanced', 'fa-gem',
  'fa-person-walking-arrow-right', 'fa-masks-theater', 'fa-feather', 'fa-sun', 'fa-leaf',
  'fa-fire', 'fa-star', 'fa-seedling', 'fa-user-group', 'fa-briefcase',
  'fa-heart-circle-check', 'fa-route', 'fa-clock-rotate-left', 'fa-gavel', 'fa-brain',
  'fa-hands-holding-child', 'fa-crown', 'fa-lightbulb', 'fa-compass', 'fa-book',
  'fa-bolt', 'fa-shield-halved', 'fa-mountain', 'fa-moon', 'fa-trophy'
];

const COLOR_OPTIONS = [
  { cls: 'text-amber-400',   swatch: '#fbbf24' },
  { cls: 'text-pink-400',    swatch: '#f472b6' },
  { cls: 'text-rose-400',    swatch: '#fb7185' },
  { cls: 'text-orange-400',  swatch: '#fb923c' },
  { cls: 'text-yellow-300',  swatch: '#fde047' },
  { cls: 'text-emerald-400', swatch: '#34d399' },
  { cls: 'text-teal-300',    swatch: '#5eead4' },
  { cls: 'text-sky-400',     swatch: '#38bdf8' },
  { cls: 'text-indigo-400',  swatch: '#818cf8' },
  { cls: 'text-purple-400',  swatch: '#c084fc' },
  { cls: 'text-red-400',     swatch: '#f87171' },
  { cls: 'text-slate-300',   swatch: '#cbd5e1' },
  { cls: 'bg-gradient-to-r from-[#f3d98b] to-[#d4af37] text-transparent bg-clip-text', swatch: 'linear-gradient(135deg,#f3d98b,#d4af37)' },
  { cls: 'bg-gradient-to-r from-pink-500 to-rose-400 text-transparent bg-clip-text',   swatch: 'linear-gradient(135deg,#ec4899,#fb7185)' },
  { cls: 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-transparent bg-clip-text',swatch: 'linear-gradient(135deg,#34d399,#22d3ee)' },
  { cls: 'bg-gradient-to-r from-indigo-400 to-purple-500 text-transparent bg-clip-text',swatch: 'linear-gradient(135deg,#818cf8,#a855f7)' }
];

window.PrimeApp = (() => {
  let sb = null;
  let state = {
    user: null,
    activeTab: 'drops',
    loading: false,
    settings: {
      brand_name: 'PrimeVault',
      default_credit: 'cr.Songsak',
      default_footer: '',
      daily_quota: 5,
      auto_mark_used_on_copy: true
    },
    categories: [],
    drops: [],
    contents: [],
    selectedDropDate: 'all',
    selectedDropStatus: 'all',
    lightboxDropId: null,
    vaultCategory: 'all',
    vaultType: 'all',
    vaultStatus: 'unused',
    vaultSearch: '',
    vaultSort: 'newest',
    vaultView: 'grid',
    vaultLimit: 48
  };

  // ================= Utilities =================
  const esc = (s = '') =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');

  function getGreeting() {
    const hr = parseInt(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }).format(new Date()), 10);
    if (hr < 12) return 'สวัสดีตอนเช้า';
    if (hr < 17) return 'สวัสดีตอนบ่าย';
    if (hr < 21) return 'สวัสดีตอนเย็น';
    return 'สวัสดีตอนค่ำ';
  }

  function getTodayBangkok() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  }

  function formatStyleLabel(styleStr = '') {
    const parts = String(styleStr).split('|');
    if (parts.length >= 3) {
      const bg = parts[0].startsWith('custom:') ? 'พื้นหลังอัปเอง' : parts[0].startsWith('pexels:') ? 'ภาพถ่าย Pexels' : parts[0].replace('theme:', '');
      return `${bg} • ${parts[2]}`;
    }
    return styleStr || 'dark-luxury';
  }

  function toast(msg, type = 'success') {
    const el = document.getElementById('toast');
    const icon = document.getElementById('toastIcon');
    const text = document.getElementById('toastText');
    if (!el || !icon || !text) return;

    text.textContent = msg;
    icon.className =
      type === 'error'
        ? 'fa-solid fa-circle-exclamation text-rose-400'
        : type === 'info'
          ? 'fa-solid fa-circle-info text-sky-400'
          : 'fa-solid fa-circle-check text-gold-400';

    el.classList.remove('translate-y-24', 'opacity-0', 'pointer-events-none');
    el.classList.add('translate-y-0', 'opacity-100');
    clearTimeout(window.__pvToastTimer);
    window.__pvToastTimer = setTimeout(() => {
      el.classList.add('translate-y-24', 'opacity-0', 'pointer-events-none');
      el.classList.remove('translate-y-0', 'opacity-100');
    }, 2800);
  }

  async function sha256(text) {
    const normalized = String(text || '').trim().replace(/\s+/g, ' ');
    if (window.crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < normalized.length; i++) {
      h ^= normalized.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv_${(h >>> 0).toString(16)}_${normalized.length}`;
  }

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  }

  function setSyncSpinning(flag) {
    state.loading = flag;
    document.querySelectorAll('.sync-icon').forEach((el) => el.classList.toggle('fa-spin', flag));
  }

  function renderSkeletons() {
    const dropsGrid = document.getElementById('dropsGrid');
    if (dropsGrid && state.drops.length === 0) {
      dropsGrid.innerHTML = Array.from({ length: 3 }).map(() => `
        <div class="surface-card rounded-3xl overflow-hidden animate-pulse">
          <div class="aspect-[4/5] bg-white/[0.04]"></div>
          <div class="p-4 space-y-3">
            <div class="h-3 bg-white/[0.06] rounded w-1/3"></div>
            <div class="h-4 bg-white/[0.06] rounded w-5/6"></div>
            <div class="grid grid-cols-2 gap-2 pt-2">
              <div class="h-9 bg-white/[0.06] rounded-xl"></div>
              <div class="h-9 bg-white/[0.06] rounded-xl"></div>
            </div>
          </div>
        </div>`).join('');
    }
  }

  // ================= Initialization & Auth =================
  async function init() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const cfg = window.PRIMEVAULT_CONFIG || {};
    const isUnconfigured =
      !cfg.SUPABASE_URL ||
      !cfg.SUPABASE_ANON_KEY ||
      cfg.SUPABASE_URL.includes('YOUR_PROJECT_ID') ||
      cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE');

    if (isUnconfigured) {
      document.getElementById('configWarning')?.classList.remove('hidden');
      document.getElementById('authView')?.classList.add('hidden');
      return;
    }

    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

    initCategoryPickers();
    window.QuoteStudio?.initSwatches?.();
    bindKeyboardShortcuts();

    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      state.user = session.user;
      await enterApp();
    } else {
      document.getElementById('authView')?.classList.remove('hidden');
    }

    sb.auth.onAuthStateChange(async (_event, sessionNow) => {
      if (sessionNow?.user && !state.user) {
        state.user = sessionNow.user;
        await enterApp();
      } else if (!sessionNow?.user && state.user) {
        state.user = null;
        document.getElementById('appView')?.classList.add('hidden');
        document.getElementById('authView')?.classList.remove('hidden');
      }
    });
  }

  async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errBox = document.getElementById('loginError');
    const btn = document.getElementById('loginBtn');

    errBox.classList.add('hidden');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> กำลังตรวจสอบสิทธิ์...';

    const { data, error } = await sb.auth.signInWithPassword({ email, password });

    btn.disabled = false;
    btn.innerHTML = '<span>เข้าสู่ระบบ</span><i class="fa-solid fa-arrow-right text-xs"></i>';

    if (error) {
      errBox.textContent = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง: ' + error.message;
      errBox.classList.remove('hidden');
      return;
    }

    state.user = data.user;
    await enterApp();
  }

  async function signOut() {
    await sb.auth.signOut();
    toast('ออกจากระบบแล้ว', 'info');
  }

  async function enterApp() {
    document.getElementById('authView')?.classList.add('hidden');
    document.getElementById('appView')?.classList.remove('hidden');

    const userEmailEl = document.getElementById('sidebarUserEmail');
    if (userEmailEl && state.user?.email) userEmailEl.textContent = state.user.email;

    const greetingEl = document.getElementById('heroGreeting');
    if (greetingEl) greetingEl.textContent = getGreeting();

    renderSkeletons();
    switchTab('drops');
    await refreshAll();
  }

  async function refreshAll() {
    setSyncSpinning(true);
    try {
      const [settingsRes, catRes, dropsRes, contentsRes] = await Promise.all([
        sb.from('app_settings').select('*').eq('id', 1).maybeSingle(),
        sb.from('categories').select('*').order('sort_order', { ascending: true }),
        sb.from('daily_drops').select('*').order('drop_date', { ascending: false }).order('slot_number', { ascending: true }).limit(150),
        sb.from('contents').select('*').order('created_at', { ascending: false }).limit(2000)
      ]);

      if (settingsRes.data) state.settings = settingsRes.data;
      if (catRes.data) state.categories = catRes.data;
      if (dropsRes.data) state.drops = dropsRes.data;
      if (contentsRes.data) state.contents = contentsRes.data;

      syncSettingsToUI();
      populateCategorySelects();
      renderDrops();
      renderVault();
      updateStats();
    } catch (err) {
      toast('โหลดข้อมูลไม่สำเร็จ: ' + err.message, 'error');
    } finally {
      setSyncSpinning(false);
    }
  }

  // ================= Navigation =================
  function switchTab(tab) {
    state.activeTab = tab;
    ['drops', 'vault', 'studio', 'settings'].forEach((t) => {
      document.getElementById(`panel-${t}`)?.classList.toggle('hidden', t !== tab);
      document.querySelectorAll(`[data-tab="${t}"]`).forEach((btn) => {
        const active = t === tab;
        btn.classList.toggle('nav-active', active);
      });
    });

    if (tab === 'studio') {
      const brandInput = document.getElementById('studioBrand');
      const creditInput = document.getElementById('studioCredit');
      if (brandInput && !brandInput.value) brandInput.value = state.settings.brand_name || 'PrimeVault';
      if (creditInput && !creditInput.value) creditInput.value = state.settings.default_credit || 'cr.Songsak';
      window.QuoteStudio?.render?.();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateStats() {
    const total = state.contents.length;
    const unused = state.contents.filter((c) => c.status === 'unused').length;
    const used = state.contents.filter((c) => c.status === 'used').length;
    const fav = state.contents.filter((c) => c.is_favorite).length;
    const readyDrops = state.drops.filter((d) => d.status === 'ready').length;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('statReadyDrops', readyDrops);
    setTxt('statTotalVault', total);
    setTxt('statUnusedVault', unused);
    setTxt('statUsedVault', used);
    setTxt('navBadgeDrops', readyDrops);
    setTxt('navBadgeVault', unused);
    setTxt('pillCountUnused', unused);
    setTxt('pillCountAll', total);
    setTxt('pillCountFav', fav);
    setTxt('pillCountUsed', used);

    // Today's posting progress
    const today = getTodayBangkok();
    const todayDrops = state.drops.filter((d) => d.drop_date === today);
    const postedToday = todayDrops.filter((d) => d.status === 'posted').length;
    const totalToday = todayDrops.length;
    const pct = totalToday > 0 ? Math.round((postedToday / totalToday) * 100) : 0;

    setTxt('todayProgressText', totalToday > 0 ? `โพสต์แล้ว ${postedToday} จาก ${totalToday} รูปวันนี้` : `รอระบบอัตโนมัติ (ตั้งไว้ ${state.settings.daily_quota || 5} รูป/วัน)`);
    setTxt('todayProgressPct', `${pct}%`);
    const bar = document.getElementById('todayProgressBar');
    if (bar) bar.style.width = `${pct}%`;
  }

  // ================= Tab 1: Daily Auto Drops + Lightbox =================
  function renderDrops() {
    const datePills = document.getElementById('dropDatePills');
    const uniqueDates = [...new Set(state.drops.map((d) => d.drop_date))].slice(0, 7);

    if (datePills) {
      const today = getTodayBangkok();
      const pills = [
        { val: 'all', label: 'ทั้งหมด' },
        ...uniqueDates.map((d) => ({ val: d, label: d === today ? `วันนี้ (${d.slice(5)})` : d }))
      ];
      datePills.innerHTML = pills.map((p) => {
        const active = state.selectedDropDate === p.val;
        return `<button onclick="window.PrimeApp.setDropDate('${p.val}')" class="px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition border ${
          active ? 'bg-gold-500/15 text-gold-300 border-gold-400/40 font-medium' : 'bg-white/[0.03] text-zinc-400 border-white/10 hover:text-white'
        }">${esc(p.label)}</button>`;
      }).join('');
    }

    document.querySelectorAll('[data-drop-status]').forEach((btn) => {
      const active = btn.dataset.dropStatus === state.selectedDropStatus;
      btn.classList.toggle('bg-white/10', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('text-zinc-400', !active);
    });

    const filtered = state.drops.filter((d) => {
      if (state.selectedDropDate !== 'all' && d.drop_date !== state.selectedDropDate) return false;
      if (state.selectedDropStatus !== 'all' && d.status !== state.selectedDropStatus) return false;
      return true;
    });

    const grid = document.getElementById('dropsGrid');
    const empty = document.getElementById('dropsEmpty');
    if (!grid || !empty) return;

    if (filtered.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = filtered.map((d) => {
      const tMeta = CONTENT_TYPES[d.content_type] || CONTENT_TYPES.quote;
      const isPosted = d.status === 'posted';
      return `
        <article class="surface-card group rounded-3xl overflow-hidden flex flex-col border ${isPosted ? 'border-emerald-500/20 opacity-85' : 'border-white/[0.07] hover:border-gold-400/35'} transition-all duration-300 hover:-translate-y-0.5">
          <div onclick="window.PrimeApp.openLightbox('${d.id}')" class="relative aspect-[4/5] bg-black/60 overflow-hidden cursor-pointer">
            <img src="${esc(d.image_url)}" alt="${esc(d.title || 'PrimeVault Visual')}" loading="lazy" class="w-full h-full object-cover transition duration-500 group-hover:scale-[1.03]" />
            <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30 opacity-90"></div>

            <div class="absolute top-3.5 left-3.5 flex items-center gap-1.5">
              <span class="px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur-md border ${tMeta.badge}">${tMeta.label}</span>
              <span class="px-2 py-1 rounded-full text-[10px] backdrop-blur-md bg-black/50 text-zinc-200 border border-white/10">#${d.slot_number}</span>
            </div>

            <div class="absolute top-3.5 right-3.5">
              <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md flex items-center gap-1 ${isPosted ? 'bg-emerald-500/90 text-black' : 'bg-gold-400/95 text-black'}">
                <i class="fa-solid ${isPosted ? 'fa-check' : 'fa-bolt'} text-[10px]"></i>
                ${isPosted ? 'โพสต์แล้ว' : 'พร้อมโพสต์'}
              </span>
            </div>

            <div class="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] text-zinc-200/90">
              <span><i class="fa-regular fa-calendar mr-1.5 text-gold-300"></i>${esc(d.drop_date)}</span>
              <span class="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[10px] opacity-0 group-hover:opacity-100 transition">
                <i class="fa-solid fa-expand mr-1"></i>ดูเต็มจอ
              </span>
            </div>
          </div>

          <div class="p-4 flex-1 flex flex-col justify-between gap-3.5">
            <div class="space-y-1.5">
              <div class="text-[10px] text-zinc-500 truncate">${esc(formatStyleLabel(d.template_style))}</div>
              ${d.title ? `<h3 class="text-sm font-semibold text-gold-300 line-clamp-1">${esc(d.title)}</h3>` : ''}
              <p class="text-xs text-zinc-300 leading-relaxed line-clamp-3 whitespace-pre-line font-light">${esc(d.caption_ready)}</p>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-3 border-t border-white/[0.06]">
              <button onclick="window.PrimeApp.downloadDropById('${d.id}')" class="py-2.5 px-3 rounded-xl bg-gradient-to-r from-gold-400 to-gold-500 text-black font-semibold text-xs hover:brightness-110 transition flex items-center justify-center gap-1.5">
                <i class="fa-solid fa-download"></i> โหลดรูป
              </button>
              <button onclick="window.PrimeApp.copyDropCaption('${d.id}')" class="py-2.5 px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-white text-xs transition flex items-center justify-center gap-1.5">
                <i class="fa-regular fa-copy"></i> ก๊อปแคปชัน
              </button>
              <button onclick="window.PrimeApp.toggleDropPosted('${d.id}')" class="py-2 px-3 rounded-xl border ${isPosted ? 'border-white/10 text-zinc-400 hover:text-white' : 'border-emerald-500/35 text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20'} text-xs transition flex items-center justify-center gap-1.5">
                <i class="fa-solid ${isPosted ? 'fa-rotate-left' : 'fa-check'}"></i> ${isPosted ? 'คืนสถานะ' : 'โพสต์แล้ว'}
              </button>
              <div class="grid grid-cols-2 gap-1.5">
                <button onclick="window.PrimeApp.shareDrop('${d.id}')" class="py-2 rounded-xl border border-white/10 text-zinc-300 hover:bg-white/10 text-xs transition flex items-center justify-center" title="แชร์ไปยังแอปอื่น">
                  <i class="fa-solid fa-share-nodes"></i>
                </button>
                <button onclick="window.PrimeApp.openDropInStudio('${d.id}')" class="py-2 rounded-xl border border-white/10 text-zinc-300 hover:bg-white/10 text-xs transition flex items-center justify-center" title="แต่งใหม่ในสตูดิโอ">
                  <i class="fa-solid fa-wand-magic-sparkles"></i>
                </button>
              </div>
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function openLightbox(id) {
    const d = state.drops.find((x) => x.id === id);
    if (!d) return;
    state.lightboxDropId = id;
    const tMeta = CONTENT_TYPES[d.content_type] || CONTENT_TYPES.quote;

    document.getElementById('lbImage').src = d.image_url;
    document.getElementById('lbBadge').textContent = `${tMeta.label} • #${d.slot_number}`;
    document.getElementById('lbDate').textContent = `${d.drop_date} • ${formatStyleLabel(d.template_style)}`;
    document.getElementById('lbTitle').textContent = d.title || 'คอนเทนต์อัตโนมัติพร้อมโพสต์';
    document.getElementById('lbCaption').value = d.caption_ready;

    const statusBtn = document.getElementById('lbStatusBtn');
    const isPosted = d.status === 'posted';
    statusBtn.innerHTML = isPosted
      ? '<i class="fa-solid fa-rotate-left"></i> เปลี่ยนกลับเป็นพร้อมโพสต์'
      : '<i class="fa-solid fa-check"></i> ทำเครื่องหมายว่าโพสต์แล้ว';

    document.getElementById('lightboxModal').classList.remove('hidden');
  }

  function closeLightbox() {
    document.getElementById('lightboxModal')?.classList.add('hidden');
    state.lightboxDropId = null;
  }

  async function downloadDropById(id) {
    const d = state.drops.find((x) => x.id === id);
    if (!d) return;
    try {
      toast('กำลังดาวน์โหลดภาพความละเอียดสูง...', 'info');
      const res = await fetch(d.image_url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `primevault-${d.drop_date}-slot-${d.slot_number}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
      toast('บันทึกรูปลงเครื่องเรียบร้อย');
    } catch {
      window.open(d.image_url, '_blank');
    }
  }

  async function shareDrop(id) {
    const d = state.drops.find((x) => x.id === id);
    if (!d) return;
    try {
      const res = await fetch(d.image_url);
      const blob = await res.blob();
      const file = new File([blob], `primevault-${d.drop_date}-${d.slot_number}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: d.title || 'PrimeVault', text: d.caption_ready });
        return;
      }
      await copyToClipboard(d.caption_ready);
      toast('อุปกรณ์นี้ไม่รองรับการแชร์ไฟล์ตรง จึงคัดลอกแคปชันไว้ให้แล้ว', 'info');
    } catch (err) {
      if (err?.name !== 'AbortError') toast('แชร์ไม่สำเร็จ ลองกดโหลดรูปแทนครับ', 'error');
    }
  }

  async function copyDropCaption(id) {
    const item = state.drops.find((d) => d.id === id);
    if (!item) return;
    const textToCopy = state.lightboxDropId === id
      ? (document.getElementById('lbCaption')?.value || item.caption_ready)
      : item.caption_ready;
    await copyToClipboard(textToCopy);
    toast('คัดลอกแคปชันพร้อมแฮชแท็กแล้ว');
  }

  async function toggleDropPosted(id) {
    const item = state.drops.find((d) => d.id === id);
    if (!item) return;
    const nextStatus = item.status === 'posted' ? 'ready' : 'posted';

    const { error } = await sb
      .from('daily_drops')
      .update({ status: nextStatus, posted_at: nextStatus === 'posted' ? new Date().toISOString() : null })
      .eq('id', id);

    if (error) return toast('อัปเดตสถานะไม่สำเร็จ', 'error');
    item.status = nextStatus;

    if (nextStatus === 'posted' && item.content_id) {
      const c = state.contents.find((x) => x.id === item.content_id);
      if (c) {
        c.status = 'used';
        c.used_count = (c.used_count || 0) + 1;
        await sb.from('contents').update({
          status: 'used',
          used_count: c.used_count,
          last_used_at: new Date().toISOString()
        }).eq('id', c.id);
      }
    }

    renderDrops();
    renderVault();
    updateStats();
    if (state.lightboxDropId === id) openLightbox(id);
    toast(nextStatus === 'posted' ? 'บันทึกว่าโพสต์เรียบร้อยแล้ว' : 'คืนสถานะเป็นพร้อมโพสต์');
  }

  function openDropInStudio(id) {
    const item = state.drops.find((d) => d.id === id);
    if (!item) return;
    closeLightbox();
    const tMeta = CONTENT_TYPES[item.content_type] || CONTENT_TYPES.quote;
    switchTab('studio');
    window.QuoteStudio.loadContent({
      badge: tMeta.label,
      title: item.title,
      body: item.body,
      credit: state.settings.default_credit,
      brand: state.settings.brand_name,
      style: item.template_style
    });
  }

  // ================= Tab 2: Content Vault Pro =================
  function getCategory(id) {
    return state.categories.find((c) => c.id === id) || { name: 'ทั่วไป', icon: 'fa-folder', color: 'text-zinc-400', default_hashtags: '' };
  }

  function populateCategorySelects() {
    const opts = state.categories.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');

    const vaultCat = document.getElementById('vaultCategoryFilter');
    if (vaultCat) {
      vaultCat.innerHTML = '<option value="all">ทุกหมวดหมู่</option>' + opts;
      vaultCat.value = state.vaultCategory;
    }

    const modalCat = document.getElementById('contentCategory');
    if (modalCat) modalCat.innerHTML = opts;

    const catList = document.getElementById('categoryManageList');
    if (catList) {
      catList.innerHTML = state.categories.map((c) => `
        <div class="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-8 h-8 rounded-lg bg-white/[0.04] flex items-center justify-center shrink-0">
              <i class="fa-solid ${esc(c.icon)} ${esc(c.color)} text-xs"></i>
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white truncate">${esc(c.name)}</div>
              <div class="text-[10px] text-zinc-500 truncate">${esc(c.default_hashtags || 'ไม่มีแฮชแท็กเริ่มต้น')}</div>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button onclick="window.PrimeApp.editCategory('${esc(c.id)}')" class="w-7 h-7 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white text-xs"><i class="fa-solid fa-pen"></i></button>
            <button onclick="window.PrimeApp.deleteCategory('${esc(c.id)}')" class="w-7 h-7 rounded-lg hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 text-xs"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>`).join('');
    }
  }

  function getFilteredVault() {
    const q = state.vaultSearch.trim().toLowerCase();
    let list = state.contents.filter((c) => {
      if (state.vaultCategory !== 'all' && c.category_id !== state.vaultCategory) return false;
      if (state.vaultType !== 'all' && c.content_type !== state.vaultType) return false;
      if (state.vaultStatus === 'favorite' && !c.is_favorite) return false;
      if (['unused', 'queued', 'used'].includes(state.vaultStatus) && c.status !== state.vaultStatus) return false;
      if (q && !(c.body.toLowerCase().includes(q) || (c.title || '').toLowerCase().includes(q))) return false;
      return true;
    });

    if (state.vaultSort === 'oldest') {
      list = [...list].reverse();
    } else if (state.vaultSort === 'shortest') {
      list = [...list].sort((a, b) => a.body.length - b.body.length);
    } else if (state.vaultSort === 'longest') {
      list = [...list].sort((a, b) => b.body.length - a.body.length);
    } else if (state.vaultSort === 'random') {
      list = [...list].sort(() => Math.random() - 0.5);
    }
    return list;
  }

  function renderVault() {
    document.querySelectorAll('[data-vault-status]').forEach((btn) => {
      const active = btn.dataset.vaultStatus === state.vaultStatus;
      btn.classList.toggle('bg-gold-500/15', active);
      btn.classList.toggle('text-gold-300', active);
      btn.classList.toggle('border-gold-400/35', active);
      btn.classList.toggle('text-zinc-400', !active);
    });

    document.querySelectorAll('[data-vault-view]').forEach((btn) => {
      const active = btn.dataset.vaultView === state.vaultView;
      btn.classList.toggle('bg-white/10', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('text-zinc-500', !active);
    });

    const filtered = getFilteredVault();
    const countEl = document.getElementById('vaultResultCount');
    if (countEl) countEl.textContent = `พบ ${filtered.length.toLocaleString()} รายการ`;

    const grid = document.getElementById('vaultGrid');
    const empty = document.getElementById('vaultEmpty');
    const loadMoreWrap = document.getElementById('vaultLoadMoreWrap');
    if (!grid || !empty) return;

    grid.className = state.vaultView === 'list'
      ? 'flex flex-col gap-2.5'
      : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';

    if (filtered.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      loadMoreWrap?.classList.add('hidden');
      return;
    }

    empty.classList.add('hidden');
    const slice = filtered.slice(0, state.vaultLimit);
    loadMoreWrap?.classList.toggle('hidden', filtered.length <= state.vaultLimit);
    const remEl = document.getElementById('vaultRemainingCount');
    if (remEl) remEl.textContent = (filtered.length - slice.length).toLocaleString();

    grid.innerHTML = slice.map((c) => {
      const cat = getCategory(c.category_id);
      const tMeta = CONTENT_TYPES[c.content_type] || CONTENT_TYPES.quote;
      const isUsed = c.status === 'used';

      if (state.vaultView === 'list') {
        return `
          <article class="surface-card rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${isUsed ? 'border-white/[0.04] opacity-75' : 'border-white/[0.07] hover:border-gold-400/30'} transition">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center gap-2 text-[11px] text-zinc-400">
                <i class="fa-solid ${esc(cat.icon)} ${esc(cat.color)}"></i>
                <span class="truncate">${esc(cat.name)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] border ${tMeta.badge}">${tMeta.label}</span>
              </div>
              <p class="text-sm text-zinc-100 line-clamp-2 font-light">${esc(c.body)}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button onclick="window.PrimeApp.smartCopy('${c.id}')" class="px-3 py-1.5 rounded-xl bg-gold-500/15 text-gold-300 border border-gold-400/25 hover:bg-gold-400 hover:text-black text-xs font-medium transition">Smart Copy</button>
              <button onclick="window.PrimeApp.openVaultInStudio('${c.id}')" class="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/10 text-zinc-200 text-xs flex items-center justify-center" title="สร้างภาพ"><i class="fa-solid fa-image"></i></button>
              <button onclick="window.PrimeApp.toggleFavorite('${c.id}')" class="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/10 ${c.is_favorite ? 'text-rose-400' : 'text-zinc-500'} text-xs flex items-center justify-center"><i class="fa-${c.is_favorite ? 'solid' : 'regular'} fa-heart"></i></button>
              <button onclick="window.PrimeApp.openContentModal('${c.id}')" class="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/10 text-zinc-400 hover:text-white text-xs flex items-center justify-center"><i class="fa-solid fa-pen"></i></button>
            </div>
          </article>`;
      }

      return `
        <article class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 border ${isUsed ? 'border-white/[0.04] opacity-75' : 'border-white/[0.07] hover:border-gold-400/35'} transition-all duration-200">
          <div>
            <div class="flex items-center justify-between gap-2 mb-3.5">
              <div class="flex items-center gap-2 min-w-0">
                <div class="w-7 h-7 rounded-lg bg-white/[0.04] flex items-center justify-center shrink-0">
                  <i class="fa-solid ${esc(cat.icon)} ${esc(cat.color)} text-[11px]"></i>
                </div>
                <span class="text-xs text-zinc-400 truncate">${esc(cat.name)}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <span class="px-2 py-0.5 rounded-full text-[10px] border ${tMeta.badge}">${tMeta.label}</span>
                <button onclick="window.PrimeApp.toggleFavorite('${c.id}')" class="w-7 h-7 rounded-lg hover:bg-white/10 transition flex items-center justify-center ${c.is_favorite ? 'text-rose-400' : 'text-zinc-500'}" title="รายการโปรด">
                  <i class="fa-${c.is_favorite ? 'solid' : 'regular'} fa-heart text-xs"></i>
                </button>
              </div>
            </div>

            ${c.title ? `<h3 class="text-sm font-semibold text-gold-300 mb-1.5">${esc(c.title)}</h3>` : ''}
            <p class="text-[14px] text-zinc-100 leading-[1.75] whitespace-pre-line font-light">${esc(c.body)}</p>
          </div>

          <div class="pt-3.5 border-t border-white/[0.06] flex flex-col gap-2.5">
            <div class="flex items-center justify-between text-[11px] text-zinc-500">
              <span class="flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full ${c.status === 'used' ? 'bg-emerald-400' : c.status === 'queued' ? 'bg-amber-400' : 'bg-sky-400'}"></span>
                ${c.status === 'used' ? `ใช้แล้ว ${c.used_count || 1} ครั้ง` : c.status === 'queued' ? 'คิวอัตโนมัติ' : 'ยังไม่เคยใช้'}
              </span>
              <span class="truncate max-w-[120px]">${esc(c.author_credit || '')}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <button onclick="window.PrimeApp.smartCopy('${c.id}')" class="flex-1 py-2 px-3 rounded-xl bg-gold-500/15 text-gold-300 border border-gold-400/25 hover:bg-gold-400 hover:text-black text-xs font-medium transition flex items-center justify-center gap-1.5">
                <i class="fa-regular fa-copy"></i> Smart Copy
              </button>
              <button onclick="window.PrimeApp.openVaultInStudio('${c.id}')" class="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/10 text-zinc-200 text-xs transition flex items-center justify-center" title="สร้างภาพคำคม">
                <i class="fa-solid fa-wand-magic-sparkles"></i>
              </button>
              <button onclick="window.PrimeApp.toggleUsed('${c.id}')" class="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/10 ${isUsed ? 'text-emerald-400' : 'text-zinc-400'} text-xs transition flex items-center justify-center" title="สลับสถานะใช้แล้ว">
                <i class="fa-solid fa-check-double"></i>
              </button>
              <button onclick="window.PrimeApp.openContentModal('${c.id}')" class="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/10 text-zinc-400 hover:text-white text-xs transition flex items-center justify-center" title="แก้ไข">
                <i class="fa-solid fa-pen"></i>
              </button>
              <button onclick="window.PrimeApp.deleteContent('${c.id}')" class="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 text-xs transition flex items-center justify-center" title="ลบ">
                <i class="fa-solid fa-trash"></i>
              </button>
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function loadMoreVault() {
    state.vaultLimit += 48;
    renderVault();
  }

  async function smartCopy(id) {
    const c = state.contents.find((x) => x.id === id);
    if (!c) return;
    const cat = getCategory(c.category_id);
    const parts = [];
    if (c.title) parts.push(c.title);
    parts.push(c.body);
    if (c.author_credit || state.settings.default_credit) {
      parts.push('', c.author_credit || state.settings.default_credit);
    }
    if (state.settings.default_footer) parts.push(state.settings.default_footer);
    if (cat.default_hashtags) parts.push('', cat.default_hashtags);

    await copyToClipboard(parts.join('\n').trim());

    if (state.settings.auto_mark_used_on_copy) {
      c.status = 'used';
      c.used_count = (c.used_count || 0) + 1;
      await sb.from('contents').update({
        status: 'used',
        used_count: c.used_count,
        last_used_at: new Date().toISOString()
      }).eq('id', c.id);
      renderVault();
      updateStats();
    }
    toast('คัดลอกข้อความพร้อมเครดิตและแฮชแท็กแล้ว');
  }

  function openVaultInStudio(id) {
    const c = state.contents.find((x) => x.id === id);
    if (!c) return;
    const cat = getCategory(c.category_id);
    switchTab('studio');
    window.QuoteStudio.loadContent({
      badge: cat.name,
      title: c.title,
      body: c.body,
      credit: c.author_credit || state.settings.default_credit,
      brand: state.settings.brand_name
    });
  }

  async function toggleFavorite(id) {
    const c = state.contents.find((x) => x.id === id);
    if (!c) return;
    c.is_favorite = !c.is_favorite;
    const { error } = await sb.from('contents').update({ is_favorite: c.is_favorite }).eq('id', id);
    if (error) {
      c.is_favorite = !c.is_favorite;
      return toast('บันทึกไม่สำเร็จ', 'error');
    }
    renderVault();
    updateStats();
  }

  async function toggleUsed(id) {
    const c = state.contents.find((x) => x.id === id);
    if (!c) return;
    c.status = c.status === 'used' ? 'unused' : 'used';
    if (c.status === 'used') c.used_count = (c.used_count || 0) + 1;

    const { error } = await sb.from('contents').update({
      status: c.status,
      used_count: c.used_count,
      last_used_at: c.status === 'used' ? new Date().toISOString() : null
    }).eq('id', id);

    if (error) return toast('อัปเดตไม่สำเร็จ', 'error');
    renderVault();
    updateStats();
    toast(c.status === 'used' ? 'ทำเครื่องหมายว่าใช้แล้ว' : 'เปลี่ยนเป็นยังไม่เคยใช้');
  }

  async function deleteContent(id) {
    if (!confirm('ยืนยันการลบข้อความนี้?')) return;
    const { error } = await sb.from('contents').delete().eq('id', id);
    if (error) return toast('ลบไม่สำเร็จ: ' + error.message, 'error');
    state.contents = state.contents.filter((c) => c.id !== id);
    renderVault();
    updateStats();
    toast('ลบข้อความแล้ว');
  }

  function pickRandomUnused() {
    const pool = state.contents.filter((c) => c.status === 'unused');
    if (pool.length === 0) return toast('ไม่มีข้อความที่ยังไม่เคยใช้ในคลัง', 'info');
    const pick = pool[Math.floor(Math.random() * pool.length)];
    openVaultInStudio(pick.id);
    toast('สุ่มข้อความใหม่ส่งเข้าสตูดิโอแล้ว');
  }

  // ================= Spotlight Command Palette (Ctrl + K) =================
  function openCommandPalette() {
    const modal = document.getElementById('cmdModal');
    const input = document.getElementById('cmdInput');
    modal?.classList.remove('hidden');
    if (input) {
      input.value = '';
      input.focus();
    }
    filterCommandPalette('');
  }

  function closeCommandPalette() {
    document.getElementById('cmdModal')?.classList.add('hidden');
  }

  function filterCommandPalette(query) {
    const list = document.getElementById('cmdResults');
    if (!list) return;
    const q = String(query || '').trim().toLowerCase();

    const quickActions = [
      { label: 'เพิ่มข้อความใหม่ (รองรับวางหลายข้อ)', icon: 'fa-plus', action: "window.PrimeApp.closeCommandPalette();window.PrimeApp.openContentModal()" },
      { label: 'สุ่มข้อความที่ยังไม่เคยใช้ไปแต่งรูป', icon: 'fa-shuffle', action: "window.PrimeApp.closeCommandPalette();window.PrimeApp.pickRandomUnused()" },
      { label: 'ไปที่หน้ารูปอัตโนมัติรายวัน', icon: 'fa-sparkles', action: "window.PrimeApp.closeCommandPalette();window.PrimeApp.switchTab('drops')" },
      { label: 'ไปที่สตูดิโอแต่งรูปคำคม', icon: 'fa-wand-magic-sparkles', action: "window.PrimeApp.closeCommandPalette();window.PrimeApp.switchTab('studio')" }
    ].filter((a) => !q || a.label.toLowerCase().includes(q));

    const matchedContents = q
      ? state.contents.filter((c) => c.body.toLowerCase().includes(q) || (c.title || '').toLowerCase().includes(q)).slice(0, 8)
      : state.contents.slice(0, 5);

    let html = '';
    if (quickActions.length) {
      html += `<div class="px-3 py-1.5 text-[10px] uppercase tracking-wider text-zinc-500">คำสั่งด่วน</div>`;
      html += quickActions.map((a) => `
        <button onclick="${a.action}" class="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.06] flex items-center gap-3 text-left text-xs text-zinc-200 transition">
          <i class="fa-solid ${a.icon} text-gold-400 w-4 text-center"></i>
          <span>${esc(a.label)}</span>
        </button>`).join('');
    }

    if (matchedContents.length) {
      html += `<div class="px-3 py-1.5 mt-2 text-[10px] uppercase tracking-wider text-zinc-500">${q ? 'ผลการค้นหาในคลัง' : 'ข้อความล่าสุด'}</div>`;
      html += matchedContents.map((c) => {
        const cat = getCategory(c.category_id);
        return `
          <div class="px-3 py-2.5 rounded-xl hover:bg-white/[0.06] flex items-center justify-between gap-3 transition">
            <div class="min-w-0 flex-1">
              <p class="text-xs text-zinc-200 truncate">${esc(c.body)}</p>
              <p class="text-[10px] text-zinc-500 mt-0.5">${esc(cat.name)}</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button onclick="window.PrimeApp.smartCopy('${c.id}');window.PrimeApp.closeCommandPalette()" class="px-2.5 py-1 rounded-lg bg-gold-500/15 text-gold-300 text-[11px] hover:bg-gold-400 hover:text-black transition">ก๊อป</button>
              <button onclick="window.PrimeApp.openVaultInStudio('${c.id}');window.PrimeApp.closeCommandPalette()" class="px-2 py-1 rounded-lg bg-white/10 text-zinc-200 text-[11px] hover:bg-white/20 transition"><i class="fa-solid fa-image"></i></button>
            </div>
          </div>`;
      }).join('');
    }

    list.innerHTML = html || '<p class="p-6 text-center text-xs text-zinc-500">ไม่พบรายการที่ตรงกัน</p>';
  }

  // ================= Modals: Content & Category =================
  function openContentModal(editId = null) {
    const modal = document.getElementById('contentModal');
    const titleEl = document.getElementById('contentModalTitle');
    document.getElementById('contentEditId').value = editId || '';

    if (editId) {
      const c = state.contents.find((x) => x.id === editId);
      if (!c) return;
      titleEl.textContent = 'แก้ไขข้อความ';
      document.getElementById('contentCategory').value = c.category_id;
      document.getElementById('contentType').value = c.content_type;
      document.getElementById('contentTitle').value = c.title || '';
      document.getElementById('contentBody').value = c.body;
      document.getElementById('contentCredit').value = c.author_credit || '';
    } else {
      titleEl.textContent = 'เพิ่มข้อความใหม่ (รองรับวางหลายข้อพร้อมกัน)';
      document.getElementById('contentTitle').value = '';
      document.getElementById('contentBody').value = '';
      document.getElementById('contentCredit').value = state.settings.default_credit || 'cr.Songsak';
    }
    modal.classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  }

  function splitNumberedItems(rawText) {
    const lines = rawText.trim();
    const matches = lines.match(/(?:^|\n)\s*\d+[\.\)]\s+/g);
    if (matches && matches.length >= 2) {
      return lines
        .split(/(?:^|\n)\s*\d+[\.\)]\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    }
    return [lines];
  }

  async function saveContent() {
    const editId = document.getElementById('contentEditId').value;
    const category_id = document.getElementById('contentCategory').value;
    const content_type = document.getElementById('contentType').value;
    const title = document.getElementById('contentTitle').value.trim();
    const rawBody = document.getElementById('contentBody').value.trim();
    const author_credit = document.getElementById('contentCredit').value.trim();

    if (!rawBody) return toast('กรุณากรอกเนื้อหาข้อความ', 'error');

    setSyncSpinning(true);
    try {
      if (editId) {
        const content_hash = await sha256(rawBody);
        const { error } = await sb
          .from('contents')
          .update({ category_id, content_type, title, body: rawBody, author_credit, content_hash })
          .eq('id', editId);
        if (error) throw error;
        toast('อัปเดตข้อความเรียบร้อย');
      } else {
        const items = splitNumberedItems(rawBody);
        const rows = [];
        for (const text of items) {
          const cleanText = text.replace(/\s*cr\.Songsak\s*$/i, '').trim();
          if (!cleanText) continue;
          rows.push({
            category_id,
            content_type,
            title: items.length === 1 ? title : '',
            body: cleanText,
            author_credit,
            status: 'unused',
            source: 'manual',
            content_hash: await sha256(cleanText)
          });
        }
        const { data, error } = await sb
          .from('contents')
          .upsert(rows, { onConflict: 'content_hash', ignoreDuplicates: true })
          .select('id');
        if (error) throw error;

        const saved = data?.length || 0;
        const skipped = rows.length - saved;
        toast(`บันทึกสำเร็จ ${saved} รายการ` + (skipped > 0 ? ` (คัดกรองข้อความซ้ำ ${skipped})` : ''));
      }
      closeModal('contentModal');
      await refreshAll();
    } catch (err) {
      toast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
    } finally {
      setSyncSpinning(false);
    }
  }

  async function saveFromStudio() {
    const body = document.getElementById('studioBody')?.value.trim();
    const title = document.getElementById('studioTitle')?.value.trim();
    const credit = document.getElementById('studioCredit')?.value.trim();
    if (!body) return toast('ยังไม่มีข้อความที่จะบันทึก', 'error');

    const defaultCat = state.categories[0]?.id || 'encourage';
    const { error } = await sb.from('contents').upsert({
      category_id: defaultCat,
      content_type: 'quote',
      title,
      body,
      author_credit: credit,
      status: 'unused',
      source: 'manual',
      content_hash: await sha256(body)
    }, { onConflict: 'content_hash', ignoreDuplicates: true });

    if (error) return toast('บันทึกไม่สำเร็จ: ' + error.message, 'error');
    toast('เก็บข้อความจากสตูดิโอลงคลังแล้ว');
    await refreshAll();
  }

  function initCategoryPickers() {
    const iconGrid = document.getElementById('catIconGrid');
    if (iconGrid) {
      iconGrid.innerHTML = ICON_OPTIONS.map((ic) => `
        <button type="button" onclick="window.PrimeApp.selectCatIcon('${ic}')" data-cat-icon="${ic}" class="h-9 rounded-lg bg-black/40 border border-white/10 hover:border-gold-400 text-zinc-300 flex items-center justify-center transition">
          <i class="fa-solid ${ic} text-sm"></i>
        </button>`).join('');
    }
    const colorGrid = document.getElementById('catColorGrid');
    if (colorGrid) {
      colorGrid.innerHTML = COLOR_OPTIONS.map((c, idx) => `
        <button type="button" onclick="window.PrimeApp.selectCatColor(${idx})" data-cat-color="${idx}" class="w-7 h-7 rounded-full border-2 border-white/20 hover:scale-110 transition" style="background: ${c.swatch};"></button>`).join('');
    }
  }

  function selectCatIcon(icon) {
    document.getElementById('catIconInput').value = icon;
    document.querySelectorAll('[data-cat-icon]').forEach((el) => {
      el.classList.toggle('border-gold-400', el.dataset.catIcon === icon);
      el.classList.toggle('text-gold-400', el.dataset.catIcon === icon);
    });
  }

  function selectCatColor(idx) {
    const chosen = COLOR_OPTIONS[idx] || COLOR_OPTIONS[0];
    document.getElementById('catColorInput').value = chosen.cls;
    document.querySelectorAll('[data-cat-color]').forEach((el) => {
      el.classList.toggle('ring-2', Number(el.dataset.catColor) === idx);
      el.classList.toggle('ring-white', Number(el.dataset.catColor) === idx);
    });
  }

  function openCategoryModal() {
    document.getElementById('catEditId').value = '';
    document.getElementById('catNameInput').value = '';
    document.getElementById('catHashtagsInput').value = '';
    selectCatIcon('fa-folder');
    selectCatColor(0);
    document.getElementById('categoryModal').classList.remove('hidden');
  }

  function editCategory(id) {
    const c = state.categories.find((x) => x.id === id);
    if (!c) return;
    document.getElementById('catEditId').value = c.id;
    document.getElementById('catNameInput').value = c.name;
    document.getElementById('catHashtagsInput').value = c.default_hashtags || '';
    selectCatIcon(c.icon);
    const cIdx = COLOR_OPTIONS.findIndex((o) => o.cls === c.color);
    selectCatColor(cIdx >= 0 ? cIdx : 0);
  }

  async function saveCategory() {
    const editId = document.getElementById('catEditId').value;
    const name = document.getElementById('catNameInput').value.trim();
    const icon = document.getElementById('catIconInput').value || 'fa-folder';
    const color = document.getElementById('catColorInput').value || 'text-amber-400';
    const default_hashtags = document.getElementById('catHashtagsInput').value.trim();

    if (!name) return toast('กรุณากรอกชื่อหมวดหมู่', 'error');

    const id = editId || 'cat_' + Date.now().toString(36);
    const { error } = await sb.from('categories').upsert({
      id, name, icon, color, default_hashtags,
      sort_order: editId ? undefined : state.categories.length + 1
    });

    if (error) return toast('บันทึกหมวดหมู่ไม่สำเร็จ: ' + error.message, 'error');
    toast('บันทึกหมวดหมู่เรียบร้อย');
    document.getElementById('catEditId').value = '';
    document.getElementById('catNameInput').value = '';
    document.getElementById('catHashtagsInput').value = '';
    await refreshAll();
  }

  async function deleteCategory(id) {
    const hasItems = state.contents.some((c) => c.category_id === id);
    if (hasItems) return toast('ลบไม่ได้ เพราะยังมีข้อความอยู่ในหมวดหมู่นี้', 'error');
    if (!confirm('ยืนยันการลบหมวดหมู่นี้?')) return;

    const { error } = await sb.from('categories').delete().eq('id', id);
    if (error) return toast('ลบไม่สำเร็จ: ' + error.message, 'error');
    toast('ลบหมวดหมู่แล้ว');
    await refreshAll();
  }

  // ================= Settings, Live Preview & Import/Export =================
  function syncSettingsToUI() {
    const s = state.settings;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
    setVal('setBrandName', s.brand_name);
    setVal('setDefaultCredit', s.default_credit);
    setVal('setDefaultFooter', s.default_footer);
    setVal('setDailyQuota', s.daily_quota || 5);
    const chk = document.getElementById('setAutoMarkUsed');
    if (chk) chk.checked = !!s.auto_mark_used_on_copy;
    updateCopyPreview();
  }

  function updateCopyPreview() {
    const el = document.getElementById('smartCopyPreview');
    if (!el) return;
    const credit = document.getElementById('setDefaultCredit')?.value.trim() || '';
    const footer = document.getElementById('setDefaultFooter')?.value.trim() || '';
    const sample = [
      'จงใจดีกับตัวเองในวันที่โลกไม่น่ารัก เพราะสุดท้ายคนที่อยู่กับเราไปจนสุดทาง คือตัวเราเอง',
      credit ? `\n${credit}` : '',
      footer ? footer : '',
      '\n#พลังใจ #กำลังใจ #ฮีลใจ'
    ].filter(Boolean).join('\n');
    el.textContent = sample;
  }

  async function saveSettings(e) {
    e.preventDefault();
    const payload = {
      id: 1,
      brand_name: document.getElementById('setBrandName').value.trim() || 'PrimeVault',
      default_credit: document.getElementById('setDefaultCredit').value.trim(),
      default_footer: document.getElementById('setDefaultFooter').value.trim(),
      daily_quota: Math.min(5, Math.max(1, parseInt(document.getElementById('setDailyQuota').value, 10) || 5)),
      auto_mark_used_on_copy: document.getElementById('setAutoMarkUsed').checked
    };

    const { error } = await sb.from('app_settings').upsert(payload);
    if (error) return toast('บันทึกการตั้งค่าไม่สำเร็จ: ' + error.message, 'error');
    state.settings = payload;
    updateStats();
    toast('บันทึกการตั้งค่าเรียบร้อย (มีผลกับรอบอัตโนมัติถัดไป)');
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), categories: state.categories, contents: state.contents }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `primevault-backup-${getTodayBangkok()}.json`;
    a.click();
    toast('ส่งออกไฟล์สำรอง JSON แล้ว');
  }

  function exportCsv() {
    const header = ['category_id', 'content_type', 'title', 'body', 'author_credit', 'status', 'used_count'];
    const csvCell = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
    const rows = [header.join(','), ...state.contents.map((c) => header.map((k) => csvCell(c[k])).join(','))];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `primevault-contents-${getTodayBangkok()}.csv`;
    a.click();
    toast('ส่งออกไฟล์ CSV เรียบร้อย');
  }

  async function importFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSyncSpinning(true);
    try {
      const text = await file.text();
      let items = [];

      if (file.name.endsWith('.json')) {
        const parsed = JSON.parse(text);
        items = Array.isArray(parsed) ? parsed : (parsed.contents || []);
      } else {
        const regex = /categoryId:\s*['"]([^'"]+)['"]\s*,\s*text:\s*['"]((?:\\.|[^'"])+)['"]/g;
        let m;
        while ((m = regex.exec(text)) !== null) {
          items.push({ category_id: m[1], body: m[2].replace(/\\'/g, "'") });
        }
      }

      if (items.length === 0) {
        toast('ไม่พบข้อความที่นำเข้าได้ในไฟล์นี้', 'error');
        return;
      }

      const validCatIds = new Set(state.categories.map((c) => c.id));
      const fallbackCat = state.categories[0]?.id || 'encourage';
      const rows = [];

      for (const it of items) {
        const rawBody = (it.body || it.text || '').trim().replace(/\s*cr\.Songsak\s*$/i, '').trim();
        if (!rawBody) continue;
        const catId = validCatIds.has(it.category_id || it.categoryId) ? (it.category_id || it.categoryId) : fallbackCat;
        rows.push({
          category_id: catId,
          content_type: CONTENT_TYPES[it.content_type] ? it.content_type : 'quote',
          title: (it.title || '').trim(),
          body: rawBody,
          author_credit: it.author_credit || state.settings.default_credit || 'cr.Songsak',
          status: ['unused', 'queued', 'used'].includes(it.status) ? it.status : 'unused',
          source: 'seed',
          content_hash: await sha256(rawBody)
        });
      }

      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const chunk = rows.slice(i, i + 100);
        const { data, error } = await sb
          .from('contents')
          .upsert(chunk, { onConflict: 'content_hash', ignoreDuplicates: true })
          .select('id');
        if (error) throw error;
        inserted += data?.length || 0;
      }

      toast(`นำเข้าสำเร็จ ${inserted} รายการ (ข้ามข้อความซ้ำ ${rows.length - inserted})`);
      await refreshAll();
    } catch (err) {
      toast('นำเข้าไม่สำเร็จ: ' + err.message, 'error');
    } finally {
      event.target.value = '';
      setSyncSpinning(false);
    }
  }

  function bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette();
      }
      if (e.key === 'Escape') {
        closeCommandPalette();
        closeLightbox();
        closeModal('contentModal');
        closeModal('categoryModal');
      }
    });
  }

  // Filter Setters
  const setDropDate = (v) => { state.selectedDropDate = v; renderDrops(); };
  const setDropStatus = (v) => { state.selectedDropStatus = v; renderDrops(); };
  const setVaultCategory = (v) => { state.vaultCategory = v; state.vaultLimit = 48; renderVault(); };
  const setVaultType = (v) => { state.vaultType = v; state.vaultLimit = 48; renderVault(); };
  const setVaultStatus = (v) => { state.vaultStatus = v; state.vaultLimit = 48; renderVault(); };
  const setVaultSearch = (v) => { state.vaultSearch = v; state.vaultLimit = 48; renderVault(); };
  const setVaultSort = (v) => { state.vaultSort = v; renderVault(); };
  const setVaultView = (v) => { state.vaultView = v; renderVault(); };

  return {
    init, toast, handleLogin, signOut, refreshAll, switchTab,
    openCommandPalette, closeCommandPalette, filterCommandPalette,
    openLightbox, closeLightbox, downloadDropById, shareDrop, copyDropCaption, toggleDropPosted, openDropInStudio,
    smartCopy, openVaultInStudio, toggleFavorite, toggleUsed, deleteContent, pickRandomUnused, loadMoreVault,
    openContentModal, closeModal, saveContent, saveFromStudio,
    openCategoryModal, editCategory, saveCategory, deleteCategory, selectCatIcon, selectCatColor,
    saveSettings, updateCopyPreview, exportJson, exportCsv, importFile,
    setDropDate, setDropStatus, setVaultCategory, setVaultType, setVaultStatus, setVaultSearch, setVaultSort, setVaultView,
    getLightboxId: () => state.lightboxDropId
  };
})();

window.addEventListener('DOMContentLoaded', () => window.PrimeApp.init());
