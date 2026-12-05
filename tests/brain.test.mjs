// Beyin modelinin davranış testleri: node --test tests/
// Oyundan bağımsız olarak, connectome devrelerinin beklenen biyolojik tepkileri verdiğini doğrular.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FlyBrain, ODOR_NAMES, withOdors } from '../docs/js/brain.js';

const data = withOdors(
  JSON.parse(fs.readFileSync(new URL('../docs/data/brain.json', import.meta.url))),
  JSON.parse(fs.readFileSync(new URL('../docs/data/odors.json', import.meta.url))),
);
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

test('Kenyon hücreleri meyve kokularını seyrek kodlar (%2–15); çok zayıf kokuda daha az hücre yanıt verir', () => {
  // Orta-yüksek yoğunlukta seyreklik APL sayesinde yaklaşık sabittir; çok zayıf kokularda
  // daha az KC eşiği aşar (sineklerde de böyledir; Honegger ve ark. 2011).
  const b = fresh();
  for (const o of [...GOOD, 'mersin']) {
    for (const c of [0.3, 0.6, 1]) {
      const f = b.smell({ [o]: c }).kcFraction;
      assert.ok(f > 0.02 && f < 0.15, `${o}@${c}: KC oranı ${f.toFixed(3)}`);
    }
    assert.ok(b.smell({ [o]: 0.1 }).kcFraction > 0.002, `${o}@0.1: hiç KC yanıt vermiyor`);
  }
});

test('Connectome: tehlike glomerülleri (geosmin DA2, CO2 V, sıcak VP2) Mushroom Body\'yi büyük ölçüde atlar', () => {
  // PN çıktısının MB'ye (KC) giden payı, Lateral Horn tarafına göre: tehlike hatları "doğuştan" yol
  const dec = (b64, T) => { const b = Buffer.from(b64, 'base64'); return new T(b.buffer, b.byteOffset, b.length / T.BYTES_PER_ELEMENT); };
  const share = {};
  for (const [k, tgt] of [['pn_kc', 'kc'], ['pn_lh', 'lh']]) {
    const pre = dec(data.mats[k].pre, Uint32Array);
    const w = dec(data.mats[k].w, Int16Array);
    for (let e = 0; e < pre.length; e++) {
      const g = data.pn_glom[pre[e]];
      if (!g || data.groups.pn.type[pre[e]].startsWith('M_')) continue;
      (share[g] ??= { kc: 0, lh: 0 })[tgt] += Math.abs(w[e]);
    }
  }
  const mb = (g) => share[g].kc / (share[g].kc + share[g].lh);
  const danger = Math.max(...['DA2', 'V', 'VP2'].map(mb));
  const fruit = Math.min(...['DM1', 'DM2', 'DM4', 'VA2'].map(mb));
  assert.ok(danger < 0.3 && fruit > 0.4, `tehlike en fazla %${(100 * danger).toFixed(0)}, meyve en az %${(100 * fruit).toFixed(0)}`);
  // Davranış düzeyinde de: çürük meyvenin değerliği Lateral Horn'dan güçlü itici gelir
  assert.ok(fresh().smell({ curuk: 0.5 }).lh < -0.5);
});

test('Yönelme: meyve kokusu hangi antende güçlüyse o yana, çürük kokudan ters yana döner', () => {
  const b = fresh();
  const toLeft = b.step(1 / 30, { odorL: { muz: 0.02 }, odorR: { muz: 0.01 } });
  assert.ok(toLeft.turn > 0.1, `muz solda güçlü → sola dönmeli (turn=${toLeft.turn})`);
  const away = b.step(1 / 30, { odorL: { curuk: 0.02 }, odorR: { curuk: 0.01 } });
  assert.ok(away.turn < -0.1, `çürük solda güçlü → sağa dönmeli (turn=${away.turn})`);
});

test('Öğrenme: zehirli meyve cezayla itici olur; ceza en çok o kokuyu etkiler, ödül benzer meyveyi geri kazandırır', () => {
  // Gerçek (DoOR) koku profilleri birbirine benzer: tek kokuyla şartlandırma benzer kokulara da
  // genelleşir (sineklerde de böyledir). Ayırt etme, farklı kokuların farklı sonuçlarla
  // eşleşmesiyle (diferansiyel şartlandırma) güçlenir.
  const b = fresh();
  const before = Object.fromEntries(['mersin', 'muz'].map((o) => [o, b.preference(o).total]));
  assert.ok(before.mersin > 0, 'naif sinek mersini sever');
  for (let i = 0; i < 2; i++) b.dopamine('punish', 1, { mersin: 1 });
  const mersin = b.preference('mersin');
  const muz = b.preference('muz').total;
  assert.ok(mersin.mb < 0 && mersin.total < 0, `mersin itici olmalı (mb=${mersin.mb}, total=${mersin.total})`);
  const dropM = before.mersin - mersin.total;
  const dropB = before.muz - muz;
  assert.ok(dropM > 1.5 * dropB, `ceza mersini muzdan belirgin şekilde fazla etkilemeli (${dropM.toFixed(2)} / ${dropB.toFixed(2)})`);
  assert.ok(muz > 0, `genelleme kısmi olmalı: muz doğuştan çekiciliğini korur (${muz.toFixed(2)})`);
  // Diferansiyel: muz ödülle eşleşince muz yeniden çekici, mersin itici kalır
  for (let i = 0; i < 3; i++) b.dopamine('reward', 1, { muz: 1 });
  const muzAfter = b.preference('muz').total;
  const mersinAfter = b.preference('mersin').total;
  assert.ok(muzAfter > 0.5 * before.muz, `muz ödülle geri kazanılmalı (${muzAfter.toFixed(2)})`);
  assert.ok(mersinAfter < muzAfter - 0.5 && mersinAfter < before.mersin - 0.5,
    `diferansiyel öğrenme: mersin (${mersinAfter.toFixed(2)}) muzdan (${muzAfter.toFixed(2)}) ve kendi başlangıcından belirgin şekilde düşük kalmalı`);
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

test('Yarıküreler: sol antendeki koku sol Antennal Lobe\'u, sağdaki tehdit sağ lobulayı daha çok uyarır', () => {
  // Mini beyin panelinin iki yanı ayrı parlar; bu ayrım beynin kendisinden gelmeli.
  const b = fresh();
  let out;
  for (let i = 0; i < 20; i++) out = b.step(1 / 30, { odorL: { muz: 0.4 }, odorR: { muz: 0.05 } });
  const [alL, alR] = out.panel.hemi.AL;
  assert.ok(alL > 1.2 * alR, `sol AL ${alL.toFixed(3)} / sağ AL ${alR.toFixed(3)}`);
  for (let i = 0; i < 20; i++) out = b.step(1 / 30, { odorL: { muz: 0.05 }, odorR: { muz: 0.4 } });
  assert.ok(out.panel.hemi.AL[1] > out.panel.hemi.AL[0], 'koku sağa geçince sağ AL baskın olmalı');
  for (let i = 0; i < 10; i++) {
    out = b.step(1 / 30, { odorL: {}, odorR: {}, visR: [{ az: 60, el: 0, size: 0.6, rate: 3 }], visL: [] });
  }
  const [loL, loR] = out.panel.hemi.LO;
  assert.ok(loR > 0.2 && loL < 0.05, `sağ lobula ${loR.toFixed(3)}, sol lobula ${loL.toFixed(3)}`);
});
