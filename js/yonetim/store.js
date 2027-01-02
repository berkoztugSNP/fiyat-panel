// Yönetim Paneli veri katmanı. Şu an veriler bu tarayıcıda (IndexedDB) saklanır; arayüz yalnızca bu dosyadaki
// işlevleri kullanır, böylece ileride ortak bir veritabanına (ör. Supabase) geçiş tek dosyada yapılır.
import { dispatch, errText, UNCERTAIN } from '../gh.js';
const DB_NAME = 'sina-yonetim', VERSION = 1;
export const STORES = ['orders', 'ads', 'expenses', 'meta', 'audit'];
let dbp = null;
const open = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open(DB_NAME, VERSION);
  r.onupgradeneeded = () => { const db = r.result; for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, s === 'audit' ? { autoIncrement: true } : { keyPath: s === 'meta' ? 'k' : 'id' }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const tx = async (stores, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(stores, mode); let out; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); out = fn(t); }); };
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// Bellek kopyası: hesaplamalar eşzamanlı ve tek kaynaktan yapılır
export const D = { orders: [], ads: [], expenses: [], adsManual: [], meta: {}, labels: {}, ready: false, user: '' };
const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Ortak kayıt: giderler ve reklam bütçesi tüm kullanıcılar için aynıdır ----------
   Değişiklik bir iş akışıyla depoya yazılır ve 1–2 dakikada herkese yayılır; o zamana kadar bu tarayıcıda "bekleyen" olarak görünür. */
let SH = null; // { publish, gen, expenses, settings, labels, adsManual }
const PEND = 'sp_yon_pend';
const pend = () => { try { return JSON.parse(localStorage.getItem(PEND) ?? '[]').filter((o) => !SH?.gen || o.at > SH.gen); } catch { return []; } };
export const pendingCount = () => (SH ? pend().length : 0);
export const isShared = () => !!SH;
function applyShared() {
  const list = (SH.expenses ?? []).map((x) => ({ ...x })); let budget = SH.settings?.adBudget ?? null, usd = SH.settings?.usd ?? null;
  for (const o of pend()) {
    if (o.t === 'setting.set') { if (o.data?.usd) usd = { ...usd, ...o.data.usd }; if (!o.data?.usd || 'adBudget' in o.data) budget = o.data?.adBudget ?? null; }
    const ups = o.t === 'expense.upsert' ? [{ id: o.id, ...o.data }] : o.t === 'expense.batch' ? o.data.items : [];
    for (const it of ups) { const i = list.findIndex((x) => x.id === it.id), rec = { ...(i >= 0 ? list[i] : {}), ...it, _pending: true }; if (i >= 0) list[i] = rec; else list.push(rec); }
    if (o.t === 'expense.delete') { const i = list.findIndex((x) => x.id === o.id); if (i >= 0) list.splice(i, 1); }
  }
  const labels = sharedLabels();
  for (const [k, v] of Object.entries({ ...(sending ?? {}), ...lq })) { if (v == null) delete labels[k]; else labels[k] = v; }
  D.labels = labels;
  // Elle girilen reklam harcamaları: bekleyen kayıt, aynı kimlikli kaydın yerine geçer (eski alanlar taşınmaz)
  const am = (SH.adsManual ?? []).map((x) => ({ ...x }));
  for (const o of pend()) {
    const i = am.findIndex((x) => x.id === o.id);
    if (o.t === 'adspend.upsert') { const rec = { id: o.id, ...o.data, createdAt: am[i]?.createdAt, createdBy: am[i]?.createdBy, _pending: true }; if (i >= 0) am[i] = rec; else am.push(rec); }
    else if (o.t === 'adspend.delete' && i >= 0) am.splice(i, 1);
  }
  D.adsManual = am;
  D.expenses = list; D.meta = { ...D.meta, adBudget: budget, usd };
}
// Ortak kayıttaki etiketler ve bu tarayıcıdan gönderilmiş, henüz yayınlanmamış etiket işlemleri
function sharedLabels() {
  const labels = { ...(SH.labels ?? {}) };
  for (const o of pend()) if (o.t === 'label.batch') for (const it of o.data.items) { if (it.v == null) delete labels[it.k]; else labels[it.k] = it.v; }
  return labels;
}
// Hata iletisi nedeni söyler (ör. anahtarın süresi dolmuş); "bağlantınızı kontrol edin" yalnızca ağ hatasında yazılır (gh.js).
// Zaman aşımında sonuç belirsizdir: ileti "kaydedilemedi" demez, aynı kayıt hemen yeniden girilip çoğalmasın (errText).
// reason: önek olmadan neden · status, uncertain, rateLimited: gh.js'teki hata bilgisi (yeniden deneme kararı için)
async function submit(op) {
  const full = { id: 'x', ...op, by: D.user }, del = /\.delete$/.test(op.t);
  try { await dispatch(SH.publish, 'pazar-kayit.yml', { islem: JSON.stringify(full) }); }
  catch (e) { throw Object.assign(new Error(del ? errText('Silinemedi', e, UNCERTAIN.del) : errText('Kaydedilemedi', e)), { reason: e.message, status: e.status, uncertain: !!e.uncertain, rateLimited: !!e.rateLimited }); }
  try { localStorage.setItem(PEND, JSON.stringify([...pend(), { ...full, at: new Date().toISOString() }])); } catch {}
  applyShared(); emit();
}
// Canlı yenileme: yeni pakette yenilenmiş bir anahtar varsa açık sekme de onu kullanır (yeniden giriş gerekmez)
export function refreshShared({ generatedAt, expenses, settings, labels, adsManual, publish }) { if (!SH) return; SH.gen = generatedAt; SH.expenses = expenses ?? []; SH.settings = settings ?? {}; SH.labels = labels ?? {}; SH.adsManual = Array.isArray(adsManual) ? adsManual : []; pruneLq(); applyShared(); emit(); setPublish(publish, true); }
// Kayıt anahtarını günceller (pencere açıkken canlı yenileme ekranı çizmeden yalnızca bunu çağırır). Gönderilemeyen barkod etiketleri
// bekliyorsa, derlemedeki denetim anahtarı reddetmediyse yeniden denenir: anahtar ya da denetim sonucu değiştiyse (ör. anahtarın yetkisi
// aynı anahtar üzerinde düzeltildi) ya da yeni veri paketi geldiyse ve önceki gönderim başarısız olduysa (hata geçici olabilir).
const usable = (p) => !['invalid', 'noaccess'].includes(p?.check?.status);
export function setPublish(publish, fresh = false) {
  if (!SH || !publish?.token) return;
  const changed = SH.publish?.token !== publish.token || SH.publish?.check?.status !== publish.check?.status; SH.publish = publish;
  if (labelsQueued() && !flushing && usable(publish) && (changed || (fresh && lqErr))) flushQuiet();
}

/* ---------- Barkod etiketleri ----------
   Art arda girilen değerler birkaç saniye biriktirilip tek kayıt olarak gönderilir. Gönderilemezse değerler kuyrukta kalır, hata
   gösterilir (onError, labelError) ve yeniden denenir: geçici hatada (ağ, GitHub arızası, istek sınırı, zaman aşımı) artan aralıklarla;
   yeni kayıt anahtarı ya da geçerli anahtarlı yeni veri paketi geldiğinde; yeni etiket girildiğinde; "Yeniden dene" ile.
   Aynı anda tek gönderim yapılır: geç biten başarısız gönderim, sonradan girilip gönderilen değerin üzerine eskisini geri koyamaz.
   Bekleyen değerler tarayıcıda da saklanır (aynı kullanıcının tüm sekmeleri için ortak, etiket başına en son girilen değer): sekme
   kapansa ya da sayfa yenilense de kaybolmaz, panel yeniden açılınca gönderilir. Bir sekme yalnızca bu ortak kayıtta hâlâ duran değeri
   gönderir: başka bir sekmede daha yeni bir değer girildiyse ya da değer zaten kaydedildiyse eskisi gönderilmez (üzerine yazmasın). */
const LQ = 'sp_yon_lq:';
let lq = {}, sending = null, flushing = null, lqT = null, lqErr = null, lqTry = 0, onErr = null, lsBad = false;
const labelsQueued = () => Object.keys(lq).length > 0;
export const labelsPending = () => new Set([...Object.keys(sending ?? {}), ...Object.keys(lq)]).size;
export const labelError = () => lqErr;
export const onError = (fn) => { onErr = fn; };
// Tarayıcıdaki ortak kayıt. null: kullanılamıyor (o zaman yalnızca bu sekmenin belleği geçerlidir, karşılaştırma yapılmaz)
function lsRead() { if (lsBad) return null; try { const o = JSON.parse(localStorage.getItem(LQ + D.user) ?? '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return null; } }
function lsEdit(fn) { if (lsBad) return; try { const o = lsRead() ?? {}; fn(o); if (Object.keys(o).length) localStorage.setItem(LQ + D.user, JSON.stringify(o)); else localStorage.removeItem(LQ + D.user); } catch { lsBad = true; } }
// Kaydedilen (ya da ortak kayıtta zaten aynı olan) değerler, başka bir sekme o arada yenisini girmediyse ortak kayıttan silinir
const lsDone = (pairs) => pairs.length && lsEdit((o) => { for (const [k, v] of pairs) if (k in o && o[k] === v) delete o[k]; });
// Kuyruğu ayıklar; bir şey çıkarıldıysa true. Çıkarılanlar: başka sekmede daha yeni değer girilmiş ya da zaten kaydedilmiş olanlar;
// ortak kayıtta (ya da gönderilmiş, yayın bekleyen işlemlerde) zaten aynı olanlar (ör. zaman aşımına uğrayan gönderim aslında ulaştıysa).
function pruneLq() {
  if (!SH) return false;
  const st = lsRead(), base = sharedLabels(), done = []; let changed = false;
  for (const k of Object.keys(lq)) {
    if (st && (!(k in st) || st[k] !== lq[k])) { delete lq[k]; changed = true; }
    else if ((base[k] ?? null) === (lq[k] ?? null)) { done.push([k, lq[k]]); delete lq[k]; changed = true; }
  }
  lsDone(done);
  if (!labelsQueued() && !sending) lqErr = null;
  return changed;
}
const transient = (e) => e.status === 0 || e.status >= 500 || e.status === 409 || e.rateLimited;
// prev: gönderimden önceki hata; aynı hata art arda bildirilmesin diye (yeni anahtarla yeniden denemede ilk gönderiminki taşınır)
export const flushLabels = () => flushOnce(lqErr);
async function flushOnce(prev) {
  clearTimeout(lqT); lqT = null;
  while (flushing) await flushing.catch(() => {});
  if (!SH) return;
  if (pruneLq()) { applyShared(); emit(); }
  const items = Object.entries(lq).map(([k, v]) => ({ k, v }));
  if (!items.length) return;
  const used = SH.publish?.token;
  sending = lq; lq = {};
  const mine = submit({ t: 'label.batch', data: { items } }); flushing = mine;
  let err = null;
  try { await mine; lqErr = null; lqTry = 0; lsDone(items.map((it) => [it.k, it.v])); }
  catch (e) { err = e; for (const [k, v] of Object.entries(sending)) if (!(k in lq)) lq[k] = v; } // gönderim sürerken girilen değer korunur
  finally { sending = null; if (flushing === mine) flushing = null; }
  if (!err) return; // ekran submit içinde güncellendi (gönderilen etiketler artık yayın bekleyen işlemlerde)
  lqErr = err.uncertain ? 'GitHub zamanında yanıt vermedi' : err.reason ?? err.message;
  err.retry = transient(err);
  err.repeat = prev === lqErr; // aynı hata art arda bildirilmez (onError); etiket özeti hatayı göstermeye devam eder
  // Gönderim sürerken yeni bir kayıt anahtarı geldiyse (setPublish o sırada deneyemezdi) hemen yeni anahtarla denenir
  if (SH.publish?.token && SH.publish.token !== used && usable(SH.publish)) return flushOnce(prev);
  if (err.retry) { lqT = setTimeout(flushQuiet, Math.min(600000, 30000 * 2 ** lqTry)); lqTry++; }
  applyShared(); emit();
  throw err;
}
const flushQuiet = () => flushLabels().catch((e) => { if (!e.repeat) onErr?.(e); });
export function setLabel(k, v) { if (!SH) throw new Error('Ortak kayıt altyapısı kurulu değil.'); lq[k] = v; lqErr = null; lqTry = 0; lsEdit((o) => { o[k] = v; }); D.labels = { ...D.labels }; if (v == null) delete D.labels[k]; else D.labels[k] = v; clearTimeout(lqT); lqT = setTimeout(flushQuiet, 4000); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden && labelsQueued() && !flushing) flushQuiet(); });
const slim = (e) => ({ id: e.id, category: e.category, month: e.month ?? e.date?.slice(0, 7), amount: e.amount ?? e.net ?? e.gross });

export async function init(user, shared) {
  D.user = user;
  const db = await open();
  for (const s of ['orders', 'ads', 'expenses']) D[s] = await reqP(db.transaction(s).objectStore(s).getAll());
  D.meta = Object.fromEntries((await reqP(db.transaction('meta').objectStore('meta').getAll())).map((m) => [m.k, m.v]));
  if (shared?.publish) {
    const local = D.expenses, localBudget = D.meta.adBudget;
    SH = { publish: shared.publish, gen: shared.generatedAt, expenses: shared.expenses ?? [], settings: shared.settings ?? {}, labels: shared.labels ?? {}, adsManual: Array.isArray(shared.adsManual) ? shared.adsManual : [] };
    // Bu tarayıcıda gönderilmeyi bekleyen barkod etiketleri (önceki oturum ya da başka sekme): ortak kayıtta zaten aynıysa atlanır,
    // kalanlar birkaç saniye sonra gönderilir (başka bir açık sekme de gönderirse aynı değer iki kez yazılır; sonuç değişmez)
    const saved = lsRead(); if (saved) lq = { ...saved, ...lq };
    pruneLq(); if (labelsQueued()) lqT = setTimeout(flushQuiet, 3000);
    applyShared();
    // Daha önce yalnızca bu tarayıcıda tutulan giderler bir kez ortak kayda aktarılır (aynı kayıt numarasıyla; çoğalmaz)
    let moved = null; try { moved = localStorage.getItem('sp_yon_tasindi'); } catch {}
    // Aynı gideri (tür + ay + tutar) başka bir kullanıcı zaten girdiyse yeniden eklenmez
    const todo = local.map(slim).filter((e) => e.id && e.category && e.month && e.amount > 0 && !D.expenses.some((x) => x.id === e.id || (x.category === e.category && x.month === e.month && +x.amount === +e.amount)));
    if (!moved && (todo.length || (localBudget && SH.settings.adBudget == null))) {
      D.migrating = todo.length;
      (async () => { try { if (todo.length) await submit({ t: 'expense.batch', data: { items: todo } }); if (localBudget && SH.settings.adBudget == null) await submit({ t: 'setting.set', data: { adBudget: +localBudget } }); localStorage.setItem('sp_yon_tasindi', new Date().toISOString()); D.migrated = todo.length; } catch (e) { D.migrateError = e.message; } D.migrating = 0; emit(); })();
    }
  }
  D.ready = true;
}
// Kayıt ekle/güncelle. Değişen alanlar denetim kaydına yazılır (kim, ne zaman, ne).
export async function put(store, obj, note) {
  if (SH && store === 'expenses') { await submit({ t: 'expense.upsert', id: obj.id, data: slim(obj) }); return obj; }
  const list = D[store], i = list.findIndex((x) => x.id === obj.id), before = i >= 0 ? list[i] : null;
  const rec = { ...obj, updatedAt: new Date().toISOString(), updatedBy: D.user, createdAt: before?.createdAt ?? new Date().toISOString() };
  const changed = before ? Object.keys(rec).filter((k) => !['updatedAt', 'updatedBy'].includes(k) && JSON.stringify(before[k]) !== JSON.stringify(rec[k])) : ['(yeni kayıt)'];
  if (before && !changed.length) return before;
  await tx([store, 'audit'], 'readwrite', (t) => { t.objectStore(store).put(rec); t.objectStore('audit').add({ at: rec.updatedAt, by: D.user, store, id: rec.id, changed, note: note ?? null }); });
  if (i >= 0) list[i] = rec; else list.push(rec);
  emit(); return rec;
}
export async function bulkPut(store, objs, note) {
  if (SH && store === 'expenses') return submit({ t: 'expense.batch', data: { items: objs.map(slim) } });
  const now = new Date().toISOString(), map = new Map(D[store].map((x) => [x.id, x]));
  const recs = objs.map((o) => ({ ...o, updatedAt: now, updatedBy: D.user, createdAt: map.get(o.id)?.createdAt ?? now }));
  await tx([store, 'audit'], 'readwrite', (t) => { const os = t.objectStore(store); for (const r of recs) os.put(r); t.objectStore('audit').add({ at: now, by: D.user, store, id: null, changed: [`${recs.length} kayıt`], note: note ?? 'toplu işlem' }); });
  for (const r of recs) map.set(r.id, r);
  D[store] = [...map.values()]; emit();
}
export async function del(store, id, note) {
  if (SH && store === 'expenses') return submit({ t: 'expense.delete', id });
  await tx([store, 'audit'], 'readwrite', (t) => { t.objectStore(store).delete(id); t.objectStore('audit').add({ at: new Date().toISOString(), by: D.user, store, id, changed: ['(silindi)'], note: note ?? null }); });
  D[store] = D[store].filter((x) => x.id !== id); emit();
}
/* ---------- Elle girilen reklam harcamaları (herkes için ortak) ----------
   Kayıt: { id, platform, month: 'YYYY-AA', amount } ya da { id, platform, from, to, amount }. Ortak kayıt yoksa bu tarayıcıda saklanır. */
const isSpend = (x) => x?.kind === 'adspend';
export const adSpends = () => (SH ? D.adsManual : D.ads.filter(isSpend));
const slimSpend = (e) => (e.month ? { platform: e.platform, month: e.month, amount: +e.amount } : { platform: e.platform, from: e.from, to: e.to ?? e.from, amount: +e.amount });
export async function saveAdSpend(e) {
  const id = e.id ?? uid('a_');
  if (SH) { await submit({ t: 'adspend.upsert', id, data: slimSpend(e) }); return id; }
  await put('ads', { id, kind: 'adspend', ...slimSpend(e) }, 'reklam harcaması'); return id;
}
export async function deleteAdSpend(id) { if (SH) return submit({ t: 'adspend.delete', id }); return del('ads', id, 'reklam harcaması'); }
// Kârlılık ve raporlarda kullanılacak dolar kuru: canlı ya da elle belirlenen (herkes için ortak)
export async function setUsd(mode, rate) { const usd = { mode: mode === 'manual' && rate > 0 ? 'manual' : 'live', rate: rate > 0 ? rate : D.meta.usd?.rate ?? null }; if (SH) return submit({ t: 'setting.set', data: { usd } }); return setMeta('usd', usd); }
export async function setMeta(k, v) {
  if (SH && k === 'adBudget') return submit({ t: 'setting.set', data: { adBudget: v } }); await tx(['meta', 'audit'], 'readwrite', (t) => { t.objectStore('meta').put({ k, v }); t.objectStore('audit').add({ at: new Date().toISOString(), by: D.user, store: 'meta', id: k, changed: [k], note: null }); }); D.meta[k] = v; emit(); }
export async function auditLog(limit = 200) { const db = await open(); const all = await reqP(db.transaction('audit').objectStore('audit').getAll()); return all.slice(-limit).reverse(); }
// Yedek: tüm veriyi tek JSON dosyasına alır / dosyadan geri yükler
export async function exportAll() { return { app: 'sina-yonetim', version: VERSION, exportedAt: new Date().toISOString(), orders: D.orders, ads: D.ads, expenses: D.expenses, meta: D.meta }; }
export async function importAll(json) {
  if (json?.app !== 'sina-yonetim') throw new Error('Bu dosya bir Yönetim Paneli yedeği değil.');
  if (SH) return submit({ t: 'expense.batch', data: { items: (json.expenses ?? []).map(slim).filter((e) => e.id && e.category && e.month && e.amount > 0) } }); // ortak kipte yedekteki giderler ortak kayda eklenir
  const keep = D.ads.filter(isSpend); // elle girilen reklam harcamaları gider yedeğiyle silinmez (yedekte aynı kayıt varsa yedekteki kullanılır)
  await tx(['orders', 'ads', 'expenses', 'meta', 'audit'], 'readwrite', (t) => {
    for (const s of ['orders', 'ads', 'expenses']) { const os = t.objectStore(s); os.clear(); for (const r of json[s] ?? []) os.put(r); }
    const ads = t.objectStore('ads'), had = new Set((json.ads ?? []).map((r) => r?.id)); for (const r of keep) if (!had.has(r.id)) ads.put(r);
    const m = t.objectStore('meta'); m.clear(); for (const [k, v] of Object.entries(json.meta ?? {})) m.put({ k, v });
    t.objectStore('audit').add({ at: new Date().toISOString(), by: D.user, store: '*', id: null, changed: ['yedekten geri yükleme'], note: json.exportedAt });
  });
  await init(D.user); emit();
}
