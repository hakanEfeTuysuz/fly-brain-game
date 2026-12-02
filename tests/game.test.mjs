// Oyunun otomatik modu birebir (world.autoFruits + terlikler): uzun süreli davranış testleri.
// Hata raporları: sinek arenanın dışına çıkıyordu; zamanla temiz meyvelere konmaz hale geliyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlyBrain, ENVIRONMENTS, withOdors } from '../docs/js/brain.js';
import { World, FRUITS } from '../docs/js/world.js';

const data = withOdors(
  JSON.parse(fs.readFileSync(new URL('../docs/data/brain.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../docs/data/odors.json', import.meta.url))),
);
const DT = 1 / 30;

function seeded(s) {
  let x = s * 99991;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}

/** Oyunun otomatik modunu `minutes` dakika çalıştırır ve ölçümleri döndürür. */
function autoGame(seed, { minutes = 3, map = 'gunduz', onStep } = {}) {
  const w = new World(new FlyBrain(data, ENVIRONMENTS[map]), { seed: seed * 13, map });
  const rnd = seeded(seed);
  for (const t of ['muz', 'elma', 'cilek', 'muz', 'mersin', 'mersin', 'curuk']) w.randomFruit(t);
  let fruitT = 0;
  let throwT = 6;
  const good = new Array(minutes).fill(0);
  const bad = new Array(minutes).fill(0);
  let maxR = 0;
  for (let t = 0; t < minutes * 60; t += DT) {
    fruitT -= DT;
    throwT -= DT;
    if (fruitT <= 0) { fruitT = 1.5; w.autoFruits(rnd); }
    if (throwT <= 0) { throwT = 5 + rnd() * 5; if (w.fly.mode === 'fly') w.throwObstacle(); }
    for (const e of w.step(DT)) {
      if (e.type !== 'eat') continue;
      const m = Math.min(minutes - 1, Math.floor(t / 60));
      if (FRUITS[e.fruit.type].taste === 'reward') good[m]++; else bad[m]++;
    }
    maxR = Math.max(maxR, Math.hypot(w.fly.x, w.fly.y));
    onStep?.(w, t);
  }
  return { w, good, bad, maxR };
}

test('Arena sınırı: sinek hiçbir haritada (kaçış sıçramaları dahil) arenanın dışına çıkmaz', () => {
  for (const map of ['gunduz', 'gece', 'sicak']) {
    for (const s of [1]) {
      const { w, maxR } = autoGame(s, { minutes: 2, map });
      assert.ok(maxR <= w.p.arena, `${map} seed ${s}: en uzak r = ${maxR.toFixed(2)} > ${w.p.arena}`);
    }
  }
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

test('Otomatik meyve akışı: kötü meyveler birikip iyi meyvelerin yerini almaz', () => {
  let minGood = Infinity;
  let maxBad = 0;
  autoGame(2, {
    minutes: 3,
    onStep: (w, t) => {
      if (t < 10) return;
      const good = w.fruits.filter((fr) => FRUITS[fr.type].taste === 'reward').length;
      minGood = Math.min(minGood, good);
      maxBad = Math.max(maxBad, w.fruits.length - good);
    },
  });
  assert.ok(minGood >= 3, `arenada iyi meyve sayısı ${minGood}'e düştü`);
  assert.ok(maxBad <= 4, `kötü meyve sayısı ${maxBad}'e çıktı`);
});

test('Uzun oyun: temiz meyvelere konmaya devam eder, zehir/çürük yemesi zamanla azalır', () => {
  const good = [0, 0, 0, 0];
  const bad = [0, 0, 0, 0];
  for (let s = 1; s <= 3; s++) {
    const r = autoGame(s, { minutes: 4 });
    r.good.forEach((v, i) => { good[i] += v; });
    r.bad.forEach((v, i) => { bad[i] += v; });
  }
  const goodLate = (good[2] + good[3]) / 2;
  const goodEarly = (good[0] + good[1]) / 2;
  assert.ok(goodLate >= 0.6 * goodEarly, `iyi meyve/dk düştü: ${good.join(', ')}`);
  assert.ok(goodLate / 3 >= 2, `son dakikalarda oyun başına dakikada ${(goodLate / 3).toFixed(1)} iyi meyve`);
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
