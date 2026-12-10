// Mini beyin paneli verisi (docs/data/regions.json): iki gerçek yarıküre, doğru yanlarda, aynalanmamış.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync(new URL('../docs/data/regions.json', import.meta.url)));
const PANEL = ['AL', 'LH', 'MB', 'LO', 'LOP', 'PVLP'];   // brainview / panel.brainAct'in kullandığı bölgeler

const center = ({ v }) => {
  const c = [0, 0, 0];
  for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) c[k] += v[i + k];
  return c.map((x) => x / (v.length / 3));
};

test('Her panel bölgesinin sol ve sağ yüzeyi var, üçgen indeksleri geçerli', () => {
  assert.match(data.source, /CC BY 4\.0/);
  for (const name of PANEL) {
    for (const side of ['L', 'R']) {
      const { v, f } = data.regions[name]?.[side] ?? {};
      assert.ok(v?.length >= 30 && f?.length >= 30, `${name}(${side}) yüzeyi yok`);
      assert.equal(v.length % 3, 0);
      assert.equal(f.length % 3, 0);
      const n = v.length / 3;
      assert.ok(f.every((i) => Number.isInteger(i) && i >= 0 && i < n), `${name}(${side}) geçersiz indeks`);
    }
  }
  assert.ok(data.brain?.f.length > 0, 'beyin dış hattı yok');
});

test('Sol yarıküre bölgeleri orta hattın solunda, sağdakiler sağında', () => {
  for (const name of PANEL) {
    const l = center(data.regions[name].L)[0] - data.midline_x;
    const r = center(data.regions[name].R)[0] - data.midline_x;
    assert.ok(r > 10 && l < -10, `${name}: sol ${l.toFixed(1)} µm, sağ ${r.toFixed(1)} µm (orta hatta göre)`);
  }
});

test('Sol yarıküre gerçek ölçüm, sağın aynası değil (iki yan biraz farklı)', () => {
  // Aynalama olsaydı sol merkez, sağ merkezin orta hatta göre tam yansıması olurdu.
  let maxDiff = 0;
  for (const name of PANEL) {
    const [lx, ly, lz] = center(data.regions[name].L);
    const [rx, ry, rz] = center(data.regions[name].R);
    maxDiff = Math.max(maxDiff, Math.hypot(lx - (2 * data.midline_x - rx), ly - ry, lz - rz));
    assert.notEqual(data.regions[name].L.v.length, 0);
  }
  assert.ok(maxDiff > 1, `iki yan birebir simetrik (en büyük fark ${maxDiff.toFixed(2)} µm): aynalanmış olabilir`);
});
