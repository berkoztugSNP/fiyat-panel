// Yönetim Paneli — Raporlar: aylık gelir, gider (reklam + giderler + ürün barkod maliyeti) ve kâr; ekranda ve PDF olarak.
// Ürün maliyeti = seçilen aydaki siparişlerin barkod etiket toplamı ÷ 3 × dolar kuru. PDF indirilirken kur yeniden okunur ve rapora yazılır.
import { D } from './store.js';
import * as C from './calc.js';
import { money, pct, dTR, X } from './calc.js';
import { kurNow, kurFresh } from './kur.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const kurFmt = (r) => n0(r, 4);
const usd = (v) => n0(v, 2) + ' $';
const monthEnd = (ym) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);

// Bir ayın tüm rakamları: tek hesap yeri (ekran ve PDF aynı sonucu kullanır)
export function monthReport(ym, rate) {
  const today = C.todayTR(), r = { from: ym + '-01', to: monthEnd(ym) }, o = C.ordersIn(r), live = o.rows.filter((x) => !x.r), ret = o.rows.filter((x) => x.r);
  const ads = C.adsIn(r), adRows = ads.series.filter((s) => s.total > 0 || s.platform === 'Google Ads').map((s) => ({ label: s.label, total: s.total }));
  const exps = D.expenses.filter((e) => C.expMonth(e) === ym).map((e) => ({ category: e.category || 'Diğer giderler', amount: C.expAmount(e), by: e.updatedBy || e.createdBy || '' })).sort((a, b) => a.category.localeCompare(b.category, 'tr') || b.amount - a.amount);
  const byCat = {}; for (const e of exps) (byCat[e.category] ??= []).push(e);
  const lab = live.filter((x) => x.k && D.labels[x.k] > 0), barkod = sum(lab, (x) => D.labels[x.k]), third = barkod / 3, cost = rate ? third * rate : null;
  const income = sum(live, (x) => x.a), expTotal = sum(exps, (e) => e.amount), total = ads.total + expTotal + (cost ?? 0), profit = income - total;
  return { ym, r, open: r.to > today, dated: o.dated, orderCount: live.length, returnCount: ret.length, returnSum: sum(ret, (x) => Math.abs(x.a)), income,
    ads: { rows: adRows, google: ads.google, meta: ads.meta, total: ads.total, metaLinked: ads.series.some((s) => s.platform === 'Meta Ads'), googleLinked: ads.series.some((s) => s.platform === 'Google Ads') },
    exps, byCat: Object.entries(byCat).map(([category, items]) => ({ category, items, total: sum(items, (e) => e.amount) })).sort((a, b) => b.total - a.total), expTotal,
    prod: { count: lab.length, missing: live.length - lab.length, barkod, third, rate, cost, labIncome: sum(lab, (x) => x.a) }, total, profit, margin: income ? (profit / income) * 100 : null };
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
const warnings = (R) => [
  R.prod.missing > 0 ? `${R.orderCount} siparişin ${R.prod.missing} tanesinde barkod etiket girilmemiş; ürün maliyeti yalnızca etiketi girilen ${R.prod.count} siparişi kapsar. Bu yüzden kâr olduğundan yüksek görünür.` : '',
  !R.prod.rate && R.prod.count ? 'Dolar kuru alınamadı; ürün maliyeti hesaba katılmadı.' : '',
  !R.ads.metaLinked ? 'Meta Ads hesabı henüz bağlı değil; Meta reklam harcaması rapora dahil değildir.' : '',
  !R.ads.googleLinked ? 'Google Ads verisi bağlı değil; Google reklam harcaması rapora dahil değildir.' : '',
  R.open ? `${C.monthTR(R.ym)} henüz bitmedi; rakamlar ${dTR(C.todayTR())} itibarıyladır.` : '',
  !R.dated ? 'Sipariş tablosunda tarih sütunu bulunamadı; gelir tüm siparişleri kapsar.' : '',
].filter(Boolean);

export function render(view, { H, F, rerender, signal, ic }) {
  const list = months(), ym = (F.rMonth = list.includes(F.rMonth) ? F.rMonth : list[0]), rate = kurNow(), R = monthReport(ym, rate), W = warnings(R), share = (v) => (R.total ? (v / R.total) * 100 : 0);
  const line = (l, v, sub = '', cls = '') => `<div class="rp-row ${cls}"><div><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div><b class="num">${v}</b></div>`;
  view.innerHTML = `<div class="bar"><select id="rpMonth" aria-label="Rapor ayı">${list.map((k) => `<option value="${k}"${k === ym ? ' selected' : ''}>${C.monthTR(k)}</option>`).join('')}</select><span class="small muted num">${dTR(R.r.from)} – ${dTR(R.r.to)}</span><span class="grow"></span><button class="btn primary" id="rpPdf">${ic('i-doc')}<span>PDF indir</span></button></div>
    ${W.length ? `<div class="note warn">${W.map(esc).join('<br>')}</div>` : ''}
    <div class="hero rp-hero">
      <div><div class="h-l">Gelir · hesaba gelen</div><div class="h-v">${money(R.income, 0)}</div><div class="h-s">${R.orderCount} sipariş${R.returnCount ? ` · ${R.returnCount} iade (${money(R.returnSum, 0)}) hariç` : ''}</div></div>
      <div><div class="h-l">Toplam gider</div><div class="h-v">${money(R.total, 0)}</div><div class="h-s">reklam + giderler + ürün maliyeti</div></div>
      <div class="lead ${R.profit < 0 ? 'neg' : ''}"><div class="h-l">${R.profit < 0 ? 'Zarar' : 'Kâr'}</div><div class="h-v" style="color:var(--${R.profit < 0 ? 'neg' : 'pos'})">${sign(R.profit)}</div><div class="h-s">${R.margin == null ? '—' : 'gelirin ' + (R.margin < 0 ? '−' : '') + pct(Math.abs(R.margin)) + ' kadarı'}</div></div>
    </div>
    <div class="rp-bar" role="img" aria-label="Giderlerin dağılımı">${[['a', R.ads.total, 'Reklam'], ['b', R.expTotal, 'Giderler'], ['c', R.prod.cost ?? 0, 'Ürün maliyeti']].filter((x) => x[1] > 0).map(([c, v, l]) => `<i class="${c}" style="width:${share(v)}%" title="${l}: ${money(v, 0)}"></i>`).join('')}</div>
    <div class="rp-legend small"><span><i class="a"></i>Reklam ${pct(share(R.ads.total), 0)}</span><span><i class="b"></i>Giderler ${pct(share(R.expTotal), 0)}</span><span><i class="c"></i>Ürün maliyeti ${pct(share(R.prod.cost ?? 0), 0)}</span></div>
    <div class="grid g2">
      <div class="card rp-card"><h2>Reklam maliyetleri</h2>
        ${line('Google Ads', R.ads.googleLinked ? money(R.ads.google) : 'bağlı değil')}
        ${R.ads.rows.filter((x) => x.label !== 'Google Ads').map((x) => line(esc(x.label), money(x.total))).join('') || line('Meta Ads', R.ads.metaLinked ? money(0) : 'bağlı değil')}
        ${line('Reklam toplamı', money(R.ads.total), '', 'tot')}</div>
      <div class="card rp-card"><h2>Ürün barkod maliyeti</h2>
        ${line('Barkod etiketi girilen ürün', `${R.prod.count} adet`, R.prod.missing ? `${R.prod.missing} siparişte etiket yok` : 'tüm siparişlerde girili')}
        ${line('Toplam barkod', n0(R.prod.barkod, 2).replace(/,00$/, ''))}
        ${line('Toplam barkod ÷ 3', usd(R.prod.third))}
        ${line('Dolar kuru', rate ? kurFmt(rate) + ' ₺' : 'alınamadı', 'şu anki kur; PDF indirilirken yeniden okunur')}
        ${line('Ürün maliyeti', R.prod.cost == null ? '—' : money(R.prod.cost), rate ? `${usd(R.prod.third)} × ${kurFmt(rate)}` : '', 'tot')}</div>
    </div>
    <div class="card rp-card"><h2>Giderler <span class="small muted" style="font-weight:400">· ${C.monthTR(ym)}</span></h2>
      ${R.byCat.length ? R.byCat.map((g) => `<div class="rp-grp">${line(esc(g.category), money(g.total), g.items.length > 1 ? `${g.items.length} kayıt` : (g.items[0].by ? 'giren: ' + esc(g.items[0].by) : ''), 'grp')}${g.items.length > 1 ? g.items.map((e, i) => line(`${i + 1}. kayıt`, money(e.amount), e.by ? 'giren: ' + esc(e.by) : '', 'sub')).join('') : ''}</div>`).join('') : `<p class="small muted" style="margin:6px 0 12px">Bu ay için gider girilmemiş. <a href="#/y/giderler">Giderler</a> sayfasından eklenebilir.</p>`}
      ${line('Giderler toplamı', money(R.expTotal), '', 'tot')}</div>
    <div class="card rp-card rp-sum"><h2>Sonuç</h2>
      ${line('Gelir (hesaba gelen)', money(R.income))}
      ${line('Reklam maliyetleri', '− ' + money(R.ads.total))}${line('Giderler', '− ' + money(R.expTotal))}${line('Ürün barkod maliyeti', R.prod.cost == null ? '—' : '− ' + money(R.prod.cost))}
      ${line(R.profit < 0 ? 'Zarar' : 'Kâr', `<span style="color:var(--${R.profit < 0 ? 'neg' : 'pos'})">${sign(R.profit)}</span>`, R.margin == null ? '' : `gelirin ${(R.margin < 0 ? '−' : '') + pct(Math.abs(R.margin))} kadarı`, 'tot big')}</div>
    <div class="card rp-card"><h2>Aylara göre</h2><div class="tbl-wrap flat"><table><thead><tr><th>Ay</th><th class="r">Gelir</th><th class="r">Reklam</th><th class="r">Giderler</th><th class="r">Ürün maliyeti</th><th class="r">Kâr</th></tr></thead><tbody>${list.slice(0, 12).map((k) => { const m = k === ym ? R : monthReport(k, rate); return `<tr${k === ym ? ' class="sel"' : ''}><td><a href="#" data-rpm="${k}">${C.monthTR(k)}</a></td><td class="r num">${money(m.income, 0)}</td><td class="r num">${money(m.ads.total, 0)}</td><td class="r num">${money(m.expTotal, 0)}</td><td class="r num">${m.prod.cost == null ? '—' : money(m.prod.cost, 0)}${m.prod.missing ? `<small class="muted"> · ${m.prod.count}/${m.orderCount}</small>` : ''}</td><td class="r num"><b style="color:var(--${m.profit < 0 ? 'neg' : 'pos'})">${sign(m.profit)}</b></td></tr>`; }).join('')}</tbody></table></div>
      <p class="small muted" style="margin:10px 0 0">Ürün maliyeti sütunundaki "4/119" gibi sayılar, o ay barkod etiketi girilen sipariş sayısını gösterir; etiketi girilmeyen siparişlerin maliyeti hesapta yoktur.</p></div>`;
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
  const T = 'TL', tl = (v, d = 2) => n0(v, d) + ' ' + T, sgn = (v) => (v < 0 ? '−' : '') + tl(Math.abs(v)), when = new Date(), stamp = when.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' });
  const fxAt = new Date(fx.at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' });
  const noB = { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 14, paddingRight: () => 14, paddingTop: () => 12, paddingBottom: () => 12 };
  const tile = (label, value, sub, color = INK, fill = SOFT) => ({ table: { widths: ['*'], body: [[{ stack: [{ text: label.toUpperCase(), fontSize: 7.5, color: MUTE, characterSpacing: 0.6, bold: true }, { text: value, fontSize: 17, bold: true, color, margin: [0, 5, 0, 3] }, { text: sub, fontSize: 8, color: MUTE }], fillColor: fill }]] }, layout: noB });
  const rows = (body) => ({ table: { widths: ['*', 'auto'], body }, layout: { hLineWidth: (i) => (i === 0 ? 0 : 0.6), vLineWidth: () => 0, hLineColor: () => HAIR, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 6.5, paddingBottom: () => 6.5 } });
  const row = (l, v, sub, o = {}) => [{ stack: [{ text: l, bold: !!o.bold, color: o.color ?? INK, fontSize: o.size ?? 9.5 }, ...(sub ? [{ text: sub, fontSize: 7.5, color: MUTE, margin: [0, 1.5, 0, 0] }] : [])], margin: [o.indent ? 12 : 0, 0, 0, 0] }, { text: v, alignment: 'right', bold: !!o.bold, color: o.vcolor ?? o.color ?? INK, fontSize: o.size ?? 9.5, noWrap: true }];
  const h = (t, n) => ({ columns: [{ text: t, fontSize: 11.5, bold: true, color: INK }, ...(n ? [{ text: n, fontSize: 8, color: MUTE, alignment: 'right', margin: [0, 3, 0, 0] }] : [])], margin: [0, 18, 0, 4] });
  const W = warnings(R);
  const content = [
    { columns: [tile('Gelir · hesaba gelen', tl(R.income), `${R.orderCount} sipariş${R.returnCount ? ` · ${R.returnCount} iade hariç` : ''}`), tile('Toplam gider', tl(R.total), 'reklam + giderler + ürün maliyeti'), tile(R.profit < 0 ? 'Zarar' : 'Kâr', sgn(R.profit), R.margin == null ? '' : `gelirin %${n0(Math.abs(R.margin), 1)} kadarı`, R.profit < 0 ? NEG : POS, R.profit < 0 ? '#fbeceb' : '#e9f5ee')], columnGap: 10 },
    ...(W.length ? [{ table: { widths: ['*'], body: [[{ stack: W.map((t) => ({ text: '• ' + t, margin: [0, 1.5, 0, 1.5] })), fontSize: 8, color: '#7a4b00', fillColor: '#fff6e5' }]] }, layout: { ...noB, paddingTop: () => 8, paddingBottom: () => 8 }, margin: [0, 12, 0, 0] }] : []),
    h('GİDERLER'),
    { text: '1 · Reklam maliyetleri', fontSize: 10, bold: true, color: BRAND, margin: [0, 6, 0, 2] },
    rows([row('Google Ads', R.ads.googleLinked ? tl(R.ads.google) : 'bağlı değil'), ...(R.ads.rows.filter((x) => x.label !== 'Google Ads').map((x) => row(x.label, tl(x.total)))), ...(R.ads.rows.some((x) => x.label !== 'Google Ads') ? [] : [row('Meta Ads', R.ads.metaLinked ? tl(0) : 'bağlı değil')]), row('Reklam toplamı', tl(R.ads.total), '', { bold: true })]),
    { text: '2 · Giderler', fontSize: 10, bold: true, color: BRAND, margin: [0, 16, 0, 2] },
    rows([...(R.byCat.length ? R.byCat.flatMap((g) => [row(g.category, tl(g.total), g.items.length > 1 ? `${g.items.length} kayıt` : (g.items[0].by ? 'giren: ' + g.items[0].by : '')), ...(g.items.length > 1 ? g.items.map((e, i) => row(`${i + 1}. kayıt`, tl(e.amount), e.by ? 'giren: ' + e.by : '', { indent: true, color: MUTE, size: 8.5 })) : [])]) : [row('Bu ay için gider girilmemiş', '—', '', { color: MUTE })]), row('Giderler toplamı', tl(R.expTotal), '', { bold: true })]),
    { unbreakable: true, stack: [{ text: '3 · Ürün barkod maliyeti', fontSize: 10, bold: true, color: BRAND, margin: [0, 16, 0, 2] },
    rows([row('Barkod etiketi girilen ürün', `${R.prod.count} adet`, R.prod.missing ? `${R.orderCount} siparişin ${R.prod.missing} tanesinde etiket girilmemiş` : 'tüm siparişlerde girili'),
      row('Toplam barkod', n0(R.prod.barkod, 2).replace(/,00$/, '')), row('Toplam barkod ÷ 3', `${n0(R.prod.barkod, 2).replace(/,00$/, '')} ÷ 3 = ${n0(R.prod.third, 2)} USD`),
      row('Dolar kuru', `1 USD = ${kurFmt(fx.sell)} ${T}`, `PDF oluşturulurken alındı: ${fxAt} · ${fx.src}${fx.live ? '' : ' · canlı kaynağa ulaşılamadı'}`),
      row('Ürün maliyeti', tl(R.prod.cost), `${n0(R.prod.third, 2)} USD × ${kurFmt(fx.sell)}`, { bold: true })]),
    { table: { widths: ['*', 'auto'], body: [[{ text: 'TOPLAM GİDER', bold: true, fontSize: 10, color: '#fff', fillColor: INK }, { text: tl(R.total), bold: true, fontSize: 11, color: '#fff', fillColor: INK, alignment: 'right' }]] }, layout: { ...noB, paddingTop: () => 9, paddingBottom: () => 9 }, margin: [0, 14, 0, 0] }] },
    { unbreakable: true, stack: [h('GELİR VE KÂR'),
      rows([row('Gelir · hesaba gelen toplam', tl(R.income), `${R.orderCount} sipariş${R.returnCount ? ` · ${R.returnCount} iade (${tl(R.returnSum)}) gelire dahil değildir` : ''}`),
        row('Reklam maliyetleri', '− ' + tl(R.ads.total), '', { color: MUTE, vcolor: INK }), row('Giderler', '− ' + tl(R.expTotal), '', { color: MUTE, vcolor: INK }), row('Ürün barkod maliyeti', '− ' + tl(R.prod.cost), '', { color: MUTE, vcolor: INK })]),
      { table: { widths: ['*', 'auto'], body: [[{ stack: [{ text: R.profit < 0 ? 'ZARAR' : 'KÂR', bold: true, fontSize: 10, color: '#fff' }, { text: `Gelir − toplam gider${R.margin == null ? '' : ` · gelirin %${n0(Math.abs(R.margin), 1)} kadarı`}`, fontSize: 8, color: '#fff', opacity: 0.85, margin: [0, 2, 0, 0] }], fillColor: R.profit < 0 ? NEG : POS }, { text: sgn(R.profit), bold: true, fontSize: 16, color: '#fff', fillColor: R.profit < 0 ? NEG : POS, alignment: 'right', margin: [0, 3, 0, 0] }]] }, layout: noB, margin: [0, 8, 0, 0] }] },
    { text: `Hesap yöntemi: Gelir, sipariş tablosundaki "hesaba gelen" tutarların toplamıdır (iadeler hariç). Ürün maliyeti = toplam barkod ÷ 3 × dolar kuru. Kâr = gelir − (reklam + giderler + ürün maliyeti). Reklam harcamaları Google Analytics üzerinden okunan tıklama maliyetidir; fatura tutarından farklı olabilir. Kur bilgi amaçlıdır.`, fontSize: 7.5, color: MUTE, margin: [0, 16, 0, 0], lineHeight: 1.25 },
  ];
  return { pageSize: 'A4', pageMargins: [40, 92, 40, 44],
    header: { margin: [40, 30, 40, 0], stack: [{ columns: [{ image: logo, width: 92 }, { stack: [{ text: 'Aylık Gelir · Gider · Kâr Raporu', fontSize: 9, color: MUTE, alignment: 'right' }, { text: C.monthTR(R.ym), fontSize: 19, bold: true, color: INK, alignment: 'right', margin: [0, 2, 0, 0] }] }] }, { canvas: [{ type: 'line', x1: 0, y1: 10, x2: 515, y2: 10, lineWidth: 0.8, lineColor: HAIR }] }] },
    footer: (p, n) => ({ margin: [40, 12, 40, 0], fontSize: 7, color: MUTE, columns: [{ text: `Sina Pırlanta · Yönetim Paneli · ${dTR(R.r.from)} – ${dTR(R.r.to)} · Oluşturan: ${user} · ${stamp}` }, { text: `${p} / ${n}`, alignment: 'right', width: 40 }] }),
    content, defaultStyle: { font: 'Roboto', fontSize: 9.5, color: INK } };
}
async function pdf(R, fx, user) {
  pdfReady ??= (window.pdfMake ? Promise.resolve() : loadScript('vendor/pdfmake.min.js').then(() => loadScript('vendor/vfs_fonts.js')));
  await pdfReady;
  const doc = await buildDoc(R, fx, user, await logoData());
  await new Promise((res) => window.pdfMake.createPdf(doc).download(`sina-aylik-rapor-${R.ym}.pdf`, res));
}
