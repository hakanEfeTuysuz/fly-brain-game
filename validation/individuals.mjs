// İki birey karşılaştırması: oyunun kullandığı devreler tek bir sineğe mi özgü?
// FlyWire (oyunun beyni) ile hemibrain (başka bir dişi sinek, yalnız sağ yarıküre) hücre tipi düzeyinde
// karşılaştırılır. Ölçek için aynı bireyin sol ve sağ yarıküresi de (FlyWire) birbiriyle karşılaştırılır.
//
// Girdi: docs/data/brain.json ve prepare/raw/brain_hemibrain.json (oyunun ilk sürümü; git geçmişinden):
//   mkdir -p prepare/raw && git show ac763b6:docs/data/brain.json > prepare/raw/brain_hemibrain.json
// Çalıştırma: npm run bireyler  → validation/INDIVIDUALS.md ve individuals.json
import fs from 'node:fs';
import { INNATE_LABELS } from '../docs/js/brain.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const fw = read('../docs/data/brain.json');
const hb = read('../prepare/raw/brain_hemibrain.json');

const decode = (s, T) => { const b = Buffer.from(s, 'base64'); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const kcFamily = (t) => (t.startsWith('KCg') ? 'γ' : t.startsWith('KCap') || t.startsWith("KCa'") ? "α'β'" : 'αβ');
const dnName = (t) => (t === 'Giant Fiber' ? 'DNp01' : t);

/** Bağlantıları "ön tip → arka tip" toplam sinapsına indirger; null etiketliler atlanır. */
function byType(edges, pre, post) {
  const out = {};
  for (const [i, j, w] of edges) {
    const a = pre(i), b = post(j);
    if (a && b) out[`${a}→${b}`] = (out[`${a}→${b}`] || 0) + Math.abs(w);
  }
  return out;
}
const hbEdges = (m) => m.pre.map((p, k) => [p, m.post[k], m.w[k]]);
const fwEdges = (m) => {
  const pre = decode(m.pre, Uint32Array), post = decode(m.post, Uint32Array), w = decode(m.w, Int16Array);
  return Array.from(pre, (p, k) => [p, post[k], w[k]]);
};

// Her birey/yarıküre için aynı dört tablo. FlyWire'da yalnız aynı yarıküre içindeki bağlantılar ve
// hemibrain'deki gibi yalnız uyarıcı (kolinerjik), tek glomerüllü PN'ler alınır.
function flywire(side) {
  const G = fw.groups;
  const on = (g, label) => (i) => (G[g].side[i] === side ? label(i) : null);
  const pn = on('pn', (i) => (fw.pn_nt[i] === 'acetylcholine' ? fw.pn_glom[i] : null));
  return {
    pn_kc: byType(fwEdges(fw.mats.pn_kc), pn, on('kc', () => 'KC')),
    pn_lh: byType(fwEdges(fw.mats.pn_lh), pn, on('lh', () => 'LH')),
    kc_mbon: byType(fwEdges(fw.mats.kc_mbon), on('kc', (i) => kcFamily(G.kc.type[i])), on('mbon', (i) => G.mbon.type[i])),
    lc_dn: byType(fwEdges(fw.mats.lc_dn), on('lc', (i) => G.lc.type[i]), on('dn', (i) => G.dn.type[i])),
  };
}
const hbGlom = (i) => hb.glomeruli[hb.pn.glomerulus[i]];
const brains = {
  hemibrain: {
    pn_kc: byType(hbEdges(hb.pn_kc), hbGlom, () => 'KC'),
    pn_lh: byType(hbEdges(hb.pn_lhn), hbGlom, () => 'LH'),
    kc_mbon: byType(hbEdges(hb.kc_mbon), (i) => kcFamily(hb.kc.type[i]), (j) => hb.mbon[j].type),
    lc_dn: byType(hbEdges(hb.lc_dn), (i) => hb.lc.type[i], (j) => dnName(hb.dn.type[j])),
  },
  sag: flywire('right'),
  sol: flywire('left'),
};
// Mushroom Body payı: glomerülün KC'lere giden sinapsı / (KC + üçüncü düzey)
for (const b of Object.values(brains)) {
  b.mb_payi = {};
  for (const [k, v] of Object.entries(b.pn_kc)) {
    const g = k.split('→')[0];
    const lh = b.pn_lh[`${g}→LH`];
    if (lh) b.mb_payi[g] = v / (v + lh);
  }
}

const ranks = (x) => {
  const order = x.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(x.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j < order.length && order[j][0] === order[i][0]) j++;
    for (let k = i; k < j; k++) r[order[k][1]] = (i + j - 1) / 2;
    i = j;
  }
  return r;
};
function spearman(a, b) {
  const x = ranks(a), y = ranks(b), m = (x.length - 1) / 2;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < x.length; i++) { xy += (x[i] - m) * (y[i] - m); xx += (x[i] - m) ** 2; yy += (y[i] - m) ** 2; }
  return xy / Math.sqrt(xx * yy);
}
/** Tipleri iki tarafta da bulunan bağlantılar; yalnız birinde görülen tip çifti diğerinde 0 sayılır. */
function compare(a, b) {
  const types = (t, k) => new Set(Object.keys(t).map((e) => e.split('→')[k]));
  const both = (k) => { const B = types(b, k); return new Set([...types(a, k)].filter((t) => B.has(t))); };
  const pre = both(0), post = both(1);
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((e) => pre.has(e.split('→')[0]) && post.has(e.split('→')[1]));
  return { n: keys.length, rho: spearman(keys.map((k) => a[k] || 0), keys.map((k) => b[k] || 0)) };
}

const TABLES = {
  pn_kc: 'Glomerül → Kenyon hücreleri (sinaps sayısı)',
  mb_payi: 'Glomerülün Mushroom Body payı',
  kc_mbon: 'Kenyon ailesi → MBON tipi',
  lc_dn: 'LC4/LPLC2 → inen nöron tipi',
};
const rows = Object.entries(TABLES).map(([k, ad]) => ({
  ad, birey: compare(brains.hemibrain[k], brains.sag[k]), yarikure: compare(brains.sol[k], brains.sag[k]),
}));

// README'deki "doğuştan tehlike hattı" bulgusu her iki bireyde
const range = (b, gs) => {
  const v = gs.map((g) => b.mb_payi[g]).filter((x) => x !== undefined);
  return { min: Math.min(...v), max: Math.max(...v), n: v.length };
};
const DANGER = INNATE_LABELS.aversive, FRUIT = INNATE_LABELS.attractive;
const danger = Object.fromEntries(Object.entries(brains).map(([k, b]) => [k, { tehlike: range(b, DANGER), meyve: range(b, FRUIT) }]));
// Giant Fiber'ın LC4 ve LPLC2'den aldığı girdi
const gf = Object.fromEntries(Object.entries(brains).map(([k, b]) => [k, { LC4: b.lc_dn['LC4→DNp01'] || 0, LPLC2: b.lc_dn['LPLC2→DNp01'] || 0 }]));

const NAMES = { hemibrain: 'hemibrain (sağ)', sag: 'FlyWire sağ', sol: 'FlyWire sol' };
const f2 = (x) => x.toFixed(2).replace('.', ',');
const pct = (r) => `%${Math.round(100 * r.min)}–${Math.round(100 * r.max)} (${r.n} glomerül)`;
const md = [
  '# İki birey karşılaştırması', '',
  '`npm run bireyler` ile üretilir. Oyunun beyni tek bir sinekten (FlyWire) gelir. Aynı devreler başka bir dişi sinekte',
  '(hemibrain, sağ yarıküre) hücre tipi düzeyinde karşılaştırılır. ρ: Spearman sıra korelasyonu (1 = aynı sıralama).',
  'Aynı bireyin sol ve sağ yarıküresi arasındaki benzerlik, beklenebilecek üst düzey için ölçüdür.', '',
  '| Bağlantı | İki birey: ρ (n) | Aynı bireyin sol/sağı: ρ (n) |', '|---|---|---|',
  ...rows.map((r) => `| ${r.ad} | ${f2(r.birey.rho)} (${r.birey.n}) | ${f2(r.yarikure.rho)} (${r.yarikure.n}) |`), '',
  `| | Tehlike glomerüllerinin MB payı (${DANGER.join(', ')}) | Meyve glomerüllerinin MB payı (${FRUIT.join(', ')}) | Giant Fiber girdisi: LC4 / LPLC2 sinapsı |`,
  '|---|---|---|---|',
  ...Object.keys(brains).map((k) => `| ${NAMES[k]} | ${pct(danger[k].tehlike)} | ${pct(danger[k].meyve)} | ${gf[k].LC4} / ${gf[k].LPLC2} |`), '',
  'Sınırlar:', '',
  '* İki sinek iki örnektir: bireyler arası değişkenliğin büyüklüğünü ölçmeye yetmez. İkisi de dişidir.',
  '* Mutlak sinaps sayıları karşılaştırılmaz: veri setlerinin görüntüleme ve sinaps bulma yöntemleri farklı.',
  '* "Üçüncü düzey" iki veride farklı seçildi (hemibrain: Lateral Horn tipleri; FlyWire: PN\'lerden ≥ 20 sinaps alanlar); MB payının mutlak değeri bundan etkilenir.',
  '* Adı iki veride eşleşmeyen tipler dışarıda kalır. Hemibrain\'de Antennal Lobe\'un reseptör ve yerel nöron devresi çekilmemişti; o kısım ve davranış karşılaştırılmadı.', '',
];
fs.writeFileSync(new URL('INDIVIDUALS.md', import.meta.url), md.join('\n'));
fs.writeFileSync(new URL('individuals.json', import.meta.url), `${JSON.stringify({ rows, danger, gf }, null, 1)}\n`);
console.log(md.join('\n'));
for (const g of [...DANGER, ...FRUIT]) console.log(g, Object.values(brains).map((b) => b.mb_payi[g]?.toFixed(2)).join(' / '));
