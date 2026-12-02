// Haritaların beyne etkisi: gece (zayıf görme) ve sıcak (VP2 termosensörleri, çürüme)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlyBrain, ENVIRONMENTS, withOdors } from '../docs/js/brain.js';
import { World } from '../docs/js/world.js';

const data = withOdors(
  JSON.parse(fs.readFileSync(new URL('../docs/data/brain.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../docs/data/odors.json', import.meta.url))),
);
const DT = 1 / 30;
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

function hits(map, seeds = 3) {
  let n = 0;
  for (let s = 1; s <= seeds; s++) {
    const w = make(map, s);
    let thrown = 0;
    while (thrown < 30) {
      if (w.obstacles.length === 0 && w.fly.mode === 'fly') { w.throwObstacle(); thrown++; }
      w.step(DT);
    }
    for (let i = 0; i < 90; i++) w.step(DT);
    n += w.stats.hits;
  }
  return n;
}

test('Gece: zayıf ışıkta Giant Fiber terliği daha geç fark eder ama yine de ateşler', () => {
  const day = gfDistance('gunduz');
  const night = gfDistance('gece');
  assert.ok(night > 0, 'gece de kaçış mümkün olmalı');
  assert.ok(night < 0.75 * day, `gece ${night.toFixed(2)} / gündüz ${day.toFixed(2)}`);
});

test('Gece: terlik isabetleri gündüze göre belirgin artar', () => {
  const day = hits('gunduz');
  const night = hits('gece');
  assert.ok(night > 1.8 * day, `gece ${night} / gündüz ${day}`);
});

test('Gece: koku etkilenmez, sinek meyveyi yine kokusuyla bulur', () => {
  let found = 0;
  for (let s = 1; s <= 10; s++) {
    const w = make('gece', s);
    const a = s * 2.4;
    w.addFruit('muz', 8 * Math.cos(a), 8 * Math.sin(a));
    for (let t = 0; t < 40; t += DT) if (w.step(DT).some((e) => e.type === 'land')) { found++; break; }
  }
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

test('Sıcak: sinek kızgın taşa yaklaşmaz; VP2 girdisi kesilince üstüne uçar', () => {
  const approach = (thermo) => {
    let sum = 0;
    for (let s = 1; s <= 6; s++) {
      const w = make('sicak', s);
      if (!thermo) w.brain.p.thermoGain = 0;   // VP2 lezyonu (oyundaki lezyon menüsüyle aynı)
      const spot = w.hotSpots[0];
      Object.assign(w.fly, { x: spot.x - 7, y: spot.y, heading: 0 });
      let md = Infinity;
      for (let t = 0; t < 6; t += DT) {
        w.step(DT);
        md = Math.min(md, Math.hypot(w.fly.x - spot.x, w.fly.y - spot.y) / spot.r);
      }
      sum += md;
    }
    return sum / 6;
  };
  const intact = approach(true);
  const lesioned = approach(false);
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

test('Sıcak: iyi meyvelerin arasında çürüyen meyveye konmaz', () => {
  let rottenLandings = 0;
  for (let s = 1; s <= 6; s++) {
    const w = make('sicak', s);
    w.hotSpots = [];
    const a = s * 1.7;
    const rotten = w.addFruit('curuk', 4 * Math.cos(a), 4 * Math.sin(a));
    // çürüğün hemen yanında iyi meyveler: karışık koku çekici ama çürüğün kendisi değil
    w.addFruit('muz', rotten.x + 1.2, rotten.y);
    w.addFruit('elma', rotten.x, rotten.y + 1.2);
    for (let t = 0; t < 25; t += DT) {
      for (const e of w.step(DT)) if (e.type === 'land' && e.fruit.type === 'curuk') rottenLandings++;
    }
  }
  assert.equal(rottenLandings, 0);
});
