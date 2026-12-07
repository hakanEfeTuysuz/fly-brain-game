// Ses: kanat vızıltısı gerçek kanat çırpma frekansı aralığında ve sıcaklıkla doğru yönde değişmeli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wingbeatHz } from '../docs/js/audio.js';

test('Kanat çırpma frekansı: ~200–220 Hz, sıcakta yüksek, gece (serin) düşük, yerken sessiz', () => {
  const day = wingbeatHz('gunduz', 'fly', 1.6);
  assert.ok(day >= 200 && day <= 225, `gündüz ${day.toFixed(0)} Hz`);
  assert.ok(wingbeatHz('sicak', 'fly', 1.6) > day && day > wingbeatHz('gece', 'fly', 1.6));
  assert.equal(wingbeatHz('gunduz', 'eat'), 0, 'yerken kanatlar kapalı');
  assert.ok(wingbeatHz('gunduz', 'escape') > day, 'kaçarken çırpış hızlanır');
  assert.ok(wingbeatHz('gunduz', 'fly', 4.2) > day, 'hızlanınca çırpış artar');
  for (const map of ['gunduz', 'gece', 'sicak']) {
    for (const mode of ['fly', 'escape', 'stunned']) {
      const hz = wingbeatHz(map, mode, 4.2);
      assert.ok(hz > 150 && hz < 300, `${map}/${mode}: ${hz.toFixed(0)} Hz gerçekçi aralıkta değil`);
    }
  }
});
