// Oyun özeti: "beyin ne öğrendi?" cümlesi, gerçek beyin modelindeki değişimden üretilmeli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlyBrain, withOdors } from '../docs/js/brain.js';
import { learningSummary, snapshotPrefs, PREF_ORDER } from '../docs/js/summary.js';

const data = withOdors(
  JSON.parse(fs.readFileSync(new URL('../docs/data/brain.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../docs/data/odors.json', import.meta.url))),
);

test('Özet: değişim yokken "henüz öğrenmedi", zehir cezasından sonra ceza dopamini anlatılır', () => {
  const b = new FlyBrain(data);
  const naive = snapshotPrefs(b);
  const same = learningSummary(naive, snapshotPrefs(b));
  assert.equal(same.biggest, null);
  assert.match(same.lesson, /Henüz belirgin/);
  assert.deepEqual(same.rows.map((r) => r.odor), PREF_ORDER);

  for (let i = 0; i < 2; i++) b.dopamine('punish', 1, { mersin: 1 });
  const s = learningSummary(naive, snapshotPrefs(b));
  assert.equal(s.biggest, 'mersin');
  assert.match(s.lesson, /ceza dopamini/);
  assert.ok(s.rows.find((r) => r.odor === 'mersin').change < -0.3);
});

test('Özet: başlangıç anlık görüntüsü yoksa değişim sıfır sayılır', () => {
  const now = snapshotPrefs(new FlyBrain(data));
  const s = learningSummary(null, now);
  assert.ok(s.rows.every((r) => r.change === 0 && r.before === r.now));
});
