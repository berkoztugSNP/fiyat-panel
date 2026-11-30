// Yönetim Paneli — Raporlar: aylık gelir, ürün kârlılığı, giderler ve net kâr; ekranda ve PDF olarak.
// Ürün maliyeti = seçilen aydaki siparişlerin barkod etiket toplamı ÷ 3 × dolar kuru. PDF indirilirken kur yeniden okunur ve rapora yazılır.
// Ürün kârlılığı reklam ve giderlerden bağımsızdır: yalnızca barkod etiketi girilen siparişlerin hesaba geleni ile ürün maliyeti karşılaştırılır.
import { D } from './store.js';
import * as C from './calc.js';
import { money, pct, dTR, X } from './calc.js';
import { kurNow, kurFresh } from './kur.js';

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
  const ads = C.adsIn(r), metaRows = ads.series.filter((s) => s.platform === 'Meta Ads').map((s) => ({ label: s.label, total: s.total }));
  const byCat = {}; for (const e of D.expenses) if (C.expMonth(e) === ym) { const k = e.category || 'Diğer giderler'; byCat[k] = (byCat[k] ?? 0) + C.expAmount(e); }
  const exps = Object.entries(byCat).map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total), expTotal = sum(exps, (e) => e.total);
  const lab = live.filter((x) => x.k && D.labels[x.k] > 0), barkod = sum(lab, (x) => D.labels[x.k]), third = barkod / 3, cost = rate ? third * rate : null, labIncome = sum(lab, (x) => x.a);
  const income = sum(live, (x) => x.a), total = ads.total + expTotal + (cost ?? 0), profit = income - total;
  return { ym, r, open: r.to > today, dated: o.dated, orderCount: live.length, returnCount: ret.length, income,
    ads: { google: ads.google, meta: ads.meta, metaRows, total: ads.total, metaLinked: metaRows.length > 0, googleLinked: ads.series.some((s) => s.platform === 'Google Ads') }, exps, expTotal,
    // Ürün kârlılığı: reklam ve giderler hariç; yalnızca etiketi girilen siparişler
    prod: { count: lab.length, missing: live.length - lab.length, barkod, third, rate, cost, income: labIncome, profit: cost == null ? null : labIncome - cost, pct: cost ? ((labIncome - cost) / cost) * 100 : null },
    total, profit, margin: income ? (profit / income) * 100 : null };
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
  !R.ads.metaLinked ? 'Meta Ads henüz bağlı değil; Meta reklam harcaması rapora dahil değildir.' : '',
  !R.ads.googleLinked ? 'Google Ads verisi bağlı değil; Google reklam harcaması rapora dahil değildir.' : '',
  R.open ? `${C.monthTR(R.ym)} henüz bitmedi; rakamlar ${dTR(C.todayTR())} itibarıyladır.` : '',
  !R.dated ? 'Sipariş tablosunda tarih sütunu bulunamadı; gelir tüm siparişleri kapsar.' : '',
].filter(Boolean);
const adLines = (R) => [['Google Ads', R.ads.googleLinked ? R.ads.google : null], ...(R.ads.metaRows.length ? R.ads.metaRows.map((x) => [x.label, x.total]) : [['Meta Ads', null]])];

export function render(view, { H, F, rerender, signal, ic }) {
  const list = months(), ym = (F.rMonth = list.includes(F.rMonth) ? F.rMonth : list[0]), rate = kurNow(), R = monthReport(ym, rate), P = R.prod, W = warnings(R), col = (v) => `var(--${v < 0 ? 'neg' : 'pos'})`;
  const line = (l, v, sub = '', cls = '') => `<div class="rp-row ${cls}"><div><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div><b class="num">${v}</b></div>`;
  view.innerHTML = `<div class="bar"><select id="rpMonth" aria-label="Rapor ayı">${list.map((k) => `<option value="${k}"${k === ym ? ' selected' : ''}>${C.monthTR(k)}</option>`).join('')}</select><span class="grow"></span><button class="btn primary" id="rpPdf">${ic('i-doc')}<span>PDF indir</span></button></div>
    <div class="rp-title"><h2>${C.monthTR(ym)} Raporu</h2><span class="small muted num">${dTR(R.r.from)} – ${dTR(R.r.to)}</span></div>
    ${W.length ? `<div class="note warn">${W.map(esc).join('<br>')}</div>` : ''}
    <div class="hero rp-hero">
      <div><div class="h-l">Gelir · hesaba gelen</div><div class="h-v">${money(R.income, 0)}</div><div class="h-s">${R.orderCount} sipariş${R.returnCount ? ` · ${R.returnCount} iade hariç` : ''}</div></div>
      <div><div class="h-l">Ürün kârı</div><div class="h-v" style="${P.profit == null ? '' : 'color:' + col(P.profit)}">${P.profit == null ? '—' : sign(P.profit)}</div><div class="h-s">${P.count ? `${P.count} üründe · reklam ve giderler hariç` : 'barkod etiket girilmemiş'}</div></div>
      <div class="lead"><div class="h-l">Net ${R.profit < 0 ? 'zarar' : 'kâr'}</div><div class="h-v" style="color:${col(R.profit)}">${sign(R.profit)}</div><div class="h-s">tüm giderler düşüldükten sonra${R.margin == null ? '' : ' · gelirin ' + pctS(R.margin)}</div></div>
    </div>
    <div class="grid g2">
      <div class="card rp-card"><h2>Ürün kârlılığı</h2><p class="rp-hint">Reklam ve giderlerden bağımsız; yalnızca ürün maliyeti düşülür.</p>
        ${line('Barkod etiketi girilen ürün', `${P.count} adet`)}
        ${line('Toplam barkod', bk(P.barkod))}
        ${line('Toplam barkod ÷ 3', n0(P.third, 2) + ' $')}
        ${line('Dolar kuru', rate ? kurFmt(rate) + ' ₺' : 'alınamadı', 'şu anki kur; PDF indirilirken yeniden okunur')}
        ${line('Ürün maliyeti', P.cost == null ? '—' : money(P.cost), rate ? `${n0(P.third, 2)} $ × ${kurFmt(rate)}` : '', 'tot')}
        ${line('Bu ürünlerde hesaba gelen', money(P.income))}
        ${line('Ürün kârı', P.profit == null ? '—' : `<span style="color:${col(P.profit)}">${sign(P.profit)}</span>`, P.pct == null ? '' : `maliyetin üzerine ${pctS(P.pct)} kâr`, 'tot big')}</div>
      <div class="card rp-card"><h2>Giderler</h2><p class="rp-hint">Reklam harcamaları ve ${C.monthTR(ym)} için girilen giderler.</p>
        ${adLines(R).map(([l, v]) => line(esc(l), v == null ? '<span class="muted">bağlı değil</span>' : money(v))).join('')}
        ${R.exps.map((e) => line(esc(e.category), money(e.total))).join('') || line('<span class="muted">Bu ay için gider girilmemiş</span>', '—')}
        ${line('Reklam ve giderler toplamı', money(R.ads.total + R.expTotal), '', 'tot')}</div>
    </div>
    <div class="card rp-card rp-sum"><h2>Sonuç</h2>
      ${line('Gelir · hesaba gelen', money(R.income))}
      ${line('Ürün maliyeti', P.cost == null ? '—' : '− ' + money(P.cost))}${line('Reklam', '− ' + money(R.ads.total))}${line('Giderler', '− ' + money(R.expTotal))}
      ${line('Net ' + (R.profit < 0 ? 'zarar' : 'kâr'), `<span style="color:${col(R.profit)}">${sign(R.profit)}</span>`, R.margin == null ? '' : `gelirin ${pctS(R.margin)} kadarı`, 'tot big')}</div>
    <div class="card rp-card"><h2>Aylara göre</h2><div class="tbl-wrap flat"><table><thead><tr><th>Ay</th><th class="r">Gelir</th><th class="r">Ürün maliyeti</th><th class="r">Reklam</th><th class="r">Giderler</th><th class="r">Net kâr</th></tr></thead><tbody>${list.slice(0, 12).map((k) => { const m = k === ym ? R : monthReport(k, rate); return `<tr${k === ym ? ' class="sel"' : ''}><td><a href="#" data-rpm="${k}">${C.monthTR(k)}</a></td><td class="r num">${money(m.income, 0)}</td><td class="r num">${m.prod.cost == null ? '—' : money(m.prod.cost, 0)}${m.prod.missing ? `<small class="muted"> · ${m.prod.count}/${m.orderCount}</small>` : ''}</td><td class="r num">${money(m.ads.total, 0)}</td><td class="r num">${money(m.expTotal, 0)}</td><td class="r num"><b style="color:${col(m.profit)}">${sign(m.profit)}</b></td></tr>`; }).join('')}</tbody></table></div>
      <p class="small muted" style="margin:10px 0 0">Ürün maliyetinin yanındaki "6/121" gibi sayılar, o ay barkod etiketi girilen sipariş sayısını gösterir.</p></div>`;
  $('#rpMonth', view).onchange = (e) => { F.rMonth = e.target.value; rerender(); };
  view.querySelectorAll('[data-rpm]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); F.rMonth = a.dataset.rpm; rerender(); scrollTo(0, 0); }));
  document.addEventListener('kur', () => { if (!document.activeElement?.matches?.('#rpMonth')) rerender(); }, { signal });
  const btn = $('#rpPdf', view);
  btn.onclick = async () => { const t = btn.innerHTML; btn.disabled = true; btn.querySelector('span').textContent = 'Kur alınıyor…';
    try { const fx = await kurFresh(); if (!fx) throw new Error('Dolar kuru alınamadı; bağlantınızı kontrol edip yeniden deneyin.'); btn.querySelector('span').textContent = 'PDF hazırlanıyor…'; await pdf(monthReport(ym, fx.sell), fx, H.user); H.toast('Rapor indirildi.'); }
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
    { columns: [tile('Gelir · hesaba gelen', tl(R.income), `${R.orderCount} sipariş${R.returnCount ? ` · ${R.returnCount} iade hariç` : ''}`), tile('Ürün kârı', P.profit == null ? '—' : sgn(P.profit), `${P.count} üründe · reklam ve giderler hariç`, P.profit == null ? INK : tone(P.profit)), tile('Net ' + (R.profit < 0 ? 'zarar' : 'kâr'), sgn(R.profit), 'tüm giderler düşüldükten sonra', tone(R.profit), R.profit < 0 ? '#fbeceb' : '#e9f5ee')], columnGap: 8 },
    ...(W.length ? [{ table: { widths: ['*'], body: [[{ stack: W.map((t) => ({ text: '• ' + t, margin: [0, 1, 0, 1] })), fontSize: 7.5, color: '#7a4b00', fillColor: '#fff6e5' }]] }, layout: pad(6, 12), margin: [0, 10, 0, 0] }] : []),
    h('1', 'Ürün kârlılığı', 'reklam ve giderlerden bağımsız; yalnızca ürün maliyeti düşülür'),
    rows([row('Barkod etiketi girilen ürün', `${P.count} adet`), row('Toplam barkod', bk(P.barkod)), row('Toplam barkod ÷ 3', `${bk(P.barkod)} ÷ 3 = ${n0(P.third, 2)} USD`),
      row('Dolar kuru', `1 USD = ${kurFmt(fx.sell)} TL`, `PDF indirilirken alındı: ${fmtAt(fx.at)}${fx.live ? '' : ' · günlük kur'}`),
      row('Ürün maliyeti', tl(P.cost), `${n0(P.third, 2)} USD × ${kurFmt(fx.sell)}`, { bold: true }), row('Bu ürünlerde hesaba gelen', tl(P.income))]),
    band('ÜRÜN KÂRI', P.pct == null ? '' : `maliyetin üzerine ${pc(P.pct)} kâr`, sgn(P.profit ?? 0), INK),
    h('2', 'Giderler', `reklam harcamaları ve ${month} giderleri`),
    rows([...adLines(R).map(([l, v]) => row(l, v == null ? 'bağlı değil' : tl(v))), ...(R.exps.length ? R.exps.map((e) => row(e.category, tl(e.total))) : [row('Bu ay için gider girilmemiş', '—', '', { color: MUTE })]), row('Reklam ve giderler toplamı', tl(R.ads.total + R.expTotal), '', { bold: true })]),
    { unbreakable: true, stack: [h('3', 'Sonuç', month),
      rows([row('Gelir · hesaba gelen toplam', tl(R.income)), row('Ürün maliyeti', '− ' + tl(P.cost ?? 0), '', { color: MUTE }), row('Reklam', '− ' + tl(R.ads.total), '', { color: MUTE }), row('Giderler', '− ' + tl(R.expTotal), '', { color: MUTE })]),
      band('NET ' + (R.profit < 0 ? 'ZARAR' : 'KÂR'), R.margin == null ? '' : `gelirin ${pc(R.margin)} kadarı`, sgn(R.profit), tone(R.profit))] },
    { text: 'Gelir, sipariş tablosundaki "hesaba gelen" tutarların toplamıdır (iadeler hariç). Ürün maliyeti = toplam barkod ÷ 3 × dolar kuru. Ürün kârı yalnızca barkod etiketi girilen siparişler üzerinden hesaplanır. Net kâr = gelir − ürün maliyeti − reklam − giderler. Reklam harcaması tıklama maliyetidir; fatura tutarından farklı olabilir.', fontSize: 7, color: MUTE, margin: [0, 9, 0, 0], lineHeight: 1.2 },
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
