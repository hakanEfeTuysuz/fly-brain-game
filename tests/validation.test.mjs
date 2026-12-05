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
