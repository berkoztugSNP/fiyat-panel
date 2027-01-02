// Kârlılık kuru seçici: "Canlı kur" ya da "Benim kurum". Siparişler ve Raporlar aynı seçimi kullanır; seçim herkes için ortaktır.
import * as DB from './store.js';
import { D } from './store.js';
import { kurNow, kurManual } from './kur.js';
import { parseNum } from './calc.js';
import { toast } from '../ui.js';

const f4 = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const fIn = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false });

export function kurWidget() {
  const man = kurManual(), live = kurNow(), saved = D.meta?.usd?.rate > 0 ? +D.meta.usd.rate : null, mode = man ? 'manual' : 'live';
  return `<div class="kw" data-mode="${mode}"><div class="kw-l"><b>Kârlılık kuru</b><small id="kwInfo">${man ? `Hesaplar 1 USD = ${f4(man)} ₺ ile yapılıyor` : live ? `Hesaplar canlı kurla yapılıyor · ${f4(live)} ₺` : 'Canlı kur bekleniyor…'}</small></div>
    <div class="kw-seg" data-mode="${mode}" role="group" aria-label="Kârlılık hesabında kullanılacak dolar kuru"><button type="button" data-kw="live" aria-pressed="${mode === 'live'}">Canlı kur${live ? ' · ' + f4(live) : ''}</button><button type="button" data-kw="manual" aria-pressed="${mode === 'manual'}">Benim kurum</button></div>
    <div class="kw-in"><div><label for="kwRate">1 USD =</label><input id="kwRate" inputmode="decimal" autocomplete="off" placeholder="${live ? fIn(live) : '0,00'}" value="${saved ? fIn(saved) : ''}" aria-label="Elle belirlenen dolar kuru"><span class="kw-st" id="kwSt" aria-live="polite">₺</span></div></div></div>`;
}
export function bindKurWidget(view, signal) {
  const box = view.querySelector('.kw'); if (!box) return;
  const seg = box.querySelector('.kw-seg'), inp = box.querySelector('#kwRate'), st = box.querySelector('#kwSt');
  let sent = null;
  const show = (mode) => { box.dataset.mode = seg.dataset.mode = mode; seg.querySelectorAll('[data-kw]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kw === mode)); };
  // Kaydedilemezse seçim kayıtlı kura geri döner (yoksa "Canlı kur" seçili görünüp hesap eski kurla sürerdi) ve neden bildirimle
  // gösterilir: dar alandaki durum yazısı uzun iletiyi kesiyordu, "Canlı kur" seçiliyken de hiç görünmüyordu.
  const save = async (mode, rate) => { st.textContent = 'kaydediliyor…'; st.className = 'kw-st'; try { await DB.setUsd(mode, rate); } catch (e) { sent = null; show(kurManual() ? 'manual' : 'live'); st.textContent = e.uncertain ? 'sonuç belirsiz' : 'kaydedilemedi'; toast(e.message || 'Kur seçimi kaydedilemedi', 'err'); } };
  const commit = () => { const v = parseNum(inp.value); if (v == null || !(v > 0) || v >= 10000) { st.textContent = 'geçerli bir kur yazın'; st.className = 'kw-st'; return false; } if (kurManual() === v || sent === v) return true; sent = v; save('manual', v); return true; };
  seg.addEventListener('click', (e) => { const b = e.target.closest('[data-kw]'); if (!b || b.getAttribute('aria-pressed') === 'true') return;
    if (b.dataset.kw === 'live') { show('live'); setTimeout(() => save('live', null), 380); } // önce geçiş canlandırılır, sonra kaydedilir
    else { show('manual'); if (!inp.value && kurNow()) inp.value = fIn(kurNow()); setTimeout(() => { inp.focus(); inp.select(); }, 380); if (parseNum(inp.value) > 0 && D.meta?.usd?.rate > 0) setTimeout(() => save('manual', parseNum(inp.value)), 380); } }, { signal });
  // Canlı kur geldikçe yazılar güncellenir (sayfa yeniden çizilmeden)
  document.addEventListener('kur', () => { const live = kurNow(); if (!live) return; seg.querySelector('[data-kw="live"]').textContent = 'Canlı kur · ' + f4(live); if (!inp.value) inp.placeholder = fIn(live); if (!kurManual() && box.dataset.mode === 'live') box.querySelector('#kwInfo').textContent = `Hesaplar canlı kurla yapılıyor · ${f4(live)} ₺`; }, { signal });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (commit()) inp.blur(); } }, { signal });
  inp.addEventListener('blur', () => { if (box.dataset.mode === 'manual' && inp.value) commit(); }, { signal });
}
