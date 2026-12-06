// docs/index.html'deki ?v= etiketi, docs/js/ ve docs/data/ içeriğiyle uyumlu olmalı.
// Uyumsuzsa tarayıcı önbelleği eski ve yeni modülleri karıştırabilir. Düzeltmek için: npm run surum
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { render, versionTag } from '../scripts/surum.mjs';

const html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');

test('Sürüm etiketi güncel ve her modül import map ile etiketleniyor', () => {
  assert.equal(render(html), html, 'docs/index.html güncel değil: npm run surum');
  const tag = versionTag();
  for (const f of fs.readdirSync(new URL('../docs/js/', import.meta.url))) {
    if (f === 'game.js') assert.ok(html.includes(`js/game.js?v=${tag}`));
    else if (f.endsWith('.js')) assert.ok(html.includes(`"./js/${f}": "./js/${f}?v=${tag}"`), `${f} import map'te yok`);
  }
});

test('game.js modülleri göreli yollarla yüklüyor (import map eşleşmesi için)', () => {
  // './brain.js' gibi göreli içe aktarmalar import map'teki "./js/brain.js" anahtarına çözülür.
  for (const f of fs.readdirSync(new URL('../docs/js/', import.meta.url))) {
    const src = fs.readFileSync(new URL(`../docs/js/${f}`, import.meta.url), 'utf8');
    for (const [, spec] of src.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)) {
      assert.ok(spec.startsWith('three') || /^\.\/[\w-]+\.js$/.test(spec), `${f}: beklenmeyen içe aktarma ${spec}`);
    }
  }
});
