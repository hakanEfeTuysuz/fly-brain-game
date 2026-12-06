// Davranış deneyleri: beyin modeli + beden + dünya birlikte (node --test tests/*.test.mjs)
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FlyBrain } from '../docs/js/brain.js';
import { World } from '../docs/js/world.js';
import { data, DT } from './sims.mjs';
import { parallel } from './parallel.mjs';

const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
// Ağır testler worker thread'lerde simülasyon bekler; aynı anda yürütülmeleri toplam süreyi kısaltır.
describe('Davranış', { concurrency: true }, () => {
  test('Yiyecek arama: sinek 8 birim uzaktaki muzu kokusunu izleyerek bulur', async () => {
    const found = (await parallel('forage', seeds(12).map((s) => [s]))).filter((t) => t === 'muz').length;
    assert.ok(found >= 11, `12 denemede ${found} başarı`);
  });

  test('Çürük meyveye hiç konmaz', async () => {
    const landed = await parallel('forage', seeds(10).map((s) => [s, true]));
    landed.forEach((t, i) => assert.notEqual(t, 'curuk', `seed ${i + 1}`));
  });

  test('Lezyon deneyi: Giant Fiber kesilince terlik isabetleri artar', async () => {
    const sum = async (params) => (await parallel('dodgeRun', seeds(3).map((s) => [s, { params }])))
      .reduce((n, st) => n + st.hits, 0);
    const [intact, lesioned] = await Promise.all([sum({}), sum({ gfTheta: Infinity })]);
    assert.ok(intact < 0.7 * lesioned, `sağlam ${intact} isabet, GF kesik ${lesioned} isabet`);
  });

  test('Öğrenme (davranış): etrafta yalnız zehirli mersin varken sinek birkaç lokmadan sonra yemeyi bırakır', () => {
    const w = new World(new FlyBrain(data), { seed: 5 });
    const eaten = [];
    for (let round = 0; round < 8; round++) {
      w.fruits = [];
      const f = w.fly;
      w.addFruit('mersin', f.x + 5 * Math.cos(f.heading), f.y + 5 * Math.sin(f.heading));
      let ate = false;
      for (let t = 0; t < 20 && !ate; t += DT) {
        for (const e of w.step(DT)) if (e.type === 'eat') ate = true;
      }
      eaten.push(ate);
    }
    const firstHalf = eaten.slice(0, 2).filter(Boolean).length;
    const later = eaten.slice(3).filter(Boolean).length;
    assert.ok(firstHalf >= 1, `naif sinek mersini yemeli (${eaten})`);
    assert.equal(later, 0, `öğrendikten sonra yememeli (${eaten})`);
  });
});
