// Uygulama kabuğu etkileşimleri: tema, kenar çubuğu, katmanlar (panel / menü / palet), bildirim baloncukları,
// mobil sekme çubuğu, tablo etiketleri ve PWA kaydı. İş mantığı içermez.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isPhone = () => matchMedia('(max-width: 760px)').matches;
export const cssv = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* ---------- Bildirim baloncuğu ---------- */
export function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ' ' + type : ''); el.textContent = msg; el.setAttribute('role', type === 'err' ? 'alert' : 'status');
  $('#toasts').appendChild(el);
  // Hata iletisi okunabilsin diye uzunluğuyla orantılı kalır (en az 5,2 sn, en çok 12 sn)
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, type === 'err' ? Math.min(12000, Math.max(5200, String(msg).length * 65)) : 3200);
}

/* ---------- Katmanlar: açma, kapama, odak hapsi, sürükleyerek kapatma ---------- */
const stack = [];
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function openLayer(root, { focus, onClose } = {}) {
  if (!root.hidden && root.classList.contains('open')) return;
  dragToDismiss(root); // sonradan eklenen katmanlar da (ör. altın fiyatları) telefonda aşağı sürüklenerek kapanır
  root._prev = document.activeElement; root._onClose = onClose;
  clearTimeout(root._t); root.hidden = false;
  root.style.removeProperty('--drag'); $('.sheet', root)?.style.removeProperty('--drag');
  // çift rAF: başlangıç konumu boyandıktan sonra geçiş başlasın
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
  if (!stack.includes(root)) stack.push(root);
  document.documentElement.style.overflow = 'hidden';
  (focus ?? $(FOCUSABLE, root))?.focus({ preventScroll: true });
}
export function closeLayer(root) {
  if (root.hidden) return;
  root.classList.remove('open');
  const i = stack.indexOf(root); if (i >= 0) stack.splice(i, 1);
  if (!stack.length) document.documentElement.style.overflow = '';
  root._t = setTimeout(() => { root.hidden = true; }, reduced() ? 0 : 420);
  root._onClose?.(); root._onClose = null;
  root._prev?.focus?.({ preventScroll: true });
}
export const topLayer = () => stack.at(-1) ?? null;
document.addEventListener('keydown', (e) => {
  const root = topLayer(); if (!root) return;
  if (e.key === 'Escape') { e.preventDefault(); closeLayer(root); return; }
  if (e.key !== 'Tab') return;
  const f = $$(FOCUSABLE, root).filter((x) => x.offsetParent !== null); if (!f.length) return;
  const first = f[0], last = f.at(-1);
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
document.addEventListener('click', (e) => { const c = e.target.closest('[data-close]'); if (c) { const root = c.closest('.sheet-root,.palette-root'); if (root) closeLayer(root); } });

// Telefonda sayfayı tutamaçtan / başlıktan aşağı sürükleyerek kapatma (erişilebilir alternatif: Kapat düğmesi ve Esc)
function dragToDismiss(root) {
  const sheet = $('.sheet', root); if (!sheet || root._drag) return; root._drag = true; // her katmana bir kez bağlanır
  let y0 = null, t0 = 0, dy = 0;
  const start = (e) => { if (!isPhone() || e.target.closest('button,a,input,select')) return; y0 = e.clientY; t0 = e.timeStamp; dy = 0; sheet.classList.add('dragging'); sheet.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.setProperty('--drag', dy + 'px'); };
  const end = (e) => { if (y0 == null) return; sheet.classList.remove('dragging'); const v = dy / Math.max(1, e.timeStamp - t0); y0 = null;
    if (dy > 120 || v > 0.6) closeLayer(root); else sheet.style.setProperty('--drag', '0px'); };
  for (const h of [$('.grab', sheet), $('.sheet-head', sheet)].filter(Boolean)) { h.addEventListener('pointerdown', start); h.style.touchAction = 'none'; }
  sheet.addEventListener('pointermove', move); sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
}

/* ---------- Tema ---------- */
const THEMES = ['system', 'light', 'dark'], TNAME = { system: 'Sistem', light: 'Açık', dark: 'Koyu' };
let onTheme = () => {};
function applyTheme(t) {
  document.documentElement.dataset.theme = t; try { localStorage.setItem('sp_theme', t); } catch {}
  const l = $('#themeLbl'), m = $('#themeLblM'); if (l) l.textContent = 'Tema: ' + TNAME[t]; if (m) m.textContent = TNAME[t];
  onTheme();
}
const cycleTheme = () => applyTheme(THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % 3]);
export const isDark = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches); };

/* ---------- Gezinme göstergeleri ---------- */
const TAB_ORDER = ['genel', 'kiyas', 'bildirimler', 'urunler', 'more'];
export function updateNav(name) {
  $$('#nav a').forEach((a) => { const on = a.dataset.r === name; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const tab = TAB_ORDER.includes(name) ? name : 'more';
  $$('#tabbar [data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === tab));
  $('#tabbar').style.setProperty('--i', TAB_ORDER.indexOf(tab));
}
export function setBadge(n) { for (const id of ['#navBadge', '#tabBadge']) { const el = $(id); if (el) { el.hidden = !n; el.textContent = n > 99 ? '99+' : n; } } }

/* ---------- Tablolar: telefonda okunabilir listeye dönüşmesi için hücre etiketleri ---------- */
// Telefonda süzgeçler tek satıra iner: arama + "Filtreler" düğmesi; diğer alanlar dokununca iki sütun hâlinde açılır.
// Açıklama paragrafı da "i" düğmesinin arkasına alınır. Masaüstünde hiçbir şey değişmez (düğmeler CSS ile gizlidir).
const fxOpen = {};
function compactFilters(root) {
  if (!root) return;
  for (const f of root.querySelectorAll('.card > .filters:not(.fx)')) {
    const fields = [...f.children];
    if (f.querySelectorAll('select').length < 2 || f.querySelector('input[type=file]') || f.closest('form')) { f.classList.add('fx', 'fx-skip'); continue; }
    f.classList.add('fx');
    const key = location.hash.split('?')[0], search = fields.find((d) => d.querySelector('input[type=search]')), help = f.nextElementSibling?.matches('p.small.muted') ? f.nextElementSibling : null, card = f.parentElement;
    search?.classList.add('fx-keep');
    const act = document.createElement('div'); act.className = 'fx-keep fx-act' + (search ? '' : ' wide');
    act.innerHTML = `<button type="button" class="btn fx-btn" aria-expanded="false"><svg class="ic"><use href="#i-filter"/></svg><span></span><b hidden></b></button>${help ? '<button type="button" class="icon-btn fx-help" aria-label="Bu ekran nasıl okunur?" aria-expanded="false">i</button>' : ''}`;
    f.append(act);
    const btn = act.querySelector('.fx-btn'), rest = fields.filter((d) => d !== search);
    const sync = () => {
      const on = rest.flatMap((d) => [...d.querySelectorAll('select')].filter((x) => x.selectedIndex > 0).map((x) => x.selectedOptions[0].textContent.trim()).concat([...d.querySelectorAll('input[type=checkbox]:checked')].map((x) => x.closest('label')?.textContent.trim() ?? '')));
      btn.querySelector('span').textContent = search || !on.length ? 'Filtreler' : on.join(' · ');
      const b = btn.querySelector('b'); b.hidden = !on.length; b.textContent = on.length;
    };
    const set = (open) => { fxOpen[key] = open; f.classList.toggle('fx-open', open); btn.setAttribute('aria-expanded', open); };
    btn.onclick = () => set(!f.classList.contains('fx-open'));
    f.addEventListener('change', sync); sync(); set(!!fxOpen[key]);
    if (help) { help.classList.add('fx-helptext'); act.querySelector('.fx-help').onclick = (e) => { const o = card.classList.toggle('fx-help-open'); e.currentTarget.setAttribute('aria-expanded', o); }; }
  }
}
function labelTables(root) {
  for (const t of $$('table:not([data-l])', root)) {
    t.dataset.l = '1'; t.classList.add('stack');
    const heads = $$('thead th', t).map((th) => th.textContent.replace(/[↑↓]/g, '').trim());
    for (const tr of $$('tbody tr', t)) $$('td', tr).forEach((td, i) => { const l = heads[i] ?? ''; td.dataset.label = l; if (l === 'Yorum' || l === 'Not') td.classList.add('wide'); });
  }
}

/* ---------- Komut paleti ---------- */
function initPalette({ pages, searchProducts, openProduct }) {
  const root = $('#palette'), input = $('#palIn'), list = $('#palList');
  let items = [], sel = 0;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const render = () => {
    const raw = input.value.trim(), q = raw.toLocaleLowerCase('tr-TR');
    const pg = pages.filter((p) => !q || p.title.toLocaleLowerCase('tr-TR').includes(q));
    const pr = q.length >= 2 ? searchProducts(raw) : []; // ürün araması yazılanı olduğu gibi alır (büyük "I" İngilizce klavyede "i" sayılır)
    items = [...pg.map((p) => ({ kind: 'page', ...p })), ...pr.map((p) => ({ kind: 'prod', ...p }))];
    sel = Math.min(sel, Math.max(0, items.length - 1));
    let html = '', i = 0;
    if (pg.length) html += '<div class="pal-g">Sayfalar</div>' + pg.map((p) => `<div class="pal-i" role="option" data-i="${i}" aria-selected="${i++ === sel}"><svg class="ic"><use href="#${p.icon}"/></svg><b>${esc(p.title)}</b></div>`).join('');
    if (pr.length) html += '<div class="pal-g">Ürünler</div>' + pr.map((p) => `<div class="pal-i" role="option" data-i="${i}" aria-selected="${i++ === sel}">${p.thumb}<b>${esc(p.title)}</b><i>${esc(p.meta)}</i></div>`).join('');
    list.innerHTML = html || `<div class="empty"><b>Sonuç yok</b>Başka bir ürün adı ya da kodu deneyin.</div>`;
    $('[aria-selected="true"]', list)?.scrollIntoView({ block: 'nearest' });
  };
  const run = (it) => { if (!it) return; closeLayer(root); if (it.kind === 'page') location.hash = '#/' + it.id; else setTimeout(() => openProduct(it.id), 60); };
  const open = () => { input.value = ''; sel = 0; render(); openLayer(root, { focus: input }); };
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(items[sel]); }
  });
  list.addEventListener('click', (e) => { const el = e.target.closest('.pal-i'); if (el) run(items[+el.dataset.i]); });
  list.addEventListener('pointermove', (e) => { const el = e.target.closest('.pal-i'); if (el && +el.dataset.i !== sel) { sel = +el.dataset.i; $$('.pal-i', list).forEach((x) => x.setAttribute('aria-selected', x === el)); } });
  for (const id of ['#paletteBtn', '#paletteBtnM']) $(id)?.addEventListener('click', open);
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); root.hidden || !root.classList.contains('open') ? open() : closeLayer(root); } });
}

/* ---------- Kurulum ---------- */
let inited = false;
/* ---------- Açılır menü: masaüstünde tarayıcının kendi listesi yerine macOS tarzı açılır pencere ---------- */
// Var olan <select> öğeleri olduğu gibi kalır (değer, change olayı, erişilebilirlik); yalnızca açılan liste değişir.
// Dokunmatik cihazlarda sistemin kendi seçicisi kullanılır.
function initSelects() {
  const fine = matchMedia('(hover:hover) and (pointer:fine)'); let menu = null, owner = null, items = [], cur = -1, buf = '', bufT = 0;
  const close = (focus) => { if (!menu) return; const m = menu, o = owner; menu = owner = null; m.classList.add('out'); setTimeout(() => m.remove(), 130); o.removeAttribute('aria-expanded'); o.classList.remove('sel-open'); if (focus) o.focus(); };
  const mark = (i, scroll = true) => { cur = i; items.forEach((el, k) => el.classList.toggle('hi', k === i)); if (scroll) items[i]?.scrollIntoView({ block: 'nearest' }); };
  const pick = (i) => { const o = owner, el = items[i]; if (!el || el.dataset.dis) return; const changed = o.selectedIndex !== +el.dataset.i; o.selectedIndex = +el.dataset.i; close(true); if (changed) { o.dispatchEvent(new Event('input', { bubbles: true })); o.dispatchEvent(new Event('change', { bubbles: true })); } };
  const step = (d) => { let i = cur; for (let n = 0; n < items.length; n++) { i = Math.min(items.length - 1, Math.max(0, i + d)); if (!items[i].dataset.dis) break; } mark(i); };
  function open(sel) {
    close(); owner = sel; menu = document.createElement('div'); menu.className = 'sel-menu'; menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-label', sel.getAttribute('aria-label') ?? document.querySelector(`label[for="${CSS.escape(sel.id || '_')}"]`)?.textContent ?? 'Seçenekler');
    menu.innerHTML = [...sel.options].map((o, i) => (o.hidden ? '' : `<div class="sel-opt${o.selected ? ' on' : ''}" role="option" aria-selected="${o.selected}" data-i="${i}"${o.disabled ? ' data-dis="1" aria-disabled="true"' : ''}><svg class="ck" viewBox="0 0 24 24" aria-hidden="true"><path d="m5.500 12.500 4.500 4.500L18.500 7"/></svg><span></span></div>`)).join('');
    items = [...menu.children]; items.forEach((el) => (el.lastElementChild.textContent = sel.options[+el.dataset.i].textContent));
    document.body.append(menu); sel.setAttribute('aria-expanded', 'true'); sel.classList.add('sel-open');
    const r = sel.getBoundingClientRect(), gap = 6, below = innerHeight - r.bottom - gap - 12, above = r.top - gap - 12, h = Math.min(menu.scrollHeight + 2, 440), up = below < Math.min(h, 200) && above > below;
    menu.style.minWidth = Math.max(r.width, 150) + 'px'; menu.style.maxHeight = Math.max(120, Math.min(440, up ? above : below)) + 'px';
    const w = menu.offsetWidth; menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    if (up) { menu.style.bottom = innerHeight - r.top + gap + 'px'; menu.classList.add('up'); } else menu.style.top = r.bottom + gap + 'px';
    mark(Math.max(0, items.findIndex((el) => el.classList.contains('on'))), false); items[cur]?.scrollIntoView({ block: 'center' });
    menu.addEventListener('mousemove', (e) => { const el = e.target.closest('.sel-opt'); if (el && !el.dataset.dis) mark(items.indexOf(el), false); });
    menu.addEventListener('mousedown', (e) => e.preventDefault());            // odak <select> üzerinde kalsın
    menu.addEventListener('click', (e) => { const el = e.target.closest('.sel-opt'); if (el) pick(items.indexOf(el)); });
  }
  const usable = (t) => fine.matches && innerWidth > 760 && t instanceof HTMLSelectElement && !t.multiple && t.size <= 1 && !t.disabled;
  document.addEventListener('mousedown', (e) => { if (menu && !menu.contains(e.target) && e.target !== owner) close(); if (e.button === 0 && usable(e.target)) { e.preventDefault(); e.target.focus(); menu && owner === e.target ? close() : open(e.target); } }, true);
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!menu) { if (usable(t) && (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); open(t); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } else if (e.key === 'ArrowDown') { e.preventDefault(); step(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); } else if (e.key === 'Home') { e.preventDefault(); cur = 0; step(0); mark(cur); } else if (e.key === 'End') { e.preventDefault(); mark(items.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(cur); } else if (e.key === 'Tab') close();
    else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); clearTimeout(bufT); buf += e.key.toLocaleLowerCase('tr-TR'); bufT = setTimeout(() => (buf = ''), 700); const i = items.findIndex((el) => !el.dataset.dis && el.textContent.trim().toLocaleLowerCase('tr-TR').startsWith(buf)); if (i >= 0) mark(i); }
  }, true);
  addEventListener('scroll', (e) => { if (menu && !menu.contains(e.target)) close(); }, true); addEventListener('resize', () => close()); addEventListener('hashchange', () => close()); addEventListener('blur', () => close());
  new MutationObserver(() => { if (menu && !owner.isConnected) close(); }).observe(document.body, { childList: true, subtree: true });
}

export function initShell(opts) {
  initSelects();
  onTheme = opts.onTheme ?? onTheme;
  if (inited) return; inited = true;
  applyTheme(document.documentElement.dataset.theme || 'system');
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => onTheme());
  $('#themeBtn').addEventListener('click', cycleTheme); $('#themeBtnM').addEventListener('click', cycleTheme);
  const toggleSide = () => { const mini = document.documentElement.dataset.side === 'mini'; if (mini) delete document.documentElement.dataset.side; else document.documentElement.dataset.side = 'mini'; try { localStorage.setItem('sp_side', mini ? '0' : '1'); } catch {} setTimeout(() => dispatchEvent(new Event('resize')), 340); };
  $('#sideToggle').addEventListener('click', toggleSide);
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); toggleSide(); } });
  $('#moreBtn').addEventListener('click', () => openLayer($('#more')));
  $('#logoutM').addEventListener('click', opts.logout);
  dragToDismiss($('#drawer')); dragToDismiss($('#more')); dragToDismiss($('#alerts')); dragToDismiss($('#moreY')); dragToDismiss($('#appSw'));
  initPalette(opts);
  // Üst çubuk: kaydırınca ince alt çizgi belirir
  const top = $('.top'); const onScroll = () => top.classList.toggle('stuck', scrollY > 6); addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // Görseller: yüklenince iskelet durur, görsel yumuşakça belirir
  document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') { e.target.classList.add('ok'); } }, true);
  // Tablolara etiket
  const mo = new MutationObserver(() => { labelTables($('#view')); labelTables($('#drawerBody')); compactFilters($('#view')); });
  $('#view').addEventListener('click', (e) => { const k = e.target.closest('.kpi'); if (k && !e.target.closest('a,button')) k.classList.toggle('open'); });
  mo.observe($('#view'), { childList: true, subtree: true }); mo.observe($('#drawerBody'), { childList: true, subtree: true });
  // İpucu (yalnızca fare ile)
  const tip = $('#tip');
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const t = e.target.closest('[data-tip]'); if (!t) { tip.hidden = true; return; } tip.textContent = t.dataset.tip; tip.hidden = false; const r = t.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px'; tip.style.top = r.bottom + 8 + 'px'; });
  // PWA: uygulama kabuğu önbelleği (veri paketi asla önbelleğe alınmaz)
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Sayfa içeriğini yenilerken yumuşak geçiş
// Sayfa geçişi bir sonraki karede çizilir; o arada başka bir bölüme geçildiyse (cancelSwap) eski sayfa yeni bölümün üzerine çizilmez
let swapTok = 0;
export const cancelSwap = () => { swapTok++; };
export function swapView(render) {
  const view = $('#view'), tok = ++swapTok;
  const go = () => {
    if (tok !== swapTok) return;
    // Sayfa çizilirken hata olursa eski sayfa yeni başlığın altında kalmaz; hata konsola yazılır
    try { render(); } catch (e) { console.error(e); view.innerHTML = '<div class="card empty"><b>Bu sayfa açılamadı</b>Sayfayı yenileyip tekrar deneyin.</div>'; }
    view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); labelTables(view);
  };
  // Hızlı art arda geçişlerde önceki geçiş atlanır; yalnızca bunun ürettiği "Transition was skipped" hatası yutulur
  if (document.startViewTransition && !reduced() && !isPhone()) { const vt = document.startViewTransition(go); vt.ready.catch(() => {}); vt.finished.catch(() => {}); } else go();
}
