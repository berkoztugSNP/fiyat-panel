// Canlı dolar kuru: yalnızca Yönetim Paneli'nde, üst çubukta. Tarayıcıdan doğrudan okunur, 30 saniyede bir yenilenir.
// Birincil kaynak serbest piyasa verisi (dakikada bir güncellenir); ulaşılamazsa günlük kur gösterilir ve bu açıkça belirtilir.
// Aynı Truncgil yanıtı altın göstergesiyle (altin.js) paylaşılır: her okumadan sonra "piyasa" olayı yayılır, ayrı istek yapılmaz.
import { D } from './store.js';
const $ = (s, r = document) => r.querySelector(s);
const f4 = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const f2 = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let cur = null, timer = null, el = null, pop = null, err = '', busy = false, tried = false, feed = null, feedErr = '';
// Son başarılı Truncgil yanıtı ({ d, got }) ve son okuma hatası; altın göstergesi bunları kullanır
export const feedNow = () => ({ feed, err: feedErr, tried });
const feedSay = () => document.dispatchEvent(new CustomEvent('piyasa'));
// Yanıt vermeyen istek sonsuza dek beklemesin (yoksa sonraki yenilemeler hiç başlamaz)
async function getJson(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(url, { cache: 'no-store', signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  catch (e) { throw e?.name === 'AbortError' ? new Error('zaman aşımı') : e; }
  finally { clearTimeout(t); }
}

async function read() {
  try {
    let d;
    try { d = await getJson('https://finans.truncgil.com/v4/today.json?_=' + Date.now()); if (!d || typeof d !== 'object') throw new Error('veri yok'); feed = { d, got: Date.now() }; feedErr = ''; }
    catch (e) { feedErr = e?.message || String(e); throw e; }
    finally { tried = true; feedSay(); }
    const u = d.USD;
    if (!u || !(u.Selling > 0)) throw new Error('veri yok');
    return { buy: +u.Buying, sell: +u.Selling, chg: Number.isFinite(+u.Change) ? +u.Change : null, at: d.Update_Date ? d.Update_Date.replace(' ', 'T') + '+03:00' : new Date().toISOString(), live: true, src: 'Truncgil Finans (serbest piyasa)' };
  } catch (e1) {
    err = 'canlı kaynak: ' + (e1?.message || e1);
    const d = await getJson('https://open.er-api.com/v6/latest/USD');
    if (!(d?.rates?.TRY > 0)) throw new Error('veri yok');
    return { buy: null, sell: +d.rates.TRY, chg: null, at: new Date(d.time_last_update_unix * 1000).toISOString(), live: false, src: 'open.er-api.com (günlük kur)' };
  }
}
const clock = (iso) => new Date(iso).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });
function paint(prev) {
  if (!el) return;
  if (!cur) { el.classList.add('off'); el.innerHTML = '<span class="fx-dot"></span><span class="fx-l">USD</span><b class="num">—</b>'; el.title = 'Dolar kuru alınamadı; bağlantı gelince kendiliğinden yenilenir'; return; }
  const stale = Date.now() - Date.parse(cur.at) > 20 * 60e3, dir = cur.chg == null ? '' : cur.chg > 0 ? 'up' : cur.chg < 0 ? 'down' : '';
  el.classList.toggle('off', !cur.live || stale); el.title = '';
  el.innerHTML = `<span class="fx-dot" aria-hidden="true"></span><span class="fx-l">USD</span><b class="num">${f4(cur.sell)}</b>${cur.chg != null ? `<span class="fx-c num ${dir}">${cur.chg > 0 ? '▲' : cur.chg < 0 ? '▼' : ''} %${f2(Math.abs(cur.chg))}</span>` : ''}`;
  el.setAttribute('aria-label', `Dolar kuru ${f4(cur.sell)} Türk lirası${cur.chg != null ? `, günlük değişim yüzde ${f2(cur.chg)}` : ''}. Ayrıntı için tıklayın`);
  if (prev && prev.sell !== cur.sell) { el.classList.remove('tick-up', 'tick-down'); void el.offsetWidth; el.classList.add(cur.sell > prev.sell ? 'tick-up' : 'tick-down'); }
  if (pop && !pop.hidden) fill();
}
function fill() {
  const stale = cur && Date.now() - Date.parse(cur.at) > 20 * 60e3;
  pop.innerHTML = !cur ? `<p class="small muted" style="margin:0">${!tried || busy ? 'Kur alınıyor…' : 'Kur alınamadı; birkaç saniyede bir yeniden denenir.' + (err ? '<br>Ayrıntı: ' + err.replace(/[<>&]/g, '') : '')}</p>` : `<div class="fx-h"><span>Amerikan doları</span><b class="num">${f4(cur.sell)}</b></div>
    <dl>${cur.buy ? `<div><dt>Alış</dt><dd class="num">${f4(cur.buy)}</dd></div>` : ''}<div><dt>Satış</dt><dd class="num">${f4(cur.sell)}</dd></div>${cur.chg != null ? `<div><dt>Günlük değişim</dt><dd class="num ${cur.chg > 0 ? 'up' : cur.chg < 0 ? 'down' : ''}">%${f2(cur.chg)}</dd></div>` : ''}<div><dt>Son güncelleme</dt><dd class="num">${new Date(cur.at).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })} ${clock(cur.at)}</dd></div></dl>
    <p class="small muted">${cur.live ? (stale ? 'Kaynak 20 dakikadır güncellenmedi (piyasa kapalı olabilir).' : 'Canlı: 30 saniyede bir yenilenir.') : '<b>Canlı kaynağa ulaşılamadı;</b> günlük kur gösteriliyor.'} Kaynak: ${cur.src}. Bilgi amaçlıdır; işlem kuru bankanıza göre değişir.</p>`;
}
async function tick() {
  if (busy || document.hidden || document.documentElement.dataset.app !== 'y') return;
  busy = true; const prev = cur;
  try { cur = await read(); err = ''; } catch (e) { err += (err ? ' · ' : '') + 'yedek kaynak: ' + (e?.message || e); }
  busy = false; tried = true; paint(prev);
  if (cur && cur.sell !== prev?.sell) document.dispatchEvent(new CustomEvent('kur'));
  if (!cur) setTimeout(tick, 5000); // ilk okuma başarısızsa 30 sn beklemeden yeniden dene
}
export const kurNow = () => cur?.sell ?? null;
// Şimdi bir okuma başlat (sürmekte olan varsa onun sonucu beklenir); sonuç "piyasa" olayıyla gelir
export const kurTick = () => { tick(); };
// Hesaplarda kullanılan kur: elle belirlenmişse o, değilse canlı kur
export const kurManual = () => (D.meta?.usd?.mode === 'manual' && D.meta.usd.rate > 0 ? +D.meta.usd.rate : null);
export const kurCalc = () => kurManual() ?? kurNow();
// Kuru şimdi yeniden oku (PDF raporu için); okunamazsa en son bilinen kur döner
export async function kurFresh() { const prev = cur; try { cur = await read(); err = ''; tried = true; paint(prev); if (cur.sell !== prev?.sell) document.dispatchEvent(new CustomEvent('kur')); } catch {} return cur; }
export function initKur() {
  const host = $('.top-actions'); if (!host || $('#fxPill')) return;
  el = document.createElement('button'); el.id = 'fxPill'; el.type = 'button'; el.className = 'fx-pill'; el.setAttribute('aria-haspopup', 'dialog'); el.setAttribute('aria-expanded', 'false');
  pop = document.createElement('div'); pop.id = 'fxPop'; pop.className = 'fx-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Dolar kuru ayrıntısı');
  host.prepend(el); document.body.append(pop); paint();
  const close = () => { pop.hidden = true; el.setAttribute('aria-expanded', 'false'); };
  el.onclick = (e) => { e.stopPropagation(); if (!pop.hidden) return close(); if (!cur) tick(); fill(); pop.hidden = false; el.setAttribute('aria-expanded', 'true'); const r = el.getBoundingClientRect(); pop.style.top = r.bottom + 8 + 'px'; pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px'; };
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { close(); el.focus(); } });
  addEventListener('hashchange', () => { close(); setTimeout(tick, 50); }); addEventListener('scroll', close, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  new MutationObserver(tick).observe(document.documentElement, { attributes: true, attributeFilter: ['data-app'] }); // Yönetim Paneli'ne geçildiği an oku
  timer = setInterval(tick, 30000); tick();
}
