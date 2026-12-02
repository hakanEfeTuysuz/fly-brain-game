// Davranış deneyleri: beyin modeli + beden + dünya birlikte (node --test tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlyBrain, withOdors } from '../docs/js/brain.js';
import { World } from '../docs/js/world.js';

const data = withOdors(
  JSON.parse(fs.readFileSync(new URL('../docs/data/brain.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../docs/data/odors.json', import.meta.url))),
);
const DT = 1 / 30;

function forage(seed, withRotten = false) {
  const w = new World(new FlyBrain(data), { seed });
  const a = (seed * 2.39996) % (2 * Math.PI);
  w.addFruit('muz', 8 * Math.cos(a), 8 * Math.sin(a));
  if (withRotten) w.addFruit('curuk', 5 * Math.cos(a + 1), 5 * Math.sin(a + 1));
  for (let t = 0; t < 40; t += DT) {
    for (const e of w.step(DT)) if (e.type === 'land') return e.fruit.type;
  }
  return null;
}

function dodgeRun(params, seed, n = 30) {
  const w = new World(new FlyBrain(data, params), { seed });
  let thrown = 0;
  while (thrown < n) {
    if (w.obstacles.length === 0 && w.fly.mode === 'fly') { w.throwObstacle(); thrown++; }
    w.step(DT);
  }
  for (let i = 0; i < 90; i++) w.step(DT);
  return w.stats;
}

test('Yiyecek arama: sinek 8 birim uzaktaki muzu kokusunu izleyerek bulur', () => {
  let found = 0;
  for (let s = 1; s <= 12; s++) if (forage(s) === 'muz') found++;
  assert.ok(found >= 11, `12 denemede ${found} başarı`);
});

test('Çürük meyveye hiç konmaz', () => {
  for (let s = 1; s <= 10; s++) assert.notEqual(forage(s, true), 'curuk', `seed ${s}`);
});

test('Lezyon deneyi: Giant Fiber kesilince terlik isabetleri artar', () => {
  let intact = 0;
  let lesioned = 0;
  for (let s = 1; s <= 3; s++) {
    intact += dodgeRun({}, s).hits;
    lesioned += dodgeRun({ gfTheta: Infinity }, s).hits;
  }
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
