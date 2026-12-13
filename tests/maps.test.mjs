// Haritaların beyne etkisi: gece (zayıf görme) ve sıcak (VP2 termosensörleri, çürüme)
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FlyBrain, ENVIRONMENTS } from '../docs/js/brain.js';
import { World } from '../docs/js/world.js';
import { data, DT } from './sims.mjs';
import { parallel } from './parallel.mjs';

const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
const make = (map, seed, extra = {}) =>
  new World(new FlyBrain(data, { ...ENVIRONMENTS[map], ...extra }), { seed, map });

function gfDistance(map) {
  const b = new FlyBrain(data, ENVIRONMENTS[map]);
  for (let d = 10; d > 0.3; d -= 6 / 30) {
    const vis = [{ az: 60, el: 0, size: 2 * Math.atan(0.5 / d), rate: 6 / (d * d + 0.25) }];
    if (b.step(DT, { odorL: {}, odorR: {}, visR: vis, visL: [] }).escape) return d;
  }
  return 0;
}

/** 3 tohumda 30'ar terlik: toplam isabet sayısı */
async function hits(map, n = 3) {
  const runs = await parallel('dodgeRun', seeds(n).map((s) => [s, { map }]));
  return runs.reduce((n, st) => n + st.hits, 0);
}
// Ağır testler worker thread'lerde simülasyon bekler; aynı anda yürütülmeleri toplam süreyi kısaltır.
describe('Haritalar', { concurrency: true }, () => {
  test('Gece: zayıf ışıkta Giant Fiber terliği daha geç fark eder ama yine de ateşler', () => {
    const day = gfDistance('gunduz');
    const night = gfDistance('gece');
    assert.ok(night > 0, 'gece de kaçış mümkün olmalı');
    assert.ok(night < 0.75 * day, `gece ${night.toFixed(2)} / gündüz ${day.toFixed(2)}`);
  });

  test('Gece: terlik isabetleri gündüze göre belirgin artar', async () => {
    const [day, night] = await Promise.all([hits('gunduz'), hits('gece')]);
    assert.ok(night > 1.8 * day, `gece ${night} / gündüz ${day}`);
  });

  test('Gece: koku etkilenmez, sinek meyveyi yine kokusuyla bulur', async () => {
    const found = (await parallel('nightForage', seeds(10).map((s) => [s]))).filter(Boolean).length;
    assert.ok(found >= 9, `10 denemede ${found}`);
  });

  test('Sıcak: VP2 (sıcak algılayıcı) uyarısı Lateral Horn\'da iticidir ve sinek sıcaktan uzağa döner', () => {
    const b = new FlyBrain(data, ENVIRONMENTS.sicak);
    assert.ok(b.smell({ VP2: 0.5 }).lh < -0.3, 'sıcak itici olmalı');
    const out = b.step(DT, { odorL: { VP2: 0.3 }, odorR: { VP2: 0.1 } });
    assert.ok(out.turn < -0.2, `sol taraf sıcak → sağa dönmeli (turn=${out.turn})`);
    // Kızgın taşın yanındaki meyve daha az çekici: beyin iki sinyali birleştirir
    assert.ok(b.smell({ muz: 0.5, VP2: 0.6 }).valence < 0.7 * b.smell({ muz: 0.5 }).valence);
  });

  test('Sıcak: sinek kızgın taşa yaklaşmaz; VP2 girdisi kesilince üstüne uçar', async () => {
    const mean = async (thermo) => (await parallel('hotApproach', seeds(6).map((s) => [s, thermo])))
      .reduce((a, b) => a + b, 0) / 6;
    const [intact, lesioned] = await Promise.all([mean(true), mean(false)]);
    assert.ok(intact > 1.2, `sağlam sinek taşa yarıçapının ${intact.toFixed(2)} katı kadar yaklaştı`);
    assert.ok(lesioned < 0.9 * intact, `VP2 kesik: ${lesioned.toFixed(2)}, sağlam: ${intact.toFixed(2)}`);
  });

  test('Sıcak: meyveler çürür, kokuları geosmine döner', () => {
    const w = make('sicak', 3);
    Object.assign(w.fly, { mode: 'stunned', timer: 1e9 });   // sinek yerinde kalsın, meyveyi yemesin
    const fr = w.addFruit('muz', 15, 0);
    let rotted = false;
    for (let t = 0; t < 120 && !rotted; t += DT) rotted = w.step(DT).some((e) => e.type === 'rot' && e.fruit === fr);
    assert.ok(rotted, 'muz çürümedi');
    assert.equal(fr.type, 'curuk');
  });

  test('Sıcak: iyi meyvelerin arasında çürüyen meyveye konmaz', async () => {
    const landings = await parallel('rottenAmongGood', seeds(6).map((s) => [s]));
    assert.equal(landings.reduce((a, b) => a + b, 0), 0);
  });
});

test('Harita enerji harcaması metabolizmanın sıcaklık bağımlılığıyla tutarlı (Q10 ≈ 2,1)', async () => {
  const { MAPS } = await import('../docs/js/world.js');
  const ref = MAPS.gunduz;
  for (const m of [MAPS.gece, MAPS.sicak]) {
    const expected = ref.drain * 2.1 ** ((m.tempC - ref.tempC) / 10);
    assert.ok(Math.abs(m.drain / expected - 1) < 0.03, `${m.label}: ${m.drain} / beklenen ${expected.toFixed(2)}`);
  }
});
