// Yönetim Paneli veri katmanı. Şu an veriler bu tarayıcıda (IndexedDB) saklanır; arayüz yalnızca bu dosyadaki
// işlevleri kullanır, böylece ileride ortak bir veritabanına (ör. Supabase) geçiş tek dosyada yapılır.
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
  const labels = { ...(SH.labels ?? {}) };
  for (const o of pend()) if (o.t === 'label.batch') for (const it of o.data.items) { if (it.v == null) delete labels[it.k]; else labels[it.k] = it.v; }
  for (const [k, v] of Object.entries(lq)) { if (v == null) delete labels[k]; else labels[k] = v; }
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
async function submit(op) {
  const full = { id: 'x', ...op, by: D.user }, { repo, token, branch } = SH.publish;
  const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/pazar-kayit.yml/dispatches`, { method: 'POST', headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' }, body: JSON.stringify({ ref: branch, inputs: { islem: JSON.stringify(full) } }) });
  if (!r.ok) throw new Error('Kaydedilemedi (HTTP ' + r.status + '). Bağlantınızı kontrol edip yeniden deneyin.');
  try { localStorage.setItem(PEND, JSON.stringify([...pend(), { ...full, at: new Date().toISOString() }])); } catch {}
  applyShared(); emit();
}
export function refreshShared({ generatedAt, expenses, settings, labels, adsManual }) { if (!SH) return; SH.gen = generatedAt; SH.expenses = expenses ?? []; SH.settings = settings ?? {}; SH.labels = labels ?? {}; SH.adsManual = Array.isArray(adsManual) ? adsManual : []; applyShared(); emit(); }
// Barkod etiket: art arda girilen değerler birkaç saniye biriktirilip tek kayıt olarak gönderilir
let lq = {}, lqT = null;
export const labelsPending = () => Object.keys(lq).length;
export async function flushLabels() { clearTimeout(lqT); lqT = null; const items = Object.entries(lq).map(([k, v]) => ({ k, v })); if (!items.length || !SH) return; const sent = lq; lq = {}; try { await submit({ t: 'label.batch', data: { items } }); } catch (e) { lq = { ...sent, ...lq }; applyShared(); emit(); throw e; } }
export function setLabel(k, v) { if (!SH) throw new Error('Ortak kayıt altyapısı kurulu değil.'); lq[k] = v; D.labels = { ...D.labels }; if (v == null) delete D.labels[k]; else D.labels[k] = v; clearTimeout(lqT); lqT = setTimeout(() => flushLabels().catch(() => {}), 4000); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden && Object.keys(lq).length) flushLabels().catch(() => {}); });
const slim = (e) => ({ id: e.id, category: e.category, month: e.month ?? e.date?.slice(0, 7), amount: e.amount ?? e.net ?? e.gross });

export async function init(user, shared) {
  D.user = user;
  const db = await open();
  for (const s of ['orders', 'ads', 'expenses']) D[s] = await reqP(db.transaction(s).objectStore(s).getAll());
  D.meta = Object.fromEntries((await reqP(db.transaction('meta').objectStore('meta').getAll())).map((m) => [m.k, m.v]));
  if (shared?.publish) {
    const local = D.expenses, localBudget = D.meta.adBudget;
    SH = { publish: shared.publish, gen: shared.generatedAt, expenses: shared.expenses ?? [], settings: shared.settings ?? {}, labels: shared.labels ?? {}, adsManual: Array.isArray(shared.adsManual) ? shared.adsManual : [] };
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
