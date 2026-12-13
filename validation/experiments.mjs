// Deneylerle sayısal karşılaştırma: yayınlanmış deneyleri modelde aynı koşullarla tekrarlar.
//
//   node validation/experiments.mjs          → validation/results.json + validation/RESULTS.md
//
// Koku yoğunluğu ölçeği: tek bileşikli kokular DoOR'un kendi ölçeğinde verilir (c = 1). DoOR
// ölçümlerinin çoğu ~10⁻² seyreltmede yapılmıştır; bu, aşağıdaki deneylerdeki 1:100 seyreltmeye
// karşılık gelir. Hiçbir model parametresi bu karşılaştırmalara göre ayarlanmamıştır; KC eşiği ve APL
// kazancı yalnızca meyve kokularında %7–11 seyreklik için ayarlanmıştı (README).
import fs from 'node:fs';
import { FlyBrain, INNATE_LABELS, withOdors } from '../docs/js/brain.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const odors = read('../docs/data/odors.json');
const data = withOdors(read('../docs/data/brain.json'), odors);
const C = odors.compounds;

/** Bileşik karışımı → glomerül uyarısı. parts: { bileşik: oran }, c: toplam yoğunluk (DoOR ölçeği) */
function mix(parts, c = 1) {
  const g = {};
  for (const [name, w] of Object.entries(parts)) {
    for (const [glom, v] of Object.entries(C[name])) g[glom] = (g[glom] || 0) + v * w * c;
  }
  return g;
}

const fraction = (kc) => kc.reduce((s, v) => s + (v > 0 ? 1 : 0), 0) / kc.length;
function sparseness(r) {   // Vinje & Gallant (2000) popülasyon seyrekliği, Lin ve ark. 2014'te kullanılan
  const n = r.length;
  let s = 0, s2 = 0;
  for (const v of r) { s += v; s2 += v * v; }
  if (s2 === 0) return 1;
  return (1 - (s / n) ** 2 / (s2 / n)) / (1 - 1 / n);
}
function corr(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}
const glomVec = (g, keys) => keys.map((k) => g[k] || 0);

const TR = {
  '3-octanol': '3-oktanol', '4-methylcyclohexanol': '4-metilsikloheksanol', 'isopentyl acetate': 'izoamil asetat',
  'ethyl butyrate': 'etil bütirat', 'delta-decalactone': 'δ-dekalakton', 'ethyl acetate': 'etil asetat',
  'butyl acetate': 'bütil asetat', '2-pentanol': '2-pentanol', '2-heptanone': '2-heptanon', 'pentyl acetate': 'pentil asetat',
};
const results = [];
// Raporda Türkçe ondalık virgülü (ham sayılar `detay` içinde nokta ile kalır)
const tr = (text) => text.replace(/(\d)\.(\d)/g, '$1,$2');
const add = (r) => { r.model = tr(r.model); results.push(r); return r; };
const pct = (x) => `%${(100 * x).toFixed(1)}`;

// ---------------------------------------------------------------------------
// 1) Honegger ve ark. 2011: tek bileşikli kokuya yanıt veren KC oranı
// ---------------------------------------------------------------------------
{
  const b = new FlyBrain(data);
  const panel = ['3-octanol', '4-methylcyclohexanol', 'isopentyl acetate', 'ethyl butyrate', 'ethyl acetate',
    'butyl acetate', '2-pentanol', '2-heptanone', 'pentyl acetate'];
  const f = Object.fromEntries(panel.map((o) => [o, fraction(b.smell(mix({ [o]: 1 })).kc)]));
  const vals = Object.values(f);
  const meanF = vals.reduce((a, v) => a + v, 0) / vals.length;
  add({
    id: 'kc-oran', deney: 'Bir kokuya yanıt veren Kenyon hücresi oranı',
    kaynak: 'Honegger ve ark. 2011 (J Neurosci); Turner ve ark. 2008',
    kosul: `${panel.length} tek bileşikli koku, 1:100 seyreltme`,
    deneysel: 'ortalama ~%5 (Turner: %6); hiçbir kokuda ortalama %10\'u geçmez',
    model: `ortalama ${pct(meanF)}; en yüksek ${pct(Math.max(...vals))} (${TR[Object.entries(f).sort((a, c) => c[1] - a[1])[0][0]]})`,
    detay: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, +v.toFixed(4)])),
    uyum: Math.max(...vals) > 0.2 ? 'uyumsuz'
      : Math.abs(meanF / 0.055 - 1) < 0.25 ? 'uyumlu'
      : Math.abs(meanF / 0.055 - 1) < 0.6 ? `yakın (deneyin ~${(meanF / 0.055).toFixed(1).replace('.', ',')} katı)` : 'uyumsuz',
  });
}

// ---------------------------------------------------------------------------
// 2) Honegger ve ark. 2011: karışım alt-doğrusaldır (3-oktanol + 4-metilsikloheksanol)
// ---------------------------------------------------------------------------
{
  const b = new FlyBrain(data);
  const a = b.smell(mix({ '3-octanol': 1 })).kc;
  const m = b.smell(mix({ '4-methylcyclohexanol': 1 })).kc;
  const ab = b.smell(mix({ '3-octanol': 1, '4-methylcyclohexanol': 1 })).kc;
  const union = a.reduce((s, v, k) => s + (v > 0 || m[k] > 0 ? 1 : 0), 0) / a.length;
  const fA = fraction(a), fM = fraction(m), fAB = fraction(ab);
  add({
    id: 'karisim', deney: 'İki kokunun karışımı: yanıt veren KC oranı',
    kaynak: 'Honegger ve ark. 2011, Şekil 7',
    kosul: '3-oktanol ve 4-metilsikloheksanol, tek tek ve birlikte (her bileşen aynı yoğunlukta)',
    deneysel: 'tek tek %9 ve %9 → karışım %11; doğrusal toplam %15 olurdu (karışım/toplam = 0,73)',
    model: `tek tek ${pct(fA)} ve ${pct(fM)} → karışım ${pct(fAB)}; doğrusal toplam ${pct(union)} (karışım/toplam = ${(fAB / union).toFixed(2)})`,
    detay: { oct: fA, mch: fM, karisim: fAB, dogrusal_toplam: union, oran: fAB / union },
    uyum: fAB < union && fAB > Math.max(fA, fM) * 0.8 ? 'uyumlu (alt-doğrusal)' : 'uyumsuz',
  });
}

// ---------------------------------------------------------------------------
// 3) Honegger ve ark. 2011: 10 kat yoğunluk aralığında seyreklik korunur (izoamil asetat)
// ---------------------------------------------------------------------------
{
  const b = new FlyBrain(data);
  const lo = fraction(b.smell(mix({ 'isopentyl acetate': 1 })).kc);
  const hi = fraction(b.smell(mix({ 'isopentyl acetate': 10 })).kc);
  add({
    id: 'yogunluk', deney: 'Yoğunluk 10 kat artınca yanıt veren KC oranı',
    kaynak: 'Honegger ve ark. 2011, Şekil 6',
    kosul: 'izoamil asetat, 0,01× → 0,1× (model: c = 1 → 10)',
    deneysel: 'büyük ölçüde değişmez, hep < %20 ("mainly invariant across concentrations")',
    model: `${pct(lo)} → ${pct(hi)} (${(hi / lo).toFixed(2)}×)`,
    detay: { dusuk: lo, yuksek: hi, kat: hi / lo },
    uyum: hi < 0.2 && hi / lo < 2 ? 'uyumlu' : hi < 0.2 ? 'kısmen (oran < %20 ama artış belirgin)' : 'uyumsuz',
  });
}

// ---------------------------------------------------------------------------
// 4) Lin ve ark. 2014: reseptör (girdi) korelasyonları — veri ile veri tutarlılığı
// ---------------------------------------------------------------------------
{
  const keys = [...new Set(Object.values(C).flatMap((p) => Object.keys(p)))];
  const ia = glomVec(C['isopentyl acetate'], keys);
  const eb = glomVec(C['ethyl butyrate'], keys);
  const dl = glomVec(C['delta-decalactone'], keys);
  const sum = (v) => v.reduce((a, x) => a + x, 0);
  add({
    id: 'girdi', deney: 'Kokuların reseptör düzeyinde benzerliği (girdi)',
    kaynak: 'Lin ve ark. 2014 (Hallem & Carlson 2006 verisiyle)',
    kosul: 'izoamil asetat (IA), etil bütirat (EB), δ-dekalakton (δ-DL)',
    deneysel: 'IA–EB benzer (r ≈ 0,5); δ-DL ile IA/EB ilişkisiz (r ≈ 0); δ-DL toplam ORN yanıtı IA\'nın ~1/7\'si',
    model: `r(IA, EB) = ${corr(ia, eb).toFixed(2)}; r(δ-DL, IA) = ${corr(dl, ia).toFixed(2)}; δ-DL / IA toplam yanıt = ${(sum(dl) / sum(ia)).toFixed(3)}`,
    detay: { r_ia_eb: corr(ia, eb), r_dl_ia: corr(dl, ia), toplam_oran: sum(dl) / sum(ia) },
    uyum: corr(ia, eb) > 0.3 && Math.abs(corr(dl, ia)) < 0.3
      ? 'kısmen: benzerlik yönleri doğru; δ-DL yanıtı DoOR\'da deneydekinden çok zayıf' : 'uyumsuz',
  });
}

// ---------------------------------------------------------------------------
// 5) Lin ve ark. 2014: APL susturulunca KC kodu yoğunlaşır ve kokular arası korelasyon artar
// ---------------------------------------------------------------------------
const LIN_PANEL = ['ethyl acetate', '3-octanol', 'butyl acetate', 'isopentyl acetate', 'ethyl butyrate',
  '2-pentanol', '4-methylcyclohexanol'];
{
  const code = (params) => {
    const b = new FlyBrain(data, params);
    const pats = LIN_PANEL.map((o) => b.smell(mix({ [o]: 1 })).kc);
    const sp = pats.reduce((a, p) => a + sparseness(p), 0) / pats.length;
    let cs = 0, n = 0;
    for (let i = 0; i < pats.length; i++) for (let j = i + 1; j < pats.length; j++) { cs += corr(pats[i], pats[j]); n++; }
    const fr = pats.reduce((a, p) => a + fraction(p), 0) / pats.length;
    return { seyreklik: sp, korelasyon: cs / n, oran: fr };
  };
  const intact = code({});
  const blocked = code({ aplGain: 0 });
  add({
    id: 'apl-kod', deney: 'APL susturulunca KC kodu',
    kaynak: 'Lin ve ark. 2014 (Nature Neuroscience), Şekil 5',
    kosul: '7 kokuluk panel; APL çıkışı kapalı (model: aplGain = 0)',
    deneysel: 'popülasyon seyrekliği düşer, kokular arası korelasyon artar (yön; sayılar yalnız şekilde)',
    model: `seyreklik ${intact.seyreklik.toFixed(2)} → ${blocked.seyreklik.toFixed(2)}; korelasyon ${intact.korelasyon.toFixed(2)} → ${blocked.korelasyon.toFixed(2)}; aktif KC ${pct(intact.oran)} → ${pct(blocked.oran)}`,
    detay: { intact, blocked },
    uyum: blocked.seyreklik < intact.seyreklik && blocked.korelasyon > intact.korelasyon ? 'uyumlu (iki yön de doğru)' : 'uyumsuz',
  });
}

// ---------------------------------------------------------------------------
// 6) Lin ve ark. 2014: APL olmadan benzer kokular ayırt edilemez, farklı kokular edilir
// ---------------------------------------------------------------------------
{
  // Diferansiyel şartlandırma: CS+ ceza ile eşleşir (3 kez), CS− cezasız. Öğrenilmiş ayırt etme:
  // eğitim sonrası tercih farkı (CS− − CS+) eksi eğitim öncesi fark.
  const discrim = (csPlus, csMinus, params) => {
    const b = new FlyBrain(data, params);
    const pref = (m) => b.smell(m).valence;
    const before = pref(csMinus) - pref(csPlus);
    for (let i = 0; i < 3; i++) b.dopamine('punish', 1, csPlus);
    return pref(csMinus) - pref(csPlus) - before;
  };
  const IA41 = mix({ 'isopentyl acetate': 0.8, 'ethyl butyrate': 0.2 });
  const IA14 = mix({ 'isopentyl acetate': 0.2, 'ethyl butyrate': 0.8 });
  const DL = mix({ 'delta-decalactone': 1 });
  const OCT = mix({ '3-octanol': 1 });
  const MCH = mix({ '4-methylcyclohexanol': 1 });
  const pairs = [
    ['benzer', 'IA:EB 4:1 ↔ 1:4', IA41, IA14],
    ['farklı', 'IA:EB 4:1 ↔ δ-DL', IA41, DL],
    ['farklı', '3-oktanol ↔ 4-metilsikloheksanol', OCT, MCH],
  ];
  const rows = pairs.map(([tip, ad, plus, minus]) => {
    const on = discrim(plus, minus, {});
    const off = discrim(plus, minus, { aplGain: 0 });
    return { tip, ad, sağlam: on, apl_kapalı: off, kalan: off / on };
  });
  const sim = rows[0].kalan;
  const dis = Math.min(rows[1].kalan, rows[2].kalan);
  add({
    id: 'apl-davranis', deney: 'APL susturulunca öğrenilmiş ayırt etme',
    kaynak: 'Lin ve ark. 2014, Şekil 7 ve Ek Şekil 6',
    kosul: 'CS+ cezayla eşleşir, CS− eşleşmez; ayırt etme = CS−/CS+ tercih farkındaki öğrenilmiş değişim',
    deneysel: 'benzer çift (IA:EB 4:1 ↔ 1:4): APL kapalıyken bozulur; farklı çiftler (↔ δ-DL, OCT ↔ MCH): etkilenmez',
    model: rows.map((r) => `${r.ad}: APL kapalıyken ${r.kalan >= 0 ? '' : '−'}%${Math.abs(100 * r.kalan).toFixed(0)} kalır`).join('; '),
    detay: rows,
    uyum: sim < 0.7 && sim < dis - 0.2 ? 'uyumlu (benzer çift seçici olarak bozuluyor)' : dis > 0.8 && sim > 0.8 ? 'uyumsuz (hiçbiri bozulmuyor)' : 'kısmen',
  });
}

// ---------------------------------------------------------------------------
// Kaçış: yaklaşan (looming) disk, Giant Fiber yolu. Deneylerdeki gibi uyaran 10°'den 180°'ye
// büyür; r/v (yarıçap / hız) 10–80 ms. Disk sol gözde, 45° yan-önde. GF eşiği aşıldığı an kaçıştır.
// ---------------------------------------------------------------------------
const RV = [0.01, 0.02, 0.04, 0.08];
function loom(rv, params = {}, dt = 0.001) {
  const b = new FlyBrain(data, params);
  const deg = Math.PI / 180;
  let first = null, peak = 0;
  for (let tau = rv / Math.tan(5 * deg); tau > 0.0005; tau -= dt) {   // tau: çarpışmaya kalan süre
    const size = 2 * Math.atan(rv / tau);
    const rate = (2 * rv) / (tau * tau + rv * rv);
    const e = b.see([{ az: 45, el: 0, size, rate }], [], dt);
    peak = Math.max(peak, e.gf);
    if (!first && e.gf > b.p.gfTheta) first = { tau_ms: tau * 1000, aci: size / deg };
  }
  return { rv_ms: rv * 1000, gf_tepe: peak, kacis: first };
}
const at = (r) => (r.kacis ? `${r.kacis.aci.toFixed(0)}°` : 'kaçış yok');
{
  const rows = RV.map((rv) => ({ tam: loom(rv), lc4_yok: loom(rv, { lc4Gain: 0 }), lplc2_yok: loom(rv, { lplc2Gain: 0 }) }));
  const both = rows.every((r) => r.lc4_yok.kacis?.aci > r.tam.kacis.aci && r.lplc2_yok.kacis?.aci > r.tam.kacis.aci);
  add({
    id: 'gf-iki-bilesen', deney: 'Giant Fiber iki görsel özelliği topluyor',
    kaynak: 'von Reyn ve ark. 2017 (Neuron); Ache ve ark. 2019 (Curr Biol)',
    kosul: 'yaklaşan disk, r/v 10–80 ms; LC4 ya da LPLC2 susturulur (model: lc4Gain / lplc2Gain = 0)',
    deneysel: 'LC4 açısal hızı, LPLC2 açısal boyutu taşır; GF ikisini doğrusal toplar, biri gidince yanıt değişir',
    model: `kaçış açısı (r/v 10→80 ms): tam ${rows.map((r) => at(r.tam)).join('/')}; LC4 yok ${rows.map((r) => at(r.lc4_yok)).join('/')}; LPLC2 yok ${rows.map((r) => at(r.lplc2_yok)).join('/')}`,
    detay: rows,
    uyum: both ? 'kısmen: iki tip de katkı veriyor; ama modelde LPLC2 saf boyut değil, hız × boyut kodluyor' : 'uyumsuz',
  });
  const lplc2Necessary = rows.every((r) => !r.lplc2_yok.kacis);
  add({
    id: 'lplc2-gerekli', deney: 'LPLC2 susturulunca GF kaçışı',
    kaynak: 'Ache ve ark. 2019 (Curr Biol)',
    kosul: 'yaklaşan disk, r/v 10–80 ms; LPLC2 sessiz (lplc2Gain = 0)',
    deneysel: 'LPLC2, GF aracılı kaçış için gerekli',
    model: `GF tepe yanıtı ${rows.map((r) => r.lplc2_yok.gf_tepe.toFixed(2)).join('/')} (eşik ${new FlyBrain(data).p.gfTheta}); kaçış ${rows.filter((r) => r.lplc2_yok.kacis).length}/${RV.length} hızda sürüyor`,
    detay: rows.map((r) => ({ rv_ms: r.tam.rv_ms, lplc2_yok: r.lplc2_yok })),
    uyum: lplc2Necessary ? 'uyumlu' : 'uyumsuz: modelde LC4 tek başına GF eşiğini aşıyor',
  });
  const peaks = rows.map((r) => r.tam.gf_tepe);
  // "Daha güçlü" için tepe yanıtı gerçekten düşmeli: eşit (doygun) değerler sayılmaz
  const flat = Math.max(...peaks) - Math.min(...peaks) < 0.01;
  const fastStronger = !flat && peaks.every((p, i) => i === 0 || p <= peaks[i - 1]);
  add({
    id: 'hizli-loom', deney: 'Hızlı yaklaşma GF kaçışını öne çıkarır',
    kaynak: 'von Reyn ve ark. 2017 (Neuron); von Reyn ve ark. 2014 (Nat Neurosci)',
    kosul: 'yaklaşan disk, r/v 10 → 80 ms (hızlıdan yavaşa)',
    deneysel: 'hızlı yaklaşmada GF aracılı kısa kalkış ağır basar; yavaşta paralel devrelerle uzun kalkış',
    model: `GF tepe yanıtı ${peaks.map((p) => p.toFixed(2)).join(' → ')}; kaçış her hızda GF ile`,
    detay: rows.map((r) => r.tam),
    uyum: fastStronger ? 'kısmen: hızlıda GF yanıtı daha güçlü; ama modelde uzun kalkış yolu yok'
      : flat ? 'uyumsuz: GF tepe yanıtı her hızda doygun; hız farkı yalnız kaçış zamanında görünüyor, uzun kalkış yolu yok'
        : 'uyumsuz',
  });
}

// ---------------------------------------------------------------------------
// Doğuştan değerlik: Lateral Horn okuması 8 glomerülün literatür etiketine uydurulur (Kalibrasyonlar).
// (a) Bağlantılar değerlik taşıyor mu? Her etiket tek tek gizlenir, okuma kalan etiketlerle yeniden
//     eğitilir ve gizlenen glomerülün işareti tahmin edilir (leave-one-out). Gerçek etiketlerin başarısı,
//     rastgele seçilmiş 5 çekici + 3 itici glomerül kümeleriyle karşılaştırılır.
// (b) Oyun etiket seçimine ne kadar bağlı? Her etiket çıkarılıp meyve tercihleri yeniden ölçülür.
// ---------------------------------------------------------------------------
{
  const b = new FlyBrain(data);
  const G = b.glomeruli;
  // Satırlar: her glomerül × iki yoğunluk (modeldeki fitInnateReadout ile aynı) + sıfır satırı
  const rows = [];
  for (const g of G) {
    for (const c of [0.05, 0.8]) {
      rows.push({ g, c, x: b.lhRates(b.runAL(b.zeroAL(), b.ornStim({ [g]: c }, { [g]: c }), b.p.settleIters).pn) });
    }
  }
  rows.push({ g: null, c: 0, x: new Float32Array(b.n.lh) });
  // Yarıküre başına benzerlik (Gram) matrisi bir kez hesaplanır; her eğitim bunun alt matrisini kullanır
  const gram = [0, 1].map((side) => {
    const idx = [];
    for (let i = 0; i < b.n.lh; i++) if (b.side.lh[i] === side) idx.push(i);
    const xs = rows.map((r) => Float64Array.from(idx, (i) => r.x[i]));
    return xs.map((a) => xs.map((c) => { let t = 0; for (let i = 0; i < a.length; i++) t += a[i] * c[i]; return t; }));
  });
  const solveLin = (A, y) => {
    const n = y.length;
    const M = A.map((r, i) => [...r, y[i]]);
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  };
  /** Etiketlerle (gizlenen hariç) eğitip gizlenen glomerülün c = 0,8'deki değerliğini tahmin eder. */
  const predictHeldOut = (lab, held) => {
    const train = rows.map((r, i) => i).filter((i) => rows[i].g !== held);
    const test = rows.findIndex((r) => r.g === held && r.c === 0.8);
    let v = 0;
    for (const K of gram) {
      const Ks = train.map((i) => train.map((j) => K[i][j]));
      const lam = 0.05 * (Ks.reduce((t, r, i) => t + r[i], 0) / Ks.length) + 1e-9;
      Ks.forEach((r, i) => { r[i] += lam; });
      const alpha = solveLin(Ks, train.map((i) => lab[rows[i].g] ?? 0));
      train.forEach((i, k) => { v += alpha[k] * K[i][test]; });
    }
    return v;
  };
  const looCorrect = (att, av) => {
    const lab = Object.fromEntries([...att.map((g) => [g, 1]), ...av.map((g) => [g, -1])]);
    const pred = Object.fromEntries([...att, ...av].map((g) => [g, predictHeldOut(lab, g)]));
    return { correct: Object.entries(pred).filter(([g, v]) => Math.sign(v) === lab[g]).length, pred };
  };
  const real = looCorrect(INNATE_LABELS.attractive, INNATE_LABELS.aversive);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const nullScores = [];
  for (let k = 0; k < 200; k++) {
    const perm = G.map((g) => [rnd(), g]).sort((a, c) => a[0] - c[0]).map(([, g]) => g);
    nullScores.push(looCorrect(perm.slice(0, 5), perm.slice(5, 8)).correct);
  }
  const nullMean = nullScores.reduce((a, c) => a + c, 0) / nullScores.length;
  const p = (nullScores.filter((x) => x >= real.correct).length + 1) / (nullScores.length + 1);
  const nLab = INNATE_LABELS.attractive.length + INNATE_LABELS.aversive.length;
  add({
    id: 'dogustan-genelleme', deney: 'Doğuştan değerlik bağlantılardan genelleniyor mu?',
    kaynak: '— (iç tutarlılık testi; etiketler: Kalibrasyonlar)',
    kosul: `${nLab} etiketten biri gizlenir, LH okuması kalanlarla yeniden eğitilir, gizlenenin işareti tahmin edilir; 200 rastgele 5+3 glomerül kümesiyle karşılaştırılır`,
    deneysel: 'PN→LH bağlantıları değerlik taşısaydı gerçek etiketler rastgele kümelerden belirgin şekilde iyi tahmin edilirdi',
    model: `gerçek etiketler: ${real.correct}/${nLab} doğru; rastgele kümeler: ortalama ${nullMean.toFixed(1)}/${nLab} (p = ${p.toFixed(2)})`,
    detay: { gizlenen_tahmin: real.pred, rastgele_dagilim: nullScores },
    uyum: p < 0.05 ? 'genelleniyor' : 'genellenmiyor: doğuştan değerlik bağlantılardan değil, etiketlerden geliyor',
  });

  const fruits = ['muz', 'elma', 'cilek', 'mersin', 'curuk'];
  const prefs = (labels) => {
    const bb = new FlyBrain(data, labels ? { innateLabels: labels } : {});
    return Object.fromEntries(fruits.map((o) => [o, bb.preference(o).lh]));
  };
  const full = prefs(null);
  const drops = [...INNATE_LABELS.attractive, ...INNATE_LABELS.aversive].map((g) => {
    const v = prefs({ attractive: INNATE_LABELS.attractive.filter((x) => x !== g), aversive: INNATE_LABELS.aversive.filter((x) => x !== g) });
    return { cikan: g, ...v, korunur: v.muz > 0 && v.elma > 0 && v.cilek > 0 && v.mersin > 0 && v.curuk < 0 };
  });
  const kept = drops.filter((d) => d.korunur).length;
  const worstRot = drops.reduce((a, d) => (d.curuk > a.curuk ? d : a));
  add({
    id: 'dogustan-dayaniklilik', deney: 'Oyunun doğuştan tercihleri etiket seçimine ne kadar bağlı?',
    kaynak: '—', kosul: `${nLab} etiketin her biri tek tek çıkarılır; meyvelerin doğuştan (LH) değerliği yeniden ölçülür`,
    deneysel: '(meyveler çekici, çürük meyve itici kalmalı)',
    model: `${kept}/${drops.length} durumda korunuyor; en büyük etki: ${worstRot.cikan} çıkınca çürük ${full.curuk.toFixed(1)} → ${worstRot.curuk.toFixed(1)}`,
    detay: { tam: full, cikarilinca: drops },
    uyum: kept === drops.length ? 'dayanıklı (her meyve birden çok etiketli glomerülü uyarıyor)' : 'etikete duyarlı',
  });
}

// ---------------------------------------------------------------------------
// Duyarlılık analizi: sonuçlar anahtar parametrelerin ±%25–30 değişmesine dayanıklı mı?
// ---------------------------------------------------------------------------
{
  const variants = [
    { kcTheta: 0.11 }, { kcTheta: 0.19 }, { aplGain: 28 }, { aplGain: 52 }, { mbGain: 250 }, { mbGain: 450 },
  ];
  const IA41 = mix({ 'isopentyl acetate': 0.8, 'ethyl butyrate': 0.2 });
  const IA14 = mix({ 'isopentyl acetate': 0.2, 'ethyl butyrate': 0.8 });
  const OCT = mix({ '3-octanol': 1 });
  const MCH = mix({ '4-methylcyclohexanol': 1 });
  const discrim = (plus, minus, params) => {
    const b = new FlyBrain(data, params);
    const pref = (m) => b.smell(m).valence;
    const before = pref(minus) - pref(plus);
    for (let i = 0; i < 3; i++) b.dopamine('punish', 1, plus);
    return pref(minus) - pref(plus) - before;
  };
  const rows = variants.map((v) => {
    const b = new FlyBrain(data, v);
    const a = b.smell(OCT).kc, m = b.smell(MCH).kc, ab = b.smell(mix({ '3-octanol': 1, '4-methylcyclohexanol': 1 })).kc;
    const union = a.reduce((s2, x, k) => s2 + (x > 0 || m[k] > 0 ? 1 : 0), 0) / a.length;
    const subLinear = fraction(ab) < union;
    const simKeep = discrim(IA41, IA14, { ...v, aplGain: 0 }) / discrim(IA41, IA14, v);
    const disKeep = discrim(OCT, MCH, { ...v, aplGain: 0 }) / discrim(OCT, MCH, v);
    const selective = simKeep < 0.7 && simKeep < disKeep - 0.2;
    return { parametre: JSON.stringify(v), kc_orani: fraction(a), alt_dogrusal: subLinear, benzer_kalan: simKeep, farkli_kalan: disKeep, secici_bozulma: selective };
  });
  const ok = rows.filter((r) => r.alt_dogrusal && r.secici_bozulma).length;
  add({
    id: 'duyarlilik', deney: 'Duyarlılık: KC eşiği, APL kazancı ve MB kazancı ±%25–30',
    kaynak: '—', kosul: `${variants.length} parametre varyantı; karışım alt-doğrusallığı ve APL seçici bozulması yeniden ölçüldü`,
    deneysel: '(önceki iki satırın sonuçları korunmalı)',
    model: `${ok}/${variants.length} varyantta iki sonuç da korunuyor`,
    detay: rows,
    uyum: ok === variants.length ? 'dayanıklı' : ok >= variants.length - 1 ? 'büyük ölçüde dayanıklı' : 'parametreye duyarlı',
  });
}

// ---------------------------------------------------------------------------
// Kalibrasyonlar (karşılaştırma değil): modele girdi olarak verilen deneysel değerler
// ---------------------------------------------------------------------------
const calibrations = [
  { deger: 'Aynı taraftaki ORN→PN sinapslarının salım üstünlüğü ×1,4', kaynak: 'Gaudry ve ark. 2013' },
  { deger: 'Doğuştan çekici/itici glomerül etiketleri (DM1, DM2, DM4, VA2, DP1m / DA2, V, VP2)', kaynak: 'Semmelhack & Wang 2009; Suh 2004; Stensmyr 2012; Gallio 2011' },
  { deger: 'KC eşiği ve APL kazancı (meyve kokularında %7–11 seyreklik)', kaynak: 'Honegger 2011 / Lin 2014 aralığı' },
];

// Doğrulanamayanlar: neden yapılamadığıyla birlikte açıkça yazılır
const notValidated = [
  { konu: 'Tek kokulara doğuştan tercih (çekici / itici)',
    neden: 'Karşılaştırılacak en uygun veri, 110 kokunun davranışsal değerliğini ölçen Knaden ve ark. 2012 (Cell Reports) tablosu; makale ve ek tablosu ücretli erişimde, bu çalışmada okunamadı. Modelin doğuştan tercihi 8 glomerülün literatür etiketinden öğrenildiği için (Kalibrasyonlar), o etiketlerle yapılan bir karşılaştırma döngüsel olurdu.' },
  { konu: 'Kaçış zamanlaması (hangi açıda / ne kadar önce sıçrıyor)',
    neden: 'Kalkış açısı ve zamanının r/v\'ye bağlı sayısal değerleri (von Reyn 2014/2017, Ache 2019) makale metinlerinde; bu çalışmada metinlere erişilemedi (yalnızca özetler okundu). Yukarıdaki kaçış satırları yalnızca özetlerdeki niteliksel bulguları karşılaştırır.' },
];

fs.mkdirSync(new URL('.', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('results.json', import.meta.url), JSON.stringify({ results, calibrations, notValidated }, null, 1));

const md = [
  '# Deneylerle sayısal karşılaştırma',
  '',
  '`node validation/experiments.mjs` ile üretilir. Model parametreleri bu karşılaştırmalara göre **ayarlanmamıştır**.',
  '',
  '| Deney | Kaynak | Koşul | Deneysel sonuç | Model | Uyum |',
  '|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.deney} | ${r.kaynak} | ${r.kosul} | ${r.deneysel} | ${r.model} | ${r.uyum} |`),
  '',
  '**Kalibrasyonlar** (karşılaştırma değildir; bu değerler modele deneyden girdi olarak verildi):',
  '',
  ...calibrations.map((c) => `* ${c.deger} (${c.kaynak})`),
  '',
  '**Henüz doğrulanamayanlar:**',
  '',
  ...notValidated.map((n) => `* **${n.konu}:** ${n.neden}`),
  '',
];
fs.writeFileSync(new URL('RESULTS.md', import.meta.url), md.join('\n'));
for (const r of results) console.log(`\n[${r.uyum}] ${r.deney}\n  deney: ${r.deneysel}\n  model: ${r.model}`);
