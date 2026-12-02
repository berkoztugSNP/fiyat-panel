// Ortak mantık: sınıflandırma, segmentleme, muadil eşleştirme. Hem tarayıcıda hem build adımında kullanılır.
export const norm = (s) => String(s ?? '').toLocaleLowerCase('tr-TR').replace(/â/g, 'a').replace(/î/g, 'i').replace(/\s+/g, ' ').trim();

const CATS = [
  ['Alyans', /alyans/], ['Set', /\bset(i|ler|leri)?\b|takım/], ['Yüzük', /yüzük/], ['Kolye', /kolye|gerdanl|madalyon/],
  ['Küpe', /küpe/], ['Bileklik', /bileklik|bilezik|kelepçe/], ['Piercing', /piercing|hızma/], ['Halhal', /halhal/],
  ['Broş', /broş/], ['Kol Düğmesi', /kol düğme/], ['Charm', /charm|uç\b/],
];
const MODELS = [
  ['Tektaş', /tek ?taş|solitaire|solo/], ['Beştaş', /beş ?taş|5 ?taş/], ['Üçtaş / Tria', /üç ?taş|tria|3 ?taş/],
  ['Tamtur', /tam ?tur/], ['Yarımtur', /yarım ?tur/], ['Su Yolu', /su ?yolu|tenis/], ['Baget', /baget/],
  ['Harf', /harf/], ['Halka', /halka/], ['Kalp', /kalp/], ['Yonca', /yonca/], ['Sonsuzluk', /sonsuz/],
  ['Kelebek', /kelebek/], ['Yıldız', /yıldız/], ['Çiçek', /çiçek|papatya/], ['Nazar / Göz', /nazar|göz\b/],
  ['Anahtar', /anahtar/], ['Haç / İnanç', /haç|allah|ayet|elif|vav\b/], ['Entourage / Anturaj', /anturaj|entourage|montür/],
];
const GEMS = [['Elmas', /elmas/], ['Safir', /safir/], ['Yakut', /yakut/], ['Zümrüt', /zümrüt/], ['İnci', /inci/], ['Siyah Pırlanta', /siyah pırlanta/], ['Renkli Taş', /renkli taş|ametist|topaz|akuamarin|kuvars|tanzanit|turmalin|opal|granat|sitrin|morganit/]];

export const CT_BUCKETS = [[0, 0.05, '0,05 ct altı'], [0.05, 0.1, '0,05–0,09 ct'], [0.1, 0.15, '0,10–0,14 ct'], [0.15, 0.2, '0,15–0,19 ct'], [0.2, 0.25, '0,20–0,24 ct'], [0.25, 0.3, '0,25–0,29 ct'], [0.3, 0.4, '0,30–0,39 ct'], [0.4, 0.5, '0,40–0,49 ct'], [0.5, 0.7, '0,50–0,69 ct'], [0.7, 1, '0,70–0,99 ct'], [1, 1.5, '1,00–1,49 ct'], [1.5, 99, '1,50 ct ve üzeri']];
export const bucketOf = (ct) => { if (ct == null) return -1; const i = CT_BUCKETS.findIndex(([a, b]) => ct >= a - 1e-9 && ct < b - 1e-9); return i; };
export const bucketLabel = (i) => (i < 0 ? 'Karat belirtilmemiş' : CT_BUCKETS[i][2]);

// "F/G" -> ['F','G'] ; "VS/SI" -> ['VS','SI']
const split = (s) => (s ? String(s).toUpperCase().replace(/\./g, '').split(/[\/\-\s,]+/).filter(Boolean) : []);

export function classify(p) {
  const n = norm(p.name), c = norm((p.cats ?? []).join(' | ')), all = n + ' | ' + c;
  const cat = (CATS.find(([, r]) => r.test(n)) ?? CATS.find(([, r]) => r.test(c)) ?? ['Diğer'])[0];
  const gem = (GEMS.find(([, r]) => r.test(all)) ?? [null])[0];
  let model = (MODELS.find(([, r]) => r.test(n)) ?? MODELS.find(([, r]) => r.test(c)) ?? [null])[0];
  if (!model) model = gem ? 'Renkli Taşlı' : 'Tasarım';
  if (model === 'Tektaş' && /ikili|twins|çift taş/.test(n)) model = 'İkili Tektaş';
  const dia = (p.stones ?? []).filter((s) => /pırlanta|elmas|diamond/.test(norm(s.type)) && !/siyah/.test(norm(s.type)));
  let ct = dia.reduce((a, s) => a + (s.ct ?? 0), 0) || null;
  if (ct == null) { const m = n.match(/(\d+[.,]\d+)\s*(karat|ct)/); if (m) ct = parseFloat(m[1].replace(',', '.')); }
  // Renkli taşlı ürünlerde karşılaştırma toplam karat (pırlanta + renkli taş) üzerinden yapılır; markaların ortak verdiği değer budur.
  if (gem && gem !== 'Elmas' && gem !== 'Siyah Pırlanta' && gem !== 'İnci') { const tot = (p.stones ?? []).reduce((x, st) => x + (st.ct ?? 0), 0); if (tot > 0) ct = tot; }
  if (ct != null) ct = Math.round(ct * 1000) / 1000;
  const main = dia.slice().sort((a, b) => (b.ct ?? 0) - (a.ct ?? 0))[0];
  const erkek = /erkek/.test(all);
  // Emsal eşleşmesini etkileyen ayrıntılar: sertifika, taş kesimi (adından), tektaşta merkez taşın payı
  const cert = /forevermark/.test(n) ? 'Forevermark' : /\b(hrd|gia|igi)\b/.test(n) ? 'Sertifikalı' : null;
  const cut = (['oval', 'prenses', 'damla', 'markiz', 'kalp', 'zümrüt kesim', 'baget'].find((k) => n.includes(k)) ?? (/^kare|\bkare\b/.test(n) ? 'prenses' : null)) || ((p.stones ?? []).length && main?.shape && !/yuvarlak/i.test(main.shape) ? norm(main.shape) : 'yuvarlak');
  let centerCt = null, centerShare = null;
  if (dia.some((x) => x.count)) { centerCt = Math.max(...dia.map((x) => (x.ct ?? 0) / (x.count || 1))); const tot = dia.reduce((a, x) => a + (x.ct ?? 0), 0); centerShare = tot ? centerCt / tot : null; }
  const designed = /tasarım|vintage|halo|çevre|yan taş|montür|anturaj/.test(n);
  // Segmentlemede safir/yakut/zümrüt vb. tek 'Renkli Taş' grubunda toplanır (markalar taşı farklı ayrıntıda adlandırıyor); ayrıntı gemDetail'de kalır.
  const COLORED = ['Safir', 'Yakut', 'Zümrüt', 'Renkli Taş'];
  const gemDetail = gem;
  // Pırlantasız altın ürünler (taşsız ya da zirkon) pırlantalı ürünlerle aynı gruba girmez; laboratuvar pırlantası da ayrıdır.
  const lab = dia.some((x) => /lab|sentetik/.test(norm(x.type))) || /lab(oratuvar)?\.? ?pırlanta|lab grown/.test(n);
  const noDia = !dia.length && !/pırlanta|elmas|diamond/.test(all);
  const gemG = COLORED.includes(gem) ? 'Renkli Taş' : gem ?? (lab ? 'Lab Pırlanta' : noDia ? 'Altın' : null);
  return { cat, model, gem: gemG ?? 'Pırlanta', gemDetail, ct, bucket: bucketOf(ct), color: /^[D-N](\/[D-N])*$/i.test(String(main?.color ?? '').replace(/[\s-]+/g, '/')) ? main.color : null, clarity: main?.clarity ?? null, shape: main?.shape ?? null, erkek, cert, cut, centerCt, centerShare, designed };
}

/* ---------- Ürün araması ----------
   Türkçe karakter, büyük/küçük harf, boşluk ve küçük yazım farklarına dayanıklıdır. Sayılar anlamına göre okunur:
   "3,37", "3.37 ct", "0,50 karat", "50 puan" → karat · "14 ayar", "14k" → ayar · "8,09 gr" → gram ·
   tek başına küçük sayılar ("1", "5") → karat (1,00 ct), ayar ya da adda geçen sayı ("5 taş") · uzun sayılar ve kodlar (SP05498) → metin. */
export const fold = (s) => norm(s).replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Arama metni: "F-G" / "E / SI" → "f/g" / "e/si"; noktalama boşluğa çevrilir, sayılardaki virgül ve nokta korunur
const clean = (s) => s.replace(/\s*\/\s*|(?<=\p{L})-(?=\p{L})/gu, '/').replace(/[.,](?!\d)/g, ' ').replace(/[^\p{L}\p{N}\/.,]+/gu, ' ').replace(/\s+/g, ' ').trim();
const tidy = (s) => clean(fold(s)), tidyT = (s) => clean(norm(s));
const pnum = (s) => parseFloat(String(s).replace(',', '.').replace(/^\./, '0.'));
const AYARS = [8, 9, 10, 14, 18, 21, 22, 24];
const UNIT = { karat: 'ct', carat: 'ct', krt: 'ct', ct: 'ct', puan: 'pt', pt: 'pt', ayar: 'ayar', kt: 'k', k: 'k', gram: 'gr', gr: 'gr', g: 'gr' };
const NUM_RE = /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)?|[.,]\d+)\s*(karat|carat|krt|ct|puan|pt|ayar|kt|k|gram|gr|g)?\.?(?![\p{L}\p{N}])/gu;
const STOP = new Set(['ct', 'karat', 'krt', 'carat', 'ayar', 'gr', 'gram', 'puan', 've', 'ile', 'icin']);
// Türkçe harf içeren kelimeler Türkçe yazımla birebir aranır ("taş" "tasarım"a takılmasın); İngilizce klavyeyle yazılanlar harf farkı gözetmeden
const TR = /[ıçğöşü]/;
const SUFFIX_T = ['larının', 'lerinin', 'ları', 'leri', 'lar', 'ler', 'lık', 'lik', 'luk', 'lük', 'lı', 'li', 'lu', 'lü', 'sı', 'si', 'su', 'sü', 'ın', 'in', 'un', 'ün'];
const SUFFIX_F = ['larinin', 'lerinin', 'lari', 'leri', 'lar', 'ler', 'lik', 'luk', 'li', 'lu', 'si', 'su', 'in', 'un'];
const MODEL_ALIAS = { 'Su Yolu': 'suyolu tenis', 'Tektaş': 'tek taş solitaire', 'İkili Tektaş': 'çift taş', 'Beştaş': 'beş taş 5 taş', 'Üçtaş / Tria': 'üç taş 3 taş tria', 'Tamtur': 'tam tur', 'Yarımtur': 'yarım tur' };
const BASE_MODELS = new Set(['Tasarım', 'Renkli Taşlı']); // sınıflandırmanın yedek adları; aramada anlam taşımaz
export function parseQuery(raw) {
  const Q = { raw: String(raw ?? '').trim(), carats: [], ayars: [], grams: [], flex: [], words: [], shown: [] };
  const rest = norm(Q.raw).replace(NUM_RE, (m, n, u) => {
    const v = pnum(n), dec = /[.,]/.test(n), unit = u ? UNIT[u] : null;
    if (!Number.isFinite(v)) return m;
    if (unit === 'ct') { if (v > 0) Q.carats.push(v); return ' '; }
    if (unit === 'pt') { if (v > 0) Q.carats.push(Math.round(v) / 100); return ' '; }
    if (unit === 'ayar' || unit === 'k') { if (!dec && AYARS.includes(v)) { Q.ayars.push(v); return ' '; } return m; }
    if (unit === 'gr') { const d = (n.split(/[.,]/)[1] ?? '').length; if (v > 0) Q.grams.push({ v, tol: (d ? 0.5 * 10 ** -d : 0.5) + 1e-9 }); return ' '; }
    if (dec) { if (v > 0 && v <= 30) { Q.carats.push(v); return ' '; } return m; }
    if (n.length <= 2 && v > 0 && v <= 30) { Q.flex.push(v); return ' '; }
    return m; // uzun sayılar (ürün kodu) metin olarak aranır
  });
  for (const tok of rest.split(/\s+/)) for (const t of tidyT(tok).split(' ')) {
    const f = fold(t);
    if (t && !STOP.has(f) && (t.length > 1 || /\d/.test(t))) { Q.words.push({ t, f }); Q.shown.push(t); }
  }
  return Q;
}
export const queryEmpty = (Q) => !Q || !(Q.carats.length || Q.ayars.length || Q.grams.length || Q.flex.length || Q.words.length);
// Aramanın nasıl anlaşıldığı (arayüzde gösterilir)
export function describeQuery(Q) {
  const f2 = (v) => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return [...Q.carats.map((v) => f2(v) + ' ct'), ...Q.ayars.map((a) => a + ' ayar'), ...Q.grams.map((g) => g.v.toLocaleString('tr-TR') + ' gr'), ...Q.flex.map((n) => `${n} (karat, ayar ya da sayı)`), ...[...new Set(Q.shown)].map((w) => `“${w}”`)];
}
function searchIndex(p, extra) {
  if (p._sx) return p._sx;
  const text = [p.name, p.code, p.cat, BASE_MODELS.has(p.model) ? '' : p.model, MODEL_ALIAS[p.model], p.gem, p.gemDetail, p.color, p.clarity, p.ayar ? p.ayar + ' ayar' : '', p.metalColor, p.metal, p.cert, p.erkek ? 'erkek' : '', extra].filter(Boolean).join(' ');
  const h = tidy(text), hT = tidyT(text), words = (x) => [...new Set(x.split(' ').filter((w) => w.length >= 4 && !/\d/.test(w)))];
  const pairs = (x) => { const a = x.split(' '), o = []; for (let i = 0; i + 1 < a.length; i++) o.push(a[i] + a[i + 1]); return o; }; // "su yolu" ↔ "suyolu", "tek taş" ↔ "tektaş"
  const cts = p.ct != null ? [p.ct] : [];
  for (const m of norm(p.name).matchAll(NUM_RE)) { // addaki karat değerleri de geçerlidir (taşlardan hesaplanan karat addakinden biraz farklı olabilir)
    const u = m[2] ? UNIT[m[2]] : null; let v = pnum(m[1]);
    if (u === 'pt') v /= 100; else if (u !== 'ct') continue;
    // Taşlardan hesaplanan karat varsa addaki değer yalnızca ona yakınsa sayılır ("1 Karat Görünümlü" ama 0,35 ct gibi adlar yanıltmasın)
    if (v > 0 && (p.ct == null || Math.abs(v - p.ct) <= Math.max(0.02, p.ct * 0.1)) && !cts.some((x) => Math.abs(x - v) < 1e-6)) cts.push(v);
  }
  const nums = new Set(tidy(p.name).match(/(?<![\p{L}\d.,])\d+(?![.,]?\d)/gu) ?? []); // adda tek başına geçen sayılar ("5 taş", "3 sıra")
  return (p._sx = { h, hT, pairs: pairs(h), pairsT: pairs(hT), words: words(h), wordsT: words(hT), cts, nums });
}
// En çok bir harf farkı (eksik, fazla, yanlış ya da yer değiştirmiş harf)
function near1(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  const ra = a.slice(i), rb = b.slice(i);
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra.length > 1 && ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}
function wordHit({ t, f }, ix) {
  const tr = TR.test(t), w = tr ? t : f, h = tr ? ix.hT : ix.h;
  if (h.includes(w) || (tr ? ix.pairsT : ix.pairs).some((j) => j.startsWith(w))) return true;
  if (/\d/.test(w)) return false; // kodlarda yaklaşık eşleşme yapılmaz
  for (const s of tr ? SUFFIX_T : SUFFIX_F) if (w.length - s.length >= 3 && w.endsWith(s) && h.includes(w.slice(0, -s.length))) return true; // pırlantalı → pırlanta, yüzükler → yüzük
  if (w.length >= 5) for (const x of tr ? ix.wordsT : ix.words) if (near1(w, x) || (x.length > w.length && near1(w, x.slice(0, w.length)))) return true; // küçük yazım hataları
  return false;
}
// relax: karat tam tutmuyorsa ±%5 yakın karatlar
export function matchProduct(p, Q, relax = false, extra) {
  if (queryEmpty(Q)) return true;
  const ix = searchIndex(p, typeof extra === 'function' ? extra(p) : extra);
  const ctOk = (v) => { const tol = relax ? Math.max(0.01, v * 0.05) : 0.005; return ix.cts.some((x) => Math.abs(x - v) <= tol + 1e-9); };
  return Q.carats.every(ctOk) && Q.ayars.every((a) => +p.ayar === a) && Q.grams.every((g) => p.gram != null && Math.abs(p.gram - g.v) <= g.tol)
    && Q.flex.every((n) => ctOk(n) || +p.ayar === n || ix.nums.has(String(n))) && Q.words.every((w) => wordHit(w, ix));
}
// Sonuç yoksa ve aramada karat varsa yakın karatlara bakılır; { list, relaxed } döner
export function searchProducts(list, Q, get = (x) => x, extra) {
  if (queryEmpty(Q)) return { list, relaxed: false };
  const strict = list.filter((x) => matchProduct(get(x), Q, false, extra));
  if (strict.length || !(Q.carats.length || Q.flex.length)) return { list: strict, relaxed: false };
  return { list: list.filter((x) => matchProduct(get(x), Q, true, extra)), relaxed: true };
}

export const segKey = (p) => [p.cat, p.model, p.gem, p.bucket, p.ayar ?? 0, p.cert ?? ''].join('|');
export const segLabel = (p) => `${p.ct != null ? bucketLabel(p.bucket) + ' ' : ''}${p.model} ${p.gem === 'Pırlanta' ? 'Pırlanta ' : p.model === 'Renkli Taşlı' ? '' : p.gem + ' '}${p.cat}${p.ayar ? ' · ' + p.ayar + ' ayar' : ''}${p.cert ? ' · ' + p.cert : ''}`;

export const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// İki ürünün "muadil" olma puanı (0–100). null => karşılaştırılamaz.
export function matchScore(a, b, exact = false) {
  if (a.cat !== b.cat || a.model !== b.model || a.gem !== b.gem) return null;
  if (a.ayar && b.ayar && a.ayar !== b.ayar) return null;
  if ((a.ct == null) !== (b.ct == null)) return null;
  if ((a.cert ?? '') !== (b.cert ?? '')) return null; // sertifikalı taş ayrı emsal grubudur
  const solitaire = /Tektaş/.test(a.model);
  if (solitaire || a.model === 'Beştaş') { if (a.cut !== b.cut) return null; }
  // Tektaşta toplam karatın çoğu yan taşlardan geliyorsa klasik tektaşla emsal sayılmaz
  if (solitaire && exact) for (const [x, y] of [[a, b], [b, a]]) if (y.centerShare != null && y.centerShare < 0.75 && !x.designed && !(x.centerShare != null && x.centerShare < 0.75)) return null;
  let s = 55;
  if (a.ct != null) {
    const d = Math.abs(a.ct - b.ct), tol = exact ? 0.0051 : Math.max(0.02, a.ct * 0.12); // exact: iki ondalığa kadar aynı karat
    if (d > tol) return null;
    s += 20 * (1 - d / tol);
  } else s += 5;
  const ov = (x, y) => { const X = split(x), Y = split(y); if (!X.length || !Y.length) return 0.4; return X.some((v) => Y.includes(v)) ? 1 : 0; };
  s += 9 * ov(a.color, b.color) + 9 * ov(a.clarity, b.clarity);
  if (a.metalColor && b.metalColor) s += norm(a.metalColor) === norm(b.metalColor) ? 4 : 0; else s += 2;
  if (a.shape && b.shape) s += norm(a.shape) === norm(b.shape) ? 3 : -6; else s += 1;
  if (a.gemDetail && b.gemDetail && a.gemDetail !== b.gemDetail && a.gemDetail !== 'Renkli Taş' && b.gemDetail !== 'Renkli Taş') s -= 12;
  return Math.round(Math.max(0, Math.min(100, s)));
}

// products: sınıflandırılmış aktif ürünler. Döner: Map(segKey -> {key,label,cat,model,gem,bucket,ayar, byBrand:{brand:[p...]}})
export function buildSegments(products) {
  const m = new Map();
  for (const p of products) {
    if (p.active === false || !p.price) continue;
    const k = segKey(p);
    let s = m.get(k);
    if (!s) m.set(k, (s = { key: k, label: segLabel(p), cat: p.cat, model: p.model, gem: p.gem, bucket: p.bucket, ayar: p.ayar ?? null, byBrand: {}, n: 0 }));
    (s.byBrand[p.brand] ??= []).push(p); s.n++;
  }
  for (const s of m.values()) {
    s.stats = {};
    for (const [b, list] of Object.entries(s.byBrand)) {
      const pr = list.map((p) => p.price);
      s.stats[b] = { n: list.length, min: Math.min(...pr), max: Math.max(...pr), med: median(pr) };
    }
  }
  return m;
}

// Bir ürünün diğer markalardaki en iyi muadilleri
export function equivalents(p, segments, perBrand = 3, exact = false) {
  const seg = segments.get(segKey(p));
  const out = [];
  // komşu karat aralıkları da aday (aralık sınırındaki ürünler için)
  const cands = [];
  for (const d of [0, -1, 1]) {
    const s = d === 0 ? seg : segments.get([p.cat, p.model, p.gem, p.bucket + d, p.ayar ?? 0, p.cert ?? ''].join('|'));
    if (s) for (const [b, l] of Object.entries(s.byBrand)) if (b !== p.brand) cands.push(...l);
  }
  const by = {};
  for (const c of cands) { const sc = matchScore(p, c, exact); if (sc != null) (by[c.brand] ??= []).push({ p: c, score: sc }); }
  for (const [b, l] of Object.entries(by)) { l.sort((x, y) => y.score - x.score || Math.abs(x.p.price - p.price) - Math.abs(y.p.price - p.price)); out.push(...l.slice(0, perBrand)); }
  return out;
}

// p'nin fiyatını ref markadaki muadillerle kıyasla: {refMed, diffPct, n} | null
export function versusRef(p, refBrand, segments) {
  if (!refBrand || p.brand === refBrand) return null;
  const eq = equivalents(p, segments, 5).filter((e) => e.p.brand === refBrand);
  let prices = eq.map((e) => e.p.price), basis = 'muadil';
  if (!prices.length) { const st = segments.get(segKey(p))?.stats?.[refBrand]; if (!st) return null; prices = [st.med]; basis = 'segment'; }
  const refMed = median(prices);
  return { refMed, diffPct: (p.price / refMed - 1) * 100, n: prices.length, basis };
}

/* ---------- Kıyas yorumu: fiyat farkını taş ve gram özellikleriyle birlikte okur ---------- */
const CLARITY = ['I3', 'I2', 'I1', 'I', 'SI3', 'SI2', 'SI', 'SI1', 'VS2', 'VS', 'VS1', 'VVS2', 'VVS', 'VVS1', 'IF', 'FL'];
const COLORS = 'MLKJIHGFED';
// Aralık verilmişse ("F/G", "VS/SI") ortalama derece alınır
const grade = (v, scale) => { const xs = split(v).map((x) => (typeof scale === 'string' ? scale.indexOf(x) : scale.indexOf(x))).filter((i) => i >= 0); return xs.length ? xs.reduce((a, c) => a + c, 0) / xs.length : null; };
export const clarityRank = (v) => grade(v, CLARITY);
export const colorRank = (v) => grade(v, COLORS);
const fmt = (n, d = 2) => n.toLocaleString('tr-TR', { maximumFractionDigits: d });

// mine: bizim ürün, other: rakip ürün. Döner: { diffPct, perCt:{mine,other,diffPct}, quality (-/0/+ rakip lehine), notes[], verdict, tone }
export function compareNote(mine, other) {
  const diffPct = (other.price / mine.price - 1) * 100;
  const notes = []; let q = 0;
  const perCt = mine.ct && other.ct ? { mine: mine.price / mine.ct, other: other.price / other.ct } : null;
  if (perCt) perCt.diffPct = (perCt.other / perCt.mine - 1) * 100;
  if (mine.ct != null && other.ct != null) {
    const d = other.ct - mine.ct;
    if (Math.abs(d) >= 0.005) { notes.push(`Rakibin karatı ${fmt(Math.abs(d))} ct ${d > 0 ? 'fazla' : 'az'} (${fmt(other.ct)} / ${fmt(mine.ct)} ct)`); q += d > 0 ? 1 : -1; }
  }
  if (/Tektaş/.test(other.model) && other.centerShare != null && other.centerShare < 0.75 && other.ct) notes.push(`Rakipte merkez taş ${fmt(other.centerCt)} ct; toplam karatın kalanı yan taşlar`);
  const c1 = clarityRank(mine.clarity), c2 = clarityRank(other.clarity);
  if (c1 != null && c2 != null && Math.abs(c2 - c1) >= 1) { notes.push(`Rakibin berraklığı ${c2 > c1 ? 'daha yüksek' : 'daha düşük'} (${other.clarity} / ${mine.clarity})`); q += c2 > c1 ? 2 : -2; }
  const k1 = colorRank(mine.color), k2 = colorRank(other.color);
  if (k1 != null && k2 != null && Math.abs(k2 - k1) >= 1) { notes.push(`Rakibin taş rengi ${k2 > k1 ? 'daha iyi' : 'daha düşük'} (${other.color} / ${mine.color})`); q += k2 > k1 ? 1 : -1; }
  if (mine.gram && other.gram) {
    const g = other.gram - mine.gram, gp = (g / mine.gram) * 100;
    if (Math.abs(gp) >= 10) { notes.push(`Rakip ürün ${fmt(Math.abs(g))} gr ${g > 0 ? 'daha ağır' : 'daha hafif'} (${fmt(other.gram)} / ${fmt(mine.gram)} gr)`); q += g > 0 ? 1 : -1; }
  }
  if (mine.metalColor && other.metalColor && norm(mine.metalColor) !== norm(other.metalColor)) notes.push(`Altın rengi farklı (${other.metalColor} / ${mine.metalColor})`);

  let verdict, tone;
  const cheap = diffPct < -3, exp = diffPct > 3;
  if (!cheap && !exp) { verdict = q > 0 ? 'Fiyatlar aynı seviyede ama rakibin özellikleri daha yüksek' : q < 0 ? 'Fiyatlar aynı seviyede, bizim ürünün özellikleri daha yüksek' : 'Fiyat ve özellikler aynı seviyede'; tone = q > 0 ? 'risk' : q < 0 ? 'good' : 'eq'; }
  else if (cheap) { verdict = q > 0 ? 'Rakip hem ucuz hem özellikleri daha yüksek: fiyatımız gözden geçirilmeli' : q < 0 ? 'Rakip ucuz, ancak özellikleri daha düşük: fark kısmen kaliteyle açıklanıyor' : 'Rakip benzer özelliklerle daha ucuz: fiyat baskısı var'; tone = q < 0 ? 'eq' : 'risk'; }
  else { verdict = q > 0 ? 'Rakip pahalı, ancak özellikleri daha yüksek: fark kısmen kaliteyle açıklanıyor' : q < 0 ? 'Biz hem ucuz hem özelliklerimiz daha yüksek: fiyat artışına alan olabilir' : 'Benzer özelliklerle biz daha ucuzuz'; tone = q > 0 ? 'eq' : 'good'; }
  return { diffPct, perCt, quality: q, notes, verdict, tone };
}
