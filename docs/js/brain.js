// Meyve sineği beyin modeli — hemibrain connectome'undan kurulan devreler.
//
// Bu dosya hem tarayıcıda (oyun) hem Node'da (tests/) aynen çalışır; DOM kullanmaz.
//
// Devreler (ağırlıklar = gerçek sinaps sayıları, docs/data/brain.json):
//   Koku    : glomerül → uniglomerüler PN → Lateral Horn nöronları   (doğuştan değerlik)
//             PN → Kenyon hücreleri (+APL geri besleme inhibisyonu) → MBON (öğrenilmiş değerlik)
//   Görme   : büyüyen nesne → LC4 / LPLC2 → Giant Fiber ve diğer inen nöronlar (kaçış)
//   Öğrenme : dopamin (ödül = PAM bölmeleri, ceza = PPL1 bölmeleri) aktif KC→MBON
//             sinapslarını zayıflatır (Hige ve ark. 2015; Aso ve ark. 2014).
//
// Modelin varsayımları (connectome'da olmayan kısımlar) README'de açıklanmıştır.

// ---------------------------------------------------------------------------
// Kokular: her kokunun glomerül aktivasyon profili (0–1).
// Literatürden basitleştirilmiştir: meyve esterleri ve sirke DM1/DM2/DM4/VA2/DP1m'yi,
// geosmin (çürüme / küf) DA2'yi, CO2 V glomerülünü uyarır.
// Her meyveye ayrıca ayırt edici birkaç glomerül eklenmiştir (Mushroom Body'nin
// meyveleri birbirinden ayırabilmesi için).
// ---------------------------------------------------------------------------
export const ODORS = {
  muz:    { DM1: 0.9, DM3: 0.7, VM3: 0.5, DL2d: 0.4, DM4: 0.3 },
  elma:   { DM2: 0.9, VA5: 0.6, DC3: 0.5, DM4: 0.4, DM1: 0.3 },
  cilek:  { DM4: 0.8, VC3l: 0.6, DM1: 0.4, DL1: 0.4, VA2: 0.3 },
  mersin: { DC1: 0.7, DM2: 0.6, VM7d: 0.6, VA2: 0.5, DM5: 0.4 },   // zehirli ama güzel kokar
  curuk:  { DA2: 1.0, V: 0.7, DM2: 0.1 },                         // geosmin + CO2 (küf, fermantasyon)
};

// Doğuştan çekici / itici glomerüller (davranış deneylerinden; Semmelhack & Wang 2009,
// Suh ve ark. 2004, Stensmyr ve ark. 2012). VP2: antendeki sıcak algılayıcı hücrelerin
// glomerülü; sinekler zararlı sıcaktan kaçar (Gallio ve ark. 2011, Frank ve ark. 2017).
// Lateral Horn okuma katmanı bunlarla kalibre edilir.
export const INNATE_LABELS = {
  attractive: ['DM1', 'DM2', 'DM4', 'VA2', 'DP1m'],
  aversive: ['DA2', 'V', 'VP2'],
};

// Ortamlar: beynin ve bedenin dış koşullara bağlı parametreleri.
// Gece: az ışıkta fotoreseptör sinyali zayıf ve gürültülüdür; görsel sistem daha uzun
// süre biriktirir (Juusola & Hardie 2001). Koku etkilenmez.
export const ENVIRONMENTS = {
  gunduz: { lcGain: 1.0, lcNoise: 0.0, lcTau: 0.0 },
  gece:   { lcGain: 0.6, lcNoise: 0.1, lcTau: 0.1 },
  sicak:  { lcGain: 1.0, lcNoise: 0.0, lcTau: 0.0 },
};

const DEFAULTS = {
  pnFloor: 0.003,      // PN'nin hissettiği en zayıf koku (log kodlamanın alt ucu)
  pnRef: 1.5,          // log kodlamanın üst ucu (bu konsantrasyonda PN ≈ 1)
  pnInhib: 0.15,       // yerel nöronlar (LN) ile bölücü normalizasyon gücü
  odorTurnGain: 6.0,   // iki anten arasındaki değerlik farkı → dönüş komutu
  kcTheta: 0.16,       // KC eşiği (normalize girdi) → ~%5–8 KC aktif
  aplGain: 3.0,        // APL geri besleme inhibisyonu (seyreklik, konsantrasyondan bağımsız)
  lhnTheta: 0.03,
  mbGain: 90,          // öğrenilmiş değerliğin ölçeği (1–2 ceza doğuştan çekimi yener)
  lhGain: 1.0,
  learnRate: 0.5,      // dopamin başına KC→MBON depresyonu
  rewardScale: 0.35,   // ödül öğrenmesinin cezaya göre gücü
  eligThreshold: 0.5,  // en aktif KC'nin bu oranından zayıf olanlar öğrenmeye katılmaz
  mbMax: 3.5,          // öğrenilmiş değerliğin üst sınırı
  minWeight: 0.1,      // ağırlık, başlangıç değerinin bu oranının altına inmez
  recovery: 0.00002,   // unutma: tick başına başlangıç değerine geri dönüş
  traceTau: 1.5,       // KC uygunluk izi (s)
  rfWidth: 50,         // LC alıcı alan genişliği (derece)
  lcScale: 2.5,        // açısal genişleme hızı (rad/s) ölçeği
  gfTheta: 0.38,       // Giant Fiber ateşleme eşiği
  gfRefractory: 1.2,   // s
  lcGain: 1.0,         // görsel kontrast kazancı (gece düşer)
  lcNoise: 0.0,        // fotoreseptör gürültüsü (gece artar)
  lcTau: 0.0,          // görsel zaman sabiti, s (gece uzun süre biriktirir)
  thermoGain: 1.0,     // antendeki sıcak algılayıcılardan VP2'ye giden girdi (lezyon: 0)
};

const sum = (a) => a.reduce((s, x) => s + x, 0);
const relu = (x) => (x > 0 ? x : 0);

// Deterministik sözde rastgele sayı (alıcı alan merkezleri için)
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Seyrek matris çarpımı: y[post] += w * x[pre]
function spmv(m, x, nOut) {
  const y = new Float32Array(nOut);
  const { pre, post } = m;
  const w = m.wf || m.w;
  for (let e = 0; e < pre.length; e++) y[post[e]] += w[e] * x[pre[e]];
  return y;
}

function inWeights(m, nOut) {
  const s = new Float32Array(nOut);
  for (let e = 0; e < m.post.length; e++) s[m.post[e]] += m.w[e];
  return s;
}

// Küçük yoğun lineer sistem çözümü (Gauss eliminasyonu, kısmi pivotlama)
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
    this.glomIndex = Object.fromEntries(data.glomeruli.map((g, i) => [g, i]));
    this.nG = data.glomeruli.length;
    this.nPN = data.pn.type.length;
    this.nKC = data.kc.type.length;
    this.nMBON = data.mbon.length;
    this.nLHN = data.lhn.type.length;
    this.nLC = data.lc.type.length;
    this.nDN = data.dn.type.length;

    this.pnGlom = Int32Array.from(data.pn.glomerulus);
    this.kcIn = inWeights(data.pn_kc, this.nKC);
    this.lhnIn = inWeights(data.pn_lhn, this.nLHN);
    this.dnIn = inWeights(data.lc_dn, this.nDN);

    const kcApl = Float32Array.from(data.kc_apl);
    const aplKc = Float32Array.from(data.apl_kc);
    this.kcAplW = kcApl.map((w) => w / (sum(kcApl) || 1));
    const meanAplKc = sum(aplKc) / this.nKC || 1;
    this.aplKcW = aplKc.map((w) => w / meanAplKc);

    // KC→MBON: öğrenmeyle değişen ağırlıklar (wf) ve başlangıç değerleri (w0)
    const km = data.kc_mbon;
    this.kcMbon = { pre: km.pre, post: km.post, w: km.w, wf: Float32Array.from(km.w) };
    this.w0 = Float32Array.from(km.w);
    this.mbonIn = inWeights(km, this.nMBON);
    this.mbonVal = Float32Array.from(data.mbon.map((m) => m.valence));
    // Her sinapsın bölmesine dopamin veren sınıf: +1 PAM (ödül), -1 PPL1 (ceza)
    this.edgeDan = Int8Array.from(km.post.map((j) => {
      const dan = data.mbon[j].dan;
      return dan === 'PAM' ? 1 : dan === 'PPL' ? -1 : 0;
    }));
    this.nValMbon = this.mbonVal.reduce((s, v) => s + Math.abs(v), 0) || 1;

    // Görsel alıcı alanlar: hemibrain'de retinotopi bilgisi olmadığından LC4 / LPLC2
    // nöronlarının alıcı alan merkezleri sağ gözün görüş alanına eşit dağıtılır
    // (sol göz aynı devrenin ayna kopyasıdır).
    const rnd = mulberry32(42);
    this.lcAz = Float32Array.from({ length: this.nLC }, () => -25 + rnd() * 200);
    this.lcEl = Float32Array.from({ length: this.nLC }, () => -40 + rnd() * 100);
    this.isLPLC2 = data.lc.type.map((t) => t === 'LPLC2');
    this.gfIndex = data.dn.type.indexOf('Giant Fiber');

    this.trace = new Float32Array(this.nKC);
    this.lcState = { L: new Float32Array(this.nLC), R: new Float32Array(this.nLC) };
    this.noise = mulberry32(7);
    const vp2 = this.glomIndex.VP2;
    this.thermoPN = [...this.pnGlom.keys()].filter((i) => this.pnGlom[i] === vp2);
    this.gfCooldown = 0;
    this.lhReadout = this.fitInnateReadout();
  }

  // --- Koku -----------------------------------------------------------------

  glomVector(mix) {
    // mix: { kokuAdı: konsantrasyon } veya doğrudan { glomerül: aktivasyon }
    const g = new Float32Array(this.nG);
    for (const [name, c] of Object.entries(mix)) {
      const profile = ODORS[name];
      if (profile) {
        for (const [glom, a] of Object.entries(profile)) {
          if (glom in this.glomIndex) g[this.glomIndex[glom]] += a * c;
        }
      } else if (name in this.glomIndex) {
        g[this.glomIndex[name]] += name === 'VP2' ? c * this.p.thermoGain : c;
      }
    }
    return g;
  }

  pnRates(g) {
    // Logaritmik konsantrasyon kodlaması (Weber yasası): iki anten arasındaki oran,
    // kaynağa uzaklıktan bağımsız olarak korunur. Ardından yerel nöronlarla (LN)
    // zayıf bölücü normalizasyon (Olsen ve ark. 2010).
    const { pnFloor, pnRef } = this.p;
    const norm = Math.log1p(pnRef / pnFloor);
    const lg = g.map((x) => Math.min(1, Math.log1p(Math.max(x, 0) / pnFloor) / norm));
    const total = this.p.pnInhib * sum(lg) / 4;
    const glomRate = lg.map((x) => x / (1 + total));
    const r = new Float32Array(this.nPN);
    for (let i = 0; i < this.nPN; i++) r[i] = glomRate[this.pnGlom[i]];
    return r;
  }

  kcRates(pn) {
    const x = spmv(this.d.pn_kc, pn, this.nKC);
    for (let k = 0; k < this.nKC; k++) x[k] = this.kcIn[k] ? x[k] / this.kcIn[k] : 0;
    // APL: KC'lerden toplanır, tüm KC'lere geri inhibisyon olarak döner
    let apl = 0;
    for (let k = 0; k < this.nKC; k++) apl += this.kcAplW[k] * relu(x[k] - this.p.kcTheta);
    apl *= this.nKC / 100;
    const kc = new Float32Array(this.nKC);
    for (let k = 0; k < this.nKC; k++) {
      kc[k] = relu(x[k] - this.p.kcTheta - this.p.aplGain * this.aplKcW[k] * apl * 0.1);
    }
    return kc;
  }

  mbonRates(kc, initial = false) {
    const m = initial
      ? spmv({ pre: this.kcMbon.pre, post: this.kcMbon.post, w: this.w0 }, kc, this.nMBON)
      : spmv(this.kcMbon, kc, this.nMBON);
    for (let j = 0; j < this.nMBON; j++) m[j] = this.mbonIn[j] ? m[j] / this.mbonIn[j] : 0;
    return m;
  }

  lhnRates(pn) {
    const y = spmv(this.d.pn_lhn, pn, this.nLHN);
    for (let i = 0; i < this.nLHN; i++) {
      y[i] = relu((this.lhnIn[i] ? y[i] / this.lhnIn[i] : 0) - this.p.lhnTheta);
    }
    return y;
  }

  fitInnateReadout() {
    // Tek glomerül uyarımlarına LHN tepkileri → etiketlere ridge regresyon (dual form).
    // Böylece doğuştan değerlik, PN→LHN bağlantılarının oluşturduğu temsilden okunur.
    const att = new Set(INNATE_LABELS.attractive);
    const av = new Set(INNATE_LABELS.aversive);
    const X = [];
    const y = [];
    for (const g of this.d.glomeruli) {
      for (const c of [0.4, 0.9]) {
        X.push(this.lhnRates(this.pnRates(this.glomVector({ [g]: c }))));
        y.push(att.has(g) ? 1 : av.has(g) ? -1 : 0);
      }
    }
    X.push(new Float32Array(this.nLHN));
    y.push(0);
    const n = X.length;
    const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
    const K = X.map((a) => X.map((b) => dot(a, b)));
    const lam = 0.05 * (K.reduce((s, row, i) => s + row[i], 0) / n);
    for (let i = 0; i < n; i++) K[i][i] += lam;
    const alpha = solve(K, y);
    const w = new Float32Array(this.nLHN);
    for (let i = 0; i < n; i++) for (let j = 0; j < this.nLHN; j++) w[j] += alpha[i] * X[i][j];
    return w;
  }

  /** Tek bir antenin kokusuna beynin değerlendirmesi. */
  smell(mix) {
    const g = mix instanceof Float32Array ? mix : this.glomVector(mix);
    const pn = this.pnRates(g);
    const lhn = this.lhnRates(pn);
    const kc = this.kcRates(pn);
    const mbon = this.mbonRates(kc);
    const mbon0 = this.mbonRates(kc, true);
    let lh = 0;
    for (let i = 0; i < this.nLHN; i++) lh += lhn[i] * this.lhReadout[i];
    let mb = 0;
    for (let j = 0; j < this.nMBON; j++) mb += this.mbonVal[j] * (mbon[j] - mbon0[j]);
    mb *= this.p.mbGain * this.nMBON / this.nValMbon;
    mb = this.p.mbMax * Math.tanh(mb / this.p.mbMax);   // öğrenilmiş değerlik sınırlı
    let kcActive = 0;
    for (let k = 0; k < this.nKC; k++) if (kc[k] > 0) kcActive++;
    let thermo = 0;
    for (const i of this.thermoPN) thermo += pn[i];
    return {
      thermo: this.thermoPN.length ? thermo / this.thermoPN.length : 0,
      lh: lh * this.p.lhGain, mb, valence: lh * this.p.lhGain + mb, kc,
      intensity: sum(pn) / this.nPN, lhActivity: sum(lhn) / this.nLHN,
      kcFraction: kcActive / this.nKC, mbonActivity: sum(mbon) / this.nMBON,
    };
  }

  /**
   * Dopamin: 'reward' (tatlı meyve) veya 'punish' (zehir).
   * contactOdor verilirse (ör. { mersin: 1 }), sineğin üzerine konduğu meyvenin kokusunun
   * KC örüntüsü kullanılır: meyvenin üstündeyken lokal koku ve tat o meyveye aittir.
   * Verilmezse son birkaç saniyenin KC izi kullanılır.
   */
  dopamine(kind, strength = 1, contactOdor = null) {
    const cls = kind === 'reward' ? 1 : -1;
    // Sineklerde ceza hafızası ödülden daha hızlı oluşur; ödül dopamini daha zayıf
    strength *= kind === 'reward' ? this.p.rewardScale : 1;
    const { wf, pre } = this.kcMbon;
    const trace = contactOdor ? this.smell(contactOdor).kc : this.trace;
    let maxTrace = 0;
    for (let k = 0; k < this.nKC; k++) maxTrace = Math.max(maxTrace, trace[k]);
    if (maxTrace <= 0) return;
    for (let e = 0; e < wf.length; e++) {
      if (this.edgeDan[e] !== cls) continue;
      // Yalnızca baskın kokunun güçlü uyardığı KC'ler öğrenir (arka plan kokuları değil)
      const elig = relu(trace[pre[e]] / maxTrace - this.p.eligThreshold) / (1 - this.p.eligThreshold);
      if (elig <= 0) continue;
      const floor = this.p.minWeight * this.w0[e];
      wf[e] = Math.max(floor, wf[e] * (1 - this.p.learnRate * strength * elig));
    }
  }

  forget(dt) {
    const { wf } = this.kcMbon;
    const k = this.p.recovery * dt * 60;
    for (let e = 0; e < wf.length; e++) wf[e] += (this.w0[e] - wf[e]) * k;
  }

  /** Mushroom Body'nin şu anki "öğrenilmiş tercihi" (oyun paneli için). */
  preference(odor, c = 0.8) {
    const s = this.smell({ [odor]: c });
    return { lh: s.lh, mb: s.mb, total: s.valence };
  }

  // --- Görme ----------------------------------------------------------------

  /**
   * objects: [{ az, el, size, rate }] — tek gözün gördüğü nesneler;
   * az/el derece (az > 0: gözün dış yanı), size açısal boyut (rad), rate genişleme hızı (rad/s).
   */
  /** eye: 'L' | 'R' (zamansal biriktirme durumu için), dt: adım süresi (s). */
  see(objects, eye = null, dt = 1 / 30) {
    const lc = new Float32Array(this.nLC);
    const w2 = 2 * this.p.rfWidth * this.p.rfWidth;
    for (const o of objects) {
      if (o.rate <= 0) continue;
      for (let i = 0; i < this.nLC; i++) {
        const da = o.az - this.lcAz[i];
        const de = o.el - this.lcEl[i];
        const rf = Math.exp(-(da * da + de * de) / w2);
        // LPLC2 yalnız gerçek "üstüne gelme"ye (büyük boyut) duyarlı; LC4 hıza duyarlı
        const drive = this.isLPLC2[i]
          ? (o.rate / this.p.lcScale) * Math.min(1, o.size / 0.35)
          : o.rate / this.p.lcScale;
        lc[i] += rf * drive * this.p.lcGain;
      }
    }
    const state = eye ? this.lcState[eye] : null;
    const k = state && this.p.lcTau > 0 ? Math.min(1, dt / this.p.lcTau) : 1;
    for (let i = 0; i < this.nLC; i++) {
      const noisy = this.p.lcNoise ? relu(lc[i] + this.p.lcNoise * (this.noise() * 2 - 1)) : lc[i];
      const r = Math.tanh(noisy);
      if (state) { state[i] += (r - state[i]) * k; lc[i] = state[i]; } else lc[i] = r;
    }
    const dn = spmv(this.d.lc_dn, lc, this.nDN);
    for (let j = 0; j < this.nDN; j++) dn[j] = this.dnIn[j] ? dn[j] / this.dnIn[j] : 0;
    let evade = 0;
    let n = 0;
    for (let j = 0; j < this.nDN; j++) if (j !== this.gfIndex) { evade += dn[j]; n++; }
    return { lc, dn, gf: this.gfIndex >= 0 ? dn[this.gfIndex] : 0, evade: n ? evade / n : 0,
             lcActivity: sum(lc) / this.nLC };
  }

  // --- Tüm beyin: bir zaman adımı ---------------------------------------------

  /**
   * sensors: { odorL, odorR: koku karışımları; visL, visR: göz başına nesneler }
   * Dönüş: motor komutları (turn > 0 = sola dön) ve panel için aktiviteler.
   */
  step(dt, sensors) {
    const L = this.smell(sensors.odorL);
    const R = this.smell(sensors.odorR);
    const tau = this.p.traceTau;
    for (let k = 0; k < this.nKC; k++) {
      const a = Math.max(L.kc[k], R.kc[k]);
      this.trace[k] += (a - this.trace[k]) * Math.min(1, dt / tau);
    }
    this.forget(dt);

    const eyeL = this.see(sensors.visL || [], 'L', dt);
    const eyeR = this.see(sensors.visR || [], 'R', dt);
    this.gfCooldown = Math.max(0, this.gfCooldown - dt);
    let escape = 0;
    const gf = Math.max(eyeL.gf, eyeR.gf);
    if (gf > this.p.gfTheta && this.gfCooldown === 0) {
      escape = eyeR.gf >= eyeL.gf ? 1 : -1;   // +1: sağdan tehdit → sola kaç
      this.gfCooldown = this.p.gfRefractory;
    }

    const vL = L.valence;
    const vR = R.valence;
    // Çekici koku: güçlü olan yana dön; itici koku: ters yana (vL - vR işareti bunu verir)
    const odorTurn = Math.max(-1, Math.min(1, this.p.odorTurnGain * (vL - vR)));
    const evadeTurn = eyeR.evade - eyeL.evade;   // sağdaki tehditten sola dön
    const valence = (vL + vR) / 2;
    return {
      turn: odorTurn + 2.5 * evadeTurn,
      drive: valence,
      escape,
      panel: {
        AL: (L.intensity + R.intensity) / 2,
        LH: (L.lhActivity + R.lhActivity) / 2,
        MB: (L.kcFraction + R.kcFraction) / 2,
        LO: (eyeL.lcActivity + eyeR.lcActivity) / 2,
        GF: gf,
        lh: (L.lh + R.lh) / 2,
        mb: (L.mb + R.mb) / 2,
        evade: (eyeL.evade + eyeR.evade) / 2,
        TH: (L.thermo + R.thermo) / 2,
      },
    };
  }
}
