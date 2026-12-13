// Meyve sineği beyin modeli — FlyWire tam beyin connectome'undan (v783) kurulan devreler.
//
// Bu dosya hem tarayıcıda (oyun) hem Node'da (tests/) aynen çalışır; DOM kullanmaz.
//
// İki yarıküre, gerçek nöronlar, gerçek sinaps sayıları ve nörotransmitterden gelen işaretler
// (+ asetilkolin, − GABA/glutamat) — docs/data/brain.json, prepare/fetch_flywire.py:
//
//   Koku   : antendeki koku reseptörleri (ORN, sol/sağ) ⇄ Antennal Lobe yerel nöronları (LN)
//            ⇄ projeksiyon nöronları (PN)   — tekrarlayan (recurrent) Antennal Lobe devresi
//            PN → üçüncü düzey nöronlar (Lateral Horn ağırlıklı)        → doğuştan değerlik
//            PN → Kenyon hücreleri (+APL geri besleme inhibisyonu) → MBON → öğrenilmiş değerlik
//   Sıcak  : antendeki sıcak reseptörleri (TRN_VP2) → aynı Antennal Lobe devresi
//   Görme  : büyüyen nesne → LC4 / LPLC2 (her göz kendi yarıküresinde) → Giant Fiber (DNp01)
//            ve diğer inen nöronlar → kaçış
//   Öğrenme: dopamin (ödül = PAM, ceza = PPL1) aktif KC→MBON sinapslarını zayıflatır
//            (Hige ve ark. 2015; Aso ve ark. 2014).
//
// Sol/sağ yön farkı: ORN→PN sinaps sayıları neredeyse simetriktir; fark, aynı taraftaki
// sinapsların daha fazla nörotransmitter salmasından doğar (Gaudry ve ark. 2013) ve ölçülmüş
// değer olarak eklenir. Modelin varsayımları README'dedir.

// ---------------------------------------------------------------------------
// Kokular: her meyvenin glomerül (koku reseptörü tipi) aktivasyon profili (0–1).
// Asıl profiller DoOR veritabanının ölçülmüş yanıtlarından gelir (docs/data/odors.json,
// prepare/fetch_door.py; withOdors ile beyne verilir). Aşağıdaki elle yazılmış profiller
// yalnızca odors.json yoksa kullanılan yedektir.
// ---------------------------------------------------------------------------
export const FALLBACK_ODORS = {
  muz:    { DM1: 0.9, DM3: 0.7, VM3: 0.5, DL2d: 0.4, DM4: 0.3 },
  elma:   { DM2: 0.9, VA5: 0.6, DC3: 0.5, DM4: 0.4, DM1: 0.3 },
  cilek:  { DM4: 0.8, VC3: 0.6, DM1: 0.4, DL1: 0.4, VA2: 0.3 },
  mersin: { DC1: 0.7, DM2: 0.6, VM7d: 0.6, VA2: 0.5, DM5: 0.4 },   // zehirli ama güzel kokar
  curuk:  { DA2: 1.0, V: 0.7, DM2: 0.1 },                         // geosmin + CO2 (küf, fermantasyon)
};

/** Beyin verisine DoOR koku profillerini ekler: odorsJson = docs/data/odors.json içeriği. */
export function withOdors(data, odorsJson) {
  const odors = Object.fromEntries(Object.entries(odorsJson.fruits).map(([k, f]) => [k, f.profile]));
  return { ...data, odors };
}

/** Oyundaki koku adları (meyveler). */
export const ODOR_NAMES = Object.keys(FALLBACK_ODORS);

// Doğuştan çekici / itici glomerüller (davranış deneylerinden; Semmelhack & Wang 2009,
// Suh ve ark. 2004, Stensmyr ve ark. 2012). VP2: antendeki sıcak algılayıcıların glomerülü;
// sinekler zararlı sıcaktan kaçar (Gallio ve ark. 2011, Frank ve ark. 2017).
// Üçüncü düzey nöronlardan değerliği okuyan katman bunlarla kalibre edilir.
export const INNATE_LABELS = {
  attractive: ['DM1', 'DM2', 'DM4', 'VA2', 'DP1m'],
  aversive: ['DA2', 'V', 'VP2'],
};

// Ortamlar (sıcaklıklar: gündüz 25 °C, gece 18 °C, sıcak 32 °C; world.js MAPS ile aynı).
// Gece fotoreseptör yanıtı yavaşlar: tepeye varış süresi parlak ışıkta ~20 ms, loşta ~40 ms
// (Juusola & Hardie 2001a, 25 °C); soğukta da Q10 ≈ 2 ile uzar (Juusola & Hardie 2001b).
// Loş + 18 °C: 40 ms × 2^0,7 ≈ 65 ms → gece lcTau = 0,065 s. (Gündüz gecikmesi modelde 0 kabul edilir;
// yalnız farkı, ~45 ms, kullanmak da oyundaki sonuçları değiştirmiyor.)
// Kazanç ve gürültü: loşta fotoreseptörün bilgi hızı ~200'den ~30 bit/s'ye düşer (Juusola & Hardie
// 2001a); bunun LC hücrelerine nasıl yansıdığı ölçülmemiş, lcGain ve lcNoise oyun seçimidir.
// Koku etkilenmez.
export const ENVIRONMENTS = {
  gunduz: { lcGain: 1.0, lcNoise: 0.0, lcTau: 0.0 },
  gece:   { lcGain: 0.6, lcNoise: 0.1, lcTau: 0.065 },
  sicak:  { lcGain: 1.0, lcNoise: 0.0, lcTau: 0.0 },
};

// Her parametrenin kaynağı (literatür / ölçülmüş hedef / davranış / yöntem / deney) ve %25 değişince
// hangi bulguların bozulduğu: validation/sensitivity.mjs (PARAM_SOURCES) ve validation/SENSITIVITY.md.
// Yeni bir parametre orada belgelenmeden eklenemez (tests/params.test.mjs).
export const DEFAULTS = {
  // Antennal Lobe
  ornFloor: 0.001,     // reseptörün hissettiği en zayıf uyarı (log kodlamanın alt ucu)
  ornRef: 1.5,         // log kodlamanın üst ucu (bu uyarıda ORN ≈ 1)
  // Kazançlar. İşaretler veriden gelir; yerel nöronların (LN) baskılayıcı (GABA/glutamat)
  // sinapsları uyarıcı (kolinerjik eLN) sinapslarından daha etkili kabul edilir
  // (Olsen & Wilson 2008: yanal inhibisyon yanal uyarıdan baskındır).
  gOP: 1.0,            // ORN → PN
  ipsiRelease: 1.4,    // aynı taraftaki ORN→PN sinapslarının salım üstünlüğü (Gaudry ve ark. 2013)
  gLPe: 0.3, gLPi: 2.0,   // LN → PN (uyarıcı / baskılayıcı sinapslar)
  gPP: 0.2,            // PN → PN
  gOL: 2.0,            // ORN → LN
  gPL: 0.8,            // PN → LN
  gLLe: 0.3, gLLi: 1.0,   // LN → LN
  gLOe: 0.2, gLOi: 0.6,   // LN → ORN akson ucu (presinaptik)
  pnTheta: 0.05,       // PN eşiği
  alAlpha: 0.5,        // her yinelemede hedefe yaklaşma oranı
  alIters: 3,          // oyun adımı başına Antennal Lobe yinelemesi
  settleIters: 14,     // tek seferlik değerlendirme (tercih, kalibrasyon) için
  latGain: 600,        // iki Antennal Lobe arasındaki (eşitlenmiş) PN farkı → dönüş komutu
  valGate: 3,          // dönüş gücü değerliğin büyüklüğüyle ölçeklenir (zayıf koku → hafif dönüş)
  // Mushroom Body
  kcTheta: 0.15,       // KC eşiği → orta/yüksek yoğunlukta ~%7–11 KC aktif
  aplGain: 40,         // APL geri beslemesi (dengeye oturan döngü; gerçek profiller geniş)
  aplIters: 8,         // APL ⇄ KC geri besleme döngüsünün yineleme sayısı
  mbGain: 350,         // öğrenilmiş değerliğin ölçeği (iki ceza doğuştan çekimi yener)
  mbMax: 3.5,
  learnRate: 0.5,
  rewardScale: 1.0,    // ödül ve ceza öğrenmesi eşit güçte
  eligThreshold: 0.75, // yalnızca kokunun en güçlü uyardığı KC'ler öğrenir (özgüllük)
  minWeight: 0.1,
  recovery: 0.00002,
  traceTau: 1.5,
  // Lateral Horn (üçüncü düzey)
  lhTheta: 0.03,
  lhGain: 1.0,
  thermoGain: 1.0,
  // Görme (açılar derece). Alıcı alan Gauss biçimli; σ değerleri:
  rfWidth: 50,         // LC4: ölçülmüş değer bulunamadı (oyun seçimi)
  rfWidthLPLC2: 25.5,  // LPLC2: tek hücre alıcı alanı en çok ~60° (Klapoetke ve ark. 2017) → yarı yükseklikte tam genişlik 60°
  lcScale: 2.5,
  gfTheta: 0.38,
  gfRefractory: 1.2,
  lcGain: 1.0,
  lcNoise: 0.0,
  lcTau: 0.0,
  // Hücre tipine göre susturma (deneyler için; 0 = o tip sessiz). Oyunda hep 1.
  lc4Gain: 1.0,
  lplc2Gain: 1.0,
};

const relu = (x) => (x > 0 ? x : 0);
const mean = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; };

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function decode(b64, Type) {
  const bin = atob(b64); // tarayıcıda ve Node ≥ 16'da yerleşik
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Type(bytes.buffer);
}

/** Seyrek, işaretli bağlantı matrisi; ağırlıklar alıcı nöronun toplam |girdi|sine bölünür. */
class Sparse {
  constructor(m, nPost) {
    this.pre = decode(m.pre, Uint32Array);
    this.post = decode(m.post, Uint32Array);
    this.w = Float32Array.from(decode(m.w, Int16Array));
    this.nPost = nPost;
    this.abs = new Float32Array(nPost);
    for (let e = 0; e < this.w.length; e++) this.abs[this.post[e]] += Math.abs(this.w[e]);
    this.normalize();
  }

  /** Etkin ağırlığı ölçekler (ör. fizyolojik salım farkı) ve normalizasyonu yeniler. */
  scale(fn) {
    for (let e = 0; e < this.w.length; e++) this.w[e] *= fn(this.pre[e], this.post[e]);
    this.abs.fill(0);
    for (let e = 0; e < this.w.length; e++) this.abs[this.post[e]] += Math.abs(this.w[e]);
    this.normalize();
  }

  normalize() {
    this.wn = new Float32Array(this.w.length);
    for (let e = 0; e < this.w.length; e++) this.wn[e] = this.w[e] / this.abs[this.post[e]];
  }

  /** y += Σ wn * x[pre] ; normalize girdi [-1, 1]. Uyarıcı/baskılayıcı sinapslara ayrı kazanç. */
  addTo(y, x, gain = 1, gainNeg = gain, weights = this.wn) {
    const { pre, post } = this;
    for (let e = 0; e < pre.length; e++) {
      const w = weights[e];
      y[post[e]] += (w > 0 ? gain : gainNeg) * w * x[pre[e]];
    }
    return y;
  }
}

function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

export class FlyBrain {
  constructor(data, params = {}) {
    this.p = { ...DEFAULTS, ...params };
    this.d = data;
    this.odors = data.odors || FALLBACK_ODORS;
    const G = data.groups;
    this.n = Object.fromEntries(Object.entries(G).map(([k, g]) => [k, g.type.length]));
    this.side = Object.fromEntries(Object.entries(G).map(([k, g]) => [k, Int8Array.from(g.side, (s) => (s === 'left' ? 0 : 1))]));
    const M = (k, post) => new Sparse(data.mats[k], this.n[post]);
    this.m = {
      orn_ln: M('orn_ln', 'ln'), orn_pn: M('orn_pn', 'pn'), ln_ln: M('ln_ln', 'ln'),
      ln_pn: M('ln_pn', 'pn'), ln_orn: M('ln_orn', 'orn'), pn_ln: M('pn_ln', 'ln'), pn_pn: M('pn_pn', 'pn'),
      pn_kc: M('pn_kc', 'kc'), kc_apl: M('kc_apl', 'apl'), apl_kc: M('apl_kc', 'kc'),
      kc_mbon: M('kc_mbon', 'mbon'), pn_lh: M('pn_lh', 'lh'), lc_dn: M('lc_dn', 'dn'),
    };

    // Sinaps sayıları sol/sağ için neredeyse simetriktir; yön bilgisi, aynı taraftaki ORN
    // sinapslarının sinaps başına daha fazla nörotransmitter salmasından doğar (Gaudry ve ark.
    // 2013). Bu fizyolojik özellik connectome'da görünmez, ölçülmüş değer olarak eklenir.
    this.m.orn_pn.scale((o, q) => (this.side.orn[o] === this.side.pn[q] ? this.p.ipsiRelease : 1));

    // ORN'ler glomerül ve tarafa göre (koku girdisi buradan verilir)
    this.ornGlom = data.orn_glom;
    this.glomeruli = [...new Set(this.ornGlom)].sort();
    this.ornBy = {};   // glomerül -> [solORN'ler, sağORN'ler]
    this.ornGlom.forEach((g, i) => {
      (this.ornBy[g] ??= [[], []])[this.side.orn[i]].push(i);
    });
    this.thermoPN = data.pn_glom.map((g, i) => (g === 'VP2' ? i : -1)).filter((i) => i >= 0);

    // Mushroom Body: öğrenmeyle değişen KC→MBON ağırlıkları
    const km = this.m.kc_mbon;
    this.w0 = Float32Array.from(km.w);
    this.wf = Float32Array.from(km.w);
    this.mbonIn = new Float32Array(this.n.mbon);
    for (let e = 0; e < km.w.length; e++) this.mbonIn[km.post[e]] += km.w[e];
    this.mbonVal = Float32Array.from(data.mbon, (m) => m.valence);
    this.edgeDan = Int8Array.from(km.post, (j) => (data.mbon[j].dan === 'PAM' ? 1 : data.mbon[j].dan === 'PPL' ? -1 : 0));
    this.nValMbon = [0, 1].map((s) => data.mbon.filter((m, j) => m.valence && this.side.mbon[j] === s).length || 1);

    // Görme: hemibrain/FlyWire'da LC alıcı alanlarının retinotopik konumu bu veride yok;
    // her gözün LC4/LPLC2 nöronlarının alıcı alan merkezleri o gözün görüş alanına eşit dağıtılır.
    const rnd = mulberry32(42);
    this.lcAz = Float32Array.from({ length: this.n.lc }, () => -25 + rnd() * 200);
    this.lcEl = Float32Array.from({ length: this.n.lc }, () => -40 + rnd() * 100);
    this.isLPLC2 = G.lc.type.map((t) => t === 'LPLC2');
    this.gf = G.dn.type.map((t, j) => (t === 'DNp01' ? j : -1)).filter((j) => j >= 0);
    this.lcState = new Float32Array(this.n.lc);
    this.noise = mulberry32(7);

    // Antennal Lobe durumu (adımlar arasında süreklilik)
    this.al = this.zeroAL();
    this.alSym = this.zeroAL();   // aynı kokunun iki antene eşit geldiği karşılaştırma durumu
    this.trace = new Float32Array(this.n.kc);
    this.gfCooldown = 0;
    this.lhReadout = this.fitInnateReadout();
    this.calibrateSides();
  }

  /**
   * Homeostatik eşitleme (Kazama & Wilson 2008): her glomerülün sol ve sağ PN'leri, iki antene
   * eşit uyarı verildiğinde eşit yanıt verecek şekilde ölçeklenir. Böylece tek bir bireyin
   * beynindeki anatomik sol/sağ farkları (nöron sayısı vb.) yön algısını bozmaz.
   */
  calibrateSides() {
    const types = this.d.groups.pn.type;
    this.pnUni = this.d.pn_glom.map((g, i) => (g && !types[i].startsWith('M_') && this.ornBy[g] ? g : ''));
    this.sideGain = {};
    for (const g of new Set(this.pnUni)) {
      if (!g || !this.ornBy[g][0].length || !this.ornBy[g][1].length) continue;
      const st = this.runAL(this.zeroAL(), this.ornStim({ [g]: 0.3 }, { [g]: 0.3 }), this.p.settleIters);
      const m = this.pnSideMeans(st.pn)[g];
      if (!m || m[0] <= 0 || m[1] <= 0) continue;
      const avg = (m[0] + m[1]) / 2;
      this.sideGain[g] = [avg / m[0], avg / m[1]];
    }
  }

  pnSideMeans(pn) {
    const acc = {};
    for (let i = 0; i < pn.length; i++) {
      const g = this.pnUni[i];
      if (!g) continue;
      const a = (acc[g] ??= [0, 0, 0, 0]);
      a[this.side.pn[i]] += pn[i];
      a[2 + this.side.pn[i]]++;
    }
    const out = {};
    for (const [g, a] of Object.entries(acc)) if (a[2] && a[3]) out[g] = [a[0] / a[2], a[1] / a[3]];
    return out;
  }

  /** İki Antennal Lobe arasındaki eşitlenmiş PN farkı: > 0 ise sol taraf daha güçlü uyarılmış. */
  lateral(pn) {
    let num = 0;
    let den = 0;
    for (const [g, [l, r]] of Object.entries(this.pnSideMeans(pn))) {
      const k = this.sideGain[g];
      if (!k) continue;
      num += l * k[0] - r * k[1];
      den += l * k[0] + r * k[1];
    }
    return den > 1e-6 ? num / den : 0;
  }

  zeroAL() {
    return { orn: new Float32Array(this.n.orn), ln: new Float32Array(this.n.ln), pn: new Float32Array(this.n.pn) };
  }

  // --- Duyusal girdi ------------------------------------------------------------

  /** mix: { kokuAdı: konsantrasyon } veya { glomerül: aktivasyon } → glomerül başına uyarı */
  glomDrive(mix) {
    const g = {};
    for (const [name, c] of Object.entries(mix || {})) {
      const profile = this.odors[name];
      if (profile) {
        for (const [glom, a] of Object.entries(profile)) g[glom] = (g[glom] || 0) + a * c;
      } else {
        g[name] = (g[name] || 0) + (name === 'VP2' ? c * this.p.thermoGain : c);
      }
    }
    return g;
  }

  /** Sol ve sağ antenin uyarısı → her ORN'nin girdisi (log kodlama, Weber yasası) */
  ornStim(mixL, mixR) {
    const stim = new Float32Array(this.n.orn);
    const norm = Math.log1p(this.p.ornRef / this.p.ornFloor);
    [mixL, mixR].forEach((mix, s) => {
      for (const [glom, c] of Object.entries(this.glomDrive(mix))) {
        const ids = this.ornBy[glom]?.[s];
        if (!ids || c <= 0) continue;
        const r = Math.min(1, Math.log1p(c / this.p.ornFloor) / norm);
        for (const i of ids) stim[i] = r;
      }
    });
    return stim;
  }

  /** Antennal Lobe'u verilen yineleme sayısı kadar ilerletir (tekrarlayan ORN ⇄ LN ⇄ PN). */
  runAL(state, stim, iters) {
    const { p, m, n } = this;
    for (let it = 0; it < iters; it++) {
      // ORN akson uçları: LN'lerden presinaptik inhibisyon
      const lo = m.ln_orn.addTo(new Float32Array(n.orn), state.ln, p.gLOe, p.gLOi);
      const lnIn = new Float32Array(n.ln);
      m.orn_ln.addTo(lnIn, state.orn, p.gOL);
      m.pn_ln.addTo(lnIn, state.pn, p.gPL);
      m.ln_ln.addTo(lnIn, state.ln, p.gLLe, p.gLLi);
      const pnIn = new Float32Array(n.pn);
      m.orn_pn.addTo(pnIn, state.orn, p.gOP);
      m.ln_pn.addTo(pnIn, state.ln, p.gLPe, p.gLPi);
      m.pn_pn.addTo(pnIn, state.pn, p.gPP);
      const a = p.alAlpha;
      for (let i = 0; i < n.orn; i++) state.orn[i] += a * (relu(stim[i] * (1 + lo[i])) - state.orn[i]);
      for (let i = 0; i < n.ln; i++) state.ln[i] += a * (Math.tanh(relu(lnIn[i])) - state.ln[i]);
      for (let i = 0; i < n.pn; i++) state.pn[i] += a * (Math.tanh(relu(pnIn[i] - p.pnTheta)) - state.pn[i]);
    }
    return state;
  }

  // --- Yüksek merkezler -----------------------------------------------------------

  kcRates(pn) {
    const { m, n, p } = this;
    const x = m.pn_kc.addTo(new Float32Array(n.kc), pn);
    // APL (her yarıkürede bir tane): KC'lerden toplanır, KC'lere GABA ile geri döner.
    // Geri besleme döngüsü birkaç yinelemede dengeye oturur (Lin ve ark. 2014); tek adımda
    // hesaplamak güçlü kokularda aşırı inhibisyona yol açar.
    const kc = Float32Array.from(x, (v) => relu(v - p.kcTheta));
    const apl = new Float32Array(n.apl);
    for (let it = 0; it < p.aplIters; it++) {
      const target = m.kc_apl.addTo(new Float32Array(n.apl), kc);
      for (let j = 0; j < n.apl; j++) apl[j] += 0.5 * (target[j] - apl[j]);
      const inh = m.apl_kc.addTo(new Float32Array(n.kc), apl);   // negatif
      for (let k = 0; k < n.kc; k++) kc[k] += 0.5 * (relu(x[k] - p.kcTheta + p.aplGain * inh[k]) - kc[k]);
    }
    // dengeye gelen APL ile kesin çıktı (eşiğin altındaki KC'ler tam olarak sessiz)
    const inh = m.apl_kc.addTo(new Float32Array(n.kc), apl);
    for (let k = 0; k < n.kc; k++) kc[k] = relu(x[k] - p.kcTheta + p.aplGain * inh[k]);
    return kc;
  }

  mbonRates(kc, initial = false) {
    const { m, n } = this;
    const y = new Float32Array(n.mbon);
    const w = initial ? this.w0 : this.wf;
    const km = m.kc_mbon;
    for (let e = 0; e < km.pre.length; e++) y[km.post[e]] += w[e] * kc[km.pre[e]];
    for (let j = 0; j < n.mbon; j++) y[j] = this.mbonIn[j] ? y[j] / this.mbonIn[j] : 0;
    return y;
  }

  lhRates(pn) {
    const y = this.m.pn_lh.addTo(new Float32Array(this.n.lh), pn);
    for (let i = 0; i < y.length; i++) y[i] = relu(y[i] - this.p.lhTheta);
    return y;
  }

  /** Antennal Lobe durumundan her yarıkürenin değerlendirmesi. */
  evaluate(state) {
    const { n, side, p } = this;
    const pn = state.pn;
    const lh = this.lhRates(pn);
    const kc = this.kcRates(pn);
    const mbon = this.mbonRates(kc);
    const mbon0 = this.mbonRates(kc, true);
    const out = [0, 1].map(() => ({ lh: 0, mb: 0 }));
    for (let i = 0; i < n.lh; i++) out[side.lh[i]].lh += lh[i] * this.lhReadout[i];
    for (let j = 0; j < n.mbon; j++) out[side.mbon[j]].mb += this.mbonVal[j] * (mbon[j] - mbon0[j]);
    let kcActive = 0;
    for (let k = 0; k < n.kc; k++) if (kc[k] > 0) kcActive++;
    let thermo = 0;
    for (const i of this.thermoPN) thermo += pn[i];
    for (const s of [0, 1]) {
      const o = out[s];
      o.lh *= p.lhGain;
      o.mb = p.mbMax * Math.tanh((o.mb * p.mbGain * n.mbon / 2 / this.nValMbon[s]) / p.mbMax);
      o.valence = o.lh + o.mb;
    }
    // Yarıküre başına aktivite (0 = sol, 1 = sağ): mini beyin panelinde iki yan ayrı parlar
    const bySide = (vals, sides, fn = (v) => v) => {
      const acc = [0, 0], cnt = [0, 0];
      for (let i = 0; i < vals.length; i++) { acc[sides[i]] += fn(vals[i]); cnt[sides[i]]++; }
      return acc.map((a, k) => (cnt[k] ? a / cnt[k] : 0));
    };
    return {
      sides: out, kc, lh: (out[0].lh + out[1].lh) / 2, mb: (out[0].mb + out[1].mb) / 2,
      valence: (out[0].valence + out[1].valence) / 2,
      intensity: mean(pn), lhActivity: mean(lh), kcFraction: kcActive / n.kc,
      mbonActivity: mean(mbon), thermo: this.thermoPN.length ? thermo / this.thermoPN.length : 0,
      lnActivity: mean(state.ln),
      hemi: {
        AL: bySide(pn, side.pn),
        LH: bySide(lh, side.lh),
        MB: bySide(kc, side.kc, (v) => (v > 0 ? 1 : 0)),
      },
    };
  }

  /** Bir kokunun iki antene birden verildiğinde beynin değerlendirmesi (durumdan bağımsız). */
  smell(mix, mixR = mix) {
    const state = this.runAL(this.zeroAL(), this.ornStim(mix, mixR), this.p.settleIters);
    return this.evaluate(state);
  }

  fitInnateReadout() {
    // Tek glomerül uyarımlarına üçüncü düzey nöron tepkileri → etiketlere ridge regresyon
    // (her yarıküre ayrı). Değerlik, PN→LH bağlantılarının oluşturduğu temsilden okunur.
    this.lhReadout = new Float32Array(this.n.lh);
    const labels = this.p.innateLabels ?? INNATE_LABELS;   // deneyler için değiştirilebilir
    const att = new Set(labels.attractive);
    const av = new Set(labels.aversive);
    const X = [];
    const y = [];
    for (const g of this.glomeruli) {
      for (const c of [0.05, 0.8]) {
        const st = this.runAL(this.zeroAL(), this.ornStim({ [g]: c }, { [g]: c }), this.p.settleIters);
        X.push(this.lhRates(st.pn));
        y.push(att.has(g) ? 1 : av.has(g) ? -1 : 0);
      }
    }
    X.push(new Float32Array(this.n.lh));
    y.push(0);
    for (const s of [0, 1]) {
      const idx = [];
      for (let i = 0; i < this.n.lh; i++) if (this.side.lh[i] === s) idx.push(i);
      const Xs = X.map((r) => Float32Array.from(idx, (i) => r[i]));
      const dot = (a, b) => { let t = 0; for (let i = 0; i < a.length; i++) t += a[i] * b[i]; return t; };
      const K = Xs.map((a) => Xs.map((b) => dot(a, b)));
      const lam = 0.05 * (K.reduce((t, row, i) => t + row[i], 0) / K.length) + 1e-9;
      for (let i = 0; i < K.length; i++) K[i][i] += lam;
      const alpha = solve(K, y);
      for (let r = 0; r < Xs.length; r++) {
        for (let q = 0; q < idx.length; q++) this.lhReadout[idx[q]] += alpha[r] * Xs[r][q];
      }
    }
    return this.lhReadout;
  }

  /**
   * Dopamin: 'reward' (tatlı meyve) veya 'punish' (zehir).
   * contactOdor verilirse, sineğin üzerine konduğu meyvenin kokusunun KC örüntüsü kullanılır.
   */
  dopamine(kind, strength = 1, contactOdor = null) {
    const cls = kind === 'reward' ? 1 : -1;
    strength *= kind === 'reward' ? this.p.rewardScale : 1;
    const trace = contactOdor ? this.smell(contactOdor).kc : this.trace;
    let maxTrace = 0;
    for (let k = 0; k < trace.length; k++) maxTrace = Math.max(maxTrace, trace[k]);
    if (maxTrace <= 0) return;
    const { pre } = this.m.kc_mbon;
    const wf = this.wf;
    for (let e = 0; e < wf.length; e++) {
      if (this.edgeDan[e] !== cls) continue;
      const elig = relu(trace[pre[e]] / maxTrace - this.p.eligThreshold) / (1 - this.p.eligThreshold);
      if (elig <= 0) continue;
      wf[e] = Math.max(this.p.minWeight * this.w0[e], wf[e] * (1 - this.p.learnRate * strength * elig));
    }
  }

  forget(dt) {
    const k = this.p.recovery * dt * 60;
    for (let e = 0; e < this.wf.length; e++) this.wf[e] += (this.w0[e] - this.wf[e]) * k;
  }

  /** Mushroom Body + Lateral Horn'un bir kokuya şu anki tercihi (oyun paneli için). */
  preference(odor, c = 0.8) {
    const s = this.smell({ [odor]: c });
    return { lh: s.lh, mb: s.mb, total: s.valence };
  }

  // --- Görme ------------------------------------------------------------------------

  /**
   * visL / visR: her gözün gördüğü nesneler [{ az, el, size, rate }];
   * az: gözün dış yanına doğru pozitif (derece), size: açısal boyut (rad), rate: genişleme hızı (rad/s).
   * Sol gözün LC'leri sol yarıkürede, sağ gözünkiler sağ yarıkürededir.
   */
  see(visL, visR, dt = 1 / 30) {
    const { n, p } = this;
    const drive = new Float32Array(n.lc);
    const w2LC4 = 2 * p.rfWidth * p.rfWidth;
    const w2LPLC2 = 2 * (p.rfWidthLPLC2 ?? p.rfWidth) ** 2;
    for (let i = 0; i < n.lc; i++) {
      const w2 = this.isLPLC2[i] ? w2LPLC2 : w2LC4;
      for (const o of this.side.lc[i] === 0 ? visL : visR) {
        if (o.rate <= 0) continue;
        const da = o.az - this.lcAz[i];
        const de = o.el - this.lcEl[i];
        // Nesne bir disk (açısal çapı o.size, radyan): alıcı alan merkezi diskin içindeyse tam uyarı,
        // dışındaysa diskin kenarına olan açıyla azalır. Büyüyen nesne giderek daha çok hücreyi kaplar.
        const edge = Math.max(0, Math.hypot(da, de) - (o.size * 90) / Math.PI);
        const rf = Math.exp(-(edge * edge) / w2);
        const d = this.isLPLC2[i] ? (o.rate / p.lcScale) * Math.min(1, o.size / 0.35) : o.rate / p.lcScale;
        drive[i] += rf * d * p.lcGain * (this.isLPLC2[i] ? p.lplc2Gain : p.lc4Gain);
      }
    }
    const k = p.lcTau > 0 ? Math.min(1, dt / p.lcTau) : 1;
    const lc = this.lcState;
    for (let i = 0; i < n.lc; i++) {
      const noisy = p.lcNoise ? relu(drive[i] + p.lcNoise * (this.noise() * 2 - 1)) : drive[i];
      lc[i] += (Math.tanh(noisy) - lc[i]) * k;
    }
    const dn = this.m.lc_dn.addTo(new Float32Array(n.dn), lc);
    const sideAct = [0, 1].map((s) => {
      let a = 0, c = 0;
      for (let i = 0; i < n.lc; i++) if (this.side.lc[i] === s) { a += lc[i]; c++; }
      return c ? a / c : 0;
    });
    const evade = [0, 0];
    const cnt = [0, 0];
    let gf = 0;
    const gfSide = [0, 0];
    for (let j = 0; j < n.dn; j++) {
      if (this.gf.includes(j)) {
        gf = Math.max(gf, dn[j]);
        gfSide[this.side.dn[j]] = Math.max(gfSide[this.side.dn[j]], dn[j]);
        continue;
      }
      evade[this.side.dn[j]] += relu(dn[j]);
      cnt[this.side.dn[j]]++;
    }
    return { lc, dn, gf, gfSide, evade: evade.map((v, s) => (cnt[s] ? v / cnt[s] : 0)), sideAct,
             lcActivity: mean(lc) };
  }

  // --- Tüm beyin: bir zaman adımı -----------------------------------------------------

  /**
   * sensors: { odorL, odorR: koku/sıcaklık karışımları; visL, visR: göz başına nesneler }
   * Dönüş: motor komutları (turn > 0 = sola dön) ve panel için aktiviteler.
   */
  step(dt, sensors) {
    const p = this.p;
    this.runAL(this.al, this.ornStim(sensors.odorL, sensors.odorR), p.alIters);
    const avg = {};
    for (const mix of [sensors.odorL, sensors.odorR]) {
      for (const [k, v] of Object.entries(mix || {})) avg[k] = (avg[k] || 0) + v / 2;
    }
    this.runAL(this.alSym, this.ornStim(avg, avg), p.alIters);
    const ev = this.evaluate(this.al);
    for (let k = 0; k < this.n.kc; k++) this.trace[k] += (ev.kc[k] - this.trace[k]) * Math.min(1, dt / p.traceTau);
    this.forget(dt);

    const eye = this.see(sensors.visL || [], sensors.visR || [], dt);
    this.gfCooldown = Math.max(0, this.gfCooldown - dt);
    let escape = 0;
    if (eye.gf > p.gfTheta && this.gfCooldown === 0) {
      escape = eye.sideAct[1] >= eye.sideAct[0] ? 1 : -1;   // +1: sağdan tehdit → sola kaç
      this.gfCooldown = p.gfRefractory;
    }

    // Yön: hangi anten daha güçlü uyarılmış (iki AL'nin farkı) × koku iyi mi kötü mü (değerlik).
    // Sabit anatomik sol/sağ farkı, aynı kokunun iki antene eşit geldiği durumla karşılaştırılarak
    // çıkarılır (statik asimetriye tam duyusal adaptasyon varsayımı).
    const lat = this.lateral(this.al.pn) - this.lateral(this.alSym.pn);
    const odorTurn = Math.max(-1, Math.min(1, p.latGain * lat * Math.tanh(p.valGate * ev.valence)));
    const evadeTurn = eye.evade[1] - eye.evade[0];   // sağdaki tehditten sola dön
    return {
      turn: odorTurn + 2.5 * evadeTurn,
      drive: ev.valence,
      escape,
      panel: {
        AL: ev.intensity, LH: ev.lhActivity, MB: ev.kcFraction, LO: eye.lcActivity,
        GF: eye.gf, lh: ev.lh, mb: ev.mb, evade: (eye.evade[0] + eye.evade[1]) / 2,
        TH: ev.thermo, LN: ev.lnActivity,
        // [sol, sağ] yarıküre
        hemi: { ...ev.hemi, LO: eye.sideAct, GF: eye.gfSide },
      },
    };
  }
}
