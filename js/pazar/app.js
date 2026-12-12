// Pazarlama İstihbaratı: rakip markalar, reklam kütüphanesi, ana sayfa ve fiyat/kampanya izleme.
// İlke: her veri kaynağıyla birlikte gösterilir; olmayan veri sıfır ya da tahminle doldurulmaz.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Hata metnindeki Google Cloud Console bağlantıları tıklanabilir olur (metin önce kaçırılır; yalnızca bu alan adı bağlantıya çevrilir)
const linkify = (s) => esc(s).replace(/https:\/\/console\.cloud\.google\.com\/[\w\/.\-]*[\w\/\-](?:\?[\w=%.\-]*[\w=%\-])?/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/\?.*$/, '')}</a>`);
const ic = (id) => `<svg class="ic"><use href="#${id}"/></svg>`;
const opt = (list, cur, all) => (all != null ? `<option value="">${all}</option>` : '') + list.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
const low = (s) => String(s ?? '').toLocaleLowerCase('tr-TR');
const dTR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('.') : '—');
const when = (at) => (at ? new Date(at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const num = (n) => (n == null ? '—' : n.toLocaleString('tr-TR'));
const pct = (n, d = 0) => (n == null || !Number.isFinite(n) ? '—' : '%' + n.toLocaleString('tr-TR', { maximumFractionDigits: d }));
const tl = (n) => (n == null ? '—' : Math.round(n).toLocaleString('tr-TR') + ' ₺');
const fixUrl = (v) => { const t = String(v ?? '').trim(); if (!t) return ''; try { const u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; } };
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const todayISO = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);

export const TITLES = { genel: ['Dijital Akış', 'Rakiplerin son dijital pazarlama adımları'], markalar: ['Rakip Markalar', 'Takip edilen markalar ve bağlı kaynaklar'], reklamlar: ['Reklam Kütüphanesi', 'Google reklamları (otomatik) ve kaydedilen reklamlar'], sosyal: ['Sosyal Medya', 'Instagram ve YouTube: hesap büyümesi, paylaşım sıklığı ve içerikler'], web: ['Web ve SEO', 'Ana sayfa değişiklikleri'], karsilastir: ['Rakip Karşılaştırma', 'Dijital faaliyet, yan yana'], firsatlar: ['Trend ve Fırsatlar', 'Veriden türetilen çıkarımlar'], kaynaklar: ['Veri Kaynakları', 'Hangi veri nereden geliyor'], menu: ['Diğer', 'Pazarlama İstihbaratı'] };
const TABS = ['genel', 'reklamlar', 'sosyal', 'markalar', 'menu'];
const PLATFORMS = ['Meta (Instagram / Facebook)', 'Google / YouTube', 'TikTok', 'Diğer'], FORMATS = ['Görsel', 'Video', 'Carousel', 'Hikâye / Reels', 'Arama', 'Diğer'], AD_STATUS = ['Aktif', 'Yayından kalktı', 'Bilinmiyor'];
// Veri sınıfı etiketleri (her verinin kaynağı görünür)
const SRC = { site: ['Web sitesi', 'pos'], goog: ['Google şeffaflık verisi', 'pos'], yt: ['YouTube', 'pos'], ig: ['Instagram · organik', 'pos'], cat: ['Fiyat takibi', 'pos'], man: ['Elle eklendi', 'acc'], rule: ['Kural tabanlı çıkarım', 'warn'], none: ['Erişilemiyor', ''] };
const src = (k, extra = '') => `<span class="tag ${SRC[k][1]}" title="Veri sınıfı">${SRC[k][0]}${extra ? ' · ' + extra : ''}</span>`;
let H = null, D = { brands: [], ads: [], web: {}, google: null, youtube: null, instagram: null }, GEN = null;
const F = { ad: { q: '', brand: '', format: '', src: '', fav: false, fresh: false }, soc: { brand: '', net: '', type: '', days: '90', sort: 'new', fresh: false, lim: 48, m: 'igf', hm: '' }, web: '', cmp: null, feed: '' };

/* ---------- Bekleyen kayıtlar: panelden yapılan değişiklik 1–2 dakikada herkese yayılır; o zamana kadar bu tarayıcıda görünür ---------- */
const PEND = 'sp_pazar_pend';
const pend = () => { try { return JSON.parse(localStorage.getItem(PEND) ?? '[]').filter((o) => !GEN || o.at > GEN); } catch { return []; } };
function merged(kind) {
  const list = (kind === 'brand' ? D.brands : D.ads).map((x) => ({ ...x }));
  for (const o of pend()) { if (!o.t.startsWith(kind + '.')) continue; const i = list.findIndex((x) => x.id === o.id);
    if (o.t.endsWith('.delete')) { if (i >= 0) list.splice(i, 1); } else if (o.t === 'brand.archive') { if (i >= 0) { list[i].archived = !!o.data.archived; list[i]._pending = true; } }
    else if (i >= 0) list[i] = { ...list[i], ...o.data, _pending: true }; else list.push({ id: o.id, ...o.data, kind: 'manual', since: todayISO(), _pending: true }); }
  return list;
}
// Marka kartında hesap yerine "-" yazılırsa o hesap takip edilmez (sitedeki bağlantıya da dönülmez)
const OFF = (v) => String(v ?? '').trim() === '-';
const brands = (all) => merged('brand').filter((b) => all || !b.archived).map((b) => { const soc = D.web[b.id]?.current?.social ?? {}, igOff = OFF(b.instagram), ytOff = OFF(b.youtube); return { ...b, instagram: igOff ? '' : b.instagram || soc.instagram || '', youtube: ytOff ? '' : b.youtube || (soc.youtube ? 'https://www.youtube.com/' + soc.youtube : ''), _auto: !b.instagram && !!soc.instagram, _igOff: igOff, _ytOff: ytOff }; });
const rivals = () => brands().filter((b) => !b.self);
const bname = (id) => merged('brand').find((b) => b.id === id)?.name ?? id;
const ads = () => merged('ad');
async function submit(op) {
  if (!H.publish) throw new Error('Kayıt altyapısı kurulu değil (UPLOAD_TOKEN).');
  const data = op.data ? { ...op.data } : undefined; for (const k of ['web', 'metaLibrary', 'googleAds', 'url', 'media', 'source']) if (data && k in data) data[k] = fixUrl(data[k]); // adresler kaydedilmeden önce düzeltilir; geçersizse boş bırakılır
  const full = { ...op, ...(data ? { data } : {}), by: H.user };
  const { repo, token, branch } = H.publish;
  const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/pazar-kayit.yml/dispatches`, { method: 'POST', headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' }, body: JSON.stringify({ ref: branch, inputs: { islem: JSON.stringify(full) } }) });
  if (!r.ok) throw new Error('Kaydedilemedi (HTTP ' + r.status + ').');
  try { localStorage.setItem(PEND, JSON.stringify([...pend(), { ...full, at: new Date().toISOString() }])); } catch {}
}
const refreshBtn = () => `<button class="btn" data-refresh${H.publish ? '' : ' disabled'} title="Tüm kaynakları şimdi yeniden çeker">Şimdi güncelle</button>`;
function bindRefresh(view) { $$('[data-refresh]', view).forEach((b) => (b.onclick = async () => { b.disabled = true; b.textContent = 'Başlatılıyor…'; try { const { repo, token, branch } = H.publish; const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/gunluk-guncelleme.yml/dispatches`, { method: 'POST', headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' }, body: JSON.stringify({ ref: branch }) }); if (!r.ok) throw new Error('HTTP ' + r.status); b.textContent = 'Başlatıldı'; H.toast('Güncelleme başlatıldı. Yaklaşık 7 dakika sonra sayfayı yenileyin.'); } catch (e) { b.disabled = false; b.textContent = 'Şimdi güncelle'; H.toast(`Başlatılamadı (${e.message}).`, 'err'); } })); }
const pendNote = () => (pend().length ? `<div class="note">${pend().length} değişiklik kaydedildi ve yayınlanıyor; ekip arkadaşlarınız bir iki dakika içinde görür.</div>` : '');

/* ---------- Türetilmiş veri ---------- */
const since = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
// Kaynak durumu, tüm sayfalarda aynı ölçüyle: off bağlı değil · wait bağlı, ilk veri bekleniyor · err hiç veri yok, hata var ·
// fail veri var ama son deneme başarısız · stale veri beklenen yenileme süresini aştı · ok. Dosyanın var olması yetmez (izin eksikse yalnızca hata kaydı olur).
const dataAt = (o) => (!o ? null : o === D.google ? o.at ?? null : Object.values(o.brands ?? {}).map((r) => r?.series?.at(-1)?.[0]).filter(Boolean).sort().at(-1) ?? null);
const hasData = (o) => !!dataAt(o);
const ageD = (at) => (Date.now() - Date.parse(at)) / 864e5;
const maxAge = (o) => (o === D.google ? Math.min(+o.every || 1, 31) : 1) + 1.5; // Google büyük sorguyu birkaç günde bir yeniler
// paused: Google sorgusu yönetici ayarıyla kapatıldı (BQ_MONTH_GB = 0); varsa önceki veri gösterilir ama yenilenmez
const srcState = (o) => {
  if (!o) return 'off'; if (o === D.google && o.hold === 'off') return 'paused';
  const at = dataAt(o); if (!at) return o.error ? 'err' : 'wait'; if (o.error) return 'fail';
  return ageD(at) > maxAge(o) ? 'stale' : 'ok';
};
const ST_TXT = { off: 'bağlı değil', wait: 'ilk veri bekleniyor', err: 'hata', fail: 'son deneme başarısız', stale: 'güncel değil', paused: 'kapalı' };
// Google verisi neden bekleniyor (kurulum tamam; sorgu bilerek çalıştırılmadı ya da sürüyor): [Veri Kaynakları etiketi, kısa yazı]
const HOLD = { budget: ['Bekliyor · aylık sınır', 'aylık sınır doldu'], running: ['Sorgu sürüyor', 'sorgu sürüyor'], busy: ['Bekliyor · başka sorgu sürüyor', 'başka bir sorgu sürüyor'] };
const stTxt = (o, s) => (s === 'wait' && HOLD[o?.hold] ? HOLD[o.hold][1] : ST_TXT[s]);
const gAds = (b) => D.google?.brands?.[b.id]?.ads ?? null;          // null = bu marka için Google verisi yok
// "Son 7 gün" gibi bugüne göre Google sayımları yalnızca veri yeterince yeniyse yapılır (son deneme başarısız olsa bile veri yeniyse);
// eski veride bugüne göre sayım "0 aktif / rekabet boşluğu" gibi yanlış sonuç verir, bu yüzden bilinmez sayılır (sosyal verideki okRec ile aynı ilke).
const gFresh = () => !!D.google?.at && ageD(D.google.at) <= maxAge(D.google);
const gActive = (b) => (gAds(b) ?? []).filter((a) => a.last && a.last >= since(7));
const ptMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' }).format(Date.now()); // Google'ın fatura ayı
const yt = (b) => (b?._ytOff ? null : D.youtube?.brands?.[b.id] ?? null);
const ig = (b) => (b?._igOff ? null : D.instagram?.brands?.[b.id] ?? null);
const FMT = { VIDEO: 'Video', IMAGE: 'Görsel', TEXT: 'Metin' };
const durTR = (d) => { const m = String(d ?? '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (m[1] ? m[1] + ':' + String(m[2] ?? 0).padStart(2, '0') : m[2] ?? '0') + ':' + String(m[3] ?? 0).padStart(2, '0') : ''; };
// Tüm kaynaklardan tek akış: her kayıt hangi markanın, hangi kanalda, ne zaman, ne yaptığı
function feed(days = 60) {
  const lim = since(days), out = [];
  for (const b of rivals()) {
    for (const a of gAds(b) ?? []) if ((a.first ?? '') >= lim) out.push({ at: a.first, b, k: 'goog', kind: 'Google reklamı', t: `${FMT[a.format] ?? a.format ?? 'Reklam'} reklam yayına girdi`, sub: a.topic, href: a.url, fmt: a.format });
    for (const v of yt(b)?.videos ?? []) if ((v.at ?? '') >= lim) out.push({ at: v.at, b, k: 'yt', kind: 'YouTube', t: v.title, img: v.thumb ?? ytThumb(v), yt: v.id, sub: v.views != null ? num(v.views) + ' izlenme' : '' });
    for (const p of ig(b)?.posts ?? []) if ((p.at ?? '') >= lim) out.push({ at: p.at, b, k: 'ig', kind: 'Instagram ' + p.type, t: (p.text || p.type).slice(0, 110), img: p.img, vid: p.video, href: p.url, sub: p.likes != null ? num(p.likes) + ' beğeni' : '' });
    for (const c of webOf(b)?.changes ?? []) if (c.at.slice(0, 10) >= lim) out.push({ at: c.at, b, k: 'site', kind: 'Web sitesi', t: `Ana sayfada ${low(c.label)} değişti`, img: c.field === 'banners' ? c.after?.[0]?.src : null, go: '#/p/web' });
  }
  for (const a of ads()) { const at = a.firstSeen ?? a.createdAt; if (at && at.slice(0, 10) >= lim) { const b = rivals().find((x) => x.id === a.brand); if (b) out.push({ at, b, k: 'man', kind: (a.platform ?? 'Reklam').split(' ')[0] + ' reklamı', t: a.title || (a.text ?? '').slice(0, 110) || 'Kaydedilen reklam', img: a.media, aid: a.id }); } }
  return out.sort((x, y) => (String(x.at) < String(y.at) ? 1 : -1));
}
const feedCard = (f) => `<div class="pz-fc"${f.aid ? ` data-aid="${esc(f.aid)}" tabindex="0" role="button"` : ''}>${f.yt ? `<button class="pz-fm play" data-yt="${esc(f.yt)}" aria-label="Videoyu oynat"><img loading="lazy" src="${esc(f.img ?? '')}" alt=""></button>` : f.vid ? `<div class="pz-fm"><video controls preload="none" playsinline poster="${esc(f.img ?? '')}" src="${esc(f.vid)}"></video></div>` : f.img ? `<div class="pz-fm"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(f.img)}" alt="" onerror="this.parentElement.remove()"></div>` : `<div class="pz-fm none">${ic(f.k === 'goog' ? 'i-mega' : 'i-doc')}<span>${esc(f.fmt ? FMT[f.fmt] ?? f.fmt : f.kind)}</span></div>`}
  <div class="pz-fb"><div class="pz-ft"><b>${esc(f.b.name)}</b><span class="num muted">${dTR(f.at)}</span></div><div class="pz-fh">${esc(f.t)}</div><div class="pz-chips">${f.fresh ? '<span class="tag acc">Yeni</span>' : ''}${f.b.self ? '<span class="tag">Siz</span>' : ''}${src(f.k)}${f.sub ? `<span class="small muted">${esc(f.sub)}</span>` : ''}</div>${f.href ? `<a class="btn small" href="${esc(f.href)}" target="_blank" rel="noopener noreferrer">${{ goog: 'Reklamı Google\'da izle ↗', yt: 'YouTube\'da aç ↗', ig: 'Instagram\'da aç ↗' }[f.k] ?? 'Kaynakta aç ↗'}</a>` : f.go ? `<a class="btn small" href="${f.go}" data-web="${esc(f.b.id)}">Önce / sonra</a>` : ''}</div></div>`;
const webOf = (b) => D.web[b.id] ?? null;
const WEB_ST = { ok: ['İzleniyor', 'pos'], blocked: ['Site izin vermiyor', 'neg'], robots: ['robots.txt izin vermiyor', 'neg'], error: ['Ulaşılamadı', 'warn'] };
const webTag = (b) => { const w = webOf(b); return !b.web ? '<span class="tag">Web adresi girilmedi</span>' : !w ? '<span class="tag warn">İlk okuma bekleniyor</span>' : `<span class="tag ${WEB_ST[w.status]?.[1] ?? ''}">${WEB_ST[w.status]?.[0] ?? w.status}</span>`; };
const changes = (sinceDays = 3650) => { const lim = new Date(Date.now() - sinceDays * 864e5).toISOString(); return brands().flatMap((b) => (webOf(b)?.changes ?? []).filter((c) => c.at >= lim).map((c) => ({ ...c, brand: b }))).sort((a, b) => (a.at < b.at ? 1 : -1)); };
const advId = (b) => String(b.googleAds ?? '').match(/AR\d{10,}/)?.[0] ?? null;
const handle = (v) => String(v ?? '').replace(/^https?:\/\/(www\.)?(instagram|facebook|tiktok|youtube)\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
// Resmî kamu kütüphanelerinde markayı açan bağlantılar (veri çekilmez, kullanıcı kaynağı kendisi inceler)
const libLinks = (b) => [
  ['Meta Reklam Kütüphanesi', b.metaLibrary || `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=TR&q=${encodeURIComponent(b.name)}&search_type=keyword_unordered`],
  ['Google Reklam Şeffaflık Merkezi', advId(b) ? `https://adstransparency.google.com/advertiser/${advId(b)}?region=TR` : b.web ? `https://adstransparency.google.com/?region=TR&domain=${encodeURIComponent(hostOf(b.web))}` : null],
  ['TikTok Creative Center', 'https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/tr'],
  b.instagram ? ['Instagram', 'https://www.instagram.com/' + handle(b.instagram)] : null, b.web ? ['Web sitesi', b.web] : null,
].filter((x) => x && x[1]);
const fieldVal = (f, v) => (f === 'banners' ? `<div class="pz-thumbs">${(v ?? []).slice(0, 6).map((x) => `<a href="${esc(x.src)}" target="_blank" rel="noopener noreferrer"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(x.src)}" alt="${esc(x.alt)}"></a>`).join('') || '<span class="muted small">Görsel yok</span>'}</div>` : Array.isArray(v) ? (v.length ? `<div class="pz-chips">${v.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : '<span class="muted small">Yok</span>') : esc(v || '—'));
// Kural tabanlı çıkarımlar: yalnızca eldeki gerçek veriden, dayanağıyla birlikte
function insights() {
  const out = [], R = rivals(), d30 = since(30), d7 = since(7);
  for (const b of R) {
    const g = gAds(b), y = yt(b), i = ig(b), w = webOf(b);
    if (g && gFresh()) { const fresh = g.filter((a) => (a.first ?? '') >= d7), act = gActive(b), vid = act.filter((a) => a.format === 'VIDEO').length;
      if (fresh.length >= 3) out.push({ pri: 1, title: `${b.name} son 7 günde ${fresh.length} yeni Google reklamı yayına aldı`, why: `Biçim dağılımı: ${Object.entries(fresh.reduce((m, a) => ((m[FMT[a.format] ?? a.format] = (m[FMT[a.format] ?? a.format] ?? 0) + 1), m), {})).map(([k, n]) => `${n} ${low(k)}`).join(', ')}.`, act: 'Reklam Kütüphanesi\'nde "Yeni" süzgeciyle açıp kreatifleri inceleyin.', dept: 'Pazarlama', src: 'goog' });
      if (act.length >= 5 && vid / act.length >= 0.5) out.push({ pri: 2, title: `${b.name} aktif Google reklamlarının ${pct((vid / act.length) * 100)} kadarı video`, why: `Son 7 günde gösterilen ${act.length} reklamın ${vid} tanesi video.`, act: 'Video kreatif üretim sıklığınızı karşılaştırın.', dept: 'Kreatif', src: 'goog' });
      if (g.length && !act.length) out.push({ pri: 3, title: `${b.name} için son 7 günde gösterilen Google reklamı görünmüyor`, why: `Kayıtlı ${g.length} reklamın son gösterim tarihi ${dTR(g[0]?.last)}. Veri gecikmeli olabilir.`, act: 'Arama ve alışveriş kampanyalarında rekabet boşluğu olabilir; doğrulayın.', dept: 'Pazarlama', src: 'goog' }); }
    if (y?.videos?.length && okRec(y)) { const n = y.videos.filter((v) => v.at.slice(0, 10) >= d30); if (n.length >= 3) out.push({ pri: 2, title: `${b.name} son 30 günde YouTube'a ${n.length} video yükledi`, why: `En çok izlenen: "${n.slice().sort((a, c) => (c.views ?? 0) - (a.views ?? 0))[0].title}".`, act: 'Sosyal Medya sayfasında videoları izleyin.', dept: 'Kreatif', src: 'yt' }); }
    if (i?.posts?.length && okRec(i)) { const n = i.posts.filter((p) => p.at.slice(0, 10) >= d30), reels = n.filter((p) => p.type === 'Reels' || p.type === 'Video').length; if (n.length >= 8) out.push({ pri: 3, title: `${b.name} son 30 günde Instagram'da ${n.length} gönderi paylaştı`, why: `${reels} tanesi video/Reels. Organik paylaşımdır; reklam verisi değildir.`, act: 'İçerik takviminizi karşılaştırın.', dept: 'Sosyal medya', src: 'ig' }); }
    const rc = (w?.changes ?? []).filter((c) => c.at.slice(0, 10) >= d7 && (c.field === 'banners' || c.field === 'msgs'));
    if (rc.length) out.push({ pri: 2, title: `${b.name} son 7 günde ana sayfa kampanya alanını değiştirdi`, why: `${rc.length} değişiklik (${[...new Set(rc.map((c) => c.label))].join(', ')}).`, act: 'Web ve SEO sayfasında önce/sonra karşılaştırmasına bakın.', dept: 'Pazarlama', src: 'site' });
  }
  // Sosyal medya: takipçi büyümesi, etkileşim oranı ve kendi paylaşım sıklığınız (kendi markanız dahil, en az 7 günlük ölçümle)
  const SS = sosList().map((b) => ({ b, s: socStats(b) })), med = (a) => { const v = [...a].sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  // Büyüme herkes için aynı gün aralığında karşılaştırılır (en kısa ortak geçmiş, en çok 30 gün; en az 7 gün)
  const g0 = SS.filter((x) => x.s.iOk && x.s.igD?.pct != null && x.s.igD.span >= 7), gw = Math.min(30, ...g0.map((x) => x.s.igD.span));
  const grow = g0.map((x) => ({ ...x, g: sDelta(ig(x.b)?.series, 1, gw) })).filter((x) => x.g?.pct != null && x.g.span >= 7).sort((a, c) => c.g.pct - a.g.pct);
  if (grow.length >= 2) out.push({ pri: grow[0].b.self ? 3 : 2, title: `Instagram takipçi büyümesinde ${grow[0].b.self ? 'öndesiniz' : grow[0].b.name + ' önde'}: ${spct(grow[0].g.pct)} (${grow[0].g.span} günde ${grow[0].g.d > 0 ? '+' : ''}${num(grow[0].g.d)})`, why: grow.map((x) => `${x.b.name} ${spct(x.g.pct)}`).join(', ') + `. Günlük takipçi ölçümlerinden, herkes için son ${gw} gün.`, act: grow[0].b.self ? 'Büyümeyi getiren içerikleri Sosyal Medya sayfasında "Etkileşim oranı" sıralamasıyla bulun ve tekrarlayın.' : `Sosyal Medya sayfasında ${grow[0].b.name} süzgeciyle son 30 günün öne çıkan içeriklerine bakın.`, dept: 'Sosyal medya', src: 'ig' });
  const er = SS.filter((x) => x.s.igR != null && x.s.igN >= 4).sort((a, c) => c.s.igR - a.s.igR);
  if (er.length >= 2) out.push({ pri: 3, title: `Instagram etkileşim oranında ${er[0].b.self ? 'öndesiniz' : er[0].b.name + ' önde'} (${pct(er[0].s.igR, 2)})`, why: er.map((x) => `${x.b.name} ${pct(x.s.igR, 2)}`).join(', ') + '. Son 30 günde en az 4 gönderisi olan hesaplar; oran = gönderi başına (beğeni + yorum) ÷ takipçi.', act: 'Öne çıkan içeriklerin türünü (Reels, carousel) ve konusunu kendi takviminizle karşılaştırın.', dept: 'Sosyal medya', src: 'ig' });
  const me = SS.find((x) => x.b.self), rv = SS.filter((x) => !x.b.self && x.s.igN != null).map((x) => x.s.igN);
  if (me?.s.igN != null && rv.length >= 2 && med(rv) >= 4 && me.s.igN < med(rv) * 0.6) out.push({ pri: 2, title: `Instagram'da rakiplerden seyrek paylaşıyorsunuz: son 30 günde ${me.s.igN} gönderi (rakiplerin ortancası ${num(med(rv))})`, why: SS.filter((x) => x.s.igN != null).map((x) => `${x.b.name} ${x.s.igN}`).join(', ') + '.', act: 'Haftalık paylaşım sıklığı tablosunda rakiplerin ritmine bakıp içerik takvimini sıklaştırın.', dept: 'Sosyal medya', src: 'ig' });
  return out.sort((a, b) => a.pri - b.pri);
}

/* ---------- Sosyal medya: ölçümler ve takip ---------- */
// Kendi markanız (Siz) dahil tüm markalar; seriler günde bir ölçümdür: Instagram [tarih, takipçi, gönderi, takip edilen], YouTube [tarih, abone, video, toplam izlenme]
const ytThumb = (v) => `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`;
const sosList = () => { const all = brands(); return [...all.filter((b) => b.self), ...all.filter((b) => !b.self)]; };
const BCOL = { sina: '--accent', zen: '--zen', blue: '--blue', ddiamond: '--dd-line', lizay: '--lizay', atasay: '--atasay' };
const shortN = (n) => (n == null ? '—' : Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' Mn' : Math.abs(n) >= 1e4 ? (n / 1e3).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' B' : Math.round(n).toLocaleString('tr-TR'));
const spct = (n) => (n == null || !Number.isFinite(n) ? '' : (n > 0 ? '+' : n < 0 ? '−' : '') + '%' + Math.abs(n).toLocaleString('tr-TR', { maximumFractionDigits: 1 }));
const locDay = (iso) => new Date(Date.parse(iso) + 3 * 3600e3).toISOString().slice(0, 10);
// Son başarılı okuma 3 günden eskiyse (hata, kota, anahtar sorunu) "son 30 gün" gibi bugüne göre sayımlar bilinmez sayılır, sıfır gösterilmez
const okRec = (r) => !!r?.at && Date.now() - Date.parse(r.at) < 3 * 864e5;
const readDay = (r) => (r?.at ? locDay(r.at) : null);
const monday = (day) => { const d = Date.parse(day + 'T00:00:00Z'); return new Date(d - ((new Date(d).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };
// Değişim: son ölçüm ile ondan 30 gün önceki (geçmiş daha kısaysa ilk) ölçüm arasındaki fark; tek ölçümde hesaplanmaz. Gerçek gün sayısı (span) ayrıca gösterilir
function sDelta(s, col, days = 30) {
  const pts = (s ?? []).filter((r) => r[col] != null); if (pts.length < 2) return null;
  const last = pts.at(-1), lim = new Date(Date.parse(last[0]) - days * 864e5).toISOString().slice(0, 10), base = [...pts].reverse().find((r) => r[0] <= lim) ?? pts[0]; if (base === last) return null;
  return { d: last[col] - base[col], pct: base[col] ? ((last[col] - base[col]) / base[col]) * 100 : null, span: Math.round((Date.parse(last[0]) - Date.parse(base[0])) / 864e5), from: base[0] };
}
const deltaHtml = (x) => (!x ? '<span class="muted small" title="Değişim, ikinci günlük ölçümden itibaren hesaplanır">birikiyor</span>' : `<span class="delta ${x.d > 0 ? 'up' : x.d < 0 ? 'down' : 'flat'}" title="${dTR(x.from)} tarihindeki ölçüme göre">${x.d > 0 ? '+' : x.d < 0 ? '−' : ''}${num(Math.abs(x.d))}${x.pct != null ? ' · ' + spct(x.pct) : ''}</span>${x.span < 28 || x.span > 32 ? ` <span class="muted small">${x.span} gün</span>` : ''}`);
function socStats(b) {
  const i = ig(b), y = yt(b), d30 = since(30), day = (x) => String(x.at ?? '').slice(0, 10), iOk = !!i?.username && okRec(i), yOk = !!y?.channel && okRec(y);
  const p30 = (i?.posts ?? []).filter((p) => day(p) >= d30), e = p30.filter((p) => p.likes != null), eAvg = iOk && e.length ? e.reduce((t, p) => t + p.likes + (p.comments ?? 0), 0) / e.length : null;
  const v30 = (y?.videos ?? []).filter((v) => day(v) >= d30), vv = v30.filter((v) => v.views != null);
  return { iOk, yOk, igF: i?.followers ?? null, igD: sDelta(i?.series, 1), igN: iOk ? p30.length : null, igE: eAvg, igR: eAvg != null && i?.followers ? (eAvg / i.followers) * 100 : null,
    ytS: y?.channel?.subs ?? null, ytD: sDelta(y?.series, 1), ytN: yOk ? v30.length : null, ytV: yOk && vv.length ? vv.reduce((t, v) => t + v.views, 0) / vv.length : null };
}
const rateOf = (n, base) => (n != null && base ? (n / base) * 100 : null);
function socItems() {
  const out = [], d3 = since(3);
  for (const b of sosList()) {
    const y = yt(b), i = ig(b);
    for (const v of y?.videos ?? []) out.push({ at: v.at, b, k: 'yt', kind: 'YouTube', type: 'YouTube videosu', t: v.title, img: v.thumb ?? ytThumb(v), yt: v.id, href: 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id), abs: v.views, rate: rateOf(v.views, y.channel?.subs), fresh: String(v.at) >= d3,
      sub: [v.views != null && num(v.views) + ' izlenme', v.likes != null && num(v.likes) + ' beğeni', v.comments != null && num(v.comments) + ' yorum', durTR(v.dur)].filter(Boolean).join(' · ') });
    for (const p of i?.posts ?? []) { const e = p.likes != null ? p.likes + (p.comments ?? 0) : null;
      out.push({ at: p.at, b, k: 'ig', kind: 'Instagram ' + p.type, type: p.type, t: (p.text || p.type).slice(0, 140), img: p.img, vid: p.video, href: p.url, abs: e, rate: rateOf(e, i.followers), fresh: String(p.at) >= d3, tags: p.tags,
        sub: [p.likes != null ? num(p.likes) + ' beğeni' : 'beğeni sayısı gizli', p.comments != null && num(p.comments) + ' yorum'].filter(Boolean).join(' · ') }); }
  }
  return out;
}
// Haftalık paylaşım sayısı (Pazartesi başlangıçlı, son 12 hafta, İstanbul saatiyle)
const plus6 = (w) => new Date(Date.parse(w + 'T00:00:00Z') + 6 * 864e5).toISOString().slice(0, 10);
function cadence(net) {
  const m0 = monday(todayISO()), weeks = Array.from({ length: 12 }, (_, k) => new Date(Date.parse(m0 + 'T00:00:00Z') - (11 - k) * 7 * 864e5).toISOString().slice(0, 10));
  // Marka başına en çok 200 içerik okunur: sınıra ulaşan kanalda okunan en eski içeriğin haftası ve öncesi bilinmez ("—", sıfır sayılmaz)
  const capFrom = (arr) => (arr?.length >= 200 ? locDay(arr.reduce((m, x) => (String(x.at) < m ? String(x.at) : m), '9')) : null);
  return { weeks, rows: sosList().map((b) => { const y = yt(b), i = ig(b), from = [net !== 'yt' && capFrom(i?.posts), net !== 'ig' && capFrom(y?.videos)].filter(Boolean).sort().at(-1) ?? null;
    // Son başarılı okumadan sonra kalan haftalar bilinmez (bu hafta, veri tazeyse "şu ana kadar" sayılır); "Hepsi"de en geç okunan ağ esas alınır
    const upto = [net !== 'yt' && i?.username && readDay(i), net !== 'ig' && y?.channel && readDay(y)].filter(Boolean).sort()[0] ?? null;
    const cnt = Object.fromEntries(weeks.map((w) => [w, from && w <= monday(from) ? { n: null, why: 'cap' } : !upto || !(plus6(w) <= upto || (w === m0 && upto >= since(2))) ? { n: null, why: 'read' } : { n: 0, by: {} }]));
    const add = (at, t) => { const c = cnt[monday(locDay(at))]; if (c && c.n != null) { c.n++; c.by[t] = (c.by[t] ?? 0) + 1; } };
    if (net !== 'yt') for (const p of i?.posts ?? []) add(p.at, p.type);
    if (net !== 'ig') for (const v of y?.videos ?? []) add(v.at, 'YouTube videosu');
    // "Hepsi" görünümünde ağlardan biri bu markada okunamıyorsa satır yalnızca okunabilen ağı sayar; satırda açıkça belirtilir
    const wantI = !!D.instagram && !b._igOff && (!!b.instagram || !!b.self), wantY = !!D.youtube && !b._ytOff && !!b.youtube;
    const only = !net && (wantI && !i?.username ? 'yalnızca YouTube' : wantY && !y?.channel ? 'yalnızca Instagram' : '');
    return { b, cnt, only, has: (net !== 'yt' && !!i?.username) || (net !== 'ig' && !!y?.channel) }; }).filter((r) => r.has) };
}
const TREND = { igf: ['Instagram takipçi', (b) => ig(b)?.series, 1], yts: ['YouTube abone', (b) => yt(b)?.series, 1], ytv: ['YouTube toplam izlenme', (b) => yt(b)?.series, 3] };
const socConn = () => [['Instagram', D.instagram, 'ig'], ['YouTube', D.youtube, 'yt']];
// Hesap durumu: hangi hesabın okunduğu, nasıl bulunduğu, son hata
const igAcct = (b) => `<span class="pz-acc">${igAcct0(b)}</span>`, ytAcct = (b) => `<span class="pz-acc">${ytAcct0(b)}</span>`;
const igAcct0 = (b) => { if (b._igOff) return '<span class="tag" title="Marka kartında Instagram alanına - yazılmış">Takip edilmiyor</span>'; const i = ig(b), h = handle(b.instagram) || (b.self ? i?.username ?? D.instagram?.me?.username : '') || '', link = (u) => `<a href="https://www.instagram.com/${esc(u)}/" target="_blank" rel="noopener noreferrer">@${esc(u)}</a>`;
  if (!D.instagram) return h ? `${link(h)} <span class="tag">Bağlantı bekleniyor</span>` : b.self ? '<span class="tag">Anahtar eklenince kendiliğinden bulunur</span>' : '<span class="tag warn">Hesap bulunamadı</span>';
  if (!h && !i?.username) return '<span class="tag warn">Hesap girilmedi</span>';
  const cur = i?.username && (!h || low(i.username) === low(h)); // girilen ad değiştiyse yeni hesap bir sonraki okumada gelir
  return `${link(h || i?.username)}${cur && i?.auto === 'token' ? ' <span class="tag">anahtardan bulundu</span>' : ''}${i?.error ? ` <span class="tag warn" title="${esc(i.error)}">Hata</span>` : cur ? ' <span class="tag pos">Okunuyor</span>' : ' <span class="tag">İlk okuma bekleniyor</span>'}`; };
const ytAcct0 = (b) => { if (b._ytOff) return '<span class="tag" title="Marka kartında YouTube alanına - yazılmış">Takip edilmiyor</span>'; const y = yt(b), u = fixUrl(b.youtube), path = u.replace(/^https?:\/\/(www\.)?youtube\.com\//i, ''), short = path.replace(/^channel\/(UC[\w-]{6})[\w-]+$/, 'kanal $1…'), link = u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(path)}">${esc(short)}</a>` : '';
  if (!D.youtube) return u ? `${link} <span class="tag">Bağlantı bekleniyor</span>` : '<span class="tag warn">Kanal bulunamadı</span>';
  if (!u && !y?.channel) return '<span class="tag warn">Kanal girilmedi</span>';
  const cur = y?.channel && (y.src === b.youtube || !u); // adres değiştiyse yeni kanal bir sonraki okumada çözülür
  return `${cur ? `<a href="https://www.youtube.com/channel/${esc(y.channel.id)}" target="_blank" rel="noopener noreferrer">${esc(y.channel.title)}</a>` : link}${cur && y.via === 'search' ? ' <span class="tag warn" title="Kanal, markanın sitesindeki eski adresten değil adla aramadan bulundu; doğru kanal olduğunu kontrol edin">Adla bulundu</span>' : ''}${y?.error ? ` <span class="tag warn" title="${esc(y.error)}">Hata</span>` : cur ? ' <span class="tag pos">Okunuyor</span>' : ' <span class="tag">İlk okuma bekleniyor</span>'}`; };

/* ---------- Sayfalar ---------- */
const pages = {
  genel(view) {
    const R = rivals(), all = feed(60), kinds = [['', 'Tümü'], ['goog', 'Google reklamları'], ['ig', 'Instagram'], ['yt', 'YouTube'], ['site', 'Web'], ['man', 'Kaydedilenler']].filter(([k]) => !k || all.some((f) => f.k === k));
    const list = all.filter((f) => !F.feed || f.k === F.feed), gConn = hasData(D.google), gF = gFresh(), sConn = hasData(D.instagram) || hasData(D.youtube), d7 = since(7);
    const bad = [['Google reklamları', D.google], ['Instagram', D.instagram], ['YouTube', D.youtube]].map(([n, o]) => [n, srcState(o), o]).filter(([, s]) => s !== 'ok');
    // Bağlı olmayan / hiç veri vermeyen kaynaklar: akışta onların içeriği yoktur. Akışta otomatik kaynaklardan hiç içerik yoksa genel uyarı, varsa yalnızca eksik kaynaklar adlandırılır
    const miss = bad.filter(([, s, o]) => ['off', 'err'].includes(s) || (s === 'wait' && !HOLD[o?.hold])), autoFeed = all.some((f) => ['goog', 'ig', 'yt'].includes(f.k));
    const ins = insights().slice(0, 3);
    view.innerHTML = `${pendNote()}
      <div class="grid g4"><div class="card kpi"><div class="l">Takip edilen rakip</div><div class="v num">${R.length}</div><div class="s">${R.map((b) => esc(b.name)).join(', ')}</div></div>
        <div class="card kpi"><div class="l">Aktif Google reklamı</div><div class="v num">${gConn && gF ? num(R.reduce((t, b) => t + gActive(b).length, 0)) : '—'}</div><div class="s">${gConn ? (gF ? `Son 7 günde gösterilen · ${R.reduce((t, b) => t + (gAds(b) ?? []).filter((a) => (a.first ?? '') >= d7).length, 0)} yeni${srcState(D.google) !== 'ok' ? ` · veri ${dTR(D.google.at)}` : ''}` : `Veri ${dTR(D.google.at)} tarihli; bugüne göre sayılamaz`) : D.google ? (D.google.hold === 'off' ? 'Google reklam sorgusu kapalı (BQ_MONTH_GB = 0)' : 'Google reklam verisi henüz gelmiyor') : 'Google reklamları bağlı değil'}</div></div>
        <div class="card kpi"><div class="l">Son 7 günde sosyal içerik</div><div class="v num">${sConn ? num(all.filter((f) => (f.k === 'ig' || f.k === 'yt') && String(f.at).slice(0, 10) >= d7).length) : '—'}</div><div class="s">${sConn ? 'Instagram gönderisi ve YouTube videosu' : 'Instagram ve YouTube verisi henüz gelmiyor'}</div></div>
        <div class="card kpi"><div class="l">Son 7 günde web değişikliği</div><div class="v num">${num(changes(7).length)}</div><div class="s">${R.filter((b) => webOf(b)?.status === 'ok').length} sitenin ana sayfası izleniyor</div></div></div>
      ${bad.length ? `<div class="note warn"><b>Veri gelmeyen ya da güncel olmayan kaynaklar var:</b> ${bad.map(([n, s, o]) => `${n} (${stTxt(o, s)})`).join(', ')}.${miss.length ? (autoFeed ? ` ${miss.map(([n]) => n).join(', ')} bağlanana kadar ${miss.length > 1 ? 'bu kaynakların' : 'bu kaynağın'} içerikleri akışta görünmez.` : ' Bağlanana kadar akışta yalnızca web değişiklikleri ve elle kaydedilen reklamlar görünür.') : ''} <a href="#/p/kaynaklar">Ayrıntılar ve kurulum</a></div>` : ''}
      ${ins.length ? `<div class="card"><div class="card-head"><div><h2>Öne çıkanlar</h2><p class="muted small">Kurallarla üretilir; yapay zekâ değildir</p></div><a class="btn small" href="#/p/firsatlar">Tümü</a></div>${ins.map(insRow).join('')}</div>` : ''}
      <div class="bar"><div class="seg scroll" role="tablist" aria-label="Kanal">${kinds.map(([k, l]) => `<button data-fk="${k}" class="${F.feed === k ? 'on' : ''}">${l}</button>`).join('')}</div><span class="grow"></span><span class="small muted">Son 60 gün · ${list.length} adım · veri ${when(GEN)}</span>${refreshBtn()}</div>
      ${list.length ? `<div class="pz-feedg">${list.slice(0, 90).map(feedCard).join('')}</div>` : `<div class="card empty"><b>Henüz kayıtlı adım yok</b>Kaynaklar bağlandıkça ve siteler değiştikçe rakiplerin attığı her adım burada tarih sırasıyla görünür.</div>`}`;
    bindRefresh(view); $$('[data-fk]', view).forEach((b) => (b.onclick = () => { F.feed = b.dataset.fk; route('genel'); }));
    view.querySelectorAll('[data-web]').forEach((a) => (a.onclick = () => { F.web = a.dataset.web; }));
  },

  markalar(view) {
    const list = brands(true).filter((b) => !b.self).sort((a, b) => (!!a.archived - !!b.archived) || a.name.localeCompare(b.name, 'tr'));
    const st = (ok, n, miss) => (ok ? `<b class="num">${n}</b>` : `<span class="tag">${miss}</span>`);
    view.innerHTML = `${pendNote()}<div class="bar"><span class="small muted">${list.filter((b) => !b.archived).length} marka takipte${list.some((b) => b.archived) ? ` · ${list.filter((b) => b.archived).length} arşivde` : ''}</span><span class="grow"></span><button class="btn primary" id="bNew">${ic('i-plus')}Marka ekle</button></div>
      <div class="pz-brands">${list.map((b) => { const g = gAds(b), y = yt(b), i = ig(b); return `<div class="card pz-brand${b.archived ? ' arch' : ''}" data-bid="${esc(b.id)}" tabindex="0" role="button"><div class="pz-bh"><span class="pz-av">${esc(b.name.slice(0, 1))}</span><div><b>${esc(b.name)}</b><div class="small muted">${esc(hostOf(b.web) || 'Web adresi yok')}</div></div>${b._pending ? '<span class="tag acc">Yayınlanıyor</span>' : b.archived ? '<span class="tag">Arşiv</span>' : ''}</div>
        <div class="pz-bm"><div><span>Google reklamı</span>${st(g?.length, b.archived ? `${num(g?.length)} reklam · izlenmiyor` : gFresh() ? `${gActive(b).length} aktif` : `${num(g?.length)} reklam · veri ${dTR(D.google?.at)}`, !D.google ? 'Bağlı değil' : g ? 'Eşleşme yok' : D.google.hold === 'off' ? 'Kapalı' : D.google.at ? 'Henüz sorgulanmadı' : D.google.error ? 'Okunamadı' : 'Bekleniyor')}</div><div><span>Instagram</span>${st(i?.username, i?.followers != null ? num(i.followers) + ' takipçi' : 'Bağlı', b.instagram ? (D.instagram ? (i?.error || (!hasData(D.instagram) && D.instagram.error) ? 'Okunamadı' : 'Veri yok') : '@' + esc(handle(b.instagram))) : 'Hesap bulunamadı')}</div><div><span>YouTube</span>${st(y?.channel, y?.channel?.subs != null ? num(y.channel.subs) + ' abone' : 'Bağlı', b.youtube ? (D.youtube ? (y?.error || (!hasData(D.youtube) && D.youtube.error) ? 'Okunamadı' : 'Veri yok') : 'Kanal bulundu') : 'Kanal bulunamadı')}</div><div><span>Web izleme</span>${webTag(b)}</div></div></div>`; }).join('')}</div>`;
    $('#bNew').onclick = () => brandForm();
  },

  reklamlar(view) {
    const f = F.ad, q = low(f.q), R = rivals(), d7 = since(7), gF = gFresh();
    const auto = R.flatMap((b) => (gAds(b) ?? []).map((a) => ({ ...a, b, kind: 'goog' }))), man = ads().map((a) => ({ ...a, b: R.find((x) => x.id === a.brand), kind: 'man' })).filter((a) => a.b);
    const list = [...auto, ...man].filter((a) => (!f.brand || a.b.id === f.brand) && (!f.src || a.kind === f.src) && (!f.format || (a.kind === 'goog' ? a.format === f.format : low(a.format ?? '').includes(low(FMT[f.format])))) && (!f.fav || a.fav) && (!f.fresh || (a.kind === 'goog' ? (a.first ?? '') >= d7 : (a.firstSeen ?? a.createdAt ?? '') >= d7)) && (!q || low([a.title, a.text, a.topic, a.tags, a.campaign, a.b.name].join(' ')).includes(q)))
      .sort((x, y) => (String(y.kind === 'goog' ? y.last : y.firstSeen ?? y.createdAt) > String(x.kind === 'goog' ? x.last : x.firstSeen ?? x.createdAt) ? 1 : -1));
    const gErr = D.google?.error, gNo = R.filter((b) => !advId(b)), gS = srcState(D.google);
    view.innerHTML = `${pendNote()}
      ${!D.google ? `<div class="note warn"><b>Google reklamları henüz bağlı değil.</b> Google, Türkiye'de gösterilen reklamları resmî bir açık veri kümesinde yayımlıyor; bağlanınca rakiplerin Google, YouTube ve Görüntülü Reklam Ağı reklamları buraya kendiliğinden gelir. <a href="#/p/kaynaklar">Nasıl bağlanır?</a></div>` : gErr ? `<div class="note warn"><b>Google reklam verisi son denemede alınamadı.</b> ${linkify(gErr)} <a href="#/p/kaynaklar">Kurulum adımları</a></div>` : ''}
      ${D.google?.note ? `<div class="note">${esc(D.google.note)}</div>` : ''}${gS === 'stale' && !gErr ? `<div class="note warn"><b>Google reklam verisi ${dTR(D.google.at)} tarihli.</b> Ücretsiz sorgu kotası korunurken veri birkaç gün eski kalabilir; ayrıntılar <a href="#/p/kaynaklar">Veri Kaynakları</a> sayfasında.</div>` : ''}
      <div class="card"><div class="card-head"><div><h2>Meta (Instagram / Facebook) reklamları</h2><p class="muted small">Meta, Türkiye'deki reklamları dışarıya veri olarak vermiyor; yalnızca kendi sayfasında gösteriyor. Aşağıdaki düğme markanın şu an yayındaki tüm reklamlarını Meta'nın sayfasında açar: videolar orada izlenir. Saklamak istediğinizi "Reklam ekle" ile kaydedin.</p></div><button class="btn primary" id="aNew">${ic('i-plus')}Reklam ekle</button></div>
        <div class="pz-chips">${R.map((b) => `<a class="btn small" href="${esc(libLinks(b)[0][1])}" target="_blank" rel="noopener noreferrer">${esc(b.name)} · yayındaki Meta reklamları ↗</a>`).join('')}</div></div>
      <div class="bar"><div class="mh-search"><input id="aq" type="search" value="${esc(f.q)}" placeholder="Marka, konu, reklam metni ya da etiket" aria-label="Reklamlarda ara"></div></div>
      <div class="card"><div class="filters"><div><label for="ab">Marka</label><select id="ab">${opt(R.map((b) => [b.id, b.name]), f.brand, 'Tüm markalar')}</select></div><div><label for="ak">Kaynak</label><select id="ak">${opt([['goog', 'Google (otomatik)'], ['man', 'Kaydedilenler']], f.src, 'Tüm kaynaklar')}</select></div><div><label for="am">Biçim</label><select id="am">${opt(Object.entries(FMT), f.format, 'Tüm biçimler')}</select></div><div><label>&nbsp;</label><label class="switch" style="min-height:36px"><input type="checkbox" id="an"${f.fresh ? ' checked' : ''}>Son 7 günde yeni</label></div><div><label>&nbsp;</label><label class="switch" style="min-height:36px"><input type="checkbox" id="af"${f.fav ? ' checked' : ''}>Favoriler</label></div></div></div>
      ${list.length ? `<div class="small muted">${num(list.length)} reklam${auto.length ? ` · Google verisi ${dTR(D.google?.at)}` : ''}</div><div class="pz-ads">${list.slice(0, 240).map((a) => (a.kind === 'man' ? adCard(a) : `<div class="card pz-ad g"><div class="pz-ad-m none">${ic('i-mega')}<span>${esc(FMT[a.format] ?? a.format ?? 'Reklam')}</span></div><div class="pz-ad-b"><div class="pz-ad-t"><b>${esc(a.b.name)}</b>${(a.first ?? '') >= d7 ? '<span class="tag acc">Yeni</span>' : ''}${!gF ? '' : (a.last ?? '') >= d7 ? '<span class="tag pos">Aktif</span>' : '<span class="tag">Bitti</span>'}</div><div class="small muted num">${dTR(a.first)} – ${dTR(a.last)}</div>${a.topic ? `<div class="small">${esc(a.topic)}</div>` : ''}<a class="btn small primary" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${a.format === 'VIDEO' ? 'Videoyu Google\'da izle ↗' : 'Reklamı Google\'da gör ↗'}</a></div></div>`)).join('')}</div>${list.length > 240 ? '<div class="small muted">İlk 240 reklam gösteriliyor; süzgeçle daraltın.</div>' : ''}`
        : `<div class="card empty"><b>${auto.length + man.length ? 'Bu süzgeçlere uyan reklam yok' : 'Henüz reklam yok'}</b>${auto.length + man.length ? 'Süzgeçleri değiştirin.' : 'Google reklamları bağlanınca kendiliğinden dolar; Meta reklamlarını yukarıdaki düğmelerle açıp beğendiğinizi kaydedebilirsiniz.'}</div>`}
      ${auto.length ? '<div class="note">Google, veri kümesinde reklamın görsel ya da video dosyasını vermiyor; yalnızca biçimini, gösterim tarihlerini ve kendi sayfasındaki bağlantısını veriyor. Kreatifi görmek için düğme Google\'ın sayfasını açar. "Aktif" = son 7 günde gösterilmiş; veri birkaç gün gecikebilir.</div>' : ''}`;
    const re = () => route('reklamlar');
    $('#aNew').onclick = () => adForm(); let t; $('#aq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value; re(); setTimeout(() => { const i = $('#aq'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }, 0); }, 250); };
    $('#ab').onchange = (e) => { f.brand = e.target.value; re(); }; $('#ak').onchange = (e) => { f.src = e.target.value; re(); }; $('#am').onchange = (e) => { f.format = e.target.value; re(); }; $('#af').onchange = (e) => { f.fav = e.target.checked; re(); }; $('#an').onchange = (e) => { f.fresh = e.target.checked; re(); };
  },

  sosyal(view) {
    const f = F.soc, L = sosList(), self = L.find((b) => b.self), conn = socConn(), miss = conn.filter(([, o]) => !hasData(o)).map(([n]) => n), na = '<span class="muted">veri yok</span>';
    const errs = L.flatMap((b) => [[b, 'Instagram', ig(b)?.error], [b, 'YouTube', yt(b)?.error]].filter((x) => x[2]));
    const S = new Map(L.map((b) => [b.id, socStats(b)])), all = socItems(), types = [...new Set(all.filter((x) => !f.net || x.k === f.net).map((x) => x.type))];
    if (f.type && !types.includes(f.type)) f.type = '';
    const inF = (x) => (!f.brand || x.b.id === f.brand) && (!f.net || x.k === f.net), dLim = since(+f.days || 90);
    const list = all.filter((x) => inF(x) && (!f.type || x.type === f.type) && String(x.at).slice(0, 10) >= dLim && (!f.fresh || x.fresh))
      .sort(f.sort === 'new' ? (a, c) => (String(a.at) < String(c.at) ? 1 : -1) : (a, c) => (c[f.sort] ?? -1) - (a[f.sort] ?? -1) || (String(a.at) < String(c.at) ? 1 : -1));
    // Öne çıkanlar: son 30 gün, takipçi/abone sayısına oranla; Instagram ve YouTube oranları farklı ölçüldüğü için kanal başına ayrı sıralanır
    const pool = (k) => all.filter((x) => x.k === k && inF(x) && String(x.at).slice(0, 10) >= since(30) && x.rate != null).sort((a, c) => c.rate - a.rate);
    const top = f.net ? pool(f.net).slice(0, 4) : (() => { const a = pool('ig'), y = pool('yt'), n = y.length ? Math.min(2, a.length) : 4; return [...a.slice(0, n), ...y.slice(0, 4 - Math.min(n, a.length))]; })();
    const [tl, tfn, tcol] = TREND[f.m] ?? TREND.igf, tr = L.map((b) => ({ b, s: (tfn(b) ?? []).filter((r) => r[tcol] != null) })).filter((x) => x.s.length);
    const cad = cadence(f.hm), cmax = Math.max(1, ...cad.rows.flatMap((r) => Object.values(r.cnt).map((c) => c.n ?? 0)));
    const tags = f.brand ? Object.entries(all.filter((x) => x.b.id === f.brand && x.k === 'ig' && String(x.at).slice(0, 10) >= since(90)).flatMap((x) => x.tags ?? []).reduce((m, t) => ((m[t] = (m[t] ?? 0) + 1), m), {})).sort((a, c) => c[1] - a[1]).slice(0, 14) : [];
    const sub = (x) => x.sub + (f.sort !== 'new' && x.rate != null ? ` · oran ${pct(x.rate, x.k === 'ig' ? 2 : 0)}` : '');
    const seg = (key, cur, opts, label) => `<div class="seg scroll" role="tablist" aria-label="${label}">${opts.map(([k, l]) => `<button data-${key}="${k}" class="${cur === k ? 'on' : ''}" role="tab" aria-selected="${cur === k}">${l}</button>`).join('')}</div>`;
    view.innerHTML = `${pendNote()}
      ${miss.length ? `<div class="note warn"><b>${miss.join(' ve ')} verisi henüz gelmiyor.</b> Bu veriler yalnızca resmî ve ücretsiz erişim anahtarlarıyla alınabiliyor: YouTube'un kuralları akış adreslerinin, Instagram'ınkiler sayfalarının otomatik okunmasına izin vermiyor. Anahtar bir kez GitHub'a eklenince veriler her sabah kendiliğinden gelir; takipçi ve abone geçmişi o günden itibaren birikir. <a href="#/p/kaynaklar">Adım adım nasıl bağlanır?</a></div>` : ''}
      ${conn.filter(([, o]) => o?.error).map(([n, o]) => `<div class="note warn"><b>${n}: son okumada sorun var.</b> ${linkify(o.error)} <span class="muted">(${when(o.at)})</span>${hasData(o) ? ' Önceki veriler korunuyor.' : ''}</div>`).join('')}
      ${conn.filter(([, o]) => srcState(o) === 'stale').map(([n, o]) => `<div class="note warn"><b>${n} verisi ${dTR(dataAt(o))} tarihinden beri güncellenmedi.</b> Günlük güncelleme çalışmamış olabilir; Veri Kaynakları sayfasındaki "Şimdi güncelle" ile yeniden başlatın.</div>`).join('')}
      <div class="bar">${self ? `<button class="btn" id="sSelf">Kendi hesaplarımız</button>` : ''}<span class="grow"></span><span class="small muted">${conn.map(([n, o]) => `${n} ${o ? when(o.at) : 'bağlı değil'}`).join(' · ')}</span>${refreshBtn()}</div>
      ${miss.length === 2 ? `<div class="card"><div class="card-head"><div><h2>Takip edilecek hesaplar</h2><p class="muted small">Rakiplerin hesapları kendi sitelerinden bulundu; anahtarlar eklendiği gün okunmaya başlar ve son bir yılın içerikleri geriye dönük gelir. Yanlış ya da eksik hesabı satıra dokunup marka kartından düzeltin; izlemek istemediğiniz hesap için alana - yazın.</p></div></div><div class="tbl-wrap"><table><thead><tr><th>Marka</th><th>Instagram</th><th>YouTube kanalı</th></tr></thead><tbody>${L.map((b) => `<tr class="click" data-bid="${esc(b.id)}" tabindex="0"><td><b>${esc(b.name)}</b>${b.self ? ' <span class="tag acc">Siz</span>' : ''}</td><td>${igAcct(b)}</td><td>${ytAcct(b)}</td></tr>`).join('')}</tbody></table></div></div>` : `
      <div class="card pz-soc"><div class="card-head"><div><h2>Hesap özeti</h2><p class="muted small">Değişim sütunları son 30 günü (ölçüm geçmişi daha kısaysa ilk ölçümden bu yanı) gösterir. Satıra dokunarak marka kartını açın.</p></div><div class="pz-chips">${src('ig')}${src('yt')}</div></div>
        <div class="pz-scroll"><table class="pz-sum" data-l="1"><thead><tr><th>Marka</th><th class="r">Instagram takipçi</th><th class="r">Takipçi değişimi</th><th class="r">30 günde gönderi</th><th class="r" title="Son 30 gündeki gönderilerde ortalama beğeni + yorum">Gönderi başına etkileşim</th><th class="r" title="Gönderi başına etkileşimin takipçi sayısına oranı">Etkileşim oranı</th><th class="r">YouTube abone</th><th class="r">Abone değişimi</th><th class="r">30 günde video</th><th class="r" title="Son 30 günde yüklenen videoların ortalama izlenmesi">Ort. izlenme</th></tr></thead>
        <tbody>${L.map((b) => { const s = S.get(b.id), e = ig(b)?.error || yt(b)?.error; return `<tr class="click" data-bid="${esc(b.id)}" tabindex="0"><td><b>${esc(b.name)}</b>${b.self ? ' <span class="tag acc">Siz</span>' : ''}${e ? ` <span class="tag warn" title="${esc(e)}">Hata</span>` : ''}</td><td class="r num">${s.igF != null ? num(s.igF) : na}</td><td class="r">${s.igF != null ? deltaHtml(s.igD) : na}</td><td class="r num">${s.igN ?? na}</td><td class="r num">${s.igE != null ? num(Math.round(s.igE)) : na}</td><td class="r num">${s.igR != null ? pct(s.igR, 2) : na}</td><td class="r num">${s.ytS != null ? num(s.ytS) : yt(b)?.channel ? '<span class="muted" title="Kanal abone sayısını gizliyor">gizli</span>' : na}</td><td class="r">${s.ytS != null ? deltaHtml(s.ytD) : na}</td><td class="r num">${s.ytN ?? na}</td><td class="r num">${s.ytV != null ? num(Math.round(s.ytV)) : na}</td></tr>`; }).join('')}</tbody></table></div>
        ${errs.length ? `<p class="small muted" style="margin-top:10px"><b>Okunamayan hesaplar:</b> ${errs.map(([b, n, e]) => `<span title="${esc(e)}">${esc(b.name)} (${n})</span>`).join(', ')}. Nedenleri ve düzeltme yolu: <a href="#/p/kaynaklar">Veri Kaynakları › Sosyal hesap eşleşmeleri</a></p>` : ''}</div>`}
      <div class="card"><div class="card-head"><div><h2>Büyüme takibi</h2><p class="muted small">Günde bir ölçüm · her marka kendi ölçeğinde çizilir</p></div>${seg('sm', f.m, Object.entries(TREND).map(([k, [l]]) => [k, l]), 'Ölçüt')}</div>
        ${tr.length ? `<div class="pz-trend">${tr.map((x, i) => `<div class="pz-tc"><div class="pz-tc-h"><span><i class="dot" style="background:var(${BCOL[x.b.id] ?? '--text-2'})"></i>${esc(x.b.name)}${x.b.self ? ' <span class="tag acc">Siz</span>' : ''}</span><b class="num">${num(x.s.at(-1)[tcol])}</b></div><div class="pz-tc-d">${deltaHtml(sDelta(x.s, tcol))}</div>${x.s.length >= 2 ? `<div class="pz-tc-c"><canvas id="st${i}" role="img" aria-label="${esc(x.b.name)}: ${esc(tl)}, ${dTR(x.s[0][0])} ile ${dTR(x.s.at(-1)[0])} arası"></canvas></div>` : `<div class="pz-tc-e small muted">İlk ölçüm ${dTR(x.s[0][0])}. Grafik ikinci günlük ölçümden itibaren çizilir.</div>`}</div>`).join('')}</div>`
          : `<div class="empty"><b>Henüz ölçüm yok</b>${miss.length === 2 ? 'Instagram ve YouTube bağlandığı gün ilk ölçüm alınır; her gün bir nokta eklenir.' : 'Bu ölçüt için verisi olan marka yok.'}</div>`}
        ${f.m !== 'igf' && tr.length ? '<p class="small muted" style="margin-top:10px">YouTube abone sayısını herkese yuvarlanmış olarak gösterir (ör. 12.300); küçük değişimler görünmeyebilir.</p>' : ''}</div>
      <div class="card"><div class="card-head"><div><h2>Haftalık paylaşım sıklığı</h2><p class="muted small">Son 12 hafta (Pazartesi başlangıçlı) · hücre o hafta paylaşılan içerik sayısı · koyuluk sayıyla artar</p></div>${seg('hm', f.hm, [['', 'Hepsi'], ['ig', 'Instagram'], ['yt', 'YouTube']], 'Kanal')}</div>
        ${cad.rows.length ? `<div class="pz-scroll"><table class="pz-hm" data-l="1"><thead><tr><th>Marka</th>${cad.weeks.map((w, k) => `<th class="r">${k === 11 ? 'Bu hafta' : dTR(w).slice(0, 5)}</th>`).join('')}<th class="r" title="Tamamlanan haftaların ortalaması">Ort.</th></tr></thead><tbody>${cad.rows.map((r) => { const done = cad.weeks.slice(0, 11).map((w) => r.cnt[w].n).filter((n) => n != null);
          return `<tr><td><b>${esc(r.b.name)}</b>${r.b.self ? ' <span class="tag acc">Siz</span>' : ''}${r.only ? ` <span class="tag warn" title="Diğer hesabı okunamadığı için bu satır yalnızca bir ağı sayıyor; diğer markalarla karşılaştırırken dikkate alın">${r.only}</span>` : ''}</td>${cad.weeks.map((w) => { const c = r.cnt[w]; if (c.n == null) return `<td class="r muted" title="${c.why === 'cap' ? 'Bu hafta, okunan en eski içerikten önce kalıyor' : 'Bu hafta için hesap henüz okunmadı ya da son okuma başarısız oldu; bilinmiyor'}">—</td>`; const a = c.n / cmax; return `<td class="r num"${c.n ? ` style="background:color-mix(in srgb,var(--accent) ${Math.round(14 + a * 66)}%,transparent);${a > 0.55 ? 'color:var(--on-ink);' : ''}"` : ''} title="${esc(r.b.name)} · ${dTR(w)} haftası: ${c.n} içerik${c.n ? ' (' + esc(Object.entries(c.by).map(([t, n]) => `${n} ${low(t)}`).join(', ')) + ')' : ''}">${c.n || '<span class="muted">0</span>'}</td>`; }).join('')}<td class="r num"><b>${done.length ? (done.reduce((t, n) => t + n, 0) / done.length).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : '—'}</b></td></tr>`; }).join('')}</tbody></table></div>`
          : `<div class="empty"><b>Henüz veri yok</b>Kanallar bağlandığında son bir yılın paylaşımları geriye dönük okunur ve tablo hemen dolar.</div>`}</div>
      ${top.length ? `<div class="card"><div class="card-head"><div><h2>Son 30 günün öne çıkan içerikleri</h2><p class="muted small">Takipçi / abone sayısına oranla en çok etkileşim alanlar: büyük ve küçük hesaplar adil karşılaştırılır. Instagram ve YouTube ayrı sıralanır.</p></div></div><div class="pz-feedg">${top.map((x) => feedCard({ ...x, sub: x.sub + ` · oran ${pct(x.rate, x.k === 'ig' ? 2 : 0)}` })).join('')}</div></div>` : ''}
      ${!all.length ? '' : `<div class="card"><div class="filters"><div><label for="sb">Marka</label><select id="sb">${opt(L.map((b) => [b.id, b.name + (b.self ? ' (siz)' : '')]), f.brand, 'Tüm markalar')}</select></div><div><label for="sn">Kanal</label><select id="sn">${opt([['ig', 'Instagram'], ['yt', 'YouTube']], f.net, 'Hepsi')}</select></div><div><label for="st">Tür</label><select id="st">${opt(types, f.type, 'Tüm türler')}</select></div><div><label for="sd">Dönem</label><select id="sd">${opt([['7', 'Son 7 gün'], ['30', 'Son 30 gün'], ['90', 'Son 90 gün'], ['365', 'Son 1 yıl']], f.days)}</select></div><div><label for="so">Sıralama</label><select id="so">${opt([['new', 'En yeni'], ['rate', 'Etkileşim oranı'], ['abs', 'Toplam etkileşim / izlenme']], f.sort)}</select></div><div><label>&nbsp;</label><label class="switch" style="min-height:36px"><input type="checkbox" id="sf"${f.fresh ? ' checked' : ''}>Son 3 günde yeni</label></div></div></div>`}
      ${tags.length ? `<div class="card"><h2>${esc(bname(f.brand))} · sık kullanılan etiketler</h2><p class="muted small">Son 90 günün Instagram gönderileri</p><div class="pz-chips" style="margin-top:10px">${tags.map(([t, n]) => `<span class="tag">${esc(t)} · ${n}</span>`).join('')}</div></div>` : ''}
      ${f.sort !== 'new' && !f.net && list.some((x) => x.k === 'ig') && list.some((x) => x.k === 'yt') ? '<div class="note">Instagram oranı (beğeni + yorum) ÷ takipçi, YouTube oranı izlenme ÷ abone olarak ölçülür; ikisi doğrudan karşılaştırılamaz. Sıralamayı tek kanalda görmek için Kanal süzgecini seçin.</div>' : ''}
      ${list.length ? `<div class="small muted">${num(list.length)} içerik${list.length > f.lim ? ` · ilk ${f.lim} gösteriliyor` : ''}</div><div class="pz-feedg">${list.slice(0, f.lim).map((x) => feedCard({ ...x, sub: sub(x) })).join('')}</div>${list.length > f.lim ? '<div class="bar" style="justify-content:center"><button class="btn" id="sMore">Daha fazla göster</button></div>' : ''}`
        : miss.length < 2 ? '<div class="card empty"><b>Bu süzgeçlerde içerik yok</b>Dönemi genişletin ya da süzgeçleri temizleyin.</div>' : ''}
      <div class="note">Buradaki içerikler markaların kendi hesaplarında paylaştığı <b>organik</b> gönderilerdir; reklam olup olmadıkları bu kaynaktan bilinemez. Beğeni, yorum ve izlenme herkese açık sayılardır (hesap beğeni sayısını gizlediyse görünmez); erişim, gösterim ve kaydetme gibi iç istatistikler rakipler için alınamaz. Son bir yıl, marka başına en çok 200 içerik okunur.</div>`;
    const re = () => route('sosyal');
    bindRefresh(view);
    $$('[data-sm]', view).forEach((x) => (x.onclick = () => { f.m = x.dataset.sm; re(); })); $$('[data-hm]', view).forEach((x) => (x.onclick = () => { f.hm = x.dataset.hm; re(); }));
    if ($('#sb')) $('#sb').onchange = (e) => { f.brand = e.target.value; f.lim = 48; re(); };
    if ($('#sn')) { $('#sn').onchange = (e) => { f.net = e.target.value; f.lim = 48; re(); }; $('#st').onchange = (e) => { f.type = e.target.value; f.lim = 48; re(); };
      $('#sd').onchange = (e) => { f.days = e.target.value; f.lim = 48; re(); }; $('#so').onchange = (e) => { f.sort = e.target.value; f.lim = 48; re(); }; $('#sf').onchange = (e) => { f.fresh = e.target.checked; f.lim = 48; re(); }; }
    if ($('#sMore')) $('#sMore').onclick = () => { f.lim += 48; re(); };
    if ($('#sSelf')) $('#sSelf').onclick = () => brandForm(self.id);
    tr.forEach((x, i) => { const el = $('#st' + i, view); if (!el) return; const c = H.cssv(BCOL[x.b.id] ?? '--text-2'), vs = x.s.map((r) => r[tcol]), yf = Math.max(...vs) - Math.min(...vs) < 2000 ? num : shortN; // dar aralıkta kısaltma ekseni okunmaz yapar
      H.chart(el, { type: 'line', data: { labels: x.s.map((r) => dTR(r[0]).slice(0, 5)), datasets: [{ label: tl, data: x.s.map((r) => r[tcol]), borderColor: c, backgroundColor: c, borderWidth: 2, pointRadius: x.s.length <= 3 ? 4 : 0, pointHoverRadius: 5, pointHitRadius: 12, tension: 0.25, fill: false }] },
        options: { maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => dTR(x.s[it[0].dataIndex][0]), label: (it) => ` ${tl}: ${num(it.parsed.y)}` } } },
          scales: { x: { ticks: { maxTicksLimit: 4, maxRotation: 0 }, grid: { display: false }, border: { display: false } }, y: { ticks: { maxTicksLimit: 4, callback: (v) => yf(v) }, grid: { color: H.cssv('--hairline') }, border: { display: false } } } } }); });
  },

  web(view) {
    const R = brands().filter((b) => b.web); F.web = R.some((b) => b.id === F.web) ? F.web : (R.find((b) => !b.self && webOf(b)?.status === 'ok') ?? R[0])?.id;
    const b = R.find((x) => x.id === F.web), w = b && webOf(b), c = w?.current;
    view.innerHTML = `<div class="bar"><div class="seg scroll" role="tablist" aria-label="Marka">${R.map((x) => `<button data-wb="${esc(x.id)}" class="${x.id === F.web ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div></div>
      ${!b ? '<div class="card empty"><b>Web adresi girilmiş marka yok</b>Rakip Markalar sayfasından web adresi ekleyin.</div>' : `
      <div class="card"><div class="card-head"><div><h2>${esc(b.name)}</h2><p class="muted small"><a href="${esc(b.web)}" target="_blank" rel="noopener noreferrer">${esc(b.web)}</a> · günde bir kez okunur${w?.lastOk ? ` · son başarılı okuma ${when(w.lastOk)}` : ''}</p></div>${webTag(b)}</div>
        ${!w ? '<div class="empty">Bu site henüz okunmadı; ilk okuma bir sonraki günlük güncellemede yapılır.</div>' : w.status !== 'ok' && !c ? `<div class="note warn"><b>Bu sitenin ana sayfası okunamıyor.</b> ${esc(w.error ?? '')}. Engeli aşmaya çalışmıyoruz; bu marka için web izleme verisi yok.</div>` : `
        ${w.status !== 'ok' ? `<div class="note warn">Son deneme başarısız (${esc(w.error ?? '')}). Aşağıdaki bilgi ${when(c.at)} tarihli son başarılı okumaya aittir.</div>` : ''}
        <div class="pz-snap"><div><span>SEO başlığı</span><p>${esc(c.title || '—')}</p></div><div><span>Meta açıklaması</span><p>${esc(c.desc || '—')}</p></div><div><span>Ana başlık (H1)</span>${fieldVal('h1', c.h1)}</div><div><span>Kampanya mesajları</span>${fieldVal('msgs', c.msgs)}</div><div class="full"><span>Ana sayfa görselleri (${c.banners.length})</span>${fieldVal('banners', c.banners)}</div><div class="full"><span>Menü</span>${fieldVal('nav', c.nav)}</div></div>`}</div>
      ${w?.changes?.length ? `<div class="card"><div class="card-head"><div><h2>Değişiklik geçmişi</h2><p class="muted small">${w.changes.length} değişiklik · ${dTR(w.firstOk)} tarihinden beri</p></div>${src('site')}</div>${[...w.changes].reverse().slice(0, 40).map((x) => `<div class="pz-chg"><div class="pz-chg-h"><b class="num">${when(x.at)}</b><span class="tag acc">${esc(x.label)}</span></div><div class="pz-ba"><div><span>Önce</span>${fieldVal(x.field, x.before)}</div><div><span>Sonra</span>${fieldVal(x.field, x.after)}</div></div></div>`).join('')}</div>` : c ? '<div class="card empty"><b>Henüz değişiklik yok</b>Sonraki okumalarda başlık, mesaj, görsel ya da menü değişirse önce/sonra karşılaştırmasıyla burada görünür.</div>' : ''}`}
      <div class="note">Okunanlar: SEO başlığı, meta açıklaması, H1, kampanya ifadeleri, slider/banner görsellerinin adresleri ve menü. Ekran görüntüsü, anahtar kelime sıralaması ve trafik tahmini bu kaynaktan gelmez.</div>`;
    $$('[data-wb]', view).forEach((x) => (x.onclick = () => { F.web = x.dataset.wb; route('web'); }));
  },

  karsilastir(view) {
    const all = brands(); F.cmp ??= all.slice(0, 6).map((b) => b.id);
    const sel = all.filter((b) => F.cmp.includes(b.id)), A = ads(), w7 = (b) => (webOf(b)?.status === 'ok' ? (webOf(b).changes ?? []).filter((c) => c.at >= new Date(Date.now() - 30 * 864e5).toISOString()).length : null);
    const gF = gFresh(), g30 = (b) => (gAds(b) && gF ? gAds(b).filter((a) => (a.first ?? '') >= since(30)).length : null), share = (b, fm) => { const a = gActive(b); return gAds(b) && gF && a.length ? (a.filter((x) => x.format === fm).length / a.length) * 100 : null; };
    const rows = [['Aktif Google reklamı (son 7 gün)', (b) => (gAds(b) && gF ? gActive(b).length : null), num, 'goog'], ['Son 30 günde yeni Google reklamı', g30, num, 'goog'], ['Aktif reklamlarda video payı', (b) => share(b, 'VIDEO'), (v) => pct(v), 'goog'], ['Instagram takipçi', (b) => ig(b)?.followers ?? null, num, 'ig'], ['Instagram takipçi değişimi (30 gün)', (b) => socStats(b).igD ?? null, (x) => (x.d > 0 ? '+' : x.d < 0 ? '−' : '') + num(Math.abs(x.d)) + (x.span < 28 || x.span > 32 ? ` <span class="muted small">(${x.span} gün)</span>` : ''), 'ig', true], ['Son 30 günde Instagram gönderisi', (b) => socStats(b).igN, num, 'ig'], ['Instagram etkileşim oranı (30 gün)', (b) => socStats(b).igR, (v) => pct(v, 2), 'ig'], ['YouTube abone', (b) => yt(b)?.channel?.subs ?? null, num, 'yt'], ['Son 30 günde YouTube videosu', (b) => socStats(b).ytN, num, 'yt'], ['YouTube ortalama izlenme (son 30 günde yüklenen)', (b) => socStats(b).ytV, (v) => num(Math.round(v)), 'yt'], ['Son 30 günde ana sayfa değişikliği', w7, num, 'site'], ['Kaydedilen reklam', (b) => A.filter((a) => a.brand === b.id).length || null, num, 'man']];
    const radar = rows.filter((r) => !r[4] && sel.filter((b) => r[1](b) != null).length >= 2).slice(0, 7); // değişim (eksi olabilir) radarda çizilmez
    view.innerHTML = `<div class="card"><div class="card-head"><div><h2>Karşılaştırılacak markalar</h2><p class="muted small">En çok 6 marka</p></div></div><div class="pz-chips">${all.map((b) => `<button class="tag${F.cmp.includes(b.id) ? ' acc' : ''}" data-cmp="${esc(b.id)}" aria-pressed="${F.cmp.includes(b.id)}">${esc(b.name)}</button>`).join('')}</div></div>
      ${sel.length >= 2 ? `<div class="tbl-wrap"><table><thead><tr><th>Ölçüt</th>${sel.map((b) => `<th class="r">${esc(b.name)}</th>`).join('')}<th>Kaynak</th></tr></thead><tbody>${rows.map(([l, fn, fmt, s]) => `<tr><td>${l}</td>${sel.map((b) => { const v = fn(b); return `<td class="r num">${v == null ? '<span class="muted" title="Bu marka için veri yok">veri yok</span>' : `<b>${fmt(v)}</b>`}</td>`; }).join('')}<td>${src(s)}</td></tr>`).join('')}</tbody></table></div>
      ${radar.length >= 3 ? `<div class="card"><div class="card-head"><div><h2>Göreli görünüm</h2><p class="muted small">Her ölçüt, seçili markalar içindeki en yüksek değere göre 0–100 ölçeklenir; verisi olmayan marka o ölçütte çizilmez</p></div></div><div class="chart-box" style="height:340px"><canvas id="pz3" role="img" aria-label="Seçili markaların göreli karşılaştırması"></canvas></div></div>` : ''}
      <div class="note">Bir kaynağı bağlı olmayan ya da kimliği girilmemiş markada o ölçüt "veri yok" görünür; sıfır sayılmaz. Google reklam sayıları yalnızca Google'ın yayımladığı verideki reklamlardır; Meta reklam hacmi bu tabloda yoktur. Harcama ve gösterim sayısı karşılaştırılmaz.</div>` : '<div class="card empty"><b>En az iki marka seçin</b></div>'}`;
    $$('[data-cmp]', view).forEach((x) => (x.onclick = () => { const id = x.dataset.cmp; F.cmp = F.cmp.includes(id) ? F.cmp.filter((y) => y !== id) : F.cmp.length < 6 ? [...F.cmp, id] : F.cmp; route('karsilastir'); }));
    if ($('#pz3')) { const cols = ['--brand-deep', '--blue', '--dd', '--pos', '--neg', '--text-3']; H.chart($('#pz3'), { type: 'radar', data: { labels: radar.map((r) => r[0]), datasets: sel.map((b, i) => ({ label: b.name, data: radar.map((r) => { const v = r[1](b), mx = Math.max(...sel.map((x) => r[1](x) ?? 0)); return v == null || !mx ? null : +((v / mx) * 100).toFixed(0); }), borderColor: H.cssv(BCOL[b.id] ?? cols[i % cols.length]), backgroundColor: 'transparent', borderWidth: 2, pointRadius: 3, spanGaps: false })) }, options: { maintainAspectRatio: false, scales: { r: { min: 0, max: 100, ticks: { display: false }, grid: { color: H.cssv('--hairline') }, angleLines: { color: H.cssv('--hairline') }, pointLabels: { font: { size: 11 } } } } } }); }
  },

  firsatlar(view) {
    const ins = insights();
    view.innerHTML = `<div class="note"><b>Bu bulgular yapay zekâ değil, sabit kurallarla</b> eldeki gerçek veriden (Google reklam verisi, Instagram, YouTube ve ana sayfa okumaları) üretilir. Her bulgunun dayanağı yanında yazar. Reklam performansı, harcama ya da hedef kitle verisi içermez.</div>
      ${ins.length ? `<div class="card">${ins.map(insRow).join('')}</div>` : '<div class="card empty"><b>Şu an kural eşiğini aşan bulgu yok</b>Kaynaklar bağlandıkça ve veri biriktikçe burada görünür.</div>'}`;
  },

  kaynaklar(view) {
    setTimeout(() => bindRefresh(view), 0);
    const R = rivals(), ok = R.filter((b) => webOf(b)?.status === 'ok').length, bad = R.filter((b) => b.web && webOf(b) && webOf(b).status !== 'ok');
    const recs = (o) => (!o?.brands ? [] : o === D.instagram ? brands().map(ig) : o === D.youtube ? brands().map(yt) : brands().map((b) => o.brands[b.id])).filter(Boolean); // arşivdeki markalar sayılmaz
    const cnt = (o, k) => recs(o).filter((x) => x[k]?.length).length;
    const stt = (o, k) => { const s = srcState(o), at = dataAt(o);
      return s === 'off' ? ['warn', 'Bağlı değil'] : s === 'paused' ? ['warn', `Kapalı · BQ_MONTH_GB = 0${at ? ` · veri ${dTR(at)}` : ''}`] : s === 'wait' ? ['warn', HOLD[o.hold]?.[0] ?? 'İlk veri bekleniyor'] : s === 'err' ? ['neg', 'Hata'] : s === 'fail' ? ['neg', `Son deneme başarısız · veri ${dTR(at)}`]
        : s === 'stale' ? ['warn', `Güncel değil · veri ${dTR(at)}`] : ['pos', `Çalışıyor · ${cnt(o, k) ? cnt(o, k) + ' marka' : o === D.google ? 'eşleşen reklam yok' : 'veri yok'}`]; };
    const part = (o, st) => { const n = recs(o).filter((x) => x.error).length; return n && st[0] === 'pos' ? ['warn', st[1] + ` · ${n} hesap okunamadı`] : st; };
    const g = stt(D.google, 'ads'), y = part(D.youtube, stt(D.youtube, 'series')), i = part(D.instagram, stt(D.instagram, 'series'));
    // Google kimliği: GCP_BQ_KEY ya da GA4 için eklenen şirket hizmet hesabı (GOOGLE_SA_KEY). Proje ve hesap adı, kurulum bağlantılarını doğru projeye açmak için gösterilir.
    const sa = [D.google?.auth, D.youtube?.auth].find((a) => a?.project) ?? null, cl = (p) => `https://console.cloud.google.com/${p}${sa?.project ? '?project=' + encodeURIComponent(sa.project) : ''}`;
    const via = (a) => (a?.via === 'GOOGLE_SA_KEY' ? ' Şirketin Google hizmet hesabıyla (GA4 için eklenen) okunur.' : a?.via === 'GCP_BQ_KEY' ? ' GCP_BQ_KEY hizmet hesabıyla okunur.' : a?.via === 'YOUTUBE_API_KEY' ? ' YOUTUBE_API_KEY ile okunur.' : '');
    const lnk = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`, gU = D.google?.usage;
    // Kılavuz rozeti: kaynak bağlanmış ama hiç veri gelmemişse "Bağlı" değil "Henüz veri gelmiyor" gösterilir ve kılavuz açık kalır
    const gOpen = (o) => { const s = srcState(o); return ['off', 'err', 'fail'].includes(s) || (s === 'wait' && !HOLD[o.hold]); }; // kapalı (paused) bilinçli bir ayardır: kılavuz kapalı kalır
    const guideTag = (o, dk = '~10') => { const s = srcState(o); return s === 'off' ? `<span class="tag warn">Ücretsiz · ${dk} dakika</span>` : s === 'fail' ? '<span class="tag neg">Son deneme başarısız · nedeni yukarıda</span>' : s === 'paused' ? '<span class="tag warn">Bağlı · sorgu kapalı</span>' : s === 'wait' && HOLD[o.hold] ? `<span class="tag warn">Bağlı · ${HOLD[o.hold][1]}</span>` : gOpen(o) ? '<span class="tag neg">Henüz veri gelmiyor · adımları tamamlayın</span>' : '<span class="tag pos">Bağlı</span>'; };
    const rows = [
      ['Google reklamları', g[0], g[1], `Google'ın resmî açık veri kümesi (Ads Transparency Center, BigQuery): Türkiye'de gösterilen Arama, YouTube ve Görüntülü Reklam Ağı reklamlarının biçimi, gösterim tarihleri ve Google'daki sayfası. Kreatif dosyası verilmez; bağlantıyla izlenir.${D.google?.error ? ' <b>Son hata:</b> ' + linkify(D.google.error) : ''}${D.google?.note ? ' ' + esc(D.google.note) : ''}${D.google?.bytes && D.google.hold !== 'off' ? ` Sorgu ${(D.google.bytes / 1e9).toFixed(1)} GB tarıyor${gU?.month === ptMonth() ? `; bu ay ${(gU.bytes / 1e9).toFixed(0)} GB kullanıldı` : ''} (BigQuery'nin aylık ücretsiz kotası 1 TB; panel ayda en çok ${num(D.google.budgetGB ?? 800)} GB kullanır)${D.google.every > 1 ? `; kotayı aşmamak için ${D.google.every} günde bir yenilenir` : ''}.` : ''}${D.google?.next && D.google.hold !== 'off' ? ` Sonraki sorgu: ${dTR(D.google.next)}.` : ''} Reklamveren, marka adından kendiliğinden bulunur.${D.google ? via(D.google.auth) : ' <b>Gerekli:</b> şirketin Google hizmet hesabına BigQuery rolü (aşağıda adım adım; yeni anahtar gerekmez).'}`],
      ['Instagram (organik gönderiler)', i[0], i[1], `Meta'nın resmî Business Discovery API'si: rakiplerin ve kendi hesabınızın herkese açık gönderileri (son bir yıl, marka başına en çok 200), Reels videoları, beğeni / yorum sayıları ve <b>günlük takipçi ölçümü</b>. Videolar panelde oynatılır.${D.instagram?.error ? ' <b>Son hata:</b> ' + esc(D.instagram.error) : ''} Rakip hesap adları markaların sitesinden, kendi hesabınız anahtardan kendiliğinden bulunur. <b>Gerekli:</b> META_TOKEN secret'ı (aşağıda adım adım).`],
      ['YouTube', y[0], y[1], `YouTube Data API v3: kanaldaki son bir yılın videoları (en çok 200), izlenme / beğeni / yorum sayıları ve <b>günlük abone ve toplam izlenme ölçümü</b>; videolar panelde oynatılır.${D.youtube?.error ? ' <b>Son hata:</b> ' + linkify(D.youtube.error) : ''}${D.youtube?.units ? ` Son çalıştırma ${num(D.youtube.units)} kota birimi kullandı (günlük ücretsiz kota 10.000).` : ''}${D.youtube ? via(D.youtube.auth) : ' <b>Gerekli:</b> YOUTUBE_API_KEY secret\'ı (ücretsiz; aşağıda adım adım).'}`],
      ['Rakip ana sayfaları', 'pos', `Çalışıyor · ${ok} / ${R.filter((b) => b.web).length} site`, 'Günde bir kez (Zen ve Atasay iki günde bir), kendini tanıtan istemciyle; robots.txt izin vermeyen ya da isteği reddeden site okunmaz.' + (bad.length ? ` Okunamayan: ${bad.map((b) => esc(b.name)).join(', ')}.` : '')],
      ['Meta (Instagram / Facebook) reklamları', '', 'Otomatik alınamıyor', 'Meta\'nın resmî API\'si ticari reklamlarda yalnızca AB ve Birleşik Krallık\'ta gösterilenleri verir; Türkiye\'deki reklamlar yalnızca Meta\'nın kendi sayfasında görülebilir. O sayfayı otomatik okumak Meta koşullarına aykırıdır. Her marka için "yayındaki reklamlar" bağlantısı verilir; beğendiğiniz reklam elle kaydedilir.'],
      ['TikTok reklamları', '', 'Otomatik alınamıyor', 'Resmî API yalnızca Avrupa\'da gösterilen reklamları kapsar.'],
      ['Reklam harcaması, gösterim, hedef kitle', '', 'Erişilemez', 'Rakiplerin reklam hesabı verisidir; hiçbir kaynakta yoktur ve gösterilmez.'],
      ['Yapay zekâ analizi', 'warn', 'Kurulu değil', 'Ücretli API anahtarı gerekir. Şu an hiçbir ekranda yapay zekâ çıktısı yoktur.'],
    ];
    view.innerHTML = `<div class="bar"><span class="small muted">Son veri paketi ${when(GEN)} · her sabah kendiliğinden yenilenir</span><span class="grow"></span>${refreshBtn()}</div><div class="tbl-wrap"><table><thead><tr><th>Kaynak</th><th>Durum</th><th>Açıklama</th></tr></thead><tbody>${rows.map(([n, c, s, d]) => `<tr><td><b>${n}</b></td><td><span class="tag ${c}">${s}</span></td><td class="small">${d}</td></tr>`).join('')}</tbody></table></div>
      ${Object.keys(D.google?.brands ?? {}).length ? `<div class="card"><div class="card-head"><div><h2>Google reklamveren eşleşmeleri</h2><p class="muted small">Her markanın reklamları hangi reklamveren hesabından alınıyor. Adla bulunan eşleşme yanlışsa marka kartına doğru AR… kimliğini girin.</p></div></div><div class="tbl-wrap"><table><thead><tr><th>Marka</th><th>Eşleşen reklamveren</th><th class="r">Reklam</th><th>Yöntem</th></tr></thead><tbody>${brands().map((b) => { const g = D.google.brands[b.id]; return `<tr><td><b>${esc(b.name)}</b></td><td class="small">${g?.matched?.length ? g.matched.map((m) => `${esc(m.name ?? m.legal ?? '')} <span class="muted num">${esc(m.id)}</span>`).join('<br>') : g ? '<span class="muted">eşleşen yok</span>' : '<span class="muted">henüz sorgulanmadı</span>'}</td><td class="r num">${g ? g.ads.length : '—'}</td><td>${g ? (g.byName ? '<span class="tag warn">Adla bulundu</span>' : '<span class="tag pos">Kimlikle</span>') : ''}</td></tr>`; }).join('')}</tbody></table></div></div>` : ''}
      <div class="pz-guide" id="baglan">
        <details${gOpen(D.google) ? ' open' : ''}><summary>Google reklamları nasıl bağlanır? ${guideTag(D.google, '~3')}</summary><ol>
          <li>Yeni anahtar gerekmez: panel, GA4 için zaten eklenmiş olan şirket Google hizmet hesabını kullanır${sa?.email ? ` (<code>${esc(sa.email)}</code>, proje <code>${esc(sa.project)}</code>)` : ''}. Bu hesaba yalnızca BigQuery'de sorgu çalıştırma izni verilir.</li>
          <li>${lnk(cl('iam-admin/iam'), 'Google Cloud Console › IAM')} sayfasını şirketin Google hesabıyla açın${sa?.project ? '; proje kendiliğinden seçili gelir' : ' ve üstten hizmet hesabının projesini seçin'}. <b>Erişim ver</b>'e basın.</li>
          <li><b>Yeni asıl kullanıcılar</b> kutusuna hizmet hesabının e-postasını yazın${sa?.email ? ` (<code>${esc(sa.email)}</code>)` : ''}. <b>Rol seçin</b> listesinden <b>BigQuery Job User</b>'ı (BigQuery İş Kullanıcısı) seçip <b>Kaydet</b>'e basın.</li>
          <li>Bu sayfanın üstündeki <b>Şimdi güncelle</b>'ye basın. Ödeme bilgisi gerekmez: BigQuery'nin aylık 1 TB ücretsiz sorgu kotası kullanılır; ${D.google?.hold === 'off' ? 'sorgu şu an yönetici ayarıyla kapalı (BQ_MONTH_GB = 0); açılınca panel aylık sınırı ve sorgu sıklığını kendisi ayarlar.' : `panel ayda en çok ${num(D.google?.budgetGB ?? 800)} GB tarar ve sorgu sıklığını buna göre kendisi ayarlar.`} Bir sorun olursa nedeni ve çözüm bağlantısı yukarıdaki tabloda yazar.</li></ol></details>
        <details${gOpen(D.youtube) ? ' open' : ''}><summary>YouTube nasıl bağlanır? ${guideTag(D.youtube, '~5')}</summary><ol>
          <li>${lnk(cl('apis/library/youtube.googleapis.com'), 'YouTube Data API v3 sayfasını')} şirketin Google hesabıyla açın ve <b>Etkinleştir</b>'e basın${sa?.project ? ` (proje <code>${esc(sa.project)}</code> seçili gelir)` : ''}. Ücretsizdir, ödeme bilgisi gerekmez.</li>
          <li>${lnk(cl('apis/credentials'), 'Kimlik bilgileri')} sayfasında <b>Kimlik bilgisi oluştur › API anahtarı</b>'nı seçin. Anahtarın ayarlarında <b>API kısıtlamaları › Anahtarı kısıtla</b> ile yalnızca <b>YouTube Data API v3</b>'ü seçin; <b>Uygulama kısıtlamaları</b> "Yok" kalsın (anahtar GitHub sunucularından kullanılır). Anahtarı kopyalayın.</li>
          <li>GitHub'da panel deposunda <b>Settings › Secrets and variables › Actions › New repository secret</b>: Name <code>YOUTUBE_API_KEY</code>, Secret kısmına anahtarı yapıştırıp kaydedin.</li>
          <li>Bu sayfanın üstündeki <b>Şimdi güncelle</b>'ye basın. Günde yaklaşık 60 birim kullanılır; ücretsiz kota 10.000.</li></ol>
          <p class="small muted">API anahtarı eklenene kadar panel, GA4 için eklenmiş olan şirket hizmet hesabıyla da dener. YouTube hizmet hesaplarını resmî olarak desteklemediği için bu deneme çoğunlukla "izin vermedi" hatasıyla sonuçlanır; anahtar eklenince bu yol kullanılmaz.</p></details>
        <details${gOpen(D.instagram) ? ' open' : ''}><summary>Instagram nasıl bağlanır? ${guideTag(D.instagram, '~20')}</summary><ol>
          <li>Sina Pırlanta'nın Instagram hesabı <b>profesyonel (işletme)</b> hesap olmalı ve şirketin <b>Facebook sayfasına bağlı</b> olmalı (Instagram › Ayarlar › Hesap türü ve araçlar; bağlantı: Meta Business Suite › Ayarlar › Instagram hesapları).</li>
          <li><a href="https://developers.facebook.com/apps/" target="_blank" rel="noopener noreferrer">developers.facebook.com</a> › <b>Uygulamalarım › Uygulama oluştur</b>. Tür olarak <b>İşletme</b>'yi seçip şirketin işletme portföyüne bağlayın. Uygulama "Geliştirme" modunda kalabilir.</li>
          <li>Uygulama panosunda <b>Ürün ekle</b> bölümünden <b>Instagram</b>'ı ekleyin ve "Facebook girişiyle API kurulumu"nu seçin.</li>
          <li><a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener noreferrer">business.facebook.com › Ayarlar › Sistem kullanıcıları</a> › <b>Ekle</b> (rol: Yönetici). Ardından <b>Varlık ata</b> ile Facebook sayfanızı, Instagram hesabınızı ve 2. adımdaki uygulamayı tam yetkiyle atayın.</li>
          <li>Aynı sistem kullanıcısında <b>Yeni token oluştur</b>: uygulamayı seçin, süre <b>Hiçbir zaman</b>; izinler <code>instagram_basic</code>, <code>instagram_manage_insights</code>, <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>business_management</code>, <code>ads_read</code>. Anahtarı kopyalayın (bir daha gösterilmez).</li>
          <li>GitHub'da aynı yere <code>META_TOKEN</code> adıyla ekleyin. <code>IG_USER_ID</code> gerekmez; kendi hesabınız anahtardan bulunur. Aynı anahtar Yönetim panelindeki Meta reklam harcaması için de kullanılabilir.</li>
          <li><b>Şimdi güncelle</b>'ye basın. Bir sorun olursa nedeni (izin eksik, anahtarın süresi dolmuş vb.) bu sayfada Türkçe yazar.</li></ol></details>
        <div class="note">Anahtarları sohbete, e-postaya ya da koda yapıştırmayın; yalnızca GitHub secret'ı olarak saklanır ve panele hiçbir zaman gönderilmez. Instagram yalnızca <b>işletme / içerik üreticisi</b> hesaplarının herkese açık verisini verir; kişisel hesaplar okunamaz.</div></div>
      <div class="card"><div class="card-head"><div><h2>Sosyal hesap eşleşmeleri</h2><p class="muted small">Her markanın hangi hesabı okunuyor. Rakiplerin hesapları kendi sitelerinden kendiliğinden bulunur; yanlışsa satıra dokunup marka kartından düzeltin. Bir hesabı hiç izlemek istemiyorsanız ilgili alana <b>-</b> yazın. Hesap değişirse takipçi geçmişi yeni hesapla sıfırdan başlar (iki hesabın sayıları karıştırılmaz).</p></div></div><div class="tbl-wrap"><table><thead><tr><th>Marka</th><th>Instagram</th><th>YouTube kanalı</th><th>Not</th></tr></thead><tbody>${sosList().map((b) => `<tr class="click" data-bid="${esc(b.id)}" tabindex="0"><td><b>${esc(b.name)}</b>${b.self ? ' <span class="tag acc">Siz</span>' : ''}</td><td>${igAcct(b)}</td><td>${ytAcct(b)}</td><td class="small">${linkify([ig(b)?.error, yt(b)?.error].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h2>Marka bazında web izleme</h2><div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>Marka</th><th>Durum</th><th>Son başarılı okuma</th><th>Not</th></tr></thead><tbody>${R.map((b) => { const w = webOf(b); return `<tr><td><b>${esc(b.name)}</b></td><td>${webTag(b)}</td><td class="num">${when(w?.lastOk)}</td><td class="small">${esc(w?.error ?? (b.web ? '' : 'Rakip Markalar sayfasından web adresi ekleyin'))}</td></tr>`; }).join('')}</tbody></table></div></div>
      <div class="note">Veri paketi: ${when(GEN)}. Veriler günde bir kez yenilenir; canlı akış değildir.</div>`;
  },

  menu(view) { view.innerHTML = `<div class="menu-list">${['web', 'karsilastir', 'firsatlar', 'kaynaklar'].map((k) => `<a href="#/p/${k}"><span>${TITLES[k][0]}</span><svg class="ic chev"><use href="#i-chev"/></svg></a>`).join('')}</div>`; },
};
const insRow = (i) => `<div class="pz-ins"><div class="pz-ins-h"><span class="tag ${i.pri === 1 ? 'neg' : i.pri === 2 ? 'warn' : ''}">${['', 'Yüksek öncelik', 'Orta öncelik', 'Düşük öncelik'][i.pri]}</span>${src(i.src)}<span class="tag">${esc(i.dept)}</span></div><b>${esc(i.title)}</b><p><span>Dayanak</span>${esc(i.why)}</p><p><span>Önerilen adım</span>${esc(i.act)}</p></div>`;
const adCard = (a) => `<div class="card pz-ad" data-aid="${esc(a.id)}" tabindex="0" role="button">${a.media ? `<div class="pz-ad-m"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(a.media)}" alt="" onerror="this.parentElement.classList.add('err');this.remove()"></div>` : '<div class="pz-ad-m err"></div>'}<div class="pz-ad-b"><div class="pz-ad-t"><b>${esc(bname(a.brand))}</b>${a.fav ? '<span title="Favori">★</span>' : ''}${a._pending ? '<span class="tag acc">Yayınlanıyor</span>' : ''}</div><div class="pz-ad-h">${esc(a.title || (a.text ?? '').slice(0, 80) || 'Başlıksız reklam')}</div><div class="pz-chips"><span class="tag">${esc((a.platform ?? 'Platform yok').split(' ')[0])}</span>${a.format ? `<span class="tag">${esc(a.format)}</span>` : ''}<span class="tag ${a.status === 'Aktif' ? 'pos' : ''}">${esc(a.status ?? 'Bilinmiyor')}</span></div><div class="small muted num">${a.firstSeen ? 'İlk görülme ' + dTR(a.firstSeen) : 'Kayıt ' + dTR(a.createdAt)}</div></div></div>`;

/* ---------- Formlar ve ayrıntı ---------- */
const fld = (id, label, value, attr = '', cls = '') => `<div class="field ${cls}"><label for="${id}">${label}</label><input id="${id}" value="${esc(value ?? '')}" ${attr}></div>`;
const area = (id, label, value, rows = 3) => `<div class="field full"><label for="${id}">${label}</label><textarea id="${id}" rows="${rows}">${esc(value ?? '')}</textarea></div>`;
function sheet(title, body, onSave, extra = '') {
  H.openDrawer(title, `<form id="pForm" novalidate style="display:contents">${body}</form>`);
  const foot = document.createElement('div'); foot.className = 'sheet-foot'; foot.id = 'yFoot'; foot.innerHTML = `${extra}<button class="btn" type="button" data-close>Vazgeç</button><button class="btn primary" type="button" id="pSave">Kaydet</button>`;
  $('#yFoot')?.remove(); $('#drawerBody').after(foot);
  $('#pSave').onclick = async () => { const b = $('#pSave'); b.disabled = true; b.textContent = 'Kaydediliyor…'; try { if ((await onSave()) !== false) { H.closeDrawer(); route(page); H.toast('Kaydedildi; bir iki dakika içinde herkese yansır'); } else { b.disabled = false; b.textContent = 'Kaydet'; } } catch (e) { b.disabled = false; b.textContent = 'Kaydet'; H.toast(e.message || 'Kaydedilemedi', 'err'); } };
  $('#pForm').onsubmit = (e) => { e.preventDefault(); $('#pSave').click(); };
}
const slug = (s) => low(s).replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
const g = (i) => $(i).value.trim();
function brandForm(id) {
  // Instagram / YouTube alanları kayıtlı değerle dolar; boşsa markanın sitesinden bulunan hesap kullanılır (ipucu olarak gösterilir), "-" takibi kapatır
  const b = id ? merged('brand').find((x) => x.id === id) : null, soc = (id && D.web[id]?.current?.social) || {};
  const hint = (auto, def) => (auto ? `Boşsa sitesinden bulunan: ${auto} · takip etmemek için - yazın` : def);
  sheet(b ? b.name : 'Marka ekle', `<div class="card"><div class="form">${fld('bN', 'Marka adı', b?.name, 'required')}${fld('bW', 'Web sitesi', b?.web, 'inputmode="url" placeholder="https://"')}
    ${fld('bI', 'Instagram', b?.instagram, `placeholder="${esc(hint(soc.instagram && '@' + soc.instagram, b?.self ? 'Boşsa anahtarın bağlı olduğu hesap · takip etmemek için - yazın' : '@kullaniciadi'))}"`)}${fld('bF', 'Facebook', b?.facebook)}${fld('bT', 'TikTok', b?.tiktok, 'placeholder="@kullaniciadi"')}${fld('bY', 'YouTube kanalı', b?.youtube, `placeholder="${esc(hint(soc.youtube && 'youtube.com/' + soc.youtube, 'youtube.com/@kanal ya da /channel/UC…'))}"`, 'full')}
    ${fld('bM', 'Meta reklam kütüphanesi bağlantısı', b?.metaLibrary, 'inputmode="url" placeholder="Markanın sayfasının reklamlarını gösteren adres; boşsa adla arama açılır"', 'full')}${fld('bG', 'Google reklamveren sayfası ya da kimliği (AR…)', b?.googleAds, 'placeholder="adstransparency.google.com/advertiser/AR…"', 'full')}<p class="small muted full" style="margin-top:-6px">Google Reklam Şeffaflık Merkezi'nde markayı aratıp reklamveren sayfasını açın; adres çubuğundaki adresi buraya yapıştırın. Google reklamları bu kimlikle çekilir.</p>
    ${fld('bC', 'Faaliyet gösterdiği ülkeler', b?.countries)}<div class="field"><label for="bS">Fiyat segmenti</label><select id="bS">${opt(['Giriş', 'Orta', 'Üst', 'Lüks'], b?.segment, 'Belirtilmedi')}</select></div>
    ${fld('bK', 'Ürün kategorileri', b?.categories, '', 'full')}${area('bP', 'Marka konumlandırması (kendi notunuz)', b?.positioning)}${area('bA', 'Hedef kitle notu (kendi çıkarımınız)', b?.audience)}</div></div>`, async () => {
    if (g('#bN').length < 2) { $('#bN').focus(); H.toast('Marka adını yazın.', 'err'); return false; }
    const nid = b?.id ?? (slug(g('#bN')) || 'marka') + (brands(true).some((x) => x.id === slug(g('#bN'))) ? '-' + Date.now().toString(36).slice(-3) : '');
    await submit({ t: 'brand.upsert', id: nid, data: { name: g('#bN'), web: g('#bW'), instagram: g('#bI'), facebook: g('#bF'), tiktok: g('#bT'), youtube: g('#bY'), metaLibrary: g('#bM'), googleAds: g('#bG'), countries: g('#bC'), segment: g('#bS'), categories: g('#bK'), positioning: g('#bP'), audience: g('#bA') } });
  });
}
function brandCard(id) {
  const b = brands(true).find((x) => x.id === id); if (!b) return; const w = webOf(b), A = ads().filter((a) => a.brand === id), rows = (pairs) => pairs.filter(([, v]) => v).map(([l, v]) => `<div class="mrow"><span>${l}</span><b>${v}</b></div>`).join('');
  H.openDrawer(b.name, `<div class="card"><div class="pz-bh"><span class="pz-av">${esc(b.name.slice(0, 1))}</span><div><b>${esc(b.name)}</b><div class="small muted">Takip başlangıcı ${dTR(b.since)}${b.updatedAt ? ` · son düzenleme ${dTR(b.updatedAt)} (${esc(b.updatedBy ?? '')})` : ''}</div></div></div>
      <div class="pz-chips" style="margin-top:12px">${libLinks(b).map(([l, u]) => `<a class="btn small" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${l} ↗</a>`).join('')}</div>
      <div class="bar" style="margin-top:12px"><button class="btn primary" id="bEdit">Düzenle</button>${b.self ? '' : `<button class="btn" id="bAd">${ic('i-plus')}Reklam ekle</button>`}<span class="grow"></span>${b.self ? '' : `<button class="btn ghost" id="bArch">${b.archived ? 'Takibe geri al' : 'Arşivle'}</button>`}</div></div>
    <div class="mgroup"><h3>Profil ${src('man')}</h3>${rows([['Fiyat segmenti', esc(b.segment)], ['Ülkeler', esc(b.countries)], ['Ürün kategorileri', esc(b.categories)], ['Konumlandırma', esc(b.positioning)], ['Hedef kitle notu', esc(b.audience)], ['Instagram', b.instagram && '@' + esc(handle(b.instagram))], ['TikTok', b.tiktok && '@' + esc(handle(b.tiktok))], ['YouTube', esc(b.youtube)]]) || '<div class="mrow"><span class="muted">Profil bilgisi girilmedi</span><b></b></div>'}</div>
    <div class="mgroup"><h3>Veri kaynakları</h3><div class="mrow"><span>Ana sayfa izleme<small>${esc(w?.error ?? (w?.lastOk ? 'Son okuma ' + when(w.lastOk) : ''))}</small></span><b>${webTag(b)}</b></div><div class="mrow"><span>Google reklamları<small>${advId(b) ? 'Kimlik ' + advId(b) : 'Reklamveren kimliği (AR…) girilmedi'}</small></span><b>${gAds(b) ? `${gActive(b).length} aktif · ${gAds(b).length} toplam` : '<span class="tag">Veri yok</span>'}</b></div><div class="mrow"><span>Instagram<small>${esc(ig(b)?.error ?? (ig(b)?.username ? '@' + ig(b).username + (ig(b).auto === 'token' ? ' · anahtardan bulundu' : '') : ''))}</small></span><b>${ig(b)?.username ? `${num(ig(b).followers)} takipçi · ${ig(b).posts.length} gönderi` : '<span class="tag">Veri yok</span>'}</b></div><div class="mrow"><span>YouTube<small>${esc(yt(b)?.error ?? (yt(b)?.channel ? yt(b).channel.title + (yt(b).via === 'search' ? ' · adla bulundu, kontrol edin' : '') : ''))}</small></span><b>${yt(b)?.channel ? `${yt(b).channel.subs != null ? num(yt(b).channel.subs) + ' abone' : 'abone sayısı gizli'} · ${yt(b).videos.length} video` : '<span class="tag">Veri yok</span>'}</b></div><div class="mrow"><span>Kaydedilen reklam</span><b>${A.length}</b></div></div>
    ${w?.current ? `<div class="card"><h2>Ana sayfa · son okuma</h2><div class="pz-snap" style="margin-top:10px"><div class="full"><span>SEO başlığı</span><p>${esc(w.current.title)}</p></div><div class="full"><span>Kampanya mesajları</span>${fieldVal('msgs', w.current.msgs)}</div><div class="full"><span>Görseller</span>${fieldVal('banners', w.current.banners)}</div></div></div>` : ''}
    ${A.length ? `<div class="card"><h2>Kayıtlı reklamlar</h2><div class="pz-ads" style="margin-top:10px">${A.map(adCard).join('')}</div></div>` : ''}`);
  $('#bEdit').onclick = () => brandForm(id); if ($('#bAd')) $('#bAd').onclick = () => adForm(null, { brand: id });
  if ($('#bArch')) $('#bArch').onclick = async () => { if (!confirm(b.archived ? `${b.name} yeniden takibe alınsın mı?` : `${b.name} arşivlensin mi? Verileri silinmez, listelerde görünmez.`)) return; try { await submit({ t: 'brand.archive', id, data: { archived: !b.archived } }); H.closeDrawer(); route(page); H.toast('Kaydedildi'); } catch (e) { H.toast(e.message, 'err'); } };
}
function adForm(id, preset = {}) {
  const a = id ? ads().find((x) => x.id === id) : null, v = a ?? { status: 'Aktif', firstSeen: todayISO(), platform: PLATFORMS[0], ...preset };
  sheet(a ? 'Reklamı düzenle' : 'Reklam ekle', `<div class="card"><div class="form"><div class="field"><label for="aB">Marka</label><select id="aB">${opt(rivals().map((b) => [b.id, b.name]), v.brand, 'Seçin')}</select></div><div class="field"><label for="aP">Platform</label><select id="aP">${opt(PLATFORMS, v.platform)}</select></div>
    <div class="field"><label for="aF">Biçim</label><select id="aF">${opt(FORMATS, v.format, 'Belirtilmedi')}</select></div><div class="field"><label for="aS">Durum</label><select id="aS">${opt(AD_STATUS, v.status ?? 'Bilinmiyor')}</select></div>
    ${fld('aSrc', 'Kaynak bağlantısı (resmî kütüphanedeki reklam)', v.source, 'inputmode="url" placeholder="https://www.facebook.com/ads/library/?id=…"', 'full')}${fld('aM', 'Görsel adresi', v.media, 'inputmode="url" placeholder="Görsele sağ tıklayıp “resim adresini kopyala”"', 'full')}
    ${fld('aT', 'Başlık', v.title, '', 'full')}${area('aX', 'Reklam metni', v.text, 4)}${fld('aC', 'CTA metni', v.cta, 'placeholder="Hemen alışveriş yap"')}${fld('aU', 'Hedef bağlantı', v.url, 'inputmode="url"')}
    ${fld('aD1', 'İlk görülme', v.firstSeen, 'type="date"')}${fld('aD2', 'Son görülme', v.lastSeen, 'type="date"')}${fld('aK', 'Kampanya', v.campaign, 'placeholder="ör. Yılbaşı, Black Friday"')}${fld('aG', 'Ürün kategorisi', v.category, 'placeholder="ör. Tektaş"')}
    ${fld('aE', 'Etiketler', v.tags, 'placeholder="virgülle ayırın"', 'full')}${area('aN', 'Notunuz', v.note)}<div class="field full"><label class="switch"><input type="checkbox" id="aFav"${v.fav ? ' checked' : ''}>Favori</label></div></div></div>`, async () => {
    if (!g('#aB')) { $('#aB').focus(); H.toast('Markayı seçin.', 'err'); return false; } if (!g('#aT') && !g('#aX') && !g('#aSrc')) { $('#aSrc').focus(); H.toast('Kaynak bağlantısı, başlık ya da metinden en az birini girin.', 'err'); return false; }
    await submit({ t: 'ad.upsert', id: a?.id ?? 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), data: { brand: g('#aB'), platform: g('#aP'), format: g('#aF'), status: g('#aS'), source: g('#aSrc'), media: g('#aM'), title: g('#aT'), text: g('#aX'), cta: g('#aC'), url: g('#aU'), firstSeen: g('#aD1'), lastSeen: g('#aD2'), campaign: g('#aK'), category: g('#aG'), tags: g('#aE'), note: g('#aN'), fav: $('#aFav').checked ? 1 : 0 } });
  }, a ? '<button class="btn ghost left" type="button" id="aDel" style="color:var(--neg)">Sil</button>' : '');
  if (a) $('#aDel').onclick = async () => { if (!confirm('Bu reklam kaydı silinsin mi?')) return; try { await submit({ t: 'ad.delete', id: a.id }); H.closeDrawer(); route(page); H.toast('Silindi'); } catch (e) { H.toast(e.message, 'err'); } };
}
function adCardOpen(id) {
  const a = ads().find((x) => x.id === id); if (!a) return; const row = (l, v) => (v ? `<div class="mrow"><span>${l}</span><b>${v}</b></div>` : '');
  H.openDrawer(bname(a.brand), `${a.media ? `<div class="pz-full"><img referrerpolicy="no-referrer" src="${esc(a.media)}" alt="${esc(a.title ?? 'Reklam görseli')}"></div>` : ''}
    <div class="card"><div class="pz-chips">${src('man', esc(a.createdBy ?? ''))}<span class="tag ${a.status === 'Aktif' ? 'pos' : ''}">${esc(a.status ?? 'Bilinmiyor')}</span></div>${a.title ? `<h2 style="margin-top:10px">${esc(a.title)}</h2>` : ''}${a.text ? `<p class="pz-text">${esc(a.text)}</p>` : ''}
      <div class="bar" style="margin-top:12px">${a.source ? `<a class="btn primary" href="${esc(a.source)}" target="_blank" rel="noopener noreferrer">Kaynakta aç ↗</a>` : ''}${a.url ? `<a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">Hedef sayfa ↗</a>` : ''}<span class="grow"></span><button class="btn" id="aEdit">Düzenle</button></div></div>
    <div class="mgroup"><h3>Reklam bilgileri</h3>${row('Platform', esc(a.platform))}${row('Biçim', esc(a.format))}${row('CTA', esc(a.cta))}${row('İlk görülme', a.firstSeen && dTR(a.firstSeen))}${row('Son görülme', a.lastSeen && dTR(a.lastSeen))}${row('Kampanya', esc(a.campaign))}${row('Ürün kategorisi', esc(a.category))}${row('Etiketler', esc(a.tags))}</div>
    ${a.note ? `<div class="card"><h2>Not</h2><p class="pz-text">${esc(a.note)}</p></div>` : ''}
    <div class="note">Bu kayıt bir ekip üyesi tarafından elle girildi. Harcama, gösterim, tıklama ve hedef kitle gibi performans verileri rakip reklamlarında erişilebilir değildir ve gösterilmez.</div>`);
  $('#aEdit').onclick = () => adForm(id);
}

/* ---------- Yönlendirme ---------- */
let last = null, page = 'genel';
export function route(name) {
  page = pages[name] ? name : 'genel'; const tab = TABS.includes(page) ? page : 'menu';
  $$('#navP a[data-p]').forEach((a) => { const on = a.dataset.p === page; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  $$('#tabbarP [data-p]').forEach((a) => a.classList.toggle('on', a.dataset.p === tab)); $('#tabbarP').style.setProperty('--i', TABS.indexOf(tab));
  $('#pageTitle').textContent = TITLES[page][0]; $('#pageSub').textContent = TITLES[page][1]; document.title = `${TITLES[page][0]} · Pazarlama İstihbaratı`;
  H.resetCharts(); const view = $('#view'), changed = last !== page, y = scrollY; last = page;
  pages[page](view);
  if (changed) { view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); scrollTo(0, 0); } else scrollTo(0, y);
}
export const leave = () => { last = null; };
export function refresh(data, generatedAt) { if (!H) return; D = { brands: [], ads: [], web: {}, google: null, youtube: null, instagram: null, ...(data ?? {}) }; GEN = generatedAt; if (document.documentElement.dataset.app === 'p' && !document.querySelector('.sheet-root.open')) route(page); }
export function init(host) {
  H = host; D = { brands: [], ads: [], web: {}, google: null, youtube: null, instagram: null, ...(host.data ?? {}) }; GEN = host.generatedAt;
  const live = () => document.documentElement.dataset.app === 'p';
  document.addEventListener('click', (e) => { if (!live()) return; const p = e.target.closest('[data-yt]'); if (p) { const id = p.dataset.yt.replace(/[^\w-]/g, ''); p.outerHTML = `<div class="pz-fm"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="YouTube videosu" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>`; return; } if (e.target.closest('a[target],a.btn,button,select,input,summary,video')) return; const b = e.target.closest('[data-bid]'); if (b) return brandCard(b.dataset.bid); const a = e.target.closest('[data-aid]'); if (a) return adCardOpen(a.dataset.aid); });
  document.addEventListener('keydown', (e) => { if (live() && e.key === 'Enter' && e.target.matches?.('[data-bid],[data-aid]')) e.target.click(); });
}
