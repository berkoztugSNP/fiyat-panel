// Panelin GitHub istekleri (kayıt iş akışını başlatma, dosya okuma/yazma) tek yerden geçer. Başarısız yanıt durum koduna göre
// anlaşılır bir iletiye çevrilir: "bağlantınızı kontrol edin" yalnızca GitHub'a gerçekten ulaşılamadığında söylenir.
// Anahtar (UPLOAD_TOKEN) şifreli veri paketinden gelir; geçerliliğini build.mjs her derlemede denetler (publish.check).
const API = 'https://api.github.com';
const RATE_MSG = 'GitHub istek sınırı doldu; birkaç dakika sonra yeniden deneyin.';
// İstek sınırı 403 ile de bildirilebilir ve her zaman başlık taşımaz: gövdedeki "rate limit" ifadesi de sayılır (yoksa "yetkisi yok" denirdi)
const isLimited = (status, headers, text = '') => status === 429 || (status === 403 && (headers?.get?.('x-ratelimit-remaining') === '0' || !!headers?.get?.('retry-after') || /rate limit/i.test(text)));

// İleti, çağıranın önekinden sonra okunacak biçimdedir ("Kaydedilemedi: …", "Başlatılamadı: …") ve noktayla biter.
// need: 403'te söylenecek anahtar yetkisi. text: yanıt gövdesi (403'te istek sınırını yetki eksikliğinden ayırmak için).
export function ghReason(status, headers, need = 'Actions: Read and write', text = '') {
  if (status === 0) return "GitHub'a bağlanılamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.";
  if (status === 401) return 'GitHub kayıt anahtarını kabul etmiyor (süresi dolmuş ya da iptal edilmiş); panel yöneticisi UPLOAD_TOKEN anahtarını yenilemeli.';
  if (isLimited(status, headers, text)) return RATE_MSG;
  if (status === 403) return `GitHub kayıt anahtarının bu işlem için yetkisi yok ("${need}" gerekli). Panel yöneticisine haber verin.`;
  if (status === 404) return 'GitHub kayıt anahtarı bu depoya ya da iş akışına erişemiyor. Panel yöneticisine haber verin.';
  if (status === 409) return "GitHub'da aynı dosyaya aynı anda başka bir kayıt yapıldı; yeniden deneyin.";
  if (status >= 500) return `GitHub şu an yanıt vermiyor (HTTP ${status}); biraz sonra yeniden deneyin.`;
  return `GitHub isteği reddetti (HTTP ${status}).`;
}
// Zaman aşımı. Yazma isteği (kayıt, iş akışı başlatma) GitHub'a yine de ulaşmış olabilir: hata nesnesinde uncertain: true olur ve
// errText "kaydedilemedi" demez (kullanıcı aynı kaydı hemen yeniden girip çoğaltmasın). Okuma isteğinde depoya bir şey yazılmamıştır.
export const TIMEOUT_MSG = 'GitHub zamanında yanıt vermedi; istek yine de ulaşmış olabilir.';
export const TIMEOUT_READ_MSG = 'GitHub zamanında yanıt vermedi; depoya bir şey yazılmadı. Yeniden deneyin.';
export const UNCERTAIN = {
  save: 'Kayıt sonucu belirsiz: GitHub zamanında yanıt vermedi. Bir iki dakika içinde listede görünmezse yeniden kaydedin.',
  del: 'Silme sonucu belirsiz: GitHub zamanında yanıt vermedi. Bir iki dakika içinde kayıt listeden kalkmazsa yeniden silin.',
  refresh: 'Güncellemenin başlayıp başlamadığı belli değil: GitHub zamanında yanıt vermedi. Yaklaşık 7 dakika sonra sayfayı yenileyip kontrol edin; veriler yenilenmediyse yeniden deneyin.',
  pull: 'Veri çekmenin başlayıp başlamadığı belli değil: GitHub zamanında yanıt vermedi. 1–2 dakika sonra sayfayı yenileyip kontrol edin; veriler gelmediyse yeniden deneyin.',
};
export const BAD_TOKEN_MSG = "GitHub kayıt anahtarı bozuk kaydedilmiş (boşluk ya da görünmez karakter içeriyor); panel yöneticisi anahtarı UPLOAD_TOKEN secret'ına yeniden yapıştırmalı.";

// status: HTTP durum kodu; 0 ağ hatası ya da zaman aşımı, -1 kayıt altyapısı yok, -2 bozuk anahtar.
// timeout: süre doldu · uncertain: yazma isteğinin sonucu belirsiz · rateLimited: GitHub istek sınırı
export class GhError extends Error {
  constructor(status, message, extra) { super(message); this.name = 'GhError'; this.status = status; Object.assign(this, extra); }
}
// Hata iletisinin başına eylemi koyar ("Kaydedilemedi: …"). Sonucu belirsiz zaman aşımında bunun yerine uncertain iletisi döner.
export const errText = (verb, e, uncertain = UNCERTAIN.save) => (e?.uncertain ? uncertain : `${verb}: ${e?.message ?? e}`);

// GitHub API isteği. Ağ hatası, zaman aşımı ve başarısız yanıt (ok listesindeki durum kodları hariç) GhError olarak atılır.
// timeout (ms): küçük istekler için 30 sn; büyük dosya yüklemelerinde 0 verilir (süre sınırı yok, yavaş bağlantıda da tamamlanır).
// Süre sınırı yanıt gövdesi okunurken de geçerlidir: gövde readBody ile, isteğin hemen ardından okunmalıdır.
export async function gh(publish, path, { method = 'GET', body, accept = 'application/vnd.github+json', need, ok = [], timeout = 30000 } = {}) {
  if (!publish?.token || !publish.repo) throw new GhError(-1, 'Kayıt altyapısı kurulu değil (UPLOAD_TOKEN tanımlı değil).');
  // Boşluk, satır sonu ya da görünmez karakter içeren anahtar HTTP başlığına yazılamaz: tarayıcı isteği hiç göndermez ve bu bir ağ hatası
  // gibi görünürdü ("bağlantınızı kontrol edin"). Derleme de bu durumu bildirir (token-check.mjs, panelde uyarı şeridi).
  if (!/^[\x21-\x7e]+$/.test(publish.token)) throw new GhError(-2, BAD_TOKEN_MSG);
  let r;
  try {
    r = await fetch(API + path, { method, headers: { authorization: 'Bearer ' + publish.token, accept }, body: body === undefined ? undefined : JSON.stringify(body), signal: timeout ? AbortSignal.timeout?.(timeout) : undefined });
  } catch (e) {
    if (e?.name === 'TimeoutError') throw new GhError(0, method === 'GET' ? TIMEOUT_READ_MSG : TIMEOUT_MSG, { timeout: true, uncertain: method !== 'GET' });
    throw new GhError(0, ghReason(0));
  }
  if (!r.ok && !ok.includes(r.status)) {
    const text = r.status === 403 ? await r.text().catch(() => '') : '';
    throw new GhError(r.status, ghReason(r.status, r.headers, need, text), { rateLimited: isLimited(r.status, r.headers, text) });
  }
  return r;
}
// Yanıt gövdesini okur (kind: 'json' ya da 'text'). Okunurken süre dolarsa ya da bağlantı koparsa anlaşılır iletiyle GhError atılır.
export async function readBody(r, kind = 'json') {
  try { return kind === 'text' ? await r.text() : await r.json(); } catch (e) {
    const late = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    throw new GhError(0, late ? TIMEOUT_READ_MSG : e instanceof SyntaxError ? 'GitHub beklenmeyen bir yanıt döndürdü; yeniden deneyin.' : ghReason(0), { timeout: e?.name === 'TimeoutError' });
  }
}

// Bir iş akışını başlatır: panel kaydı (pazar-kayit.yml), "Şimdi güncelle" (gunluk-guncelleme.yml), "Şimdi çek" (reklam-guncelle.yml)
export const dispatch = (publish, workflow, inputs) =>
  gh(publish, `/repos/${publish?.repo}/actions/workflows/${workflow}/dispatches`, { method: 'POST', body: { ref: publish?.branch, ...(inputs ? { inputs } : {}) } });
