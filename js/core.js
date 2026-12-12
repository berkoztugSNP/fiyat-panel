// Ortak mantık: sınıflandırma, segmentleme, muadil eşleştirme. Hem tarayıcıda hem build adımında kullanılır.
export const norm = (s) => String(s ?? '').toLocaleLowerCase('tr-TR').replace(/â/g, 'a').replace(/î/g, 'i').replace(/\s+/g, ' ').trim();

const CATS = [
  ['Alyans', /alyans/], ['Set', /\bset(i|ler|leri)?\b|takım/], ['Yüzük', /yüzük/], ['Kolye', /kolye|gerdanl|madalyon/],
  ['Küpe', /küpe/], ['Bileklik', /bileklik|bilezik|kelepçe/], ['Piercing', /piercing|hızma/], ['Halhal', /halhal/],
  // Atasay broşa "brolog", bebek iğnesine "iğne" diyor; "uç" tek başına kelimeyken charm'dır ("uçak" değil)
  ['Broş', /broş|brolog|iğne/], ['Kol Düğmesi', /kol düğme/], ['Charm', /charm|(?<![a-zçğıöşü])uç(?![a-zçğıöşü])/],
  ['Şahmeran', /şahmeran/], ['Tespih', /tespih/], // en sonda: "Şahmeran Kolye" kolyedir
];
const MODELS = [
  ['Tektaş', /tek ?taş|solitaire|solo/], ['Beştaş', /beş ?taş|5 ?taş/], ['Üçtaş / Tria', /üç ?taş|tria|3 ?taş/],
  ['Tamtur', /tam ?tur/], ['Yarımtur', /yarım ?tur/], ['Su Yolu', /su ?yolu|tenis/], ['Baget', /baget/],
  ['Harf', /harf/], ['Halka', /halka/], ['Kalp', /kalp/], ['Yonca', /yonca/], ['Sonsuzluk', /sonsuz/],
  ['Kelebek', /kelebek/], ['Yıldız', /yıldız/], ['Çiçek', /çiçek|papatya/], ['Nazar / Göz', /nazar|göz\b/],
  ['Anahtar', /anahtar/], ['Haç / İnanç', /haç|allah|ayet|elif|vav\b/], ['Entourage / Anturaj', /anturaj|entourage|montür/],
];
// İnci yalnızca kelime başında aranır: "zincir" içindeki "inci" inci sayılmaz ("incili" sayılır).
const GEMS = [['Elmas', /elmas/], ['Safir', /safir/], ['Yakut', /yakut/], ['Zümrüt', /zümrüt/], ['İnci', /(?<![a-zçğıöşü])inci/],['Siyah Pırlanta', /siyah pırlanta/], ['Renkli Taş', /renkli taş|ametist|topaz|akuamarin|kuvars|tanzanit|turmalin|opal|granat|sitrin|morganit/]];

export const CT_BUCKETS = [[0, 0.05, '0,05 ct altı'], [0.05, 0.1, '0,05–0,09 ct'], [0.1, 0.15, '0,10–0,14 ct'], [0.15, 0.2, '0,15–0,19 ct'], [0.2, 0.25, '0,20–0,24 ct'], [0.25, 0.3, '0,25–0,29 ct'], [0.3, 0.4, '0,30–0,39 ct'], [0.4, 0.5, '0,40–0,49 ct'], [0.5, 0.7, '0,50–0,69 ct'], [0.7, 1, '0,70–0,99 ct'], [1, 1.5, '1,00–1,49 ct'], [1.5, 99, '1,50 ct ve üzeri']];
export const bucketOf = (ct) => { if (ct == null) return -1; const i = CT_BUCKETS.findIndex(([a, b]) => ct >= a - 1e-9 && ct < b - 1e-9); return i; };
export const bucketLabel = (i) => (i < 0 ? 'Karat belirtilmemiş' : CT_BUCKETS[i][2]);

const CUT_ALIAS = { 'zümrüt kesim': 'zümrüt', emerald: 'zümrüt', emc: 'zümrüt', pear: 'damla', pea: 'damla', heart: 'kalp', hea: 'kalp', marquise: 'markiz', princess: 'prenses', kare: 'prenses', round: 'yuvarlak', yuvarlk: 'yuvarlak', bager: 'baget', baguette: 'baget', cushion: 'yastık', radiant: 'radyant' };
// Pırlantasız altın ve gümüş ürün grupları: fiyatları gramla ve metal kuruyla belirlenir, pırlantalı ürün tablolarına katılmaz
export const metalOnly = (g) => g === 'Altın' || g === 'Gümüş';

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
  // Taklit taşlar (Atasay "Simulant"/"SIM") ve zirkon karata katılmaz.
  if (gem && gem !== 'Elmas' && gem !== 'Siyah Pırlanta' && gem !== 'İnci') { const tot = (p.stones ?? []).filter((st) => !/simulant|^sim$|zirkon/.test(norm(st.type))).reduce((x, st) => x + (st.ct ?? 0), 0); if (tot > 0) ct = tot; }
  if (ct != null) ct = Math.round(ct * 1000) / 1000;
  const main = dia.slice().sort((a, b) => (b.ct ?? 0) - (a.ct ?? 0))[0];
  const erkek = /erkek/.test(all);
  // Emsal eşleşmesini etkileyen ayrıntılar: sertifika, taş kesimi (adından), tektaşta merkez taşın payı
  const cert = /forevermark/.test(n) ? 'Forevermark' : /\b(hrd|gia|igi)\b/.test(n) ? 'Sertifikalı' : null;
  const cut0 = (['oval', 'prenses', 'damla', 'markiz', 'kalp', 'zümrüt kesim', 'baget'].find((k) => n.includes(k)) ?? (/^kare|\bkare\b/.test(n) ? 'prenses' : null)) || ((p.stones ?? []).length && main?.shape && !/yuvarlak/i.test(main.shape) ? norm(main.shape) : 'yuvarlak');
  const cut = CUT_ALIAS[cut0] ?? cut0; // markalar aynı kesimi farklı yazıyor ("Emerald", "Zümrüt", "zümrüt kesim")
  let centerCt = null, centerShare = null;
  if (dia.some((x) => x.count)) { centerCt = Math.max(...dia.map((x) => (x.ct ?? 0) / (x.count || 1))); const tot = dia.reduce((a, x) => a + (x.ct ?? 0), 0); centerShare = tot ? centerCt / tot : null; }
  const designed = /tasarım|vintage|halo|çevre|yan taş|montür|anturaj/.test(n);
  // Segmentlemede safir/yakut/zümrüt vb. tek 'Renkli Taş' grubunda toplanır (markalar taşı farklı ayrıntıda adlandırıyor); ayrıntı gemDetail'de kalır.
  const COLORED = ['Safir', 'Yakut', 'Zümrüt', 'Renkli Taş'];
  const gemDetail = gem;
  // Pırlantasız altın ürünler (taşsız ya da zirkon) pırlantalı ürünlerle aynı gruba girmez; laboratuvar pırlantası da ayrıdır.
  const lab = dia.some((x) => /lab|sentetik/.test(norm(x.type))) || /lab(oratuvar)?\.? ?pırlanta|lab grown/.test(n);
  const noDia = !dia.length && !/pırlanta|elmas|diamond/.test(all);
  // Pırlantasız ürünün grubu metaline göre: 925 ayar / adında ya da kategorisinde "gümüş" geçen ürün "Gümüş", diğerleri "Altın".
  // Pırlantasız "renkli taşlı" ürünler (taşı adıyla anılmayan zirkon vb.) da metal grubuna girer; safir/yakut/zümrüt vb. "Renkli Taş" kalır.
  const metalG = +p.ayar === 925 || /gümüş/.test(all) || /gümüş/.test(norm(p.metal)) ? 'Gümüş' : 'Altın';
  const czOnly = noDia && gem === 'Renkli Taş' && !/ametist|topaz|akuamarin|kuvars|tanzanit|turmalin|opal|granat|sitrin|morganit/.test(all);
  const gemG = czOnly ? metalG : COLORED.includes(gem) ? 'Renkli Taş' : gem ?? (lab ? 'Lab Pırlanta' : noDia ? metalG : null);
  // plain: pırlantasız ürün (taşsız/zirkon altın, gümüş, inci, yalnızca renkli taşlı). Fiyatı ağırlıkla ve altın kuruyla oynar.
  return { cat, model, gem: gemG ?? 'Pırlanta', gemDetail, ct, bucket: bucketOf(ct), color: /^[D-N](\/[D-N])*$/i.test(String(main?.color ?? '').replace(/[\s-]+/g, '/')) ? main.color : null, clarity: main?.clarity ?? null, shape: main?.shape ?? null, erkek, cert, cut, centerCt, centerShare, designed, plain: noDia };
}

/* ---------- Ürün araması ----------
   Türkçe karakter, büyük/küçük harf, boşluk ve küçük yazım farklarına dayanıklıdır. Sayılar anlamına göre okunur:
   "3,37", "3.37 ct", "0,50 karat", "50 puan", "yarım karat", "1'lik" → karat · "14 ayar", "14k", "14'lük" → ayar · "8,09 gr", "8g" → gram ·
   "5 taş", "3 sıra", "4 mm" → adda geçen ifade · tek başına küçük sayılar ("1", "2") → karat, ayar ya da adda geçen sayı ·
   ürün kodları (SP05498, YY24008 - 1) → kodun kendisi. "0,50 G SI" yazımında G gram değil taş rengidir. */
const FOLD = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c' };
const NONASCII = /[^\x00-\x7f]/;
const foldN = (s) => { // norm'dan geçmiş metin için
  if (!NONASCII.test(s)) return s;
  s = s.replace(/[ışğüöç]/g, (c) => FOLD[c]);
  return NONASCII.test(s) ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s;
};
export const fold = (s) => foldN(norm(s));
// Arama metni: "F-G" / "E / SI" → "f/g" / "e/si"; "0.40" → "0,40"; noktalama boşluğa çevrilir, sayılardaki virgül korunur.
// Metin norm'dan geçmiştir (küçük harf); harf olarak a-z ve Latin ek harfleri (ç, ğ, ı, ö, ş, ü, é…) alınır (Unicode sınıfları yavaş olduğu için).
const clean = (s) => {
  if (s.includes('/') || s.includes('-')) s = s.replace(/\s*\/\s*/g, '/').replace(/(?<=[a-z\u00c0-\u024f])-(?=[a-z\u00c0-\u024f])/g, '/');
  return s.replace(/(?<=\d)\.(?=\d)/g, ',').replace(/[.,](?!\d)/g, ' ').replace(/[^a-z0-9\u00c0-\u024f\/.,]+/g, ' ').replace(/ {2,}/g, ' ').trim();
};
const tidyT = (s) => { let x = norm(s); if (/[\u0300-\u036f]/.test(x)) x = x.normalize('NFC').replace(/\u0307/g, ''); return clean(x); };
const pnum = (s) => parseFloat(String(s).replace(',', '.').replace(/^\./, '0.'));
const AYARS = [8, 9, 10, 14, 18, 21, 22, 24];
const UNIT = { karat: 'ct', carat: 'ct', krt: 'ct', ct: 'ct', puan: 'pt', pt: 'pt', ayar: 'ayar', kt: 'k', k: 'k', gram: 'gr', gr: 'gr', g: 'gr' };
// Tek "g" yalnızca sayıya bitişikse gramdır ("8g"); boşluklu "0,50 G" renk harfidir
const NUM_RE = /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)?|[.,]\d+)(?:\s*(karat|carat|krt|ct|puan|pt|ayar|kt|k|gram|gr)|(g))?\.?(?![\p{L}\p{N}])/gu;
// Ürün adındaki karat (temizlenmiş ad üzerinde): "0,40 Ct.", "3,64 Toplam Karat", "0,80 Pırlantalı" (birimsiz ondalık); "3,5 mm", "4,5 gr", bilezik çapı ("Çap 6,4") karat sayılmaz
const NAME_CT_RE = /(?<![a-z0-9\u00c0-\u024f.,])(?<!çap )(\d+(?:,\d+)?|,\d+) ?(?:(?:toplam|total) )?(karat|carat|krt|ct|puan|pt)?(?![a-z0-9\u00c0-\u024f])(?! ?(?:mm|cm|mt|metre|gr|gram|g|ayar|k|kt|adet|tl)(?![a-z\u00c0-\u024f]))/g;
// Ürün kodu: harf + en az 3 rakam (SP05498, TKMAC0070) ya da en az 6 rakam; varyant soneki ("-1", " - 30") koda dahildir
const CODE_RE = /(?<![\p{L}\p{N}])(\p{L}{1,6}\d{3,}|\d{6,})(?:\s*[-\/]\s*(\d{1,4}))?(?![\p{L}\p{N}])/gu;
// Adet ve ölçü bildiren ifadeler tek kelime olarak aranır: "5 taş" → "5taş", "3 sıralı" → "3sıra", "3,5 mm" → "3,5mm"
const COUNT_RE = /(?<![\p{L}\p{N}.,])(?:(\d{1,2}) ?(taş|tas|sıra|sira|adet|parça|parca)|(\d{1,2}(?:[.,]\d+)?) ?(mm|cm))(?:l[ıiuü]k?)?(?!\p{L})/gu;
const WORDNUM = { bir: '1', iki: '2', üç: '3', uc: '3', dört: '4', dort: '4', beş: '5', bes: '5' };
// Ürün adlarındaki sayı adları da rakamla aranabilir: "Beştaş", "Üç Sıra", "tek taş" → "5taş", "3sıra", "1taş"
const NUMW = { tek: 1, bir: 1, iki: 2, çift: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9 };
const NUMW_RE = /(?<![a-z\u00c0-\u024f])(tek|bir|iki|çift|üç|dört|beş|altı|yedi|sekiz|dokuz) ?(taş|sıra)/g;
// "beyaz altın", "rose altın" metal rengidir: renk aranır, "altın" ayrıca istenmez
const MCOLOR = /(?<!\p{L})(beyaz|sarı|sari|pembe|rose|roze|kırmızı|kirmizi|yeşil|yesil) (?:altın|altin)(?!\p{L})/gu;
const STOP = new Set(['ct', 'karat', 'krt', 'carat', 'ayar', 'gr', 'gram', 'puan', 'toplam', 'total', 've', 'ile', 'icin']);
// Türkçe harf içeren kelimeler Türkçe yazımla birebir aranır ("taş" "tasarım"a takılmasın); İngilizce klavyeyle yazılanlar harf farkı gözetmeden
const TR = /[ıçğöşü]/;
const SUFFIX_T = ['larının', 'lerinin', 'ları', 'leri', 'lar', 'ler', 'lık', 'lik', 'luk', 'lük', 'lı', 'li', 'lu', 'lü', 'sı', 'si', 'su', 'sü', 'ın', 'in', 'un', 'ün'];
const SUFFIX_F = ['larinin', 'lerinin', 'lari', 'leri', 'lar', 'ler', 'lik', 'luk', 'li', 'lu', 'si', 'su', 'in', 'un'];
const MODEL_ALIAS = { 'Su Yolu': 'suyolu tenis', 'Tektaş': 'tek taş solitaire', 'İkili Tektaş': 'çift taş', 'Beştaş': 'beş taş 5 taş', 'Üçtaş / Tria': 'üç taş 3 taş tria', 'Tamtur': 'tam tur', 'Yarımtur': 'yarım tur' };
const BASE_MODELS = new Set(['Tasarım', 'Renkli Taşlı']); // sınıflandırmanın yedek adları; aramada anlam taşımaz
const SEP = ' ǀ '; // dizinde alanları ayırır (bitişik yazım eşleşmesi alan sınırını aşmasın)
export function parseQuery(raw) {
  const Q = { raw: String(raw ?? '').trim(), carats: [], ayars: [], grams: [], flex: [], words: [], shown: [], code: '', look: false };
  // Türkçe harf içermeyen kelimelerde büyük "I" İngilizce klavyeden gelir: "BILEKLIK", "INCI" → "bileklik", "inci"
  let s = norm(Q.raw.replace(/\S+/g, (w) => (/[ıİçÇğĞöÖşŞüÜ]/.test(w) ? w : w.replace(/I/g, 'i')))).replace(/(?<=\d)\s*['’`]\s*(?=\p{L})/gu, '’');
  // Kodun tamamı ya da ayırıcısız yazımı ("SP27238 30", "sp2723830") ürün koduyla karşılaştırılır
  const qk = foldN(s).replace(/[^a-z0-9]/g, '');
  if (qk.length >= 5 && /\d/.test(qk) && (/[a-z]/.test(qk) || qk.length >= 6)) Q.code = qk;
  const brk = ' ǀ '; // çıkarılan ifadenin yeri: iki yanındaki kelimeler bitişik sayılmaz
  s = s.replace(CODE_RE, (m, a, b) => { const t = b ? a + ' ' + b : a; Q.words.push({ t, f: foldN(t), k: 'code' }); Q.shown.push(b ? a + '-' + b : a); return brk; })
    // Türkçe karat söyleyişleri: "1 karatlık", "yarım karat", "1'lik", "0,50'lik", "30'luk" (puan), "14'lük" (ayar)
    .replace(/(karat|krt|ct|puan)l[ıi]k(?!\p{L})/gu, '$1')
    .replace(/(?<!\p{L})(?:yarım|yarim) ?(?:karat|krt|ct)(?!\p{L})/gu, '0,50 karat').replace(/(?<!\p{L})(?:çeyrek|ceyrek) ?(?:karat|krt|ct)(?!\p{L})/gu, '0,25 karat')
    .replace(/(?<!\p{L})(bir|iki|üç|uc|dört|dort|beş|bes) (?:karat|krt|ct)(?!\p{L})/gu, (m, w) => WORDNUM[w] + ' karat')
    .replace(/(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)?|[.,]\d+)[’ ]?(?:l[ıi]k|l[uü]k)(?!\p{L})/gu, (m, n) => { const v = pnum(n); return /[.,]/.test(n) || v <= 5 ? n + ' karat' : AYARS.includes(v) ? n + ' ayar' : v >= 10 && v < 100 ? n + ' puan' : n; })
    .replace(/(\d)’\p{L}*/gu, '$1') // 3'lü, 5'li → sayı
    .replace(COUNT_RE, (m, n1, u1, n2, u2) => { const n = (n1 ?? n2).replace('.', ','), u = u1 ?? u2; Q.words.push({ t: n + u, f: foldN(n + u), k: 'cnt' }); Q.shown.push(n + ' ' + u); return brk; })
    .replace(NUM_RE, (m, n, u1, u2) => {
      const u = u1 ?? u2, unit = u ? UNIT[u] : null, v = pnum(n), dec = /[.,]/.test(n);
      if (!Number.isFinite(v)) return m;
      if (v <= 0) return ' ';
      if (unit === 'ct') { Q.carats.push(v); return ' '; }
      if (unit === 'pt') { Q.carats.push(Math.round(v * 10) / 1000); return ' '; }
      if (unit === 'gr') { const d = (n.split(/[.,]/)[1] ?? '').length; Q.grams.push({ v, tol: (d ? 0.5 * 10 ** -d : 0.5) + 1e-9 }); return ' '; }
      if (unit && !dec && AYARS.includes(v)) { Q.ayars.push(v); return ' '; }
      if (unit === 'ayar') return m; // "925 ayar" gibi: metin olarak aranır
      // ayar olamayan "0,50 K" / "1 K": K renk harfidir, sayı birimsiz okunur
      if (dec) { if (v <= 30) { Q.carats.push(v); return ' '; } return m; }
      if (n.length <= 2 && v <= 30) { Q.flex.push(v); return ' '; }
      return m; // uzun sayılar metin olarak aranır
    })
    .replace(MCOLOR, '$1');
  let prev = null;
  for (const x of tidyT(s).split(' ')) {
    if (x === 'ǀ') { prev = null; continue; }
    const t = x.replace(/^\/+|\/+$/g, ''), f = foldN(t); // "g /" gibi artıklar: baştaki/sondaki "/" atılır
    if (!t || STOP.has(f) || (t.length < 2 && !/\d/.test(t))) { prev = null; continue; }
    const W = { t, f };
    // Bitişik ya da ayrı yazılabilen kelime çiftleri: "su yolu" ↔ "suyolu", "tek taş" ↔ "tektaş"
    if (prev && !/\d/.test(prev.t + t)) prev.jr = W.jl = { t: prev.t + t, f: prev.f + f };
    Q.words.push(W); Q.shown.push(t); prev = W;
  }
  Q.look = Q.words.some((w) => w.f.startsWith('gorunum'));
  return Q;
}
export const queryEmpty = (Q) => !Q || !(Q.carats.length || Q.ayars.length || Q.grams.length || Q.flex.length || Q.words.length);
// Aramanın nasıl anlaşıldığı (arayüzde gösterilir)
export function describeQuery(Q) {
  const f2 = (v) => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return [...Q.carats.map((v) => f2(v) + ' ct'), ...Q.ayars.map((a) => a + ' ayar'), ...Q.grams.map((g) => g.v.toLocaleString('tr-TR') + ' gr'), ...Q.flex.map((n) => `${n} (karat, ayar ya da sayı)`), ...[...new Set(Q.shown)].map((w) => `“${w}”`)];
}
const IXC = new Map(); // dizin önbelleği: canlı yenilemede değişmeyen ürünler yeniden dizinlenmez
const pairsOf = (x) => { const a = x.split(' '); let o = ''; for (let i = 0; i + 1 < a.length; i++) o += ' ' + a[i] + a[i + 1]; return o; };
function searchIndex(p, extra) {
  if (p._sx) return p._sx;
  const mc = p.metalColor ?? '';
  const fields = [p.name, p.code, p.cat, BASE_MODELS.has(p.model) ? '' : p.model, MODEL_ALIAS[p.model],
    p.gem === 'Altın' && !AYARS.includes(+p.ayar) ? '' : p.gem, // "Altın" = pırlantasız altın ürün (çelik vb. ayarsız ürünler "altın" diye aranmaz)
    p.gemDetail, p.color, p.clarity, p.ayar ? p.ayar + ' ayar' : '',
    mc, /pembe|rose|roze|kırmızı/i.test(mc) ? 'rose roze pembe' : '',
    /alt[ıi]n/i.test(p.metal ?? '') ? '' : p.metal, // altın ayarı ayrıca aranır; yalnızca Sina'da olan "14 Ayar Altın" metni her ürünü "altın" yapmasın
    p.cert, p.erkek ? 'erkek' : '', extra].map((x) => (x ? String(x) : ''));
  const raw = fields.join(SEP), key = (p.ct ?? '') + SEP + raw;
  let ix = IXC.get(key);
  if (!ix) {
    const fT = tidyT(raw).split(/ ?ǀ ?/), hT = fT.filter(Boolean).join(' ');
    let pT = fT.map(pairsOf).join('');
    for (const m of hT.matchAll(NUMW_RE)) pT += ' ' + NUMW[m[1]] + m[2];
    pT += ' ';
    const nm = fT[0], cts = p.ct != null ? [p.ct] : [], look = [], isLook = nm.includes('görünüm');
    if (/\d/.test(nm)) for (const m of nm.matchAll(NAME_CT_RE)) { // addaki karat da geçerlidir (taşlardan hesaplanan toplamdan farklı olabilir: renkli taş, siyah pırlanta, "toplam karat")
      const u = m[2] ? UNIT[m[2]] : null; let v = pnum(m[1]);
      if (u === 'pt') v /= 100; else if (u !== 'ct' && !(u == null && m[1].includes(',') && v <= 30)) continue;
      if (!(v > 0) || cts.some((x) => Math.abs(x - v) < 1e-6)) continue;
      // "1 Karat Görünümlü" ama taşları 0,35 ct: addaki değer yalnızca "görünümlü" de yazılınca sayılır
      (isLook && p.ct != null && Math.abs(v - p.ct) > Math.max(0.02, p.ct * 0.1) ? look : cts).push(v);
    }
    const nums = ' ' + (nm.match(/(?<![a-z\u00c0-\u024f\d.,])\d+(?![.,]?\d)/g) ?? []).join(' ') + ' '; // adda tek başına geçen sayılar
    ix = { hT, h: foldN(hT), pT, p: foldN(pT), cts, look, nums, ck: foldN(fT[1]).replace(/[^a-z0-9]/g, '') };
    if (IXC.size > 60000) IXC.clear();
    IXC.set(key, ix);
  }
  return (p._sx = ix);
}
// Dizini boşta kalan zamanlarda parça parça hazırlar; ilk aramada ekran donmaz. Yeni veri gelince eski hazırlık bırakılır.
let warmGen = 0;
export function warmSearch(list, extra) {
  const gen = ++warmGen, ex = typeof extra === 'function' ? extra : () => extra;
  const idle = typeof requestIdleCallback === 'function' ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 16);
  let i = 0;
  const step = (dl) => {
    if (gen !== warmGen) return;
    const t0 = performance.now(), budget = dl && !dl.didTimeout ? Math.max(4, dl.timeRemaining() - 1) : 10;
    while (i < list.length && performance.now() - t0 < budget) { const p = list[i++]; searchIndex(p, ex(p)); }
    if (i < list.length) idle(step);
  };
  idle(step);
}
// En çok bir harf farkı (eksik, fazla, yanlış ya da yer değiştirmiş harf)
function near1(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  const ra = a.slice(i), rb = b.slice(i);
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra.length > 1 && ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}
// w bir kelimenin başında geçiyor ve kelimenin kalanı tail'e uyuyor mu (kelimeler boşluk ya da "/" ile ayrılır)
function atStart(hay, w, tail) {
  for (let i = hay.indexOf(w); i >= 0; i = hay.indexOf(w, i + 1)) {
    if (i > 0 && hay[i - 1] !== ' ' && hay[i - 1] !== '/') continue;
    let j = i + w.length; while (j < hay.length && hay[j] !== ' ' && hay[j] !== '/') j++;
    if (tail(hay.slice(i + w.length, j))) return true;
  }
  return false;
}
const ANY = () => true;
// Başka kelimelerin içinde sık geçen kısa kelimeler yalnızca kelime başında aranır ("zincir" içindeki "inci" inci değildir)
const WORD_START = new Set(['inci']);
const vocab = (h) => [...new Set(h.split(/[ /]/).filter((x) => x.length >= 4 && !/\d/.test(x) && !STOP.has(foldN(x))))];
function wordHit(W, ix, fuzzy) {
  const tr = TR.test(W.t), w = tr ? W.t : W.f, h = tr ? ix.hT : ix.h, pr = tr ? ix.pT : ix.p;
  if (W.k === 'code') return h.includes(w); // ürün kodu
  if (W.k === 'cnt') return atStart(h, w, ANY) || atStart(pr, w, ANY); // "5taş", "4mm"
  if (/\d/.test(w)) return /^\p{L}{1,4}\d{1,2}$/u.test(w) ? atStart(h, w, (r) => !/^\d/.test(r)) : h.includes(w); // VS1, SI2 (VVS1, VS14 sayılmaz) · kod parçası
  const sx = tr ? SUFFIX_T : SUFFIX_F;
  if (w.length <= 2) return atStart(h, w, (r) => !r || /^\d+$/.test(r) || sx.includes(r)); // "ay", "su", "vs": tek başına kelime ("ayar", "Atasay" değil)
  if ((WORD_START.has(W.f) ? atStart(h, w, ANY) : h.includes(w)) || pr.includes(' ' + w)) return true;
  for (const s of sx) if (w.length - s.length >= 3 && w.endsWith(s)) { // pırlantalı → pırlanta, yüzükler → yüzük; 3 harfli kök yalnızca tek başına kelimeyse
    const st = w.slice(0, -s.length);
    if (st.length >= 4 ? h.includes(st) : atStart(h, st, (r) => !r || sx.includes(r))) return true;
  }
  if (fuzzy && w.length >= 5) for (const x of tr ? (ix.vT ??= vocab(ix.hT)) : (ix.v ??= vocab(ix.h))) if (near1(w, x) || (w.length >= 6 && x.length > w.length && near1(w, x.slice(0, w.length)))) return true; // küçük yazım hataları
  return false;
}
// Kelime katalogda en az 2 üründe geçiyorsa yazım hatası toleransı uygulanmaz ("kanat" "karat"a, "halka" "halhal"a kaymasın)
const KNOWN = new WeakMap();
function known(W, pool, ex) {
  let m = KNOWN.get(pool); if (!m) KNOWN.set(pool, (m = new Map()));
  let k = m.get(W.t);
  if (k === undefined) { let n = 0; for (const p of pool) if (wordHit(W, searchIndex(p, ex(p)), false) && ++n >= 2) break; m.set(W.t, (k = n >= 2)); }
  return k;
}
// relax: karat tam tutmuyorsa ±%5 yakın karatlar
export function matchProduct(p, Q, relax = false, extra) {
  if (queryEmpty(Q)) return true;
  const ix = searchIndex(p, typeof extra === 'function' ? extra(p) : extra);
  if (Q.code && ix.ck.includes(Q.code)) return true;
  const cts = Q.look && ix.look.length ? ix.cts.concat(ix.look) : ix.cts;
  const ctOk = (v, r) => { const tol = r ? Math.max(0.01, v * 0.05) : 0.005; return cts.some((x) => Math.abs(x - v) <= tol + 1e-9); };
  return Q.carats.every((v) => ctOk(v, relax)) && Q.ayars.every((a) => +p.ayar === a) && Q.grams.every((g) => p.gram != null && Math.abs(p.gram - g.v) <= g.tol)
    && Q.flex.every((n) => ctOk(n, relax && n <= 10) || +p.ayar === n || ix.nums.includes(' ' + n + ' '))
    && Q.words.every((W) => wordHit(W, ix, W.fz) || (W.jl && wordHit(W.jl, ix, false)) || (W.jr && wordHit(W.jr, ix, false)));
}
// Sonuç yoksa ve aramada karat varsa yakın karatlara bakılır; { list, relaxed } döner.
// pool: yazım hatası denetimi için bütün katalog (verilmezse list) · limit: en çok kaç sonuç (hızlı arama)
export function searchProducts(list, Q, get = (x) => x, extra, { pool, limit = Infinity } = {}) {
  if (queryEmpty(Q)) return { list, relaxed: false };
  const ex = typeof extra === 'function' ? extra : () => extra, P = pool ?? list.map(get);
  for (const W of Q.words) W.fz = !W.k && !/\d/.test(W.f) && W.f.length >= 5 && !known(W, P, ex);
  const pick = (relax) => { const o = []; for (const x of list) if (matchProduct(get(x), Q, relax, extra) && o.push(x) >= limit) break; return o; };
  const strict = pick(false);
  if (strict.length || !(Q.carats.length || Q.flex.some((n) => n <= 10))) return { list: strict, relaxed: false };
  const near = pick(true);
  return { list: near, relaxed: near.length > 0 };
}

// Pırlantasız renkli taşlı / incili ürünler, aynı taş grubundaki pırlantalı ürünlerle aynı segmente girmez (fiyat yapısı farklı)
// segKeyAt: aynı ürünün başka bir karat aralığındaki segment anahtarı (komşu aralık araması için; biçim tek yerde tanımlı)
const segKeyAt = (p, bucket) => [p.cat, p.model, p.gem, bucket, p.ayar ?? 0, p.cert ?? '', p.plain && !metalOnly(p.gem) ? 'p' : ''].join('|');
export const segKey = (p) => segKeyAt(p, p.bucket);
export const segLabel = (p) => `${p.ct != null ? bucketLabel(p.bucket) + ' ' : ''}${p.model} ${p.gem === 'Pırlanta' ? 'Pırlanta ' : p.model === 'Renkli Taşlı' ? '' : p.gem + ' '}${p.cat}${p.ayar ? ' · ' + p.ayar + ' ayar' : ''}${p.cert ? ' · ' + p.cert : ''}${p.plain && !metalOnly(p.gem) ? ' · pırlantasız' : ''}`;

export const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Altın kuru etkisi ve toplu küçük ayarlamalar ("drift"): pırlantasız ürünlerin fiyatı gram × kurla birlikte oynar; pırlantalı
// ürünlerde de altın payı kadar küçük, toplu kıpırdamalar olur. Bir markanın aynı gündeki fiyat değişimleri iki grupta incelenir:
//  · pırlantasız ürünler: grubun medyan değişimine (kurun hareketi; ±%5 içindeyse) en çok 2 puan uzak ve %6'yı aşmayanlar,
//  · diğer ürünler: %1'den küçük olanlar ve grubun medyanına (±%2,5 içindeyse) en çok 1 puan uzak, %3'ü aşmayanlar.
// Medyan en az 10 değişim varsa hesaplanır, yoksa 0 alınır. Kampanya, indirim gibi büyük ya da tekil hareketler işaretlenmez.
// events yerinde güncellenir; isPlain(id) ürünün pırlantasız olup olmadığını söyler.
export function markDrift(events, isPlain) {
  const groups = new Map();
  for (const e of events) if (e.type === 'price' && Number.isFinite(e.pct)) { const k = e.brand + '|' + e.date; let g = groups.get(k); if (!g) groups.set(k, (g = [])); g.push(e); }
  const mid = (xs, cap) => { const m = xs.length >= 10 ? median(xs) : 0; return Math.abs(m) <= cap ? m : 0; };
  for (const list of groups.values()) {
    const pl = list.filter((e) => isPlain(e.id)), dl = list.filter((e) => !isPlain(e.id));
    const Mp = mid(pl.map((e) => e.pct), 5), Md = mid(dl.map((e) => e.pct), 2.5);
    for (const e of pl) { if (Math.abs(e.pct) < 1 || (Math.abs(e.pct - Mp) <= 2 && Math.abs(e.pct) <= 6)) e.drift = 1; else delete e.drift; }
    for (const e of dl) { if (Math.abs(e.pct) < 1 || (Math.abs(e.pct - Md) <= 1 && Math.abs(e.pct) <= 3)) e.drift = 1; else delete e.drift; }
  }
  return events;
}

// Altın rengi karşılaştırma anahtarı: markalar aynı rengi farklı adlandırır (Atasay/DDiamond "Kırmızı", Zen "Pembe", Lizay
// "Rose") ve çok renkli ürünlerde sırayı farklı yazar ("Sarı ve Beyaz" / "Beyaz ve Sarı"); anahtar renklerin kümesidir.
const MC_KEY = { sarı: 'sarı', sari: 'sarı', beyaz: 'beyaz', kırmızı: 'rose', kirmizi: 'rose', pembe: 'rose', rose: 'rose', roze: 'rose', yeşil: 'yeşil', yesil: 'yeşil' };
export const metalKey = (mc) => { const n = norm(mc), s = [...new Set(n.split(/[\s,&/\-–]+|\bve\b/).map((w) => MC_KEY[w]).filter(Boolean))].sort(); return s.length ? s.join('+') : n; };

// İki ürünün "muadil" olma puanı (0–100). null => karşılaştırılamaz.
export function matchScore(a, b, exact = false) {
  if (a.cat !== b.cat || a.model !== b.model || a.gem !== b.gem) return null;
  if (!!a.plain !== !!b.plain) return null; // pırlantasız ürün pırlantalı ürünle emsal sayılmaz
  if (a.ayar && b.ayar && a.ayar !== b.ayar) return null;
  if ((a.ct == null) !== (b.ct == null)) return null;
  if ((a.cert ?? '') !== (b.cert ?? '')) return null; // sertifikalı taş ayrı emsal grubudur
  // Karatı olmayan pırlantasız ürünlerde (altın, gümüş...) fiyatı ağırlık belirler: gramı bilinmeyen ya da gramı %15'ten fazla
  // farklı ürünler emsal sayılmaz (ör. 6 gr'lık kolye 1 gr'lık kolyeyle kıyaslanmaz).
  if (a.ct == null && (a.plain || b.plain) && !(a.gram > 0 && b.gram > 0 && Math.abs(a.gram / b.gram - 1) <= 0.15)) return null;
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
  if (a.metalColor && b.metalColor) s += metalKey(a.metalColor) === metalKey(b.metalColor) ? 4 : 0; else s += 2;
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

// Bir ürünün diğer markalardaki en iyi muadilleri (only: yalnızca bu markadakiler)
export function equivalents(p, segments, perBrand = 3, exact = false, only = null) {
  const out = [];
  // komşu karat aralıkları da aday (aralık sınırındaki ürünler için; ör. 0,49 ct ile 0,50 ct). Karatsız ürünün (-1) komşusu yoktur.
  const cands = [];
  for (const d of p.bucket >= 0 ? [0, -1, 1] : [0]) {
    const b = p.bucket + d;
    if (d && (b < 0 || b >= CT_BUCKETS.length)) continue;
    const s = segments.get(d === 0 ? segKey(p) : segKeyAt(p, b));
    if (s) for (const [br, l] of Object.entries(s.byBrand)) if (br !== p.brand && (!only || br === only)) cands.push(...l);
  }
  const by = {};
  for (const c of cands) { const sc = matchScore(p, c, exact); if (sc != null) (by[c.brand] ??= []).push({ p: c, score: sc }); }
  for (const [b, l] of Object.entries(by)) { l.sort((x, y) => y.score - x.score || Math.abs(x.p.price - p.price) - Math.abs(y.p.price - p.price)); out.push(...l.slice(0, perBrand)); }
  return out;
}

// p'nin fiyatını ref markadaki muadillerle kıyasla: {refMed, diffPct, n} | null
export function versusRef(p, refBrand, segments) {
  if (!refBrand || p.brand === refBrand) return null;
  const eq = equivalents(p, segments, 5, false, refBrand);
  let prices = eq.map((e) => e.p.price), basis = 'muadil';
  // Pırlantasız ürünün emsali yoksa segment medyanına düşülmez: ağırlığı farklı ürünlerin medyanı yanıltıcı bir fark gösterir.
  if (!prices.length) { if (p.plain && p.ct == null) return null; const st = segments.get(segKey(p))?.stats?.[refBrand]; if (!st) return null; prices = [st.med]; basis = 'segment'; }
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
  if (mine.metalColor && other.metalColor && metalKey(mine.metalColor) !== metalKey(other.metalColor)) notes.push(`Altın rengi farklı (${other.metalColor} / ${mine.metalColor})`);

  let verdict, tone;
  const cheap = diffPct < -3, exp = diffPct > 3;
  if (!cheap && !exp) { verdict = q > 0 ? 'Fiyatlar aynı seviyede ama rakibin özellikleri daha yüksek' : q < 0 ? 'Fiyatlar aynı seviyede, bizim ürünün özellikleri daha yüksek' : 'Fiyat ve özellikler aynı seviyede'; tone = q > 0 ? 'risk' : q < 0 ? 'good' : 'eq'; }
  else if (cheap) { verdict = q > 0 ? 'Rakip hem ucuz hem özellikleri daha yüksek: fiyatımız gözden geçirilmeli' : q < 0 ? 'Rakip ucuz, ancak özellikleri daha düşük: fark kısmen kaliteyle açıklanıyor' : 'Rakip benzer özelliklerle daha ucuz: fiyat baskısı var'; tone = q < 0 ? 'eq' : 'risk'; }
  else { verdict = q > 0 ? 'Rakip pahalı, ancak özellikleri daha yüksek: fark kısmen kaliteyle açıklanıyor' : q < 0 ? 'Biz hem ucuz hem özelliklerimiz daha yüksek: fiyat artışına alan olabilir' : 'Benzer özelliklerle biz daha ucuzuz'; tone = q > 0 ? 'eq' : 'good'; }
  return { diffPct, perCt, quality: q, notes, verdict, tone };
}
