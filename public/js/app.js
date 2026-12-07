window.PrimeApp = (() => {
  const DEFAULT_BRAND = 'เขียนถึงชีวิต';
  const DEFAULT_CREDIT = 'Cr.Songsak';
  const VAULT_PAGE_SIZE = 24;

  const TYPE_LABELS = {
    quote: 'คำคม', poem: 'บทกวี', article: 'บทความ',
    teaching: 'คำสอน', philosopher: 'นักปราชญ์', business: 'ธุรกิจ'
  };

  const CAT_ICONS = [
    'fa-hand-holding-heart', 'fa-brain', 'fa-feather', 'fa-leaf', 'fa-seedling', 'fa-sun',
    'fa-moon', 'fa-book-open', 'fa-compass', 'fa-mug-hot', 'fa-mountain', 'fa-star'
  ];

  const CAT_COLORS = [
    'text-amber-600', 'text-orange-600', 'text-emerald-600', 'text-sky-600',
    'text-indigo-500', 'text-rose-500', 'text-purple-500', 'text-stone-500'
  ];

  let sb = null;
  let user = null;
  let drops = [];
  let contents = [];
  let categories = [];
  let settings = {
    brand_name: DEFAULT_BRAND,
    default_credit: DEFAULT_CREDIT,
    default_footer: '',
    daily_quota: 5,
    lang_mix: 'th:60,en:20,mix:20',
    auto_mark_used_on_copy: true
  };

  let ui = {
    tab: 'drops',
    dropDate: 'all',
    dropStatus: 'all',
    vaultStatus: 'unused',
    vaultSearch: '',
    vaultCategory: 'all',
    vaultType: 'all',
    vaultSort: 'newest',
    vaultView: 'grid',
    vaultLimit: VAULT_PAGE_SIZE,
    lightboxId: null,
    studioInitialized: false
  };

  let searchTimer = null;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);
  const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const getTodayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

  function initSupabase() {
    if (window.supabaseClient) return window.supabaseClient;
    const cfg = window.PRIMEVAULT_CONFIG || window.APP_CONFIG || window.CONFIG || {};
    const url = cfg.SUPABASE_URL || cfg.supabaseUrl || window.SUPABASE_URL || (typeof SUPABASE_URL !== 'undefined' ? SUPABASE_URL : '');
    const key = cfg.SUPABASE_ANON_KEY || cfg.supabaseAnonKey || window.SUPABASE_ANON_KEY || (typeof SUPABASE_ANON_KEY !== 'undefined' ? SUPABASE_ANON_KEY : '');
    if (!url || !key || url.includes('YOUR_')) return null;
    return window.supabase.createClient(url, key);
  }

  function toast(message, isError = false) {
    const el = $('toast');
    if (!el) return;
    $('toastText').textContent = message;
    $('toastIcon').className = isError ? 'fa-solid fa-circle-exclamation text-rose-500' : 'fa-solid fa-circle-check text-accent';
    el.classList.remove('translate-y-24', 'opacity-0');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('translate-y-24', 'opacity-0'), 2600);
  }

  function setUiTheme(theme) {
    const valid = ['paper', 'slate', 'dusk'].includes(theme) ? theme : 'paper';
    document.documentElement.setAttribute('data-theme', valid);
    localStorage.setItem('dearlife_ui_theme', valid);
    document.querySelectorAll('[data-ui-theme]').forEach((b) => {
      b.classList.toggle('theme-btn-active', b.dataset.uiTheme === valid);
    });
  }

  function updateGreeting() {
    const h = new Date().getHours();
    const g = h < 12 ? 'สวัสดีตอนเช้า' : h < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';
    if ($('heroGreeting')) $('heroGreeting').textContent = `${g} • เขียนถึงชีวิต (DEAR LIFE.)`;
  }

  async function bootstrap() {
    setUiTheme(localStorage.getItem('dearlife_ui_theme') || 'paper');
    updateGreeting();

    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    sb = initSupabase();
    if (!sb) {
      $('configWarning')?.classList.remove('hidden');
      return;
    }

    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      user = session.user;
      enterApp();
    } else {
      $('authView')?.classList.remove('hidden');
    }

    sb.auth.onAuthStateChange((_ev, sessionNow) => {
      if (sessionNow?.user) {
        user = sessionNow.user;
        enterApp();
      } else {
        user = null;
        $('appView')?.classList.add('hidden');
        $('authView')?.classList.remove('hidden');
      }
    });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette();
      } else if (e.key === 'Escape') {
        closeCommandPalette();
        closeLightbox();
        closeModal('contentModal');
        closeModal('categoryModal');
      }
    });
  }

  async function handleLogin(event) {
    event.preventDefault();
    const btn = $('loginBtn');
    const errEl = $('loginError');
    errEl.classList.add('hidden');
    btn.disabled = true;

    const { error } = await sb.auth.signInWithPassword({
      email: $('loginEmail').value.trim(),
      password: $('loginPassword').value
    });

    btn.disabled = false;
    if (error) {
      errEl.textContent = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
      errEl.classList.remove('hidden');
    }
  }

  async function signOut() {
    await sb.auth.signOut();
    toast('ออกจากระบบแล้ว');
  }

  async function enterApp() {
    $('authView')?.classList.add('hidden');
    $('appView')?.classList.remove('hidden');
    if ($('sidebarUserEmail')) $('sidebarUserEmail').textContent = user?.email || 'owner';
    switchTab(ui.tab);
    await refreshAll();
  }

  async function refreshAll() {
    document.querySelectorAll('.sync-icon').forEach((i) => i.classList.add('fa-spin'));
    try {
      const [setRes, catRes, dropRes, conRes] = await Promise.all([
        sb.from('app_settings').select('*').eq('id', 1).maybeSingle(),
        sb.from('categories').select('*').order('sort_order', { ascending: true }),
        sb.from('daily_drops').select('*').order('drop_date', { ascending: false }).order('slot_number', { ascending: true }).limit(45),
        sb.from('contents').select('id,category_id,content_type,title,body,author_credit,status,is_favorite,used_count,created_at').order('created_at', { ascending: false }).limit(500)
      ]);

      if (setRes.data) settings = { ...settings, ...setRes.data };
      categories = catRes.data || [];
      drops = dropRes.data || [];
      contents = conRes.data || [];

      renderStats();
      renderCategoryOptions();
      renderSettingsForm();
      renderDrops();
      if (ui.tab === 'vault') renderVault();
    } catch (err) {
      toast('โหลดข้อมูลไม่สำเร็จ: ' + err.message, true);
    } finally {
      document.querySelectorAll('.sync-icon').forEach((i) => i.classList.remove('fa-spin'));
    }
  }

  function renderStats() {
    const readyDrops = drops.filter((d) => d.status !== 'posted').length;
    const total = contents.length;
    const unused = contents.filter((c) => c.status === 'unused').length;
    const used = contents.filter((c) => c.status === 'used').length;
    const fav = contents.filter((c) => c.is_favorite).length;

    $('statReadyDrops').textContent = readyDrops;
    $('statTotalVault').textContent = total;
    $('statUnusedVault').textContent = unused;
    $('statUsedVault').textContent = used;
    $('navBadgeDrops').textContent = readyDrops;
    $('navBadgeVault').textContent = unused;

    if ($('pillCountUnused')) $('pillCountUnused').textContent = unused;
    if ($('pillCountAll')) $('pillCountAll').textContent = total;
    if ($('pillCountFav')) $('pillCountFav').textContent = fav;
    if ($('pillCountUsed')) $('pillCountUsed').textContent = used;

    const today = getTodayStr();
    const todayDrops = drops.filter((d) => d.drop_date === today);
    const todayPosted = todayDrops.filter((d) => d.status === 'posted').length;
    const target = Math.max(todayDrops.length, settings.daily_quota || 5);
    const pct = target > 0 ? Math.round((todayPosted / target) * 100) : 0;

    $('todayProgressText').textContent = `โพสต์แล้ว ${todayPosted} จาก ${todayDrops.length} รูปวันนี้ (โควต้า ${settings.daily_quota || 5} รูป/วัน)`;
    $('todayProgressPct').textContent = `${pct}%`;
    $('todayProgressBar').style.width = `${pct}%`;
  }

  function switchTab(tab) {
    ui.tab = tab;
    ['drops', 'vault', 'studio', 'settings'].forEach((t) => {
      $(`panel-${t}`)?.classList.toggle('hidden', t !== tab);
    });
    document.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('nav-active', b.dataset.tab === tab);
    });
    if (tab === 'vault') renderVault();
    if (tab === 'studio') {
      if (!ui.studioInitialized) {
        ui.studioInitialized = true;
        if ($('studioBrand')) $('studioBrand').value = settings.brand_name || DEFAULT_BRAND;
        if ($('studioCredit')) $('studioCredit').value = settings.default_credit || DEFAULT_CREDIT;
        window.QuoteStudio?.initSwatches?.();
        window.QuoteStudio?.ensureExtraFonts?.();
      }
      window.QuoteStudio?.render?.();
    }
  }

  // ---------------- DAILY DROPS ----------------
  function setDropDate(d) { ui.dropDate = d; renderDrops(); }
  function setDropStatus(s) { ui.dropStatus = s; renderDrops(); }

  function renderDrops() {
    const today = getTodayStr();
    const dates = [...new Set(drops.map((d) => d.drop_date))].slice(0, 7);
    const pillsEl = $('dropDatePills');
    if (pillsEl) {
      const items = [{ key: 'all', label: 'ทั้งหมด' }, ...dates.map((d) => ({ key: d, label: d === today ? `วันนี้ (${d.slice(5)})` : d }))];
      pillsEl.innerHTML = items.map((it) => `
        <button onclick="window.PrimeApp.setDropDate('${it.key}')" class="btn-soft px-3 py-1.5 rounded-full text-xs whitespace-nowrap ${ui.dropDate === it.key ? 'pill-active' : ''}">${it.label}</button>
      `).join('');
    }

    document.querySelectorAll('[data-drop-status]').forEach((b) => {
      b.classList.toggle('pill-active', b.dataset.dropStatus === ui.dropStatus);
    });

    const list = drops.filter((d) => {
      if (ui.dropDate !== 'all' && d.drop_date !== ui.dropDate) return false;
      if (ui.dropStatus === 'ready' && d.status === 'posted') return false;
      if (ui.dropStatus === 'posted' && d.status !== 'posted') return false;
      return true;
    });

    const grid = $('dropsGrid');
    const empty = $('dropsEmpty');
    if (!list.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    grid.innerHTML = list.map((d) => {
      const posted = d.status === 'posted';
      return `
        <article class="surface-card cv-auto rounded-3xl overflow-hidden flex flex-col">
          <div class="relative bg-black/5 cursor-pointer group" onclick="window.PrimeApp.openLightbox('${d.id}')">
            <img src="${esc(d.image_url)}" alt="${esc(d.title || 'Dear Life')}" loading="lazy" decoding="async" class="w-full aspect-[4/5] object-cover" />
            <span class="absolute top-3 right-3 px-3 py-1 rounded-full text-[11px] font-semibold shadow ${posted ? 'bg-emerald-600 text-white' : 'bg-[#c85a32] text-white'}">
              ${posted ? '✓ โพสต์แล้ว' : '⚡ พร้อมโพสต์'}
            </span>
          </div>
          <div class="p-4 flex-1 flex flex-col justify-between gap-3">
            <div>
              <div class="flex items-center justify-between text-[11px] text-muted mb-1">
                <span>${d.drop_date} • สล็อต ${d.slot_number}</span>
                <span>${TYPE_LABELS[d.content_type] || d.content_type || ''}</span>
              </div>
              <p class="text-xs text-main line-clamp-2 leading-relaxed">${esc(d.body)}</p>
            </div>
            <div class="grid grid-cols-3 gap-1.5 pt-2 border-t border-subtle">
              <button onclick="window.PrimeApp.downloadDropById('${d.id}')" class="btn-gold py-2 rounded-xl text-[11px] font-semibold"><i class="fa-solid fa-download"></i> โหลด</button>
              <button onclick="window.PrimeApp.copyDropCaption('${d.id}')" class="btn-soft py-2 rounded-xl text-[11px]"><i class="fa-regular fa-copy"></i> ก๊อป</button>
              <button onclick="window.PrimeApp.toggleDropPosted('${d.id}')" class="btn-soft py-2 rounded-xl text-[11px] ${posted ? 'text-emerald-600' : ''}">${posted ? 'ยกเลิก' : 'โพสต์แล้ว'}</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function openLightbox(id) {
    const d = drops.find((x) => x.id === id);
    if (!d) return;
    ui.lightboxId = id;
    $('lbImage').src = d.image_url;
    $('lbBadge').textContent = TYPE_LABELS[d.content_type] || 'คอนเทนต์รายวัน';
    $('lbDate').textContent = `${d.drop_date} • สล็อตที่ ${d.slot_number}`;
    $('lbTitle').textContent = d.title || '';
    $('lbCaption').value = d.caption_ready || d.body || '';
    $('lbStatusBtn').innerHTML = d.status === 'posted'
      ? '<i class="fa-solid fa-rotate-left"></i> เปลี่ยนเป็นพร้อมโพสต์'
      : '<i class="fa-solid fa-check"></i> ติ๊กว่าโพสต์แล้ว';
    $('lightboxModal').classList.remove('hidden');
  }

  function closeLightbox() { $('lightboxModal')?.classList.add('hidden'); }
  function getLightboxId() { return ui.lightboxId; }

  async function downloadDropById(id) {
    const d = drops.find((x) => x.id === id);
    if (!d) return;
    try {
      const res = await fetch(d.image_url);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `dearlife-${d.drop_date}-slot${d.slot_number}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      toast('ดาวน์โหลดรูปแล้ว');
    } catch {
      window.open(d.image_url, '_blank');
    }
  }

  async function copyDropCaption(id) {
    const d = drops.find((x) => x.id === id);
    if (!d) return;
    const text = (ui.lightboxId === id && !$('lightboxModal').classList.contains('hidden'))
      ? $('lbCaption').value
      : (d.caption_ready || d.body);
    await navigator.clipboard.writeText(text);
    toast('คัดลอกแคปชันแล้ว');
  }

  async function toggleDropPosted(id) {
    const d = drops.find((x) => x.id === id);
    if (!d) return;
    const nextStatus = d.status === 'posted' ? 'ready' : 'posted';
    const { error } = await sb.from('daily_drops').update({
      status: nextStatus,
      posted_at: nextStatus === 'posted' ? new Date().toISOString() : null
    }).eq('id', id);
    if (error) return toast(error.message, true);
    d.status = nextStatus;
    renderStats();
    renderDrops();
    if (ui.lightboxId === id) openLightbox(id);
    toast(nextStatus === 'posted' ? 'บันทึกว่าโพสต์แล้ว' : 'เปลี่ยนกลับเป็นพร้อมโพสต์');
  }

  function openDropInStudio(id) {
    const d = drops.find((x) => x.id === id);
    if (!d) return;
    closeLightbox();
    switchTab('studio');
    window.QuoteStudio?.loadContent?.({
      title: d.title,
      body: d.body,
      credit: settings.default_credit || DEFAULT_CREDIT,
      brand: settings.brand_name || DEFAULT_BRAND,
      style: d.template_style
    });
  }

  // ---------------- VAULT ----------------
  function setVaultStatus(s) { ui.vaultStatus = s; ui.vaultLimit = VAULT_PAGE_SIZE; renderVault(); }
  function setVaultCategory(c) { ui.vaultCategory = c; ui.vaultLimit = VAULT_PAGE_SIZE; renderVault(); }
  function setVaultType(t) { ui.vaultType = t; ui.vaultLimit = VAULT_PAGE_SIZE; renderVault(); }
  function setVaultSort(s) { ui.vaultSort = s; renderVault(); }
  function setVaultView(v) { ui.vaultView = v; renderVault(); }
  function loadMoreVault() { ui.vaultLimit += VAULT_PAGE_SIZE; renderVault(); }

  function setVaultSearch(val) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      ui.vaultSearch = String(val || '').trim().toLowerCase();
      ui.vaultLimit = VAULT_PAGE_SIZE;
      renderVault();
    }, 180);
  }

  function getFilteredVault() {
    let list = contents.filter((c) => {
      if (ui.vaultStatus === 'unused' && c.status !== 'unused') return false;
      if (ui.vaultStatus === 'used' && c.status !== 'used') return false;
      if (ui.vaultStatus === 'favorite' && !c.is_favorite) return false;
      if (ui.vaultCategory !== 'all' && c.category_id !== ui.vaultCategory) return false;
      if (ui.vaultType !== 'all' && c.content_type !== ui.vaultType) return false;
      if (ui.vaultSearch) {
        const hay = `${c.title || ''} ${c.body || ''}`.toLowerCase();
        if (!hay.includes(ui.vaultSearch)) return false;
      }
      return true;
    });

    if (ui.vaultSort === 'oldest') list = [...list].reverse();
    else if (ui.vaultSort === 'shortest') list = [...list].sort((a, b) => (a.body?.length || 0) - (b.body?.length || 0));
    else if (ui.vaultSort === 'longest') list = [...list].sort((a, b) => (b.body?.length || 0) - (a.body?.length || 0));
    else if (ui.vaultSort === 'random') list = [...list].sort(() => Math.random() - 0.5);
    return list;
  }

  function renderVault() {
    document.querySelectorAll('[data-vault-status]').forEach((b) => b.classList.toggle('pill-active', b.dataset.vaultStatus === ui.vaultStatus));
    document.querySelectorAll('[data-vault-view]').forEach((b) => b.classList.toggle('pill-active', b.dataset.vaultView === ui.vaultView));

    const filtered = getFilteredVault();
    $('vaultResultCount').textContent = `พบ ${filtered.length} รายการ`;

    const grid = $('vaultGrid');
    grid.className = ui.vaultView === 'list' ? 'space-y-3' : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';

    if (!filtered.length) {
      grid.innerHTML = '';
      $('vaultEmpty').classList.remove('hidden');
      $('vaultLoadMoreWrap').classList.add('hidden');
      return;
    }

    $('vaultEmpty').classList.add('hidden');
    const slice = filtered.slice(0, ui.vaultLimit);
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));

    grid.innerHTML = slice.map((c) => `
      <article class="surface-card cv-auto rounded-2xl p-4 flex flex-col justify-between gap-3">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2 text-[11px] text-muted">
            <span class="truncate">${esc(catMap[c.category_id] || 'ทั่วไป')} • ${TYPE_LABELS[c.content_type] || 'คำคม'}</span>
            <div class="flex items-center gap-1.5 shrink-0">
              <button onclick="window.PrimeApp.toggleFavorite('${c.id}')" class="hover:text-rose-500 ${c.is_favorite ? 'text-rose-500' : ''}" title="ถูกใจ"><i class="fa-${c.is_favorite ? 'solid' : 'regular'} fa-heart"></i></button>
              <button onclick="window.PrimeApp.openContentModal('${c.id}')" class="hover:text-accent" title="แก้ไข"><i class="fa-regular fa-pen-to-square"></i></button>
              <button onclick="window.PrimeApp.deleteContent('${c.id}')" class="hover:text-rose-500" title="ลบ"><i class="fa-regular fa-trash-can"></i></button>
            </div>
          </div>
          ${c.title ? `<h3 class="text-sm font-semibold text-accent">${esc(c.title)}</h3>` : ''}
          <p class="text-xs sm:text-sm text-main whitespace-pre-line leading-relaxed">${esc(c.body)}</p>
        </div>
        <div class="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-subtle">
          <button onclick="window.PrimeApp.copyVaultItem('${c.id}')" class="btn-soft py-1.5 rounded-xl text-[11px]"><i class="fa-regular fa-copy"></i> ก๊อป</button>
          <button onclick="window.PrimeApp.sendToStudio('${c.id}')" class="pill-active py-1.5 rounded-xl text-[11px]"><i class="fa-solid fa-wand-magic-sparkles"></i> แต่งรูป</button>
          <button onclick="window.PrimeApp.toggleUsed('${c.id}')" class="btn-soft py-1.5 rounded-xl text-[11px] ${c.status === 'used' ? 'text-emerald-600' : ''}">${c.status === 'used' ? '✓ ใช้แล้ว' : 'ยังไม่ใช้'}</button>
        </div>
      </article>
    `).join('');

    const rem = filtered.length - slice.length;
    $('vaultLoadMoreWrap').classList.toggle('hidden', rem <= 0);
    if (rem > 0) $('vaultRemainingCount').textContent = rem;
  }

  function buildSmartCopyText(item) {
    const cat = categories.find((c) => c.id === item.category_id);
    return [
      item.title || '',
      item.body || '',
      item.author_credit || settings.default_credit || DEFAULT_CREDIT,
      settings.default_footer || '',
      cat?.default_hashtags || '#เขียนถึงชีวิต #DearLife'
    ].filter((x) => Boolean(x && x.trim())).join('\n\n');
  }

  async function copyVaultItem(id) {
    const item = contents.find((c) => c.id === id);
    if (!item) return;
    await navigator.clipboard.writeText(buildSmartCopyText(item));
    toast('คัดลอกข้อความพร้อมแฮชแท็กแล้ว');
    if (settings.auto_mark_used_on_copy && item.status !== 'used') {
      await toggleUsed(id, true);
    }
  }

  async function toggleFavorite(id) {
    const item = contents.find((c) => c.id === id);
    if (!item) return;
    const next = !item.is_favorite;
    const { error } = await sb.from('contents').update({ is_favorite: next }).eq('id', id);
    if (error) return toast(error.message, true);
    item.is_favorite = next;
    renderStats();
    renderVault();
  }

  async function toggleUsed(id, forceUsed = null) {
    const item = contents.find((c) => c.id === id);
    if (!item) return;
    const next = forceUsed ? 'used' : (item.status === 'used' ? 'unused' : 'used');
    const { error } = await sb.from('contents').update({
      status: next,
      used_count: next === 'used' ? (item.used_count || 0) + 1 : item.used_count,
      last_used_at: next === 'used' ? new Date().toISOString() : null
    }).eq('id', id);
    if (error) return toast(error.message, true);
    item.status = next;
    renderStats();
    renderVault();
  }

  function sendToStudio(id) {
    const item = contents.find((c) => c.id === id);
    if (!item) return;
    switchTab('studio');
    window.QuoteStudio?.loadContent?.({
      title: item.title,
      body: item.body,
      credit: item.author_credit || settings.default_credit || DEFAULT_CREDIT,
      brand: settings.brand_name || DEFAULT_BRAND
    });
  }

  function pickRandomUnused() {
    const pool = contents.filter((c) => c.status === 'unused');
    const src = pool.length ? pool : contents;
    if (!src.length) return toast('ยังไม่มีข้อความในคลัง', true);
    const pick = src[Math.floor(Math.random() * src.length)];
    sendToStudio(pick.id);
    toast('สุ่มข้อความเข้าสตูดิโอแล้ว');
  }

  async function deleteContent(id) {
    if (!confirm('ต้องการลบข้อความนี้ใช่ไหม?')) return;
    const { error } = await sb.from('contents').delete().eq('id', id);
    if (error) return toast(error.message, true);
    contents = contents.filter((c) => c.id !== id);
    renderStats();
    renderVault();
    toast('ลบข้อความแล้ว');
  }

  async function clearUnusedVault() {
    const count = contents.filter((c) => c.status === 'unused').length;
    if (!confirm(`ยืนยันการลบข้อความที่ยังไม่เคยใช้ในคลังทั้งหมด (${count} รายการในหน้านี้ + ทั้งหมดในฐานข้อมูล)?`)) return;
    const { error } = await sb.from('contents').delete().eq('status', 'unused');
    if (error) return toast('ลบไม่สำเร็จ: ' + error.message, true);
    toast('ล้างข้อความที่ยังไม่ใช้ในคลังเรียบร้อยแล้ว!');
    await refreshAll();
  }

  // ---------------- CONTENT MODAL ----------------
  function openContentModal(editId = null) {
    $('contentEditId').value = editId || '';
    $('contentModalTitle').textContent = editId ? 'แก้ไขข้อความ' : 'เพิ่มข้อความใหม่';
    if (editId) {
      const item = contents.find((c) => c.id === editId);
      if (item) {
        $('contentCategory').value = item.category_id || (categories[0]?.id || '');
        $('contentType').value = item.content_type || 'quote';
        $('contentTitle').value = item.title || '';
        $('contentCredit').value = item.author_credit || settings.default_credit || DEFAULT_CREDIT;
        $('contentBody').value = item.body || '';
      }
    } else {
      $('contentCategory').value = categories[0]?.id || '';
      $('contentType').value = 'quote';
      $('contentTitle').value = '';
      $('contentCredit').value = settings.default_credit || DEFAULT_CREDIT;
      $('contentBody').value = '';
    }
    $('contentModal').classList.remove('hidden');
  }

  function closeModal(id) { $(id)?.classList.add('hidden'); }

  async function saveContent() {
    const editId = $('contentEditId').value;
    const category_id = $('contentCategory').value || null;
    const content_type = $('contentType').value || 'quote';
    const title = $('contentTitle').value.trim();
    const author_credit = $('contentCredit').value.trim() || settings.default_credit || DEFAULT_CREDIT;
    const rawBody = $('contentBody').value.trim();
    if (!rawBody) return toast('กรุณาพิมพ์ข้อความก่อนบันทึก', true);

    if (editId) {
      const { error } = await sb.from('contents').update({ category_id, content_type, title, author_credit, body: rawBody }).eq('id', editId);
      if (error) return toast(error.message, true);
      toast('แก้ไขข้อความเรียบร้อย');
    } else {
      const blocks = /^\s*1\.\s+/.test(rawBody)
        ? rawBody.split(/\n(?=\s*\d+\.\s+)/).map((s) => s.replace(/^\s*\d+\.\s+/, '').trim()).filter(Boolean)
        : [rawBody];

      const rows = blocks.map((b) => ({
        category_id, content_type, title: blocks.length === 1 ? title : '',
        body: b, author_credit, status: 'unused', source: 'manual'
      }));
      const { error } = await sb.from('contents').insert(rows);
      if (error) return toast(error.message, true);
      toast(`เพิ่มเข้าคลังแล้ว ${rows.length} รายการ`);
    }
    closeModal('contentModal');
    await refreshAll();
  }

  async function saveFromStudio() {
    const body = $('studioBody')?.value?.trim();
    if (!body) return toast('ยังไม่มีข้อความให้บันทึก', true);
    const { error } = await sb.from('contents').insert({
      category_id: categories[0]?.id || null,
      content_type: 'quote',
      title: $('studioTitle')?.value?.trim() || '',
      body,
      author_credit: $('studioCredit')?.value?.trim() || DEFAULT_CREDIT,
      status: 'unused',
      source: 'studio'
    });
    if (error) return toast(error.message, true);
    toast('บันทึกเข้าคลังแล้ว');
    await refreshAll();
  }

  // ---------------- CATEGORIES ----------------
  function renderCategoryOptions() {
    const opts = categories.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    if ($('vaultCategoryFilter')) $('vaultCategoryFilter').innerHTML = `<option value="all">ทุกหมวดหมู่</option>${opts}`;
    if ($('contentCategory')) $('contentCategory').innerHTML = opts || '<option value="">ทั่วไป</option>';
  }

  function openCategoryModal() {
    $('catEditId').value = '';
    $('catNameInput').value = '';
    $('catHashtagsInput').value = '#เขียนถึงชีวิต #DearLife';
    renderCatPickers();
    renderCatList();
    $('categoryModal').classList.remove('hidden');
  }

  function renderCatPickers() {
    const curIcon = $('catIconInput').value;
    const curColor = $('catColorInput').value;
    $('catIconGrid').innerHTML = CAT_ICONS.map((ic) => `
      <button type="button" onclick="window.PrimeApp.selectCatIcon('${ic}')" class="btn-soft py-2 rounded-lg text-xs ${curIcon === ic ? 'pill-active' : ''}">
        <i class="fa-solid ${ic}"></i>
      </button>
    `).join('');
    $('catColorGrid').innerHTML = CAT_COLORS.map((co) => `
      <button type="button" onclick="window.PrimeApp.selectCatColor('${co}')" class="btn-soft px-3 py-1.5 rounded-lg text-xs ${co} ${curColor === co ? 'pill-active' : ''}">●</button>
    `).join('');
  }

  function selectCatIcon(ic) { $('catIconInput').value = ic; renderCatPickers(); }
  function selectCatColor(co) { $('catColorInput').value = co; renderCatPickers(); }

  function renderCatList() {
    $('categoryManageList').innerHTML = categories.map((c) => `
      <div class="flex items-center justify-between p-2.5 rounded-xl surface-soft border border-subtle text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <i class="fa-solid ${esc(c.icon || 'fa-folder')} ${esc(c.color || 'text-accent')}"></i>
          <span class="truncate font-medium">${esc(c.name)}</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button onclick="window.PrimeApp.editCategory('${c.id}')" class="text-muted hover:text-accent"><i class="fa-regular fa-pen-to-square"></i></button>
          <button onclick="window.PrimeApp.deleteCategory('${c.id}')" class="text-muted hover:text-rose-500"><i class="fa-regular fa-trash-can"></i></button>
        </div>
      </div>
    `).join('');
  }

  function editCategory(id) {
    const c = categories.find((x) => x.id === id);
    if (!c) return;
    $('catEditId').value = c.id;
    $('catNameInput').value = c.name;
    $('catHashtagsInput').value = c.default_hashtags || '';
    $('catIconInput').value = c.icon || 'fa-folder';
    $('catColorInput').value = c.color || 'text-amber-600';
    renderCatPickers();
  }

  async function saveCategory() {
    const id = $('catEditId').value || `cat_${Date.now().toString(36)}`;
    const name = $('catNameInput').value.trim();
    if (!name) return toast('กรุณาใส่ชื่อหมวดหมู่', true);
    const payload = {
      id, name,
      default_hashtags: $('catHashtagsInput').value.trim(),
      icon: $('catIconInput').value,
      color: $('catColorInput').value
    };
    const { error } = await sb.from('categories').upsert(payload);
    if (error) return toast(error.message, true);
    toast('บันทึกหมวดหมู่แล้ว');
    await refreshAll();
    renderCatList();
    $('catEditId').value = '';
    $('catNameInput').value = '';
  }

  async function deleteCategory(id) {
    if (!confirm('ลบหมวดหมู่นี้?')) return;
    const { error } = await sb.from('categories').delete().eq('id', id);
    if (error) return toast(error.message, true);
    await refreshAll();
    renderCatList();
    toast('ลบหมวดหมู่แล้ว');
  }

  // ---------------- SETTINGS & IMPORT/EXPORT ----------------
  function renderSettingsForm() {
    if ($('setBrandName')) $('setBrandName').value = settings.brand_name || DEFAULT_BRAND;
    if ($('setDefaultCredit')) $('setDefaultCredit').value = settings.default_credit || DEFAULT_CREDIT;
    if ($('setDailyQuota')) $('setDailyQuota').value = settings.daily_quota || 5;
    if ($('setLangMix')) $('setLangMix').value = settings.lang_mix || 'th:60,en:20,mix:20';
    if ($('setDefaultFooter')) $('setDefaultFooter').value = settings.default_footer || '';
    if ($('setAutoMarkUsed')) $('setAutoMarkUsed').checked = Boolean(settings.auto_mark_used_on_copy);
    highlightLangPreset($('setLangMix')?.value);
    updateCopyPreview();
  }

  function highlightLangPreset(val) {
    document.querySelectorAll('[data-lang-preset]').forEach((b) => {
      b.classList.toggle('pill-active', b.dataset.langPreset === val);
    });
  }

  function setLangMixPreset(val) {
    if ($('setLangMix')) $('setLangMix').value = val;
    highlightLangPreset(val);
  }

  function updateCopyPreview() {
    const credit = $('setDefaultCredit')?.value?.trim() || DEFAULT_CREDIT;
    const footer = $('setDefaultFooter')?.value?.trim() || '';
    const sample = ['บนเส้นทางที่ยาวไกล... ค่อยๆ เดิน ค่อยๆ เติบโต', credit, footer, '#เขียนถึงชีวิต #DearLife'].filter(Boolean).join('\n\n');
    if ($('smartCopyPreview')) $('smartCopyPreview').textContent = sample;
  }

  async function saveSettings(event) {
    event.preventDefault();
    const payload = {
      id: 1,
      brand_name: $('setBrandName').value.trim() || DEFAULT_BRAND,
      default_credit: $('setDefaultCredit').value.trim() || DEFAULT_CREDIT,
      daily_quota: Math.min(Math.max(parseInt($('setDailyQuota').value || '5', 10), 1), 5),
      lang_mix: $('setLangMix').value.trim() || 'th:60,en:20,mix:20',
      default_footer: $('setDefaultFooter').value.trim(),
      auto_mark_used_on_copy: $('setAutoMarkUsed').checked,
      updated_at: new Date().toISOString()
    };
    const { error } = await sb.from('app_settings').upsert(payload);
    if (error) return toast(error.message, true);
    settings = { ...settings, ...payload };
    if ($('studioBrand')) $('studioBrand').value = settings.brand_name;
    if ($('studioCredit')) $('studioCredit').value = settings.default_credit;
    toast('บันทึกการตั้งค่าเรียบร้อยแล้ว');
    renderStats();
  }

  async function importFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      let items = [];
      if (file.name.endsWith('.json')) {
        const parsed = JSON.parse(text);
        items = (Array.isArray(parsed) ? parsed : parsed.contents || []).map((x) => ({
          title: x.title || '',
          body: (x.body || x.text || '').trim()
        }));
      } else {
        items = text.split(/\n{2,}|\n(?=\d+\.\s+)/).map((s) => ({
          title: '',
          body: s.replace(/^\s*[-*\d.]+\s+/, '').trim()
        }));
      }
      const rows = items.filter((x) => x.body.length >= 6).map((x) => ({
        category_id: categories[0]?.id || null,
        content_type: 'quote',
        title: x.title,
        body: x.body,
        author_credit: settings.default_credit || DEFAULT_CREDIT,
        status: 'unused',
        source: 'import'
      }));
      if (!rows.length) return toast('ไม่พบข้อความในไฟล์', true);
      for (let i = 0; i < rows.length; i += 100) {
        const { error } = await sb.from('contents').insert(rows.slice(i, i + 100));
        if (error) throw error;
      }
      toast(`นำเข้าสำเร็จ ${rows.length} รายการ`);
      await refreshAll();
    } catch (err) {
      toast('นำเข้าไม่สำเร็จ: ' + err.message, true);
    } finally {
      event.target.value = '';
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify({ settings, categories, contents }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dearlife-backup-${getTodayStr()}.json`;
    a.click();
  }

  function exportCsv() {
    const header = 'title,body,credit,status,type\n';
    const body = contents.map((c) => [c.title, c.body, c.author_credit, c.status, c.content_type]
      .map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + header + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dearlife-vault-${getTodayStr()}.csv`;
    a.click();
  }

  // ---------------- COMMAND PALETTE ----------------
  function openCommandPalette() {
    $('cmdModal')?.classList.remove('hidden');
    $('cmdInput').value = '';
    $('cmdInput').focus();
    filterCommandPalette('');
  }
  function closeCommandPalette() { $('cmdModal')?.classList.add('hidden'); }
  function filterCommandPalette(q) {
    const kw = String(q || '').trim().toLowerCase();
    const hits = contents.filter((c) => !kw || `${c.title || ''} ${c.body || ''}`.toLowerCase().includes(kw)).slice(0, 12);
    $('cmdResults').innerHTML = hits.length
      ? hits.map((c) => `
          <button onclick="window.PrimeApp.closeCommandPalette();window.PrimeApp.sendToStudio('${c.id}')" class="w-full text-left p-3 rounded-xl hover:bg-black/5 text-xs text-main line-clamp-2">
            ${esc(c.body)}
          </button>`).join('')
      : '<p class="text-xs text-muted p-4 text-center">ไม่พบข้อความ</p>';
  }

  window.addEventListener('DOMContentLoaded', bootstrap);

  return {
    handleLogin, signOut, refreshAll, switchTab, setUiTheme, toast,
    setDropDate, setDropStatus, openLightbox, closeLightbox, getLightboxId,
    downloadDropById, copyDropCaption, toggleDropPosted, openDropInStudio,
    setVaultStatus, setVaultSearch, setVaultCategory, setVaultType, setVaultSort, setVaultView, loadMoreVault,
    copyVaultItem, toggleFavorite, toggleUsed, sendToStudio, pickRandomUnused, deleteContent, clearUnusedVault,
    openContentModal, saveContent, saveFromStudio, closeModal,
    openCategoryModal, saveCategory, editCategory, deleteCategory, selectCatIcon, selectCatColor,
    saveSettings, setLangMixPreset, updateCopyPreview, importFile, exportJson, exportCsv,
    openCommandPalette, closeCommandPalette, filterCommandPalette
  };
})();
