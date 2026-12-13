// Parametre envanteri ve duyarlılık analizi.
// Beyin modelinin her sayısal parametresi için: (1) değerin nereden geldiği (PARAM_SOURCES),
// (2) %25 küçültülüp büyütüldüğünde modelin temel bulgularından hangilerinin bozulduğu.
// Çalıştırma: node validation/sensitivity.mjs  (çekirdek sayısına göre ~1-3 dk) → validation/SENSITIVITY.md ve sensitivity.json
import fs from 'node:fs';
import { isMainThread } from 'node:worker_threads';
import { FlyBrain, DEFAULTS } from '../docs/js/brain.js';
import { data, DT } from '../tests/sims.mjs';
import { parallel } from '../tests/parallel.mjs';

// Kaynak türleri:
//   literatür: sayısal değer bir ölçümden gelir
//   hedef: değer, belirtilen ölçülmüş bir hedefi tutturmak için ayarlandı (hedef literatürden)
//   davranış: değer, oyunda belirtilen davranış görülsün diye ayarlandı (ölçülmüş hedef yok)
//   yöntem: sayısal yöntemin ayarı (yineleme sayısı vb.); biyolojik anlamı yok
//   deney: deney anahtarı; oyunda sabit 1 ya da 0
export const PARAM_SOURCES = {
  ornFloor: ['davranış', 'log kodlamanın alt ucu; meyvenin uzaktan kokusu hissedilsin'],
  ornRef: ['davranış', 'log kodlamanın üst ucu'],
  gOP: ['yöntem', 'referans kazanç (diğer kazançlar buna göre)'],
  ipsiRelease: ['literatür', 'aynı taraf ORN→PN salım üstünlüğü ×1,4 (Gaudry ve ark. 2013)'],
  gLPe: ['davranış', 'LN→PN uyarıcı; baskılayıcıdan zayıf (nitel: Olsen & Wilson 2008)'],
  gLPi: ['davranış', 'LN→PN baskılayıcı; yanal inhibisyon baskın (nitel: Olsen & Wilson 2008)'],
  gPP: ['davranış', 'PN→PN bağlantı kazancı'],
  gOL: ['davranış', 'ORN→LN bağlantı kazancı'],
  gPL: ['davranış', 'PN→LN bağlantı kazancı'],
  gLLe: ['davranış', 'LN→LN uyarıcı bağlantı kazancı'],
  gLLi: ['davranış', 'LN→LN baskılayıcı bağlantı kazancı'],
  gLOe: ['davranış', 'LN→ORN presinaptik uyarıcı kazanç'],
  gLOi: ['davranış', 'LN→ORN presinaptik baskılayıcı (nitel: Olsen & Wilson 2008)'],
  pnTheta: ['davranış', 'PN ateşleme eşiği'],
  alAlpha: ['yöntem', 'her yinelemede dengeye yaklaşma oranı'],
  alIters: ['yöntem', 'oyun adımı başına yineleme'],
  settleIters: ['yöntem', 'tek seferlik değerlendirmede yineleme'],
  latGain: ['davranış', 'iki anten farkı → dönüş; sinek koku izini takip edebilsin'],
  valGate: ['davranış', 'zayıf kokuda hafif dönüş'],
  kcTheta: ['hedef', 'meyve kokularında KC\'lerin ~%5–10\'u aktif (Honegger ve ark. 2011; Lin ve ark. 2014)'],
  aplGain: ['hedef', 'KC seyrekliği ile birlikte (Lin ve ark. 2014)'],
  aplIters: ['yöntem', 'APL ⇄ KC döngüsünün yineleme sayısı'],
  mbGain: ['davranış', 'iki ceza doğuştan çekimi yenebilsin'],
  mbMax: ['davranış', 'öğrenilmiş değerliğin üst sınırı'],
  learnRate: ['davranış', 'tek denemede belirgin öğrenme'],
  rewardScale: ['davranış', 'ödül ve ceza eşit güçte'],
  eligThreshold: ['davranış', 'yalnızca en güçlü uyarılan KC\'ler öğrenir (özgüllük)'],
  minWeight: ['davranış', 'sinaps en fazla %90 zayıflar'],
  recovery: ['davranış', 'öğrenilenin dakikalar içinde yavaş unutulması'],
  traceTau: ['davranış', 'koku izinin süresi (s)'],
  lhTheta: ['davranış', 'Lateral Horn nöron eşiği'],
  lhGain: ['yöntem', 'doğuştan değerlik ölçeği (okuma katmanı zaten etiketlere uydurulur)'],
  thermoGain: ['deney', 'VP2 lezyonu için (oyunda 1)'],
  rfWidth: ['davranış', 'LC4 alıcı alanı; ölçülmüş değer bulunamadı'],
  rfWidthLPLC2: ['literatür', 'LPLC2 alıcı alanı en çok ~60° (Klapoetke ve ark. 2017)'],
  lcScale: ['davranış', 'genişleme hızının LC girdisine ölçeği'],
  gfTheta: ['davranış', 'Giant Fiber eşiği; terlik makul uzaklıkta fark edilsin'],
  gfRefractory: ['davranış', 'iki kaçış arasındaki en kısa süre (s)'],
  lcGain: ['deney', 'ortam ayarı (gece 0,6; ENVIRONMENTS)'],
  lcNoise: ['deney', 'ortam ayarı (gece 0,1; ENVIRONMENTS)'],
  lcTau: ['deney', 'ortam ayarı (gece 0,065 s; ENVIRONMENTS)'],
  lc4Gain: ['deney', 'LC4 susturma (oyunda 1)'],
  lplc2Gain: ['deney', 'LPLC2 susturma (oyunda 1)'],
};

// Modelin temel bulguları (yalnız beyin; hızlı). Her biri true/false döner.
const FRUITS = ['muz', 'elma', 'cilek', 'mersin'];
function loomDistance(b) {
  for (let d = 10; d > 0.3; d -= 6 / 30) {
    const vis = [{ az: 60, el: 0, size: 2 * Math.atan(0.5 / d), rate: 6 / (d * d + 0.25) }];
    if (b.step(DT, { odorL: {}, odorR: {}, visR: vis, visL: [] }).escape) return d;
  }
  return 0;
}
export const CHECKS = {
  dogustan: ['meyveler çekici, çürük meyve itici', (b) =>
    FRUITS.every((o) => b.preference(o).total > 0) && b.preference('curuk').total < 0],
  seyreklik: ['meyve kokularında KC\'lerin %2–15\'i aktif (tests/brain.test.mjs ile aynı aralık)', (b) =>
    FRUITS.every((o) => { const f = b.smell({ [o]: 0.8 }).kcFraction; return f >= 0.02 && f <= 0.15; })],
  ogrenme: ['iki cezadan sonra mersinden kaçar, muzu hâlâ sever', (b) => {
    for (let i = 0; i < 2; i++) b.dopamine('punish', 1, { mersin: 0.8 });
    return b.preference('mersin').total < 0 && b.preference('muz').total > 0;
  }],
  koku_donus: ['koku soldan gelince sola döner', (b) => {
    let out;
    for (let i = 0; i < 10; i++) out = b.step(DT, { odorL: { muz: 0.3 }, odorR: { muz: 0.1 } });
    return out.turn > 0.05;
  }],
  sicak: ['sıcak (VP2) itici', (b) => b.smell({ VP2: 0.5 }).lh < -0.3],
  kacis: ['yaklaşan terliğe 0,8–2,5 birimde sıçrar (şimdiki: 1,4)', (b) => {
    const d = loomDistance(b);
    return d >= 0.8 && d <= 2.5;
  }],
};

/** Her bulgu için ayrı, taze bir beyin kurulur (öğrenme ve adım durumu birbirini etkilemesin). */
export function runChecks(params = {}) {
  return Object.fromEntries(Object.entries(CHECKS).map(([k, [, fn]]) => [k, fn(new FlyBrain(data, params))]));
}

// Worker'larda (parallel) yalnızca runChecks kullanılır; ana iş yalnız doğrudan çalıştırılınca
if (isMainThread && import.meta.url === `file://${process.argv[1]}`) {
  const base = runChecks();
  const failedBase = Object.entries(base).filter(([, v]) => !v).map(([k]) => k);
  if (failedBase.length) throw new Error(`varsayılan parametrelerde bulgular sağlanmıyor: ${failedBase}`);
  const rows = Object.entries(PARAM_SOURCES).map(([name, [kind, note]]) => (
    { parametre: name, deger: DEFAULTS[name], kaynak: kind, aciklama: note, bozulan: {} }));
  const jobs = [];
  for (const r of rows) {
    if (r.kaynak === 'deney' || r.deger === 0) continue;
    for (const f of [0.75, 1.25]) {
      const v = r.deger;
      const val = Number.isInteger(v) && r.kaynak === 'yöntem' ? Math.max(1, Math.round(v * f)) : v * f;
      jobs.push({ r, f, params: { [r.parametre]: val } });
    }
  }
  const results = await parallel('runChecks', jobs.map((j) => [j.params]), undefined, import.meta.url);
  jobs.forEach((j, i) => { j.r.bozulan[j.f] = Object.entries(results[i]).filter(([, ok]) => !ok).map(([k]) => k); });
  fs.writeFileSync(new URL('sensitivity.json', import.meta.url), JSON.stringify({ checks: Object.fromEntries(Object.entries(CHECKS).map(([k, [d]]) => [k, d])), rows }, null, 1));
  const tested = rows.filter((r) => Object.keys(r.bozulan).length);
  const fragile = tested.filter((r) => Object.values(r.bozulan).some((x) => x.length));
  const fmt = (x) => (x === undefined ? '—' : x.length ? x.join(', ') : 'yok');
  const kinds = {};
  for (const r of rows) kinds[r.kaynak] = (kinds[r.kaynak] || 0) + 1;
  const md = [
    '# Parametre envanteri ve duyarlılık',
    '',
    '`node validation/sensitivity.mjs` ile üretilir. Beyin modelinin her parametresi için değerin nereden geldiği ve',
    '%25 küçültülüp büyütüldüğünde aşağıdaki temel bulgulardan hangilerinin bozulduğu.',
    '',
    `Kaynak türleri: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')} (toplam ${rows.length}).`,
    '',
    '* **literatür:** değer bir ölçümden gelir',
    '* **hedef:** değer, ölçülmüş bir hedefi tutturmak için ayarlandı',
    '* **davranış:** değer, oyunda belirtilen davranış görülsün diye ayarlandı (ölçülmüş hedef yok)',
    '* **yöntem:** sayısal yöntemin ayarı; biyolojik anlamı yok',
    '* **deney:** deney ya da ortam anahtarı; ±%25 denenmedi',
    '',
    'Temel bulgular:',
    '',
    ...Object.entries(CHECKS).map(([k, [d]]) => `* \`${k}\`: ${d}`),
    '',
    `Sonuç: denenen ${tested.length} parametreden ${tested.length - fragile.length} tanesinde ±%25 hiçbir bulguyu bozmuyor; ${fragile.length} tanesi en az birini bozuyor (${fragile.map((r) => `\`${r.parametre}\``).join(', ')}).`,
    '',
    '| Parametre | Değer | Kaynak | Açıklama | −%25 ile bozulan | +%25 ile bozulan |',
    '|---|---|---|---|---|---|',
    ...rows.map((r) => `| \`${r.parametre}\` | ${r.deger} | ${r.kaynak} | ${r.aciklama} | ${fmt(r.bozulan[0.75])} | ${fmt(r.bozulan[1.25])} |`),
    '',
  ];
  fs.writeFileSync(new URL('SENSITIVITY.md', import.meta.url), md.join('\n'));
  console.log(md.slice(-rows.length - 4).join('\n'));
}
