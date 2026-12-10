// Görevler (docs/js/missions.js): sıra, koşullar, yalnızca oyuncu oynarken ilerleme, kayıt.
// Son iki test gerçek beyinle: görev eşikleri modelin gerçek davranışıyla ulaşılabilir mi?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, Missions } from '../docs/js/missions.js';
import { FlyBrain } from '../docs/js/brain.js';
import { World, FRUITS } from '../docs/js/world.js';
import { data, DT } from './sims.mjs';

const ctx = (o = {}) => ({ map: 'gunduz', lesions: new Set(), pref: () => 1, ...o });
const eat = (type) => ({ type: 'eat', fruit: { type }, taste: FRUITS[type].taste });
const fakeStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m };
};
/** Sıradaki görevi bitmiş say (yalnızca o görevi test etmek için önceki görevleri atlar). */
const skipTo = (ms, id) => { for (const m of MISSIONS) { if (m.id === id) break; ms.done.add(m.id); } };

test('Görev tanımları eksiksiz ve kimlikler benzersiz', () => {
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const m of MISSIONS) {
    assert.ok(m.title && m.goal && m.done && m.emoji, m.id);
    assert.ok(Number.isInteger(m.need) && m.need > 0, m.id);
    assert.equal(typeof m.count, 'function', m.id);
  }
});

test('Görevler sırayla açılır, yalnızca oyuncu oynarken ilerler, her biri bir yıldız', () => {
  const ms = new Missions();
  assert.equal(ms.current.id, 'kacis');
  const esc = [{ type: 'escape', side: 1 }];
  // Otomatik mod (manual = false): ilerleme yok
  for (let i = 0; i < 5; i++) assert.equal(ms.update(esc, ctx(), false), null);
  assert.equal(ms.view(ctx()).text, '0 / 3');
  // Oyuncu oynarken: 3 kaçış → görev tamam
  assert.equal(ms.update(esc, ctx(), true), null);
  assert.equal(ms.update([...esc, { type: 'hit' }], ctx(), true), null);
  assert.equal(ms.view(ctx()).text, '2 / 3');
  assert.equal(ms.update(esc, ctx(), true).id, 'kacis');
  assert.equal(ms.stars, 1);
  assert.equal(ms.current.id, 'koku');
  assert.equal(ms.view(ctx()).text, '0 / 3', 'yeni görevin sayacı sıfırdan başlar');
  // Kötü meyve "koku izi" görevini ilerletmez
  ms.update([eat('mersin'), eat('curuk')], ctx(), true);
  assert.equal(ms.progress, 0);
  ms.update([eat('muz'), eat('elma'), eat('cilek')], ctx(), true);
  assert.equal(ms.stars, 2);
});

test('Lezyon ve harita koşulları: doğru düzen kurulmadan görev ilerlemez', () => {
  const ms = new Missions();
  skipTo(ms, 'gf-lezyon');
  ms.update([{ type: 'hit' }], ctx(), true);
  assert.equal(ms.stars, 3, 'Giant Fiber kesilmeden isabet sayılmaz');
  assert.match(ms.view(ctx()).text, /henüz kesilmedi/);
  assert.equal(ms.update([{ type: 'hit' }], ctx({ lesions: new Set(['gf']) }), true).id, 'gf-lezyon');

  assert.equal(ms.current.id, 'mb-lezyon');
  ms.update([eat('mersin')], ctx(), true);
  assert.equal(ms.current.id, 'mb-lezyon');
  assert.equal(ms.update([eat('mersin')], ctx({ lesions: new Set(['mb']) }), true).id, 'mb-lezyon');

  assert.equal(ms.current.id, 'gece');
  assert.match(ms.view(ctx()).text, /Gece/);
  ms.update([eat('muz'), eat('muz')], ctx(), true);
  assert.equal(ms.progress, 0, 'gündüz yenen meyve gece görevini ilerletmez');
  ms.update([eat('muz'), eat('muz')], ctx({ map: 'gece' }), true);
  assert.equal(ms.current.id, 'sicak');

  ms.update([eat('muz'), eat('muz')], ctx(), true);
  assert.equal(ms.current.id, 'sicak', 'gündüz yenen meyve sıcak görevini ilerletmez');
  assert.equal(ms.update([eat('muz'), eat('curuk'), eat('elma')], ctx({ map: 'sicak' }), true).id, 'sicak');
  assert.equal(ms.current, null);
  assert.equal(ms.view(ctx()).stars, MISSIONS.length);
});

test('İlerleme kaydedilir; bozuk ya da bilinmeyen kayıt oyunu bozmaz', () => {
  const st = fakeStorage();
  const a = new Missions(st);
  a.update([1, 2, 3].map(() => ({ type: 'escape' })), ctx(), true);
  const b = new Missions(st);
  assert.equal(b.stars, 1);
  assert.equal(b.current.id, 'koku');
  b.reset();
  assert.equal(new Missions(st).stars, 0);

  st.setItem('sinek-gorevler', '{bozuk');
  assert.equal(new Missions(st).stars, 0);
  st.setItem('sinek-gorevler', JSON.stringify({ done: ['yok-boyle-gorev', 'kacis'] }));
  assert.equal(new Missions(st).stars, 1);
  const throwing = { getItem() { throw new Error('erişim yok'); }, setItem() { throw new Error('erişim yok'); } };
  const c = new Missions(throwing);
  c.update([1, 2, 3].map(() => ({ type: 'escape' })), ctx(), true);
  assert.equal(c.stars, 1, 'kayıt yazılamasa da oyun sürer');
});

test('Gerçek beyin: "Kaçınmayı öğret" bir lokmayla değil, öğrenme gerçekleşince biter', () => {
  const brain = new FlyBrain(data);
  const ms = new Missions();
  skipTo(ms, 'ogret');
  const c = ctx({ pref: (o) => brain.preference(o).total });
  const bite = () => {
    brain.dopamine('punish', FRUITS.mersin.dose, { mersin: 1 });   // world.js'in yaptığı gibi
    return ms.update([eat('mersin')], c, true);
  };
  assert.ok(brain.preference('mersin').total > 0, 'saf sinek mersin kokusunu sever');
  assert.equal(bite(), null, 'tek lokmada tercih henüz eksiye düşmez');
  assert.match(ms.view(c).text, /mersin tercihi \+/);
  assert.equal(bite()?.id, 'ogret', 'ikinci lokmadan sonra mersinden kaçınır');
});

test('Gerçek dünya: oyuncu terlik atınca "Kaçış refleksi" görevi tamamlanır', () => {
  const w = new World(new FlyBrain(data), { seed: 7 });
  const ms = new Missions();
  let done = null;
  let nextThrow = 2;
  for (let t = 0; t < 60 && !done; t += DT) {
    if (t >= nextThrow && w.fly.mode === 'fly') { w.throwObstacle(); nextThrow = t + 4; }
    done = ms.update(w.step(DT), ctx(), true);
  }
  assert.equal(done?.id, 'kacis', `bir dakikada 3 kaçış olmadı (kaçış: ${w.stats.escapes}, isabet: ${w.stats.hits})`);
});
