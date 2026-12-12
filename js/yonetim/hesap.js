// Yönetim Paneli — hesap makinesi: üst çubuktaki küçük düğmeyle açılan pencere. Klavyeyle de kullanılır.
// İşlemler girildiği sırayla yapılır (cep hesap makinesi gibi): 9.735 ÷ 3 × kur = ...
import { kurNow } from './kur.js';

const fmt = (n) => (!Number.isFinite(n) ? 'Hata' : Math.abs(n) >= 1e15 ? n.toExponential(6).replace('.', ',') : n.toLocaleString('tr-TR', { maximumFractionDigits: 8 }));
const OPS = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b };
const fix = (n) => (Number.isFinite(n) ? +n.toPrecision(15) : n);
const S = { cur: '0', acc: null, op: null, fresh: true, expr: '' };
let btn = null, pop = null;

const val = () => parseFloat(S.cur.replace(',', '.'));
const shown = () => { if (S.cur === 'Hata') return 'Hata'; const [i, d] = S.cur.split(','); const neg = i.startsWith('-'); return (neg ? '−' : '') + Number(i.replace('-', '') || 0).toLocaleString('tr-TR') + (d != null ? ',' + d : ''); };
const setNum = (n) => { n = fix(n); S.cur = Number.isFinite(n) ? String(n).includes('e') ? n.toFixed(8).replace(/\.?0+$/, '').replace('.', ',') : String(n).replace('.', ',') : 'Hata'; };
function press(k) {
  if (S.cur === 'Hata' && k !== 'C') { Object.assign(S, { cur: '0', acc: null, op: null, fresh: true, expr: '' }); }
  if (/^\d$/.test(k)) { if (S.fresh) { S.cur = k; S.fresh = false; if (!S.op) S.expr = ''; } else if (S.cur.replace(/[-,]/g, '').length < 15) S.cur = S.cur === '0' ? k : S.cur + k; }
  else if (k === ',') { if (S.fresh) { S.cur = '0,'; S.fresh = false; if (!S.op) S.expr = ''; } else if (!S.cur.includes(',')) S.cur += ','; }
  else if (k === 'C') Object.assign(S, { cur: '0', acc: null, op: null, fresh: true, expr: '' });
  else if (k === '⌫') { if (!S.fresh) { S.cur = S.cur.length > 1 && S.cur !== '-0' ? S.cur.slice(0, -1) : '0'; if (S.cur === '-' || S.cur === '') S.cur = '0'; } }
  else if (k === '±') { if (val() !== 0) S.cur = S.cur.startsWith('-') ? S.cur.slice(1) : '-' + S.cur; }
  else if (k === '%') { setNum(S.op && S.acc != null && '+−'.includes(S.op) ? (S.acc * val()) / 100 : val() / 100); S.fresh = false; }
  else if (k === 'USD') { const r = kurNow(); if (r) { setNum(r); S.fresh = false; if (!S.op) S.expr = ''; } }
  else if (OPS[k]) { if (S.op && !S.fresh) { S.acc = fix(OPS[S.op](S.acc, val())); setNum(S.acc); } else if (S.acc == null || !S.op) S.acc = val(); S.op = k; S.fresh = true; S.expr = `${fmt(S.acc)} ${k}`; }
  else if (k === '=') { if (S.op && S.acc != null) { const b = val(), r = fix(OPS[S.op](S.acc, b)); S.expr = `${fmt(S.acc)} ${S.op} ${fmt(b)} =`; setNum(r); S.acc = null; S.op = null; S.fresh = true; } }
  paint(k);
}
function paint(k) {
  if (!pop) return;
  const d = pop.querySelector('.calc-v'), t = shown(); d.textContent = t; d.style.fontSize = t.length > 16 ? '20px' : t.length > 12 ? '25px' : t.length > 9 ? '30px' : '';
  pop.querySelector('.calc-e').textContent = S.expr || ' ';
  pop.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('sel', !!S.op && S.fresh && b.dataset.k === S.op));
  if (k) { const b = [...pop.querySelectorAll('[data-k]')].find((x) => x.dataset.k === k); if (b) { b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); } }
}
const KEYMAP = { '*': '×', x: '×', X: '×', '/': '÷', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: '⌫', Delete: 'C', c: 'C', C: 'C', '.': ',', ',': ',', '%': '%' };
function place() { const r = btn.getBoundingClientRect(); pop.style.top = Math.min(r.bottom + 8, innerHeight - pop.offsetHeight - 8) + 'px'; pop.style.left = Math.max(8, Math.min(r.right - pop.offsetWidth, innerWidth - pop.offsetWidth - 8)) + 'px'; }
const close = () => { if (!pop || pop.hidden) return; pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('on'); };
function open() { pop.querySelector('[data-k="USD"]').disabled = !kurNow(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.classList.add('on'); place(); paint(); }

export function initHesap() {
  const host = document.querySelector('.top-actions'); if (!host || document.querySelector('#calcBtn')) return;
  btn = document.createElement('button'); btn.id = 'calcBtn'; btn.type = 'button'; btn.className = 'calc-btn'; btn.title = 'Hesap makinesi'; btn.setAttribute('aria-label', 'Hesap makinesi'); btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7"/><path d="M8.6 12h.01M12 12h.01M15.4 12h.01M8.6 15h.01M12 15h.01M15.4 15h.01M8.6 18h.01M12 18h.01M15.4 18h.01" stroke-width="2.2" stroke-linecap="round"/></svg>';
  pop = document.createElement('div'); pop.id = 'calcPop'; pop.className = 'calc-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Hesap makinesi');
  const K = [['C', 'f'], ['±', 'f'], ['%', 'f'], ['÷', 'o'], ['7'], ['8'], ['9'], ['×', 'o'], ['4'], ['5'], ['6'], ['−', 'o'], ['1'], ['2'], ['3'], ['+', 'o'], ['0'], [','], ['⌫', 'f'], ['=', 'o eq']];
  const LBL = { C: 'Temizle', '±': 'İşaret değiştir', '%': 'Yüzde', '÷': 'Böl', '×': 'Çarp', '−': 'Çıkar', '+': 'Topla', '⌫': 'Son rakamı sil', '=': 'Eşittir', ',': 'Ondalık virgül' };
  pop.innerHTML = `<div class="calc-top"><button type="button" class="calc-chip" data-k="USD" title="Güncel dolar kurunu yaz">USD kuru</button><button type="button" class="calc-chip" data-copy title="Sonucu kopyala">Kopyala</button><button type="button" class="calc-x" data-x aria-label="Kapat">×</button></div>
    <div class="calc-scr" aria-live="polite"><div class="calc-e num">&nbsp;</div><div class="calc-v num">0</div></div>
    <div class="calc-keys">${K.map(([k, c = '']) => `<button type="button" data-k="${k}" class="${c}" aria-label="${LBL[k] ?? k}">${k}</button>`).join('')}</div>`;
  const pill = document.querySelector('#fxPill'); pill ? pill.after(btn) : host.prepend(btn); document.body.append(pop);
  btn.onclick = (e) => { e.stopPropagation(); pop.hidden ? open() : close(); };
  pop.addEventListener('click', (e) => { const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.k) press(t.dataset.k); else if ('x' in t.dataset) { close(); btn.focus(); }
    else if ('copy' in t.dataset) { navigator.clipboard?.writeText(shown().replace('−', '-')).then(() => { t.textContent = 'Kopyalandı'; setTimeout(() => (t.textContent = 'Kopyala'), 1200); }).catch(() => {}); } });
  // Sayfaya tıklayınca kapanmaz: tabloya rakam girerken açık kalabilsin. Düğmeyle, × ile ya da Esc ile kapanır.
  document.addEventListener('keydown', (e) => { if (pop.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { close(); btn.focus(); return; }
    if (e.target.matches?.('input, textarea, select, [contenteditable]')) return; // sayfadaki kutulara yazarken karışma
    const k = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key]; if (!k) return; e.preventDefault(); press(k); });
  addEventListener('hashchange', () => { if (document.documentElement.dataset.app !== 'y') close(); });
  addEventListener('resize', () => { if (!pop.hidden) place(); });
}
