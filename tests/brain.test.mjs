// Beyin modelinin davranış testleri: node --test tests/
// Oyundan bağımsız olarak, connectome devrelerinin beklenen biyolojik tepkileri verdiğini doğrular.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlyBrain, ODORS } from '../docs/js/brain.js';

const data = JSON.parse(fs.readFileSync(new URL('../docs/data/brain.json', import.meta.url)));
const fresh = () => new FlyBrain(data);
const GOOD = ['muz', 'elma', 'cilek'];

// Sağdan yaklaşan bir nesnenin göz başına görüntüsü
function looming(distance, speed, radius = 0.5, az = 60) {
  const size = 2 * Math.atan(radius / distance);
  const rate = (2 * radius * speed) / (distance * distance + radius * radius);
  return [{ az, el: 0, size, rate }];
}

test('MBON değerlikleri veriden çıkıyor: hem yaklaştıran hem kaçıran MBON var', () => {
  const v = data.mbon.map((m) => m.valence);
  assert.ok(v.filter((x) => x === 1).length >= 5, 'PPL1 bölmelerinde yeterli MBON yok');
  assert.ok(v.filter((x) => x === -1).length >= 5, 'PAM bölmelerinde yeterli MBON yok');
});

test('Doğuştan tercih: meyveler çekici, çürük meyve itici, kokusuzluk nötr', () => {
  const b = fresh();
  for (const o of [...GOOD, 'mersin']) {
    assert.ok(b.smell({ [o]: 0.5 }).lh > 0.2, `${o} çekici olmalı`);
  }
  assert.ok(b.smell({ curuk: 0.5 }).lh < -0.2, 'çürük meyve itici olmalı');
  assert.ok(Math.abs(b.smell({}).valence) < 1e-6, 'kokusuz ortam nötr olmalı');
});

test('Kenyon hücreleri meyve kokularını seyrek kodlar (%2–15), konsantrasyondan büyük ölçüde bağımsız', () => {
  const b = fresh();
  for (const o of [...GOOD, 'mersin']) {
    for (const c of [0.1, 0.5, 1]) {
      const f = b.smell({ [o]: c }).kcFraction;
      assert.ok(f > 0.02 && f < 0.15, `${o}@${c}: KC oranı ${f.toFixed(3)}`);
    }
  }
});

test('Çürük meyve (geosmin + CO2) Mushroom Body\'yi az, Lateral Horn\'u güçlü uyarır', () => {
  // DA2 ve V glomerüllerinin PN'leri MB'ye zayıf bağlanır: doğuştan "tehlike hattı" (connectome'dan)
  const b = fresh();
  const rotten = b.smell({ curuk: 0.5 });
  const fruit = b.smell({ muz: 0.5 });
  assert.ok(rotten.kcFraction < 0.5 * fruit.kcFraction,
    `çürük KC ${rotten.kcFraction.toFixed(3)} / muz KC ${fruit.kcFraction.toFixed(3)}`);
  assert.ok(Math.abs(rotten.lh) > 0.5, 'Lateral Horn tepkisi güçlü olmalı');
});

test('Yönelme: meyve kokusu hangi antende güçlüyse o yana, çürük kokudan ters yana döner', () => {
  const b = fresh();
  const toLeft = b.step(1 / 30, { odorL: { muz: 0.02 }, odorR: { muz: 0.01 } });
  assert.ok(toLeft.turn > 0.1, `muz solda güçlü → sola dönmeli (turn=${toLeft.turn})`);
  const away = b.step(1 / 30, { odorL: { curuk: 0.02 }, odorR: { curuk: 0.01 } });
  assert.ok(away.turn < -0.1, `çürük solda güçlü → sağa dönmeli (turn=${away.turn})`);
});

test('Öğrenme: zehirli meyve cezayla eşleşince kaçınılır, diğer meyveler etkilenmez', () => {
  const b = fresh();
  const before = b.preference('mersin').total;
  const bananaBefore = b.preference('muz').total;
  for (let i = 0; i < 3; i++) {
    for (let t = 0; t < 45; t++) b.step(1 / 30, { odorL: { mersin: 0.8 }, odorR: { mersin: 0.8 } });
    b.dopamine('punish');
    for (let t = 0; t < 90; t++) b.step(1 / 30, { odorL: {}, odorR: {} });
  }
  const after = b.preference('mersin');
  assert.ok(before > 0, 'naif sinek mersini sever');
  assert.ok(after.mb < 0 && after.total < 0, `mersin öğrenilmiş kaçınma (mb=${after.mb}, total=${after.total})`);
  const banana = b.preference('muz').total;
  assert.ok(banana > 0.5 * bananaBefore, `muz tercihi korunmalı (${bananaBefore} → ${banana})`);
});

test('Öğrenme: ödül tercihi artırır', () => {
  const b = fresh();
  const before = b.preference('elma').total;
  for (let t = 0; t < 45; t++) b.step(1 / 30, { odorL: { elma: 0.8 }, odorR: { elma: 0.8 } });
  b.dopamine('reward');
  const after = b.preference('elma');
  assert.ok(after.mb > 0 && after.total > before, `elma ödülle güçlenmeli (${before} → ${after.total})`);
});

test('Kaçış: hızla yaklaşan nesne Giant Fiber\'ı tetikler, uzaktaki/duran nesne tetiklemez', () => {
  const b = fresh();
  const step = (vis) => b.step(1 / 30, { odorL: {}, odorR: {}, visR: vis, visL: [] });
  assert.equal(step(looming(8, 6)).escape, 0, 'uzaktaki nesne kaçış başlatmamalı');
  assert.equal(step(looming(2, 0)).escape, 0, 'duran nesne kaçış başlatmamalı');

  // 8 birimden 6 birim/s ile yaklaş: çarpmadan önce kaçmalı, sağdan geldiği için sola
  let fired = null;
  for (let d = 8; d > 0.5; d -= 6 / 30) {
    const out = step(looming(d, 6));
    if (out.escape) { fired = { d, dir: out.escape }; break; }
  }
  assert.ok(fired, 'Giant Fiber hiç ateşlemedi');
  assert.ok(fired.d > 0.8 && fired.d < 4, `kaçış mesafesi makul olmalı (d=${fired.d.toFixed(2)})`);
  assert.equal(fired.dir, 1, 'sağdan gelen tehditten sola kaçmalı');
});

test('Kaçınma dönüşü: sağdaki tehdit sola döndürür', () => {
  const b = fresh();
  const out = b.step(1 / 30, { odorL: {}, odorR: {}, visR: looming(3, 4), visL: [] });
  assert.ok(out.turn > 0, `sağdaki tehdit → sola dönüş (turn=${out.turn})`);
});
