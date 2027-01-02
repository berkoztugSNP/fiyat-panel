// Canlı altın fiyatları: yalnızca Yönetim Paneli'nde, üst çubukta doların solunda gram altın; tıklanınca tüm altın türleri.
// Veri, kur.js'nin 30 saniyede bir okuduğu Truncgil yanıtından gelir; ayrı istek yapılmaz ("piyasa" olayı).
// Tek istisna ons: o yanıtta 0 geldiği için yalnızca pencere açıkken aynı sağlayıcının eski sürümünden okunur (readOns).
// Kaynakta olmayan ya da sıfır gelen kalem uydurulmaz: listede gösterilmez, pencerenin altında adıyla belirtilir.
// Gram altın, has altın ve diğer metaller makassız piyasa fiyatıdır; kuyumcu (ör. Harem Altın) gramına kendi makasını
// ekler. Bu fark pencerede açıkça yazılır ki fiyat kuyumcu fiyatı sanılmasın.
import { feedNow, kurTick } from './kur.js';

const $ = (s, r = document) => r.querySelector(s);
const STALE = 20 * 60e3; // kaynak bu süreden uzun süredir güncellenmediyse "canlı" denmez
const fmt = (n, d) => n.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const isPhone = () => matchMedia('(max-width: 760px)').matches;
const dir = (c) => (c > 0 ? 'up' : c < 0 ? 'down' : '');
const chgTxt = (c) => `${c > 0 ? '▲ ' : c < 0 ? '▼ ' : ''}%${fmt(Math.abs(c), 2)}`;
const chgSr = (c) => `günlük ${c > 0 ? 'artış' : c < 0 ? 'düşüş' : 'değişim'} yüzde ${fmt(Math.abs(c), 2)}`;

// Gösterilen kalemler — [Truncgil anahtarı, ad, alt satır, simge, ondalık hane, fiyat dolar cinsinden mi]
const GROUPS = [
  ['Öne çıkanlar', [
    ['GRA', 'Gram Altın', 'Piyasa fiyatı · makassız', 'bar', 2],
    ['CEYREKALTIN', 'Çeyrek', 'Ziynet · 22 ayar', 'c1', 0],
    ['YARIMALTIN', 'Yarım', 'Ziynet · 22 ayar', 'c2', 0],
    ['TAMALTIN', 'Tam', 'Ziynet · 22 ayar', 'c3', 0],
    ['ATAALTIN', 'Ata', 'Sarrafiye · 22 ayar', 'c4', 0],
  ]],
  ['Diğer altınlar', [
    ['CUMHURIYETALTINI', 'Cumhuriyet', 'Sarrafiye · 22 ayar', 'c4', 0],
    ['RESATALTIN', 'Reşat', 'Sarrafiye · 22 ayar', 'c4', 0],
    ['HAMITALTIN', 'Hamit', 'Sarrafiye · 22 ayar', 'c4', 0],
    ['GREMSEALTIN', 'Gremse', 'Ziynet · 2,5 tam', 'c5', 0],
    ['IKIBUCUKALTIN', 'İkibuçuk', 'Sarrafiye · 2,5 ata', 'c5', 0],
    ['BESLIALTIN', 'Beşli', 'Sarrafiye · 5 ata', 'c6', 0],
    ['ONS', 'Ons Altın', 'ABD doları · 31,1 gram', 'bar', 1, true],
  ]],
  ['Ayar · gram fiyatı', [
    ['HAS', 'Has Altın', 'Saf altın · piyasa fiyatı', 'bar', 2],
    ['YIA', '22 Ayar', 'Bilezik · 1 gram', 'ring', 2],
    ['18AYARALTIN', '18 Ayar', '1 gram', 'ring', 2],
    ['14AYARALTIN', '14 Ayar', '1 gram', 'ring', 2],
  ]],
  ['Diğer metaller', [
    ['GUMUS', 'Gümüş', '1 gram · piyasa fiyatı', 'ag', 2],
    ['GPL', 'Platin', '1 gram · piyasa fiyatı', 'pt', 2],
    ['PAL', 'Paladyum', '1 gram · piyasa fiyatı', 'pd', 2],
  ]],
].map(([t, rows]) => ({ t, rows: rows.map(([k, n, s, ic, d, usd]) => ({ k, n, s, ic, d, usd: !!usd })) }));
const ALL = GROUPS.flatMap((g) => g.rows);

// Bir kalemin değerleri; satış fiyatı yoksa ya da sıfırsa kalem yok sayılır (uydurulmaz)
function val(d, k) {
  const r = d?.[k]; if (!r || typeof r !== 'object') return null;
  const sell = +r.Selling, buy = +r.Buying, chg = r.Change == null || r.Change === '' ? NaN : +r.Change;
  if (!(sell > 0)) return null;
  return { sell, buy: buy > 0 ? buy : null, chg: Number.isFinite(chg) ? chg : null };
}
const atOf = (d) => { const t = Date.parse(String(d?.Update_Date ?? '').replace(' ', 'T') + '+03:00'); return Number.isFinite(t) ? t : null; };
const TZ = { timeZone: 'Europe/Istanbul' };
const clock = (t) => {
  const x = new Date(t), today = x.toLocaleDateString('tr-TR', TZ) === new Date().toLocaleDateString('tr-TR', TZ);
  return (today ? '' : x.toLocaleDateString('tr-TR', { ...TZ, day: 'numeric', month: 'short' }) + ' ') + x.toLocaleTimeString('tr-TR', { ...TZ, hour: '2-digit', minute: '2-digit' });
};
const ago = (t) => { const m = Math.round((Date.now() - t) / 60e3); return m < 60 ? `${m} dk önce` : m < 48 * 60 ? `${Math.round(m / 60)} saat önce` : clock(t); };

// Ons: Truncgil v4 yanıtında ons şu an 0 geliyor; aynı sağlayıcının today.json yanıtı gerçek değeri veriyor.
// Yalnızca v4'te ons yokken ve pencere açıkken, en sık dakikada bir okunur. Alınamazsa ya da 3 dakikadan eskiyse
// satır gösterilmez; gram altın ve dolarla tutarsızsa (%2'den fazla sapma) da gösterilmez (uydurulmaz).
const ONS_URL = 'https://finans.truncgil.com/today.json', OZ = 31.1034768;
let ons = null, onsTry = 0, onsBusy = false;
const trNum = (x) => { // "$3.783,18" → 3783.18, "%-1,77" → -1.77
  let t = String(x ?? '').replace(/[^\d.,-]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t); return Number.isFinite(n) ? n : NaN;
};
async function readOns() {
  if (onsBusy || Date.now() - onsTry < 60e3) return;
  onsBusy = true; onsTry = Date.now();
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12e3);
  try {
    const r = await fetch(`${ONS_URL}?_=${Date.now()}`, { cache: 'no-store', signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const o = (await r.json())?.ons, sell = trNum(o?.['Satış']), buy = trNum(o?.['Alış']), chg = trNum(o?.['Değişim']);
    ons = sell > 100 && sell < 1e5 ? { sell, buy: buy > 0 ? buy : null, chg: Number.isFinite(chg) ? chg : null, got: Date.now() } : null;
  } catch { /* son değer 3 dakika daha kullanılabilir */ }
  finally { clearTimeout(t); onsBusy = false; render(); }
}
function onsAlt(d) {
  if (!ons || Date.now() - ons.got > 3 * 60e3) return null;
  const g = val(d, 'GRA'), u = +d?.USD?.Selling;
  return g && u > 0 && Math.abs((ons.sell * u) / OZ / g.sell - 1) > 0.02 ? null : ons;
}

// Şu anki durum: yükleniyor / alınamadı / veri var (eski olabilir; son okuma başarısız olabilir)
function state() {
  const { feed, err, tried } = feedNow();
  if (!feed) return { kind: tried && err ? 'err' : 'load', err };
  const at = atOf(feed.d) ?? feed.got;
  return { kind: 'ok', d: feed.d, at, got: feed.got, old: Date.now() - at > STALE, err };
}

let pill = null, root = null, H = null, shownGram = null, prev = null, lastHtml = '', lastStatus = '';
const COIN = '<span class="au-coin" aria-hidden="true"></span>';

function paintPill() {
  const s = state(), g = s.kind === 'ok' ? val(s.d, 'GRA') : null, before = shownGram;
  pill.classList.toggle('off', !g || s.old || !!s.err);
  if (!g) {
    shownGram = null;
    pill.innerHTML = `${COIN}<span class="au-l">GRAM ALTIN</span><b class="num">—</b>`;
    pill.title = s.kind === 'load' ? 'Altın fiyatı alınıyor…' : 'Altın fiyatı şu an alınamadı; bağlantı gelince kendiliğinden yenilenir';
    pill.setAttribute('aria-label', `Altın fiyatları: ${pill.title}. Ayrıntı için tıklayın`);
    return;
  }
  const [int, dec] = fmt(g.sell, 2).split(',');
  pill.innerHTML = `${COIN}<span class="au-l">GRAM ALTIN</span><b class="num">${int}<span class="au-dec">,${dec}</span></b>${g.chg != null ? `<span class="fx-c num ${dir(g.chg)}">${chgTxt(g.chg)}</span>` : ''}`;
  const note = s.err ? 'Son okuma başarısız; en son alınan fiyat gösteriliyor' : s.old ? 'Kaynak bir süredir güncellenmedi (piyasa kapalı olabilir)' : '';
  pill.title = 'Gram altın · makassız piyasa fiyatı' + (note ? '\n' + note : '');
  pill.setAttribute('aria-label', `Gram altın piyasa fiyatı ${fmt(g.sell, 2)} lira${g.chg != null ? `, ${chgSr(g.chg)}` : ''}${note ? '. ' + note : ''}. Tüm altın fiyatları için tıklayın`);
  if (before != null && before !== g.sell) { pill.classList.remove('tick-up', 'tick-down'); void pill.offsetWidth; pill.classList.add(g.sell > before ? 'tick-up' : 'tick-down'); }
  shownGram = g.sell;
}

function status(s) {
  if (s.kind === 'load') return '<span class="au-dot wait" aria-hidden="true"></span>Fiyatlar alınıyor…';
  if (s.kind === 'err') return '<span class="au-dot bad" aria-hidden="true"></span>Fiyatlar alınamadı';
  if (s.err) return `<span class="au-dot bad" aria-hidden="true"></span>Bağlantı kurulamadı · son veri ${clock(s.at)}`;
  if (s.old) return `<span class="au-dot off" aria-hidden="true"></span>${ago(s.at)} güncellendi · piyasa kapalı olabilir`;
  return `<span class="au-dot" aria-hidden="true"></span>Canlı · ${clock(s.at)}`;
}

const money = (r, v) => (r.usd ? '$' + fmt(v, r.d) : fmt(v, r.d));
function row(r, v, p) {
  const moved = p != null && p !== v.sell ? (v.sell > p ? ' au-up' : ' au-down') : '';
  return `<li class="au-row${moved}"><span class="au-ic ${r.ic}" aria-hidden="true"></span><span class="au-n">${r.n}</span><span class="au-s">${r.s}</span>`
    + `<span class="au-b num"><span class="au-sr">, alış </span>${v.buy ? money(r, v.buy) : '—'}</span>`
    + `<span class="au-v num"><span class="au-sr">, satış </span>${money(r, v.sell)}</span>`
    + (v.chg != null ? `<span class="au-c num ${dir(v.chg)}"><span class="au-sr">, ${chgSr(v.chg)}</span><span aria-hidden="true">${chgTxt(v.chg)}</span></span>` : '')
    + '</li>';
}

function content(s) {
  const now = {}, missing = [];
  for (const r of ALL) {
    const v = val(s.d, r.k) ?? (r.k === 'ONS' ? onsAlt(s.d) : null);
    if (v) now[r.k] = v; else if (!(r.k === 'ONS' && onsBusy)) missing.push(r.n); // ons okunurken "yok" denmez
  }
  const g = now.GRA, pg = prev?.GRA;
  const hero = g
    ? `<div class="au-hero${pg != null && pg !== g.sell ? ' shine' : ''}"><div class="au-h1"><span>Gram Altın · Piyasa</span>${g.chg != null ? `<span class="au-hc ${dir(g.chg)}"><span class="au-sr">${chgSr(g.chg)}</span><span aria-hidden="true">${chgTxt(g.chg)}</span></span>` : ''}</div>`
      + `<div class="au-hv num${pg != null && pg !== g.sell ? (g.sell > pg ? ' tick-up' : ' tick-down') : ''}">${fmt(g.sell, 2)}<small> ₺</small></div>`
      + `<div class="au-hs num">${g.buy ? `<span>Alış <b>${fmt(g.buy, 2)} ₺</b></span>` : ''}<span>Satış <b>${fmt(g.sell, 2)} ₺</b></span></div></div>`
      + `<p class="au-note">Makassız piyasa fiyatıdır. Kuyumcular (ör. Harem Altın) gram altına kendi alış-satış farkını ekler; bu yüzden onlarda satış daha yüksek, alış daha düşük görünür.</p>`
    : '';
  const groups = GROUPS.map((gr) => {
    const rows = gr.rows.filter((r) => now[r.k]);
    if (!rows.length) return '';
    return `<section class="au-grp"><h3 class="au-gh"><span>${gr.t}</span><span aria-hidden="true">Alış</span><span aria-hidden="true">Satış</span></h3>`
      + `<ul class="au-list">${rows.map((r) => row(r, now[r.k], prev?.[r.k])).join('')}</ul></section>`;
  }).join('');
  prev = Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.sell]));
  const foot = `Kaynak: Truncgil Finans; panel açıkken 30 saniyede bir yenilenir. Değişim yüzdesini her site kendi referans fiyatına göre hesaplar; siteler arasında farklı olabilir. Fiyatlar bilgi amaçlıdır.`
    + (missing.length ? `<br>Kaynakta şu an olmayan: ${missing.join(', ')}.` : '');
  return hero + groups + `<p class="au-foot">${foot}</p>`;
}

const skeleton = () => `<div class="au-hero sk" aria-hidden="true"><i class="au-skl" style="width:38%"></i><i class="au-skl big" style="width:62%"></i><i class="au-skl" style="width:54%"></i></div>`
  + `<section class="au-grp" aria-hidden="true"><ul class="au-list">${'<li class="au-row sk"><span class="au-ic au-skc"></span><i class="au-skl au-n" style="width:70%"></i><i class="au-skl au-s" style="width:45%"></i><i class="au-skl au-v"></i></li>'.repeat(5)}</ul></section>`;
const failBox = (err) => `<div class="au-fail"><span class="au-ic bar off" aria-hidden="true"></span><b>Altın fiyatları alınamadı</b>`
  + `<span>Bağlantı gelince kendiliğinden yenilenir.${err ? ` <small>Ayrıntı: ${String(err).replace(/[<>&"]/g, '')}</small>` : ''}</span>`
  + `<button type="button" class="btn" data-au-retry>Yeniden dene</button></div>`;

function render() {
  if (!root || root.hidden) return;
  const s = state(), st = status(s);
  if (s.kind === 'ok' && !val(s.d, 'ONS')) readOns(); // yalnızca pencere açıkken; en sık dakikada bir
  if (st !== lastStatus) { $('#auSt', root).innerHTML = st; lastStatus = st; }
  const html = s.kind === 'ok' ? content(s) : s.kind === 'load' ? skeleton() : failBox(s.err);
  if (html === lastHtml) return;
  const body = $('#auBody', root), y = body.scrollTop, hadFocus = body.contains(document.activeElement);
  body.innerHTML = html; body.scrollTop = y; lastHtml = html;
  if (hadFocus) $('.au-x', root)?.focus({ preventScroll: true }); // yenilenen içerikteki odak kaybolmasın
}

// Masaüstü: pencere düğmenin altında, düğmeden büyüyerek açılır (telefonda alttan gelen sayfa)
function place() {
  if (isPhone()) return;
  const r = pill.getBoundingClientRect(), w = Math.min(440, innerWidth - 32), left = Math.max(16, Math.min(r.left, innerWidth - w - 16));
  root.style.setProperty('--au-top', Math.round(r.bottom + 10) + 'px');
  root.style.setProperty('--au-left', Math.round(left) + 'px');
  root.style.setProperty('--au-ox', Math.round(r.left + r.width / 2 - left) + 'px');
}

function open() {
  if (!root.hidden && root.classList.contains('open')) return;
  prev = null; lastHtml = ''; lastStatus = '';
  root.hidden = false; place(); render();
  const body = $('#auBody', root); body.scrollTop = 0; $('.au-head', root).classList.remove('sep'); // her açılışta en üstten
  pill.setAttribute('aria-expanded', 'true');
  H.openLayer(root, { focus: $('.au-x', root), onClose: () => pill.setAttribute('aria-expanded', 'false') });
  const f = feedNow().feed; if (!f || Date.now() - f.got > 45e3) kurTick(); // açılışta en az 45 sn'lik veri gösterilmez
}
const close = () => { if (root && !root.hidden) H.closeLayer(root); };

export function initAltin(host) {
  const bar = $('.top-actions'); if (!bar || $('#auPill') || !host?.openLayer || !host?.closeLayer) return;
  H = host;
  pill = document.createElement('button'); pill.id = 'auPill'; pill.type = 'button'; pill.className = 'au-pill';
  pill.setAttribute('aria-haspopup', 'dialog'); pill.setAttribute('aria-expanded', 'false'); pill.setAttribute('aria-controls', 'auSheet');
  root = document.createElement('div'); root.id = 'auSheet'; root.className = 'sheet-root pop au'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'auTitle');
  root.innerHTML = `<div class="scrim" data-close></div><div class="sheet"><div class="grab" aria-hidden="true"></div>`
    + `<div class="sheet-head au-head"><span class="au-ic c6 au-logo" aria-hidden="true"></span><div class="au-ht"><h2 id="auTitle">Altın Fiyatları</h2><div class="t-sub au-st" id="auSt"></div></div>`
    + `<button class="icon-btn au-x" type="button" data-close aria-label="Kapat"><svg class="ic"><use href="#i-x"/></svg></button></div>`
    + `<div class="sheet-body au-body" id="auBody"></div></div>`;
  const fx = $('#fxPill', bar); fx ? fx.before(pill) : bar.prepend(pill);
  document.body.append(root);
  const body = $('#auBody', root), head = $('.au-head', root);
  body.addEventListener('scroll', () => head.classList.toggle('sep', body.scrollTop > 2), { passive: true }); // liste kayınca başlığın altında ince çizgi
  pill.onclick = open;
  root.addEventListener('click', (e) => { if (e.target.closest('[data-au-retry]')) { kurTick(); $('#auSt', root).innerHTML = lastStatus = '<span class="au-dot wait" aria-hidden="true"></span>Yeniden deneniyor…'; } });
  document.addEventListener('piyasa', () => { paintPill(); render(); });
  addEventListener('hashchange', close);
  addEventListener('resize', () => { if (root && !root.hidden) place(); });
  new MutationObserver(() => { if (document.documentElement.dataset.app !== 'y') close(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-app'] });
  setInterval(() => { if (!document.hidden && document.documentElement.dataset.app === 'y') { paintPill(); render(); } }, 60e3); // "x dk önce" ve eskime durumu veri gelmese de güncellensin
  paintPill();
}
