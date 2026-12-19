// Yönetim Paneli — Raporlar: aylık gelir, ürün kârlılığı, giderler ve net kâr; ekranda ve PDF olarak.
// Ürün maliyeti = seçilen aydaki siparişlerin barkod etiket toplamı ÷ 3 × dolar kuru. PDF indirilirken kur yeniden okunur ve rapora yazılır.
// Ürün kârlılığı reklam ve giderlerden bağımsızdır: yalnızca barkod etiketi girilen siparişlerin hesaba geleni ile ürün maliyeti karşılaştırılır.
import { D } from './store.js';
import * as C from './calc.js';
import { money, pct, dTR, X } from './calc.js';
import { kurCalc, kurManual, kurFresh } from './kur.js';
import { kurWidget, bindKurWidget } from './kurw.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const kurFmt = (r) => n0(r, 4);
const bk = (v) => n0(v, 2).replace(/,00$/, '');
const monthEnd = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);

// Bir ayın tüm rakamları: tek hesap yeri (ekran ve PDF aynı sonucu kullanır)
export function monthReport(ym, rate) {
  const today = C.todayTR(), r = { from: ym + '-01', to: monthEnd(ym) }, o = C.ordersIn(r), live = o.rows.filter((x) => !x.r), ret = o.rows.filter((x) => x.r);
  // Reklam satırları: otomatik bağlı her hesap (bu ay 0 olsa da) ve bu ay elle girilen her platform; hiç verisi olmayan Google ve Meta "veri yok" yazar
  const ads = C.adsIn(r), ORD = (p) => (p === 'Google Ads' ? 0 : p === 'Meta Ads' ? 1 : 2);
  const adRows = ads.series.filter((s) => s.auto || s.total > 0).map((s) => ({ label: s.label, platform: s.platform, total: s.total }));
  for (const p of ['Google Ads', 'Meta Ads']) if (!adRows.some((x) => x.platform === p)) adRows.push({ label: p, platform: p, total: null });
  adRows.sort((a, b) => ORD(a.platform) - ORD(b.platform));
  const byCat = {}; for (const e of D.expenses) if (C.expMonth(e) === ym) { const k = e.category || 'Diğer giderler'; byCat[k] = (byCat[k] ?? 0) + C.expAmount(e); }
  const exps = Object.entries(byCat).map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total), expTotal = sum(exps, (e) => e.total);
  const lab = live.filter((x) => x.k && D.labels[x.k] > 0), barkod = sum(lab, (x) => D.labels[x.k]), third = barkod / 3, cost = rate ? third * rate : null, labIncome = sum(lab, (x) => x.a);
  const income = sum(o.rows, (x) => x.a), total = ads.total + expTotal + (cost ?? 0), profit = income - total;
  return { ym, r, open: r.to > today, dated: o.dated, orderCount: live.length, returnCount: ret.length, income,
    ads: { google: ads.google, meta: ads.meta, rows: adRows, total: ads.total, metaKnown: adRows.some((x) => x.platform === 'Meta Ads' && x.total != null), googleKnown: adRows.some((x) => x.platform === 'Google Ads' && x.total != null) }, exps, expTotal,
    // Ürün kârlılığı: reklam ve giderler hariç; yalnızca etiketi girilen siparişler
    prod: { count: lab.length, missing: live.length - lab.length, barkod, third, rate, cost, income: labIncome, profit: cost == null ? null : labIncome - cost, pct: cost ? ((labIncome - cost) / cost) * 100 : null },
    afterCost: income - (cost ?? 0), total, profit, margin: income ? (profit / income) * 100 : null };
}
// Seçilebilir aylar: sipariş, gider ya da reklam verisi olan aylar ve içinde bulunulan ay
function months() {
  const set = new Set([C.todayTR().slice(0, 7)]);
  for (const o of X.orders?.rows ?? []) if (o.d) set.add(o.d.slice(0, 7));
  for (const e of D.expenses) { const m = C.expMonth(e); if (m) set.add(m); }
  for (const s of C.adSeries()) for (const d of Object.keys(s.days)) set.add(d.slice(0, 7));
  return [...set].filter((k) => k <= C.todayTR().slice(0, 7)).sort().reverse();
}
const sign = (v) => (v < 0 ? '−' : '') + money(Math.abs(v), 0);
const pctS = (v) => (v < 0 ? '−' : '') + pct(Math.abs(v));
const warnings = (R) => [
  R.prod.missing > 0 ? `${R.orderCount} siparişin ${R.prod.missing} tanesinde barkod etiket girilmemiş. Ürün maliyeti yalnızca etiketi girilen ${R.prod.count} siparişi kapsadığı için net kâr olduğundan yüksek görünür.` : '',
  !R.prod.rate && R.prod.count ? 'Dolar kuru alınamadı; ürün maliyeti hesaba katılmadı.' : '',
  !R.ads.metaKnown ? `${C.monthTR(R.ym)} için Meta Ads harcaması yok: hesap bağlı değil ve elle de girilmemiş. Reklam Harcamaları sayfasından elle girilebilir.` : '',
  !R.ads.googleKnown ? `${C.monthTR(R.ym)} için Google Ads harcaması yok: veri bağlı değil ve elle de girilmemiş.` : '',
  R.open ? `${C.monthTR(R.ym)} henüz bitmedi; rakamlar ${dTR(C.todayTR())} itibarıyladır.` : '',
  !R.dated ? 'Sipariş tablosunda tarih sütunu bulunamadı; gelir tüm siparişleri kapsar.' : '',
].filter(Boolean);
const adLines = (R) => R.ads.rows.map((x) => [x.label, x.total]);

export function render(view, { H, F, rerender, signal, ic }) {
  const list = months(), ym = (F.rMonth = list.includes(F.rMonth) ? F.rMonth : list[0]), rate = kurCalc(), R = monthReport(ym, rate), P = R.prod, W = warnings(R), col = (v) => `var(--${v < 0 ? 'neg' : 'pos'})`;
  const kv = (l, v) => `<div><span>${l}</span><b class="num">${v}</b></div>`;
  // Hesap adımı: işaret, başlık, tutar; ayrıntısı varsa tıklayınca açılır
  const step = (op, label, value, sub, detail, cls = '') => { const head = `<i class="op" aria-hidden="true">${op}</i><div class="st-l"><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div><b class="num">${value}</b>`;
    return detail ? `<details class="st ${cls}"><summary>${head}${ic('i-chev')}</summary><div class="st-d">${detail}</div></details>` : `<div class="st ${cls}"><div class="st-h">${head}</div></div>`; };
  view.innerHTML = `<div class="rp-top"><div><h2>${C.monthTR(ym)}</h2><span class="small muted num">${dTR(R.r.from)} – ${dTR(R.r.to)}${R.open ? ' · ay devam ediyor' : ''}</span></div>
      <div class="rp-act"><select id="rpMonth" aria-label="Rapor ayı">${list.map((k) => `<option value="${k}"${k === ym ? ' selected' : ''}>${C.monthTR(k)}</option>`).join('')}</select><button class="btn primary" id="rpPdf">${ic('i-doc')}<span>PDF indir</span></button></div></div>
    ${kurWidget()}
    <div class="rp-kpis">
      <div><span>Hesaba gelen</span><b class="num">${money(R.income, 0)}</b><small>${R.orderCount} sipariş</small></div>
      <div><span>Hesaba gelen − ürün maliyeti</span><b class="num">${sign(R.afterCost)}</b><small>reklam ve giderler öncesi</small></div>
      <div class="net"><span>Net ${R.profit < 0 ? 'zarar' : 'kâr'}</span><b class="num" style="color:${col(R.profit)}">${sign(R.profit)}</b><small>${R.margin == null ? '—' : 'hesaba gelenin ' + pctS(R.margin)}</small></div>
    </div>
    ${W.length ? `<details class="rp-warn"><summary>${ic('i-alert')}<span>${W.length} konu bu rakamları etkiliyor</span>${ic('i-chev')}</summary><ul>${W.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}
    <div class="card rp-st"><h3>Hesap özeti</h3>
      ${step('', 'Hesaba gelen', money(R.income), `${R.orderCount} sipariş${R.returnCount ? ` · ${R.returnCount} iade dahil` : ''}`)}
      ${step('−', 'Ürün maliyeti', P.cost == null ? '—' : money(P.cost), P.count ? `${P.count} ürün · ${bk(P.barkod)} ÷ 3 × ${rate ? kurFmt(rate) : '—'}` : 'barkod etiket girilmemiş',
        `<div class="st-kv">${kv('Barkod etiketi girilen ürün', `${P.count} adet`)}${kv('Toplam barkod', bk(P.barkod))}${kv('Toplam barkod ÷ 3', n0(P.third, 2) + ' $')}${kv(kurManual() ? 'Dolar kuru (elle belirlenen)' : 'Dolar kuru (canlı)', rate ? kurFmt(rate) + ' ₺' : 'alınamadı')}${kv('Ürün maliyeti', P.cost == null ? '—' : money(P.cost))}</div>`)}
      ${step('=', 'Hesaba gelen − ürün maliyeti', sign(R.afterCost), 'reklam ve giderler öncesi kalan', '', 'sub')}
      ${step('−', 'Reklam', money(R.ads.total), adLines(R).map(([l, v]) => `${esc(l)}${v == null ? ' veri yok' : ''}`).join(' · '), `<div class="st-kv">${adLines(R).map(([l, v]) => kv(esc(l), v == null ? '<span class="muted">veri yok</span>' : money(v))).join('')}</div>`)}
      ${step('−', 'Giderler', money(R.expTotal), R.exps.length ? `${R.exps.length} kalem` : 'bu ay için gider girilmemiş', R.exps.length ? `<div class="st-kv">${R.exps.map((e) => kv(esc(e.category), money(e.total))).join('')}</div>` : '')}
      ${step('=', 'Net ' + (R.profit < 0 ? 'zarar' : 'kâr'), `<span style="color:${col(R.profit)}">${sign(R.profit)}</span>`, R.margin == null ? '' : `hesaba gelenin ${pctS(R.margin)} kadarı`, '', 'tot')}</div>
    <div class="card rp-st"><h3>Ürün kârlılığı <small>yalnızca barkod etiketi girilen ${P.count} ürün · reklam ve giderler hariç</small></h3>
      <div class="rp-prod"><div><span>Bu ürünlerde hesaba gelen</span><b class="num">${money(P.income, 0)}</b></div><i aria-hidden="true">−</i><div><span>Ürün maliyeti</span><b class="num">${P.cost == null ? '—' : money(P.cost, 0)}</b></div><i aria-hidden="true">=</i>
        <div><span>Ürün kârı</span><b class="num" style="${P.profit == null ? '' : 'color:' + col(P.profit)}">${P.profit == null ? '—' : sign(P.profit)}</b>${P.pct == null ? '' : `<small>maliyetin üzerine ${pctS(P.pct)}</small>`}</div></div></div>
    <details class="card rp-st rp-months"><summary><h3>Diğer aylar</h3>${ic('i-chev')}</summary><div class="tbl-wrap flat"><table><thead><tr><th>Ay</th><th class="r">Hesaba gelen</th><th class="r">Ürün maliyeti</th><th class="r">Reklam</th><th class="r">Giderler</th><th class="r">Net kâr</th></tr></thead><tbody>${list.slice(0, 12).map((k) => { const m = k === ym ? R : monthReport(k, rate); return `<tr${k === ym ? ' class="sel"' : ''}><td><a href="#" data-rpm="${k}">${C.monthTR(k)}</a></td><td class="r num">${money(m.income, 0)}</td><td class="r num">${m.prod.cost == null ? '—' : money(m.prod.cost, 0)}${m.prod.missing ? `<small class="muted"> · ${m.prod.count}/${m.orderCount}</small>` : ''}</td><td class="r num">${money(m.ads.total, 0)}</td><td class="r num">${money(m.expTotal, 0)}</td><td class="r num"><b style="color:${col(m.profit)}">${sign(m.profit)}</b></td></tr>`; }).join('')}</tbody></table></div>
      <p class="small muted" style="margin:10px 0 0">Ürün maliyetinin yanındaki "37/121" gibi sayılar, o ay barkod etiketi girilen sipariş sayısını gösterir.</p></details>`;
  $('#rpMonth', view).onchange = (e) => { F.rMonth = e.target.value; rerender(); };
  view.querySelectorAll('[data-rpm]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); F.rMonth = a.dataset.rpm; rerender(); scrollTo(0, 0); }));
  // Açık ayrıntılar yeniden çizimde (kur değişimi, yeni veri) kapanmasın
  const dets = [...view.querySelectorAll('details')]; dets.forEach((d, n) => { d.open = !!F.rOpen?.[n]; d.addEventListener('toggle', () => { (F.rOpen ??= {})[n] = d.open; }); });
  document.addEventListener('kur', () => { if (!document.activeElement?.matches?.('#rpMonth, #kwRate')) rerender(); }, { signal }); bindKurWidget(view, signal);
  const btn = $('#rpPdf', view);
  btn.onclick = async () => { const t = btn.innerHTML; btn.disabled = true; btn.querySelector('span').textContent = 'Kur alınıyor…';
    try { const man = kurManual(), fx = man ? { sell: man, at: D.meta.usd?.at ?? Date.now(), manual: true, live: true } : await kurFresh(); if (!fx) throw new Error('Dolar kuru alınamadı; bağlantınızı kontrol edip yeniden deneyin.'); btn.querySelector('span').textContent = 'PDF hazırlanıyor…'; await pdf(monthReport(ym, fx.sell), fx, H.user); H.toast('Rapor indirildi.'); }
    catch (err) { H.toast(err.message || 'PDF oluşturulamadı.', 'err'); } finally { btn.disabled = false; btn.innerHTML = t; } };
}

/* ---------- PDF ---------- */
let pdfReady;
const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('PDF kütüphanesi yüklenemedi.')); document.head.appendChild(s); });
async function logoData() { const b = await (await fetch('img/logo.png')).blob(); return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); }
const INK = '#1c1c1e', MUTE = '#6e6e73', HAIR = '#e5e5ea', SOFT = '#f5f5f7', POS = '#1b7a43', NEG = '#b3261e', BRAND = '#7a2e45';
export async function buildDoc(R, fx, user, logo) {
  const P = R.prod, tl = (v, d = 2) => n0(v, d) + ' TL', sgn = (v) => (v < 0 ? '−' : '') + tl(Math.abs(v)), pc = (v) => (v < 0 ? '−' : '') + '%' + n0(Math.abs(v), 1), tone = (v) => (v < 0 ? NEG : POS);
  const fmtAt = (d) => new Date(d).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }), stamp = fmtAt(Date.now()), month = C.monthTR(R.ym);
  const pad = (v, h) => ({ hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => h, paddingRight: () => h, paddingTop: () => v, paddingBottom: () => v });
  const tile = (label, value, sub, color = INK, fill = SOFT) => ({ table: { widths: ['*'], body: [[{ stack: [{ text: label.toUpperCase(), fontSize: 7, color: MUTE, characterSpacing: 0.6, bold: true }, { text: value, fontSize: 15, bold: true, color, margin: [0, 5, 0, 3] }, { text: sub, fontSize: 7.5, color: MUTE }], fillColor: fill }]] }, layout: pad(11, 12) });
  const rows = (body) => ({ table: { widths: ['*', 'auto'], body }, layout: { hLineWidth: (i) => (i === 0 ? 0 : 0.6), vLineWidth: () => 0, hLineColor: () => HAIR, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 4.2, paddingBottom: () => 4.2 } });
  const row = (l, v, sub, o = {}) => [{ text: [{ text: l, bold: !!o.bold }, ...(sub ? [{ text: '   ' + sub, fontSize: 7.5, color: MUTE, bold: false }] : [])], color: o.color ?? INK }, { text: v, alignment: 'right', bold: !!o.bold, color: o.vcolor ?? INK, noWrap: true }];
  const h = (n, t, note) => ({ margin: [0, 12, 0, 3], text: [{ text: n + '  ', color: BRAND, bold: true, fontSize: 11 }, { text: t, bold: true, fontSize: 11 }, ...(note ? [{ text: '   ' + note, fontSize: 8, color: MUTE }] : [])] });
  const band = (l, sub, v, fill) => ({ table: { widths: ['*', 'auto'], body: [[{ text: [{ text: l, bold: true, fontSize: 10 }, ...(sub ? [{ text: '   ' + sub, fontSize: 8 }] : [])], color: '#fff', fillColor: fill, margin: [0, 2, 0, 0] }, { text: v, bold: true, fontSize: 13, color: '#fff', fillColor: fill, alignment: 'right', noWrap: true }]] }, layout: pad(8, 12), margin: [0, 6, 0, 0] });
  const W = warnings(R);
  const content = [
    { columns: [tile('Gelir · hesaba gelen', tl(R.income), `${R.orderCount} sipariş${R.returnCount ? ` · ${R.returnCount} iade dahil` : ''}`), tile('Hesaba gelen − ürün maliyeti', sgn(R.afterCost), 'reklam ve giderler öncesi'), tile('Net ' + (R.profit < 0 ? 'zarar' : 'kâr'), sgn(R.profit), 'tüm giderler düşüldükten sonra', tone(R.profit), R.profit < 0 ? '#fbeceb' : '#e9f5ee')], columnGap: 8 },
    ...(W.length ? [{ table: { widths: ['*'], body: [[{ stack: W.map((t) => ({ text: '• ' + t, margin: [0, 1, 0, 1] })), fontSize: 7.5, color: '#7a4b00', fillColor: '#fff6e5' }]] }, layout: pad(6, 12), margin: [0, 10, 0, 0] }] : []),
    h('1', 'Ürün kârlılığı', 'reklam ve giderlerden bağımsız; yalnızca ürün maliyeti düşülür'),
    rows([row('Barkod etiketi girilen ürün', `${P.count} adet`), row('Toplam barkod', bk(P.barkod)), row('Toplam barkod ÷ 3', `${bk(P.barkod)} ÷ 3 = ${n0(P.third, 2)} USD`),
      row('Dolar kuru', `1 USD = ${kurFmt(fx.sell)} TL`, fx.manual ? 'elle belirlenen kur' : `canlı kur · PDF indirilirken alındı: ${fmtAt(fx.at)}${fx.live ? '' : ' · günlük kur'}`),
      row('Ürün maliyeti', tl(P.cost), `${n0(P.third, 2)} USD × ${kurFmt(fx.sell)}`, { bold: true }), row('Bu ürünlerde hesaba gelen', tl(P.income))]),
    band('ÜRÜN KÂRI', P.pct == null ? '' : `maliyetin üzerine ${pc(P.pct)} kâr`, sgn(P.profit ?? 0), INK),
    h('2', 'Giderler', `reklam harcamaları ve ${month} giderleri`),
    rows([...adLines(R).map(([l, v]) => row(l, v == null ? 'veri yok' : tl(v))), ...(R.exps.length ? R.exps.map((e) => row(e.category, tl(e.total))) : [row('Bu ay için gider girilmemiş', '—', '', { color: MUTE })]), row('Reklam ve giderler toplamı', tl(R.ads.total + R.expTotal), '', { bold: true })]),
    { unbreakable: true, stack: [h('3', 'Sonuç', month),
      rows([row('Gelir · hesaba gelen toplam', tl(R.income)), row('Ürün maliyeti', '− ' + tl(P.cost ?? 0), '', { color: MUTE }), row('Hesaba gelen − ürün maliyeti', sgn(R.afterCost), 'reklam ve giderler öncesi kalan', { bold: true }), row('Reklam', '− ' + tl(R.ads.total), '', { color: MUTE }), row('Giderler', '− ' + tl(R.expTotal), '', { color: MUTE })]),
      band('NET ' + (R.profit < 0 ? 'ZARAR' : 'KÂR'), R.margin == null ? '' : `gelirin ${pc(R.margin)} kadarı`, sgn(R.profit), tone(R.profit))] },
    { text: 'Gelir, sipariş tablosundaki "hesaba gelen" tutarların toplamıdır (iade satırlarının tutarı dahil). Ürün maliyeti = toplam barkod ÷ 3 × dolar kuru. Ürün kârı yalnızca barkod etiketi girilen siparişler üzerinden hesaplanır. Net kâr = hesaba gelen − ürün maliyeti − reklam − giderler. Otomatik çekilen Google Ads harcaması tıklama maliyetidir; fatura tutarından farklı olabilir. Elle girilen reklam harcamaları girildiği gibi alınır; elle girilen dönemde o platformun otomatik verisi kullanılmaz.', fontSize: 7, color: MUTE, margin: [0, 9, 0, 0], lineHeight: 1.2 },
  ];
  return { pageSize: 'A4', pageMargins: [40, 98, 40, 40],
    header: { margin: [40, 28, 40, 0], stack: [{ columns: [{ stack: [{ text: month, fontSize: 22, bold: true, color: INK }, { text: `Aylık Gelir · Gider Raporu   ·   ${dTR(R.r.from)} – ${dTR(R.r.to)}`, fontSize: 9, color: MUTE, margin: [0, 3, 0, 0] }] }, { image: logo, width: 96, alignment: 'right', margin: [0, 6, 0, 0] }] }, { canvas: [{ type: 'line', x1: 0, y1: 10, x2: 515, y2: 10, lineWidth: 0.8, lineColor: HAIR }] }] },
    footer: (p, n) => ({ margin: [40, 10, 40, 0], fontSize: 7, color: MUTE, columns: [{ text: `Sina Pırlanta · ${month} Aylık Gelir · Gider Raporu · Oluşturan: ${user} · ${stamp}` }, { text: `${p} / ${n}`, alignment: 'right', width: 40 }] }),
    content, defaultStyle: { font: 'Roboto', fontSize: 9, color: INK } };
}
async function pdf(R, fx, user) {
  pdfReady ??= (window.pdfMake ? Promise.resolve() : loadScript('vendor/pdfmake.min.js').then(() => loadScript('vendor/vfs_fonts.js')));
  await pdfReady;
  const doc = await buildDoc(R, fx, user, await logoData());
  await new Promise((res) => window.pdfMake.createPdf(doc).download(`sina-aylik-rapor-${R.ym}.pdf`, res));
}
