// Testlerde kullanılan simülasyonlar (beyin + beden + dünya). Her biri yalnızca düz veri döndürür;
// böylece tests/parallel.mjs ile ayrı worker thread'lerde aynı anda çalıştırılabilirler.
import fs from 'node:fs';
import { FlyBrain, ENVIRONMENTS, withOdors } from '../docs/js/brain.js';
import { World, FRUITS } from '../docs/js/world.js';
import { AutoPlay, seedFruits } from '../docs/js/autoplay.js';

export const data = withOdors(
  JSON.parse(fs.readFileSync(new URL('../docs/data/brain.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../docs/data/odors.json', import.meta.url))),
);
export const DT = 1 / 30;

/** Tohumlu rastgele sayı üreteci (Park–Miller) */
export function seeded(s) {
  let x = s * 99991;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}

/**
 * Oyunun otomatik modunu (docs/js/autoplay.js) `minutes` dakika çalıştırır.
 * Döner: dakika başına iyi/kötü yeme sayıları, en uzak mesafe ve (ilk 10 sn sonrası) arenadaki
 * en az iyi / en çok kötü meyve sayısı.
 */
export function autoGame(seed, { minutes = 3, map = 'gunduz' } = {}) {
  const w = new World(new FlyBrain(data, ENVIRONMENTS[map]), { seed: seed * 13, map });
  const autoPlay = new AutoPlay(seeded(seed));
  seedFruits(w);
  const good = new Array(minutes).fill(0);
  const bad = new Array(minutes).fill(0);
  let maxR = 0;
  let minGood = Infinity;
  let maxBad = 0;
  for (let t = 0; t < minutes * 60; t += DT) {
    autoPlay.step(w, DT);
    for (const e of w.step(DT)) {
      if (e.type !== 'eat') continue;
      const m = Math.min(minutes - 1, Math.floor(t / 60));
      if (FRUITS[e.fruit.type].taste === 'reward') good[m]++; else bad[m]++;
    }
    maxR = Math.max(maxR, Math.hypot(w.fly.x, w.fly.y));
    if (t >= 10) {
      const nGood = w.fruits.filter((fr) => FRUITS[fr.type].taste === 'reward').length;
      minGood = Math.min(minGood, nGood);
      maxBad = Math.max(maxBad, w.fruits.length - nGood);
    }
  }
  return { arena: w.p.arena, good, bad, maxR, minGood, maxBad };
}

/** 8 birim uzağa bir muz (ve istenirse yoluna çürük meyve) koyar; sineğin ilk konduğu meyve türü. */
export function forage(seed, withRotten = false) {
  const w = new World(new FlyBrain(data), { seed });
  const a = (seed * 2.39996) % (2 * Math.PI);
  w.addFruit('muz', 8 * Math.cos(a), 8 * Math.sin(a));
  if (withRotten) w.addFruit('curuk', 5 * Math.cos(a + 1), 5 * Math.sin(a + 1));
  for (let t = 0; t < 40; t += DT) {
    for (const e of w.step(DT)) if (e.type === 'land') return e.fruit.type;
  }
  return null;
}

/** Sineğe arka arkaya n terlik atar (biri bitmeden diğeri atılmaz); world.stats döner. */
export function dodgeRun(seed, { map = 'gunduz', params = {}, n = 30 } = {}) {
  const w = new World(new FlyBrain(data, { ...ENVIRONMENTS[map], ...params }), { seed, map });
  let thrown = 0;
  while (thrown < n) {
    if (w.obstacles.length === 0 && w.fly.mode === 'fly') { w.throwObstacle(); thrown++; }
    w.step(DT);
  }
  for (let i = 0; i < 90; i++) w.step(DT);
  return { ...w.stats };
}

const mapWorld = (map, seed) => new World(new FlyBrain(data, ENVIRONMENTS[map]), { seed, map });

/** Gece: 8 birim uzaktaki muzu 40 sn içinde bulup üstüne kondu mu? */
export function nightForage(seed) {
  const w = mapWorld('gece', seed);
  const a = seed * 2.4;
  w.addFruit('muz', 8 * Math.cos(a), 8 * Math.sin(a));
  for (let t = 0; t < 40; t += DT) if (w.step(DT).some((e) => e.type === 'land')) return true;
  return false;
}

/** Sıcak: kızgın taşa doğru bakan sineğin 6 sn içinde taşa en fazla yaklaştığı mesafe (yarıçap cinsinden). */
export function hotApproach(seed, thermo = true) {
  const w = mapWorld('sicak', seed);
  if (!thermo) w.brain.p.thermoGain = 0;   // VP2 lezyonu (oyundaki lezyon menüsüyle aynı)
  const spot = w.hotSpots[0];
  Object.assign(w.fly, { x: spot.x - 7, y: spot.y, heading: 0 });
  let md = Infinity;
  for (let t = 0; t < 6; t += DT) {
    w.step(DT);
    md = Math.min(md, Math.hypot(w.fly.x - spot.x, w.fly.y - spot.y) / spot.r);
  }
  return md;
}

/** Sıcak: iki iyi meyvenin hemen yanındaki çürük meyveye 25 sn içinde kaç kez kondu? */
export function rottenAmongGood(seed) {
  const w = mapWorld('sicak', seed);
  w.hotSpots = [];
  const a = seed * 1.7;
  const rotten = w.addFruit('curuk', 4 * Math.cos(a), 4 * Math.sin(a));
  // çürüğün hemen yanında iyi meyveler: karışık koku çekici ama çürüğün kendisi değil
  w.addFruit('muz', rotten.x + 1.2, rotten.y);
  w.addFruit('elma', rotten.x, rotten.y + 1.2);
  let landings = 0;
  for (let t = 0; t < 25; t += DT) {
    for (const e of w.step(DT)) if (e.type === 'land' && e.fruit.type === 'curuk') landings++;
  }
  return landings;
}
