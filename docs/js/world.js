// Oyun dünyası: sineğin bedeni, koku alanı, gözün gördükleri, meyveler ve engeller.
// Grafikten bağımsızdır (Three.js kullanmaz); hem oyun hem Node testleri kullanır.
//
// Koordinatlar: zemin düzlemi (x, y), yükseklik h. Yön açısı heading: 0 = +x,
// pozitif = saat yönünün tersi (sola dönüş) — beynin turn > 0 = sola kuralıyla aynı.

export const FRUITS = {
  muz:    { label: 'Muz',    emoji: '🍌', taste: 'reward', strength: 1.0 },
  elma:   { label: 'Elma',   emoji: '🍎', taste: 'reward', strength: 1.0 },
  cilek:  { label: 'Çilek',  emoji: '🍓', taste: 'reward', strength: 1.0 },
  mersin: { label: 'Zehirli mersin', emoji: '🫐', taste: 'punish', strength: 1.0 },
  curuk:  { label: 'Çürük meyve',    emoji: '🤢', taste: 'punish', strength: 1.2 },
};

// Haritalar: dünyanın ve bedenin ortama bağlı ayarları (beyin tarafı: brain.js ENVIRONMENTS).
export const MAPS = {
  gunduz: { label: 'Gündüz bahçe', emoji: '🌞', cruise: 1.0, drain: 0.6, hotSpots: 0, rotTime: null },
  // Gece: Drosophila gündüz aktiftir; gece yavaşlar ve daha az enerji harcar
  gece:   { label: 'Gece', emoji: '🌙', cruise: 0.7, drain: 0.4, hotSpots: 0, rotTime: null },
  // Sıcak: Q10 etkisiyle daha hızlı hareket ve metabolizma; güneşte kızmış taşlar; meyveler çürür
  sicak:  { label: 'Sıcak yaz öğlesi', emoji: '🔥', cruise: 1.15, drain: 1.0, hotSpots: 6, rotTime: 40 },
};

const P = {
  arena: 22,            // arena yarıçapı
  odorLength: 4.5,      // koku konsantrasyonunun e-katlanma mesafesi
  antennaSpread: 0.45,  // antenlerin merkezden yanal uzaklığı (oyun ölçeği)
  cruise: 1.6,          // keşif hızı
  maxSpeed: 4.2,
  turnGain: 5.0,        // beyin dönüş komutu → açısal hız (rad/s)
  maxTurn: 4.0,
  wander: 1.4,          // koku yokken rastgele arama dönüşleri
  altitude: 1.1,
  eatRadius: 0.75,
  eatTime: 1.6,
  flyRadius: 0.3,
  obstacleRadius: 0.45,
  obstacleSpeed: 8.5,
  escapeSpeed: 9,
  escapeTime: 0.45,
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRAVITY = 2.0;   // terliğin düşüşü (oyun ölçeği)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const deg = (r) => (r * 180) / Math.PI;

export class World {
  constructor(brain, { seed = 1, params = {}, map = 'gunduz' } = {}) {
    this.brain = brain;
    this.p = { ...P, ...params };
    this.rand = rng(seed);
    this.hotSpots = [];
    this.time = 0;
    this.fruits = [];
    this.obstacles = [];
    this.nextId = 1;
    this.fly = {
      x: 0, y: 0, h: this.p.altitude, heading: 0, speed: this.p.cruise,
      mode: 'fly', timer: 0, target: null, escapeDir: [0, 0], wander: 0,
      energy: 100, vh: 0,
    };
    this.stats = { good: 0, poison: 0, rotten: 0, dodged: 0, hits: 0, escapes: 0, burns: 0 };
    this.lastOut = null;
    this.burnCooldown = 0;
    this.setMap(map);
  }

  /** Haritayı değiştirir (beynin hafızası korunur; yalnızca ortam parametreleri değişir). */
  setMap(name, brainEnv = null) {
    this.mapName = name;
    this.map = MAPS[name];
    if (brainEnv) Object.assign(this.brain.p, brainEnv);
    this.hotSpots = [];
    for (let i = 0; i < this.map.hotSpots; i++) {
      // merkezden ve birbirinden uzak, güneşte kızmış taşlar
      for (let tries = 0; tries < 40; tries++) {
        const r = this.p.arena * (0.3 + 0.6 * this.rand());
        const a = this.rand() * Math.PI * 2;
        const spot = { x: r * Math.cos(a), y: r * Math.sin(a), r: 2.2 + this.rand() * 1.2 };
        if (this.hotSpots.every((o) => Math.hypot(o.x - spot.x, o.y - spot.y) > o.r + spot.r + 2)) {
          this.hotSpots.push(spot);
          break;
        }
      }
    }
  }

  /** Bir noktadaki sıcaklık uyarısı (0–1): VP2 sıcak algılayıcılarına giden girdi. */
  heatAt(x, y) {
    let h = 0;
    for (const s of this.hotSpots) {
      const d = Math.hypot(s.x - x, s.y - y) / s.r;
      h = Math.max(h, Math.exp(-d * d));
    }
    return h;
  }

  /** Bir antenin duyduğu her şey: kokular + (varsa) sıcaklık glomerülü VP2. */
  senseAt(x, y) {
    const mix = this.odorAt(x, y);
    const heat = this.heatAt(x, y);
    if (heat > 0.003) mix.VP2 = heat;
    return mix;
  }

  addFruit(type, x, y) {
    const f = { id: this.nextId++, type, x, y, eaten: false };
    this.fruits.push(f);
    return f;
  }

  randomFruit(type) {
    const r = this.p.arena * (0.25 + 0.7 * Math.sqrt(this.rand()));
    const a = this.rand() * Math.PI * 2;
    return this.addFruit(type, r * Math.cos(a), r * Math.sin(a));
  }

  /** Sineğe doğru bir engel (terlik) fırlatır. side: derece, sineğin yönüne göre (90 = sol). */
  throwObstacle(side = null) {
    const f = this.fly;
    const rel = side === null ? (this.rand() * 2 - 1) * Math.PI : (side * Math.PI) / 180;
    const a = f.heading + rel;
    const dist = 13;
    const sx = f.x + dist * Math.cos(a);
    const sy = f.y + dist * Math.sin(a);
    const sh = f.h + 0.6 + this.rand() * 1.5;
    // sineğin kısa süre sonraki konumunu hedefle
    const lead = dist / this.p.obstacleSpeed;
    const tx = f.x + Math.cos(f.heading) * f.speed * lead * 0.6;
    const ty = f.y + Math.sin(f.heading) * f.speed * lead * 0.6;
    const dx = tx - sx, dy = ty - sy, dh = f.h - sh;
    const n = Math.hypot(dx, dy, dh);
    const v = this.p.obstacleSpeed;
    const flight = n / v;   // balistik düzeltme: yerçekimini telafi edecek kadar yukarı at
    const o = { id: this.nextId++, x: sx, y: sy, h: sh, vx: (dx / n) * v, vy: (dy / n) * v,
                vh: (dh / n) * v + 0.5 * GRAVITY * flight, r: this.p.obstacleRadius,
                minDist: Infinity, done: false, spin: 0 };
    this.obstacles.push(o);
    return o;
  }

  odorAt(x, y) {
    const mix = {};
    for (const f of this.fruits) {
      if (f.eaten) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      const c = FRUITS[f.type].strength * Math.exp(-d / this.p.odorLength);
      if (c > 1e-4) mix[f.type] = (mix[f.type] || 0) + c;
    }
    return mix;
  }

  antennae() {
    const f = this.fly;
    const cx = f.x + 0.3 * Math.cos(f.heading);
    const cy = f.y + 0.3 * Math.sin(f.heading);
    const lx = -Math.sin(f.heading) * this.p.antennaSpread;
    const ly = Math.cos(f.heading) * this.p.antennaSpread;
    return { L: [cx + lx, cy + ly], R: [cx - lx, cy - ly] };
  }

  /** Her gözün gördüğü yaklaşan nesneler (azimut, yükseklik, açısal boyut, genişleme hızı). */
  vision() {
    const f = this.fly;
    const fwd = [Math.cos(f.heading), Math.sin(f.heading)];
    const left = [-fwd[1], fwd[0]];
    const visL = [];
    const visR = [];
    for (const o of this.obstacles) {
      if (o.done) continue;
      const rx = o.x - f.x, ry = o.y - f.y, rh = o.h - f.h;
      const d = Math.hypot(rx, ry, rh);
      if (d < 1e-3 || d > 20) continue;
      const az = deg(Math.atan2(rx * left[0] + ry * left[1], rx * fwd[0] + ry * fwd[1])); // + = sol
      const el = deg(Math.atan2(rh, Math.hypot(rx, ry)));
      const closing = -(rx * o.vx + ry * o.vy + rh * o.vh) / d;   // yaklaşma hızı
      const size = 2 * Math.atan(o.r / d);
      const rate = (2 * o.r * closing) / (d * d + o.r * o.r);
      if (az >= -25) visL.push({ az, el, size, rate });     // sol göz: sol taraf + ön
      if (az <= 25) visR.push({ az: -az, el, size, rate });  // sağ göz: sağ taraf + ön
    }
    return { visL, visR };
  }

  step(dt) {
    const events = [];
    const f = this.fly;
    this.time += dt;
    f.energy = Math.max(0, f.energy - this.map.drain * dt);
    this.burnCooldown = Math.max(0, this.burnCooldown - dt);

    // Sıcakta meyveler çürür: koku esterlerden geosmine döner
    if (this.map.rotTime) {
      for (const fr of this.fruits) {
        if (fr.eaten || FRUITS[fr.type].taste !== 'reward') continue;
        fr.age = (fr.age || 0) + dt;
        fr.rotAt ??= this.map.rotTime * (0.7 + 0.6 * this.rand());
        if (fr.age > fr.rotAt && !(this.fly.mode === 'eat' && this.fly.target === fr)) {
          events.push({ type: 'rot', fruit: fr, from: fr.type });
          fr.type = 'curuk';
        }
      }
    }

    // --- Duyular → beyin -----------------------------------------------------
    const ant = this.antennae();
    const { visL, visR } = this.vision();
    const out = this.brain.step(dt, {
      odorL: this.senseAt(...ant.L), odorR: this.senseAt(...ant.R), visL, visR,
    });
    this.lastOut = out;

    // --- Beyin → beden ---------------------------------------------------------
    if (out.escape && f.mode !== 'escape') {
      // Giant Fiber: tehdidin ters yanına sıçrama + yükselme
      const side = out.escape;    // +1: sağdan tehdit → sola
      const a = f.heading + side * Math.PI / 2;
      f.escapeDir = [Math.cos(a), Math.sin(a)];
      f.mode = 'escape';
      f.timer = this.p.escapeTime;
      f.vh = 3.5;
      f.target = null;
      this.stats.escapes++;
      events.push({ type: 'escape', side });
    }

    if (f.mode === 'eat') {
      f.timer -= dt;
      f.h += (0.55 - f.h) * Math.min(1, dt * 6);
      if (f.timer <= 0) this.finishEating(events);
    } else if (f.mode === 'stunned') {
      f.timer -= dt;
      f.h += (0.4 - f.h) * Math.min(1, dt * 3);
      if (f.timer <= 0) f.mode = 'fly';
    } else if (f.mode === 'escape') {
      f.timer -= dt;
      f.x += f.escapeDir[0] * this.p.escapeSpeed * dt;
      f.y += f.escapeDir[1] * this.p.escapeSpeed * dt;
      f.h += f.vh * dt;
      f.vh -= 9 * dt;
      if (f.timer <= 0) {
        f.mode = 'fly';
        f.heading = Math.atan2(f.escapeDir[1], f.escapeDir[0]);
      }
    } else {
      // Koku yönelimi + kaçınma dönüşü (beyinden) + arama davranışı
      const odorDrive = Math.abs(out.drive);
      f.wander += (this.rand() * 2 - 1) * 3 * dt - f.wander * dt;
      let turn = this.p.turnGain * out.turn + this.p.wander * f.wander * Math.max(0, 1 - 3 * odorDrive);
      // Arena duvarı refleksi (beyin modelinin dışında, basit güvenlik kuralı)
      const r = Math.hypot(f.x, f.y);
      if (r > this.p.arena - 2) {
        const toCenter = wrap(Math.atan2(-f.y, -f.x) - f.heading);
        turn += 3 * toCenter * Math.min(1, (r - this.p.arena + 2) / 2);
      }
      turn = Math.max(-this.p.maxTurn, Math.min(this.p.maxTurn, turn));
      f.heading = wrap(f.heading + turn * dt);
      const want = this.p.cruise * this.map.cruise + 2.2 * Math.min(1, odorDrive);
      f.speed += (Math.min(this.p.maxSpeed, want) - f.speed) * Math.min(1, dt * 2);
      f.x += Math.cos(f.heading) * f.speed * dt;
      f.y += Math.sin(f.heading) * f.speed * dt;
      f.h += (this.p.altitude + 0.15 * Math.sin(this.time * 3) - f.h) * Math.min(1, dt * 3);
      f.vh = 0;

      // Yakındaki meyveye kon: yalnızca beyin o an kokuyu çekici buluyorsa
      if (out.drive > 0.15) {
        for (const fr of this.fruits) {
          if (fr.eaten) continue;
          if (Math.hypot(fr.x - f.x, fr.y - f.y) < this.p.eatRadius
              // konmadan önce temas: beyin bu meyvenin kendi kokusunu çekici bulmalı
              && this.brain.smell({ [fr.type]: 1 }).valence > 0.15) {
            f.mode = 'eat';
            f.timer = this.p.eatTime;
            f.target = fr;
            f.x = fr.x; f.y = fr.y;
            events.push({ type: 'land', fruit: fr });
            break;
          }
        }
      }
    }
    f.h = Math.max(0.3, f.h);

    // Kızgın taşın tam üstü yakar
    if (this.hotSpots.length && this.heatAt(f.x, f.y) > 0.75) {
      f.energy = Math.max(0, f.energy - 6 * dt);
      if (this.burnCooldown === 0) {
        this.stats.burns++;
        this.burnCooldown = 2;
        events.push({ type: 'burn' });
      }
    }

    // --- Engeller ----------------------------------------------------------------
    for (const o of this.obstacles) {
      if (o.done) continue;
      o.x += o.vx * dt; o.y += o.vy * dt; o.h += o.vh * dt;
      o.vh -= GRAVITY * dt;
      o.spin += dt * 9;
      const d = Math.hypot(o.x - f.x, o.y - f.y, o.h - f.h);
      if (d < o.r + this.p.flyRadius) {
        o.done = true;
        this.stats.hits++;
        f.energy = Math.max(0, f.energy - 15);
        if (f.mode === 'eat' && f.target) f.target = null;
        f.mode = 'stunned';
        f.timer = 1.0;
        events.push({ type: 'hit', obstacle: o });
        continue;
      }
      if (d > o.minDist + 0.5 && o.minDist < 3) {
        o.done = true;
        this.stats.dodged++;
        events.push({ type: 'dodged', obstacle: o });
      }
      o.minDist = Math.min(o.minDist, d);
      if (o.h < 0 || Math.hypot(o.x, o.y) > this.p.arena + 15) o.done = true;
    }
    this.obstacles = this.obstacles.filter((o) => !o.done);
    return events;
  }

  finishEating(events) {
    const f = this.fly;
    const fr = f.target;
    f.mode = 'fly';
    f.target = null;
    if (!fr || fr.eaten) return;
    fr.eaten = true;
    const info = FRUITS[fr.type];
    this.brain.dopamine(info.taste, 1, { [fr.type]: 1 });
    if (fr.type === 'mersin') { this.stats.poison++; f.energy = Math.max(0, f.energy - 30); }
    else if (fr.type === 'curuk') { this.stats.rotten++; f.energy = Math.max(0, f.energy - 15); }
    else { this.stats.good++; f.energy = Math.min(100, f.energy + 25); }
    // yedikten sonra meyveden uzaklaş
    f.heading = wrap(f.heading + Math.PI * (0.6 + 0.8 * this.rand()));
    f.x += Math.cos(f.heading) * 1.2;
    f.y += Math.sin(f.heading) * 1.2;
    events.push({ type: 'eat', fruit: fr, taste: info.taste });
    this.fruits = this.fruits.filter((x) => !x.eaten);
  }
}
