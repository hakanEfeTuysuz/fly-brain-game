// Oyunun otomatik modu birebir (docs/js/autoplay.js, oyunla aynı kod): uzun süreli davranış testleri.
// Hata raporları: sinek arenanın dışına çıkıyordu; zamanla temiz meyvelere konmaz hale geliyordu.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FlyBrain } from '../docs/js/brain.js';
import { World } from '../docs/js/world.js';
import { data, DT } from './sims.mjs';
import { parallel } from './parallel.mjs';
// Ağır testler worker thread'lerde simülasyon bekler; aynı anda yürütülmeleri toplam süreyi kısaltır.
describe('Otomatik oyun', { concurrency: true }, () => {
  test('Arena sınırı: sinek hiçbir haritada (kaçış sıçramaları dahil) arenanın dışına çıkmaz', async () => {
    const maps = ['gunduz', 'gece', 'sicak'];
    const runs = await parallel('autoGame', maps.map((map) => [1, { minutes: 2, map }]));
    runs.forEach(({ arena, maxR }, i) => {
      assert.ok(maxR <= arena, `${maps[i]} seed 1: en uzak r = ${maxR.toFixed(2)} > ${arena}`);
    });
  });

  test('Arena sınırı: kenara doğru kaçış sıçraması içeri yansıtılır', () => {
    const w = new World(new FlyBrain(data), { seed: 3 });
    // sinek kenarda, dışarıya bakıyor; sağdan terlik gelir → sola (dışarıya) kaçmak ister
    Object.assign(w.fly, { x: w.p.arena - 1.5, y: 0, heading: Math.PI / 2 });
    w.throwObstacle(-60);
    let maxR = 0;
    for (let i = 0; i < 90; i++) { w.step(DT); maxR = Math.max(maxR, Math.hypot(w.fly.x, w.fly.y)); }
    assert.ok(maxR <= w.p.arena, `r = ${maxR.toFixed(2)}`);
  });

  test('Otomatik meyve akışı: kötü meyveler birikip iyi meyvelerin yerini almaz', async () => {
    const [{ minGood, maxBad }] = await parallel('autoGame', [[2, { minutes: 3 }]]);
    assert.ok(minGood >= 3, `arenada iyi meyve sayısı ${minGood}'e düştü`);
    assert.ok(maxBad <= 4, `kötü meyve sayısı ${maxBad}'e çıktı`);
  });

  test('Uzun oyun: temiz meyvelere konmaya devam eder, zehir/çürük yemesi zamanla azalır', async () => {
    const good = [0, 0, 0, 0];
    const bad = [0, 0, 0, 0];
    // Tek bir oyun kaotiktir (bir kaçış sineği meyvelerin koku menzilinden uzağa atabilir); 3 tohum
    // bu oynaklığı ortalayamıyordu, 12 tohum kullanılır.
    const N = 12;
    for (const r of await parallel('autoGame', Array.from({ length: N }, (_, i) => [i + 1, { minutes: 4 }]))) {
      r.good.forEach((v, i) => { good[i] += v; });
      r.bad.forEach((v, i) => { bad[i] += v; });
    }
    const goodLate = (good[2] + good[3]) / 2;
    const goodEarly = (good[0] + good[1]) / 2;
    assert.ok(goodLate >= 0.6 * goodEarly, `iyi meyve/dk düştü: ${good.join(', ')}`);
    assert.ok(goodLate / N >= 2, `son dakikalarda oyun başına dakikada ${(goodLate / N).toFixed(1)} iyi meyve`);
    assert.ok((bad[2] + bad[3]) / 2 < bad[0], `zehir/çürük yeme azalmadı: ${bad.join(', ')}`);
  });

  test('Son yaklaşma: çekici meyvenin yakınından geçen sinek ıskalamaz, konar', () => {
    let landed = 0;
    for (let s = 1; s <= 8; s++) {
      const w = new World(new FlyBrain(data), { seed: s });
      // meyve sineğin rotasının 1,4 birim yanında (konma yarıçapının dışında)
      w.addFruit(s % 2 ? 'muz' : 'cilek', 4, (s % 2 ? 1 : -1) * 1.4);
      for (let t = 0; t < 6; t += DT) {
        if (w.step(DT).some((e) => e.type === 'land')) { landed++; break; }
      }
    }
    assert.ok(landed >= 7, `8 geçişin ${landed}'inde kondu`);
  });
});
