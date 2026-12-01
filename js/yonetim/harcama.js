// Yönetim Paneli — elle girilen reklam harcamaları: liste kartı ve iOS tarzı giriş penceresi.
// Kayıtlar herkes için ortaktır (panel kaydı iş akışıyla depoya yazılır). Tutarın günlere dağıtılması ve otomatik
// veriyle birleşmesi calc.js'tedir: bir platform için elle girilen dönemde o platformun otomatik verisi kullanılmaz.
import * as DB from './store.js';
import * as C from './calc.js';
import { money, dTR, parseNum } from './calc.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (id) => `<svg class="ic"><use href="#${id}"/></svg>`;
const PCOL = { 'Meta Ads': '--blue', 'Google Ads': '--pos', 'TikTok Ads': '--text' };
const chip = (p) => `<span class="adm-p" style="--c:var(${PCOL[p] ?? '--brand-deep'})">${esc(p)}</span>`;
const MODES = [['month', 'Ay'], ['day', 'Gün'], ['range', 'Tarih aralığı']];
const amt = (n) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
let showAll = false;

// Dönem açıklaması: [başlık, alt satır]
function periodText(e) {
  if (e.month) return [C.monthTR(e.month), e.month === C.todayTR().slice(0, 7) ? 'bu ay · bugüne kadarki günlere dağıtılır' : 'aylık · ayın günlerine eşit dağıtıldı'];
  const to = e.to ?? e.from;
  if (to === e.from) return [dTR(e.from), 'günlük'];
  return [`${dTR(e.from)} – ${dTR(to)}`, `${C.dayCount({ from: e.from, to })} güne eşit dağıtıldı`];
}
const sorted = () => DB.adSpends().slice().sort((a, b) => { const x = C.spendSpan(a), y = C.spendSpan(b); return y.to.localeCompare(x.to) || y.from.localeCompare(x.from) || String(a.platform).localeCompare(String(b.platform), 'tr'); });

// Reklam Harcamaları sayfasındaki liste kartı
export function spendCard() {
  const all = sorted(), N = 8, list = showAll ? all : all.slice(0, N);
  return `<div class="card adm"><div class="card-head"><div><h2>Elle girilen harcamalar</h2><p class="muted small">Elle girdiğiniz dönemde o platformun otomatik çekilen verisi yerine bu tutar kullanılır.</p></div><button class="btn small" type="button" data-adnew>${ic('i-plus')}<span>Ekle</span></button></div>
    ${all.length ? `<div class="adm-list">${list.map((e) => { const [a, b] = periodText(e); return `<button type="button" class="adm-row" data-adedit="${esc(e.id)}" aria-label="${esc(e.platform)}, ${esc(a)}, ${esc(money(+e.amount, 0))}. Düzenle">${chip(e.platform)}<span class="adm-d"><span>${esc(a)}</span><small>${esc(b)}${e._pending ? ' · <em>yayınlanıyor</em>' : ''}</small></span><b class="num">${money(+e.amount, 0)}</b>${ic('i-chev')}</button>`; }).join('')}</div>
      ${all.length > N ? `<button type="button" class="btn ghost small adm-more" data-adall>${showAll ? 'Daha az göster' : `Tümünü göster (${all.length})`}</button>` : ''}`
    : `<p class="adm-empty">Henüz elle girilen harcama yok. Bağlı olmayan bir hesabın (ör. Meta Ads) harcamasını <b>Ekle</b> ile girebilirsiniz.</p>`}</div>`;
}
// Sayfadaki "Harcama gir", "Ekle", satır ve "Tümünü göster" düğmeleri
export function bindSpend(view, H, rerender, signal) {
  view.addEventListener('click', (ev) => {
    const n = ev.target.closest('[data-adnew]'); if (n) { ev.preventDefault(); openSpendSheet(H, null, rerender, { platform: n.dataset.p }); return; }
    const ed = ev.target.closest('[data-adedit]'); if (ed) { openSpendSheet(H, ed.dataset.adedit, rerender); return; }
    if (ev.target.closest('[data-adall]')) { showAll = !showAll; rerender(); }
  }, { signal });
}

// Giriş / düzenleme penceresi
export function openSpendSheet(H, id, done, preset = {}) {
  const e = id ? DB.adSpends().find((x) => x.id === id) : null;
  if (id && !e) { H.toast('Kayıt bulunamadı; silinmiş olabilir.', 'err'); return; }
  const today = C.todayTR(), curM = today.slice(0, 7);
  const custom = [...new Set(DB.adSpends().map((x) => x.platform).filter((p) => p && !C.AD_PLATFORMS.includes(p)))];
  const p0 = e?.platform ?? (preset.platform || 'Meta Ads'), std = C.AD_PLATFORMS.includes(p0);
  const S = { p: std ? p0 : 'other', mode: e ? (e.month ? 'month' : (e.to ?? e.from) === e.from ? 'day' : 'range') : 'month' };
  const PL = [...C.AD_PLATFORMS.map((p) => [p, p.replace(/ Ads$/, '')]), ['other', 'Diğer']];
  const seg = (name, items, cur, label) => `<div class="am-seg" role="radiogroup" aria-label="${label}" data-seg="${name}" style="--n:${items.length};--i:${Math.max(0, items.findIndex(([k]) => k === cur))}">${items.map(([k, l]) => `<button type="button" role="radio" data-k="${esc(k)}" aria-checked="${k === cur}" tabindex="${k === cur ? 0 : -1}">${esc(l)}</button>`).join('')}</div>`;
  // Gün / aralık kutularının ilk değerleri: aylık kayıt düzenlenirken o ayın ilk ve son günü (bugünü geçmeden)
  const mEnd = e?.month ? C.spendSpan({ month: e.month }, today).to : null;
  const d0 = e?.from ?? (e?.month ? e.month + '-01' : today), d1 = e?.to ?? e?.from ?? (mEnd ? (mEnd > today ? today : mEnd) : today);
  H.openDrawer(e ? 'Harcamayı düzenle' : 'Reklam harcaması gir', `<form id="amForm" class="am" novalidate>
    <div class="am-grp"><span class="am-lbl" id="amPL">Platform</span>${seg('p', PL, S.p, 'Platform')}
      <div class="am-other"${S.p === 'other' ? '' : ' hidden'}><input id="amPO" maxlength="40" autocomplete="off" list="amPOL" placeholder="Platform adı, ör. Pinterest Ads" value="${std ? '' : esc(p0)}" aria-label="Platform adı"><datalist id="amPOL">${custom.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
    <div class="am-grp"><span class="am-lbl">Dönem</span>${seg('m', MODES, S.mode, 'Dönem türü')}
      <div class="am-when" data-when="month"${S.mode === 'month' ? '' : ' hidden'}><input type="month" id="amM" value="${e?.month ?? curM}" max="${curM}" aria-label="Ay"></div>
      <div class="am-when" data-when="day"${S.mode === 'day' ? '' : ' hidden'}><input type="date" id="amD" value="${d0}" max="${today}" aria-label="Gün"></div>
      <div class="am-when am-range" data-when="range"${S.mode === 'range' ? '' : ' hidden'}><input type="date" id="amF" value="${d0}" max="${today}" aria-label="Başlangıç tarihi"><span aria-hidden="true">–</span><input type="date" id="amT" value="${d1}" max="${today}" aria-label="Bitiş tarihi"></div></div>
    <div class="am-grp"><label class="am-lbl" for="amA">Harcama tutarı</label><div class="am-amt"><input id="amA" inputmode="decimal" autocomplete="off" placeholder="0" value="${e ? amt(+e.amount) : ''}"><span aria-hidden="true">₺</span></div></div>
    <p class="am-info" id="amInfo" aria-live="polite"></p>
  </form>`);
  const foot = document.createElement('div'); foot.className = 'sheet-foot'; foot.id = 'yFoot';
  foot.innerHTML = `${e ? '<button class="btn ghost left" type="button" id="amDel" style="color:var(--neg)">Sil</button>' : ''}<button class="btn" type="button" data-close>Vazgeç</button><button class="btn primary" type="button" id="amSave">Kaydet</button>`;
  $('#yFoot')?.remove(); $('#drawerBody').after(foot);
  const form = $('#amForm'), amA = $('#amA');

  // Girilen değerler ve doğrulama
  function vals() {
    const p = S.p === 'other' ? $('#amPO').value.trim().replace(/\s+/g, ' ') : S.p;
    let per = null, err = '';
    if (S.mode === 'month') { const m = $('#amM').value; if (!/^\d{4}-\d{2}$/.test(m)) err = 'Ayı seçin.'; else if (m > curM) err = 'Gelecekteki bir ay seçilemez.'; else per = { month: m }; }
    else if (S.mode === 'day') { const d = $('#amD').value; if (!d) err = 'Günü seçin.'; else if (d > today) err = 'Gelecekteki bir gün seçilemez.'; else per = { from: d, to: d }; }
    else { let f = $('#amF').value, t = $('#amT').value; if (!f || !t) err = 'Başlangıç ve bitiş tarihini seçin.'; else { if (f > t) [f, t] = [t, f]; if (t > today) err = 'Bitiş tarihi bugünden sonra olamaz.'; else if (C.dayCount({ from: f, to: t }) > 366) err = 'Tarih aralığı en çok bir yıl olabilir.'; else per = { from: f, to: t }; } }
    return { p, per, err, a: parseNum(amA.value) };
  }
  // Tutarın nasıl dağıtılacağı, otomatik verinin yerine geçmesi ve aynı döneme düşen başka kayıtlar
  function info() {
    const { p, per, err, a } = vals(), out = [];
    if (err) out.push(`<span class="w">${esc(err)}</span>`);
    else if (per) {
      const sp = C.spendSpan(per, today), n = C.dayCount(sp.spread), daily = a > 0 && n > 1 ? ` (günde ${money(a / n, 0)})` : '';
      out.push(per.month ? (per.month === curM ? `${C.monthTR(per.month)} henüz bitmediği için tutar ayın başından bugüne kadarki ${n} güne eşit dağıtılır${daily}.` : `Tutar ${C.monthTR(per.month)} içindeki ${n} güne eşit dağıtılır${daily}.`) : n === 1 ? `Tutar ${dTR(per.from)} gününe yazılır.` : `Tutar seçilen ${n} güne eşit dağıtılır${daily}.`);
      if (p) {
        if (C.adSeries().some((s) => s.auto && s.platform === p)) out.push(`Bu dönemde ${esc(p)} için otomatik çekilen veri yerine bu tutar kullanılır.`);
        const clash = DB.adSpends().filter((x) => x.id !== e?.id && x.platform === p && (() => { const s = C.spendSpan(x, today); return s.from <= sp.to && sp.from <= s.to; })());
        if (clash.length) out.push(`<span class="w">Bu dönemle çakışan ${clash.length} ${esc(p)} kaydı daha var (${clash.slice(0, 2).map((x) => `${esc(periodText(x)[0])} · ${money(+x.amount, 0)}`).join('; ')}). Kayıtlar toplanır; aynı harcamayı iki kez girmediğinizden emin olun.</span>`);
      }
    }
    $('#amInfo').innerHTML = out.join(' ');
  }
  const pick = (sg, k) => $$('button', sg).forEach((b, i) => { const on = b.dataset.k === k; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (on) sg.style.setProperty('--i', i); });
  form.addEventListener('click', (ev) => {
    const b = ev.target.closest('.am-seg button'); if (!b) return;
    const sg = b.parentElement, k = b.dataset.k; pick(sg, k);
    if (sg.dataset.seg === 'p') { S.p = k; const o = $('.am-other', form); o.hidden = k !== 'other'; if (k === 'other') setTimeout(() => $('#amPO').focus(), 60); }
    else { S.mode = k; $$('.am-when', form).forEach((w) => (w.hidden = w.dataset.when !== k)); }
    info();
  });
  // Ok tuşlarıyla seçenekler arasında gezinme (radyo grubu gibi)
  form.addEventListener('keydown', (ev) => {
    const b = ev.target.closest?.('.am-seg button');
    if (b && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key)) { ev.preventDefault(); const bs = $$('button', b.parentElement), i = bs.indexOf(b), j = ev.key === 'Home' ? 0 : ev.key === 'End' ? bs.length - 1 : (i + (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 1) + bs.length) % bs.length; bs[j].click(); bs[j].focus(); return; }
    if (ev.key === 'Enter' && ev.target.matches?.('input')) { ev.preventDefault(); save(); }
  });
  form.addEventListener('input', info); form.addEventListener('change', info);
  form.addEventListener('submit', (ev) => { ev.preventDefault(); save(); });
  amA.addEventListener('blur', () => { const v = parseNum(amA.value); if (v > 0) amA.value = amt(v); });
  info();
  if (matchMedia('(pointer:fine)').matches) setTimeout(() => (e ? null : amA.focus()), 80);

  let busy = false;
  async function save() {
    if (busy) return;
    const { p, per, err, a } = vals();
    if (!p) { if (S.p === 'other') $('#amPO').focus(); return H.toast('Platformu seçin ya da adını yazın.', 'err'); }
    if (err || !per) { info(); return H.toast(err || 'Dönemi seçin.', 'err'); }
    if (a == null || !(a > 0)) { amA.focus(); return H.toast('Harcama tutarını yazın.', 'err'); }
    if (a >= 1e10) { amA.focus(); return H.toast('Tutar çok büyük.', 'err'); }
    const b = $('#amSave'); busy = true; b.disabled = true; b.textContent = 'Kaydediliyor…';
    try {
      await DB.saveAdSpend({ id: e?.id, platform: p, ...per, amount: Math.round(a * 100) / 100 });
      H.closeDrawer(); done?.();
      H.toast(`${p} · ${money(a, 0)} kaydedildi${DB.isShared() ? '; bir iki dakika içinde herkese yansır' : ''}`);
    } catch (x) { busy = false; b.disabled = false; b.textContent = 'Kaydet'; H.toast(x.message || 'Kaydedilemedi', 'err'); }
  }
  $('#amSave').onclick = save;
  if (e) $('#amDel').onclick = async () => {
    if (!confirm(`${e.platform} · ${periodText(e)[0]} (${money(+e.amount, 0)}) silinsin mi?`)) return;
    try { await DB.deleteAdSpend(e.id); H.closeDrawer(); done?.(); H.toast('Harcama silindi'); } catch (x) { H.toast(x.message || 'Silinemedi', 'err'); }
  };
}
