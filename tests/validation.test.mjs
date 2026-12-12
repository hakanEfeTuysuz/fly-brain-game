// Deneylerle karşılaştırmanın ana bulguları (validation/experiments.mjs): bir değişiklik bu uyumu
// bozarsa testler uyarsın. Ayrıntılı rapor: npm run karsilastir → validation/RESULTS.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlyBrain, withOdors } from '../docs/js/brain.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const odors = read('../docs/data/odors.json');
const data = withOdors(read('../docs/data/brain.json'), odors);
const C = odors.compounds;
const mix = (parts, c = 1) => {
  const g = {};
  for (const [name, w] of Object.entries(parts)) for (const [k, v] of Object.entries(C[name])) g[k] = (g[k] || 0) + v * w * c;
  return g;
};
const fraction = (kc) => kc.reduce((s, v) => s + (v > 0 ? 1 : 0), 0) / kc.length;

test('Honegger ve ark. 2011: tek bileşikli kokular KC\'lerin birkaç yüzdesini uyarır, karışım alt-doğrusaldır', () => {
  const b = new FlyBrain(data);
  for (const o of ['3-octanol', '4-methylcyclohexanol', 'isopentyl acetate', 'ethyl butyrate']) {
    const f = fraction(b.smell(mix({ [o]: 1 })).kc);
    assert.ok(f > 0.02 && f < 0.15, `${o}: %${(100 * f).toFixed(1)}`);
  }
  const a = b.smell(mix({ '3-octanol': 1 })).kc;
  const m = b.smell(mix({ '4-methylcyclohexanol': 1 })).kc;
  const ab = fraction(b.smell(mix({ '3-octanol': 1, '4-methylcyclohexanol': 1 })).kc);
  const union = a.reduce((s, v, k) => s + (v > 0 || m[k] > 0 ? 1 : 0), 0) / a.length;
  assert.ok(ab < union && ab > 0.6 * union, `karışım %${(100 * ab).toFixed(1)}, doğrusal toplam %${(100 * union).toFixed(1)}`);
});

test('Lin ve ark. 2014: APL olmadan benzer kokuların ayırt edilmesi seçici olarak bozulur', () => {
  const discrim = (plus, minus, params) => {
    const b = new FlyBrain(data, params);
    const pref = (x) => b.smell(x).valence;
    const before = pref(minus) - pref(plus);
    for (let i = 0; i < 3; i++) b.dopamine('punish', 1, plus);
    return pref(minus) - pref(plus) - before;
  };
  const IA41 = mix({ 'isopentyl acetate': 0.8, 'ethyl butyrate': 0.2 });
  const IA14 = mix({ 'isopentyl acetate': 0.2, 'ethyl butyrate': 0.8 });
  const OCT = mix({ '3-octanol': 1 });
  const MCH = mix({ '4-methylcyclohexanol': 1 });
  const sim = discrim(IA41, IA14, { aplGain: 0 }) / discrim(IA41, IA14, {});
  const dis = discrim(OCT, MCH, { aplGain: 0 }) / discrim(OCT, MCH, {});
  assert.ok(sim < 0.5, `benzer çiftte ayırt etmenin %${(100 * sim).toFixed(0)}'i kaldı`);
  assert.ok(dis > 0.8, `farklı çiftte ayırt etmenin %${(100 * dis).toFixed(0)}'i kaldı`);
});

test('von Reyn 2017 / Ache 2019: GF yanıtına hem LC4 (hız) hem LPLC2 (boyut) katkı verir', () => {
  // Yaklaşan disk (r/v = 40 ms): hangi tip susturulursa GF eşiği daha geç, disk daha büyükken aşılır.
  const escapeAngle = (params) => {
    const b = new FlyBrain(data, params);
    const rv = 0.04, dt = 0.001, deg = Math.PI / 180;
    for (let tau = rv / Math.tan(5 * deg); tau > 0.0005; tau -= dt) {
      const size = 2 * Math.atan(rv / tau);
      if (b.see([{ az: 45, el: 0, size, rate: (2 * rv) / (tau * tau + rv * rv) }], [], dt).gf > b.p.gfTheta) return size / deg;
    }
    return Infinity;
  };
  const full = escapeAngle({}), noLC4 = escapeAngle({ lc4Gain: 0 }), noLPLC2 = escapeAngle({ lplc2Gain: 0 });
  assert.ok(full < 40, `tam devre: ${full.toFixed(0)}°`);
  assert.ok(noLC4 > full + 5 && noLPLC2 > full + 5, `tam ${full.toFixed(0)}°, LC4 yok ${noLC4.toFixed(0)}°, LPLC2 yok ${noLPLC2.toFixed(0)}°`);
});

test('Doğuştan tercihler tek bir etikete bağlı değil: etiket çıkarılınca meyve çekici, çürük itici kalır', async () => {
  const { INNATE_LABELS } = await import('../docs/js/brain.js');
  for (const g of ['DM1', 'DA2', 'V']) {
    const labels = { attractive: INNATE_LABELS.attractive.filter((x) => x !== g), aversive: INNATE_LABELS.aversive.filter((x) => x !== g) };
    const b = new FlyBrain(data, { innateLabels: labels });
    for (const o of ['muz', 'elma', 'cilek', 'mersin']) assert.ok(b.preference(o).lh > 0, `${g} çıkınca ${o}: ${b.preference(o).lh.toFixed(2)}`);
    assert.ok(b.preference('curuk').lh < 0, `${g} çıkınca çürük: ${b.preference('curuk').lh.toFixed(2)}`);
  }
});
