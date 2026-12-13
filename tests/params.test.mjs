// Her beyin parametresinin kaynağı belgelenmiş mi, ve varsayılanlarla temel bulgular sağlanıyor mu?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../docs/js/brain.js';
import { PARAM_SOURCES, runChecks } from '../validation/sensitivity.mjs';

const KINDS = ['literatür', 'hedef', 'davranış', 'yöntem', 'deney'];

test('Her parametrenin kaynağı validation/sensitivity.mjs içinde yazılı (yeni parametre belgesiz eklenemez)', () => {
  assert.deepEqual(Object.keys(PARAM_SOURCES).sort(), Object.keys(DEFAULTS).sort());
  for (const [name, [kind, note]] of Object.entries(PARAM_SOURCES)) {
    assert.ok(KINDS.includes(kind), `${name}: bilinmeyen kaynak türü ${kind}`);
    assert.ok(note.length > 5, `${name}: açıklama yok`);
  }
});

test('Varsayılan parametrelerle duyarlılık analizindeki temel bulguların hepsi sağlanıyor', () => {
  const res = runChecks();
  for (const [k, ok] of Object.entries(res)) assert.ok(ok, k);
});
