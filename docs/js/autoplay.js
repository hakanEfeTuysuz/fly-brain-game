// Otomatik mod: oyuncu yerine meyve bırakır ve terlik atar. Oyun (game.js) ve uzun süreli
// davranış testleri (tests/game.test.mjs) aynı kodu kullanır; böylece test edilen oyunun kendisidir.

/** Oyun başında arenaya konan meyveler (iyi, zehirli ve çürük karışık). */
export const START_FRUITS = ['muz', 'elma', 'cilek', 'muz', 'mersin', 'mersin', 'curuk'];

export function seedFruits(world) {
  for (const t of START_FRUITS) world.randomFruit(t);
}

export class AutoPlay {
  /** rand: 0–1 arası rastgele sayı üreteci (testlerde tohumlu) */
  constructor(rand = Math.random) {
    this.rand = rand;
    this.fruitT = 0;     // sonraki meyve kontrolüne kalan süre (s)
    this.throwT = 6;     // sonraki terliğe kalan süre (s)
  }

  step(world, dt) {
    this.fruitT -= dt;
    this.throwT -= dt;
    if (this.fruitT <= 0) {
      this.fruitT = 1.5;
      world.autoFruits(this.rand);
    }
    if (this.throwT <= 0) {
      this.throwT = 5 + this.rand() * 5;
      if (world.fly.mode === 'fly') world.throwObstacle();
    }
  }
}
