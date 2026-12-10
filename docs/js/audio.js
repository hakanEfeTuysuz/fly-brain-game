// Sesler: tamamı Web Audio ile anında üretilir (ses dosyası yok, indirme yok, lisans yok).
//
// Kanat vızıltısı gerçek ölçümlere dayanır: Drosophila melanogaster kanatlarını saniyede ~200–220 kez
// çırpar (Lehmann & Dickinson 1997) ve frekans sıcaklıkla artar (Lehmann 1999). Bu yüzden vızıltı
// sıcak haritada tiz, gece (serin) daha pestir; sinek hızlanınca ve kaçarken biraz yükselir.
// Sinek yerken kanatlarını kapattığı için vızıltı susar.

/** Kanat çırpma frekansı (Hz): harita (sıcaklık), davranış ve hız. DOM'suz; testlenir. */
export function wingbeatHz(map, mode, speed = 1.6) {
  if (mode === 'eat') return 0;
  const base = { gunduz: 210, gece: 192, sicak: 236 }[map] ?? 210;
  const effort = Math.max(0, Math.min(1, (speed - 1.0) / 3.2));   // seyir → en yüksek hız
  return base * (1 + 0.06 * effort) * (mode === 'escape' ? 1.12 : 1) * (mode === 'stunned' ? 0.9 : 1);
}

const STORAGE_KEY = 'sinek-ses';

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    try { this.enabled = localStorage.getItem(STORAGE_KEY) !== 'kapali'; } catch { /* gizli pencere vb. */ }
    this.last = {};          // olay türü → son çalma zamanı (art arda aynı ses yığılmasın)
    this.map = 'gunduz';
  }

  /** Tarayıcılar sesi ancak bir kullanıcı hareketinden sonra açar: Başla düğmesinde çağrılır. */
  start() {
    if (this.ctx) return this.ctx.resume();
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.55 : 0;
    this.master.connect(ctx.destination);

    // Beyaz gürültü (hışırtı, çarpma, cızırtı sesleri için)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const ch = this.noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;

    // Kanat vızıltısı: testere dişi + üst harmonik → bant geçiren süzgeç → titreme → panlama
    this.buzzGain = ctx.createGain();
    this.buzzGain.gain.value = 0;
    this.pan = ctx.createStereoPanner?.() ?? ctx.createGain();
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 650;
    band.Q.value = 0.8;
    this.osc = ctx.createOscillator();
    this.osc.type = 'sawtooth';
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'triangle';
    const o2 = ctx.createGain();
    o2.gain.value = 0.35;
    const flutter = ctx.createOscillator();     // kanat vuruşlarındaki küçük düzensizlik
    flutter.frequency.value = 7;
    const flutterAmt = ctx.createGain();
    flutterAmt.gain.value = 0.25;
    const am = ctx.createGain();
    am.gain.value = 0.75;
    flutter.connect(flutterAmt).connect(am.gain);
    this.osc.connect(band);
    this.osc2.connect(o2).connect(band);
    band.connect(am).connect(this.buzzGain).connect(this.pan).connect(this.master);
    for (const o of [this.osc, this.osc2, flutter]) o.start();

    // Ortam: gece cırcır böcekleri, sıcakta ağustos böceği
    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0;
    this.ambGain.connect(this.master);
    this.nextChirp = 0;
    const cicada = ctx.createBufferSource();
    cicada.buffer = this.noise;
    cicada.loop = true;
    const cf = ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 5200;
    cf.Q.value = 6;
    const pulse = ctx.createOscillator();      // ağustos böceğinin hızlı tıklaması
    pulse.frequency.value = 38;
    const pulseAmt = ctx.createGain();
    pulseAmt.gain.value = 0.5;
    this.cicadaGain = ctx.createGain();
    this.cicadaGain.gain.value = 0;
    const cam = ctx.createGain();
    cam.gain.value = 0.5;
    pulse.connect(pulseAmt).connect(cam.gain);
    cicada.connect(cf).connect(cam).connect(this.cicadaGain).connect(this.master);
    cicada.start();
    pulse.start();

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend(); else ctx.resume();
    });
    this.setMap(this.map);
  }

  setEnabled(on) {
    this.enabled = on;
    try { localStorage.setItem(STORAGE_KEY, on ? 'acik' : 'kapali'); } catch { /* yok say */ }
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }

  setMap(map) {
    this.map = map;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.cicadaGain.gain.setTargetAtTime(map === 'sicak' ? 0.045 : 0, t, 0.5);
    this.ambGain.gain.setTargetAtTime(map === 'gece' ? 1 : 0, t, 0.5);
  }

  /**
   * Her karede: kanat vızıltısı. dist: kameranın sineğe uzaklığı; pan: sineğin ekrandaki yatay
   * konumu (−1 sol … +1 sağ).
   */
  update(fly, dist, pan, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const hz = running ? wingbeatHz(this.map, fly.mode, fly.speed) : 0;
    if (hz > 0) {
      this.osc.frequency.setTargetAtTime(hz, t, 0.06);
      this.osc2.frequency.setTargetAtTime(hz * 2, t, 0.06);
    }
    const near = 1 / (1 + Math.max(0, dist - 3) * 0.18);        // uzaklaştıkça kısılır
    this.buzzGain.gain.setTargetAtTime(hz > 0 ? 0.22 * near : 0, t, hz > 0 ? 0.08 : 0.03);
    this.pan.pan?.setTargetAtTime(Math.max(-1, Math.min(1, pan)) * 0.7, t, 0.1);

    // Gece: cırcır böceği cıvıltıları (birkaç hızlı darbe, rastgele aralıklarla)
    if (this.map === 'gece' && running && t > this.nextChirp) {
      this.nextChirp = t + 0.6 + Math.random() * 1.6;
      const f = 4300 + Math.random() * 500;
      for (let k = 0; k < 3; k++) this.tone(f, t + k * 0.045, 0.03, 0.025, 'sine', this.ambGain);
    }
  }

  /** Oyun olayı sesi (world.step olayları ve 'drop' / 'throw'). */
  play(type, detail = {}) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const gap = { land: 0.15, burn: 0.4, rot: 0.3, drop: 0.05 }[type] ?? 0.08;
    if (t - (this.last[type] ?? -1) < gap) return;
    this.last[type] = t;
    switch (type) {
      case 'escape':     // Giant Fiber: ani sıçrama
        this.sweep(320, 1700, t, 0.16, 0.22, 'square');
        this.hiss(t, 0.12, 0.25, 3000);
        break;
      case 'hit':        // terlik çarptı
        this.sweep(140, 45, t, 0.25, 0.6, 'sine');
        this.hiss(t, 0.1, 0.35, 900);
        break;
      case 'throw':      // terlik havada: vuuş
        this.hiss(t, 0.45, 0.18, 1200, 2600);
        break;
      case 'land':
        this.tone(1900, t, 0.02, 0.06, 'triangle');
        break;
      case 'eat':
        if (detail.taste === 'reward') {    // ödül dopamini: yükselen iki nota
          this.tone(784, t, 0.12, 0.16, 'sine');
          this.tone(1175, t + 0.1, 0.18, 0.16, 'sine');
        } else {                            // ceza: alçalan, titreyen "öğ"
          this.sweep(330, 110, t, 0.45, 0.2, 'sawtooth', 9);
        }
        break;
      case 'rot':
        this.hiss(t, 0.5, 0.12, 600);
        break;
      case 'burn':
        for (let k = 0; k < 5; k++) this.hiss(t + k * 0.05 + Math.random() * 0.03, 0.03, 0.18, 2500);
        break;
      case 'mission':    // görev tamam: yükselen üç nota
        [659, 880, 1319].forEach((f, k) => this.tone(f, t + k * 0.11, 0.3, 0.14, 'triangle'));
        break;
      case 'drop':       // oyuncu meyve bıraktı
        this.sweep(520, 260, t, 0.08, 0.15, 'sine');
        break;
    }
  }

  // --- küçük ses yapı taşları -------------------------------------------------
  tone(freq, t, dur, vol, type = 'sine', out = this.master) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  sweep(f0, f1, t, dur, vol, type = 'sine', vibrato = 0) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (vibrato) {
      const lfo = this.ctx.createOscillator();
      const amt = this.ctx.createGain();
      lfo.frequency.value = vibrato;
      amt.gain.value = f0 * 0.08;
      lfo.connect(amt).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.02);
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss(t, dur, vol, freq, freqEnd) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }
}
