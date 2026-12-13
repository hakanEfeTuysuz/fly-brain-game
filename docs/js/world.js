// Oyun dünyası: sineğin bedeni, koku alanı, gözün gördükleri, meyveler ve engeller.
// Grafikten bağımsızdır (Three.js kullanmaz); hem oyun hem Node testleri kullanır.
//
// Koordinatlar: zemin düzlemi (x, y), yükseklik h. Yön açısı heading: 0 = +x,
// pozitif = saat yönünün tersi (sola dönüş) — beynin turn > 0 = sola kuralıyla aynı.

export const FRUITS = {
  muz:    { label: 'Muz',    emoji: '🍌', taste: 'reward', strength: 1.0 },
  elma:   { label: 'Elma',   emoji: '🍎', taste: 'reward', strength: 1.0 },
  cilek:  { label: 'Çilek',  emoji: '🍓', taste: 'reward', strength: 1.0 },
  mersin: { label: 'Zehirli mersin', emoji: '🫐', taste: 'punish', strength: 1.0, dose: 1.0 },
  curuk:  { label: 'Çürük meyve',    emoji: '🤢', taste: 'punish', strength: 1.2, dose: 1.5 },
};

// Haritalar: dünyanın ve bedenin ortama bağlı ayarları (beyin tarafı: brain.js ENVIRONMENTS).
// Sıcaklıklar: gündüz 25 °C, gece 18 °C, sıcak öğle 32 °C (oyun seçimi).
// drain (enerji harcaması): metabolizma sıcaklıkla Q10 ≈ 1,8–2,5 oranında artar (Berrigan &
// Partridge 1997, 18 ve 25 °C ölçümleri). Q10 = 2,1 ile 25 °C'deki 0,6'dan: 18 °C → 0,6 × 2,1^(−0,7)
// = 0,36; 32 °C → 0,6 × 2,1^(0,7) = 1,0.
// cruise (keşif hızı): ölçülmüş bir değer kullanılmadı, oyun seçimi (gece: Drosophila gündüz aktiftir;
// sıcak: kas gücü sıcakla artar, Lehmann 1999). hotSpots ve rotTime de oyun seçimidir.
export const MAPS = {
  gunduz: { label: 'Gündüz bahçe', emoji: '🌞', tempC: 25, cruise: 1.0, drain: 0.6, hotSpots: 0, rotTime: null },
  gece:   { label: 'Gece', emoji: '🌙', tempC: 18, cruise: 0.7, drain: 0.36, hotSpots: 0, rotTime: null },
  sicak:  { label: 'Sıcak yaz öğlesi', emoji: '🔥', tempC: 32, cruise: 1.15, drain: 1.0, hotSpots: 6, rotTime: 40 },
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
  eatRadius: 1.0,
  approachRadius: 1.8,  // bu mesafede çekici meyveye "son yaklaşma" (görerek konma) başlar
  wallZone: 4,          // arena kenarına bu kadar yaklaşınca duvardan kaçınma devreye girer
  fruitLifetime: 90,    // otomatik modda dokunulmayan meyve bu kadar saniye sonra kaybolur
  minGoodFruits: 5,     // otomatik mod: arenada en az bu kadar iyi meyve
  maxBadFruits: 3,      // otomatik mod: en fazla bu kadar zehirli/çürük meyve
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
    const f = { id: this.nextId++, type, x, y, eaten: false, born: this.time };
    this.fruits.push(f);
    return f;
  }

  randomFruit(type) {
    // kenardaki çalıların dibine değil, arenanın içine
    const r = (this.p.arena - this.p.wallZone) * (0.3 + 0.7 * Math.sqrt(this.rand()));
    const a = this.rand() * Math.PI * 2;
    return this.addFruit(type, r * Math.cos(a), r * Math.sin(a));
  }

  /**
   * Otomatik mod meyve akışı. Önce "8'den az meyve varsa ekle" kuralı vardı: sinek kötü
   * meyvelerden kaçınmayı öğrenince arena onlarla doluyor ve yeni iyi meyve hiç gelmiyordu.
   */
  autoFruits(rand = this.rand) {
    const now = this.time;
    this.fruits = this.fruits.filter((fr) => this.fly.target === fr || now - fr.born < this.p.fruitLifetime);
    const good = this.fruits.filter((fr) => FRUITS[fr.type].taste === 'reward').length;
    const bad = this.fruits.length - good;
    if (good < this.p.minGoodFruits) this.randomFruit(['muz', 'elma', 'cilek'][(rand() * 3) | 0]);
    else if (bad < this.p.maxBadFruits && rand() < 0.5) this.randomFruit(rand() < 0.65 ? 'mersin' : 'curuk');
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

    // Beynin her meyve türüne verdiği değerlik (konma kararı için), yarım saniyede bir
    this.valenceAge = (this.valenceAge ?? Infinity) + dt;
    if (this.valenceAge > 0.5) {
      this.typeValence = {};
      for (const t of new Set(this.fruits.map((fr) => fr.type))) {
        this.typeValence[t] = this.brain.smell({ [t]: 1 }).valence;
      }
      this.valenceAge = 0;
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
      f.escapeDir = this.inwardIfNearEdge(f.x, f.y, [Math.cos(a), Math.sin(a)], this.p.wallZone + 1);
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
      // Rastgele arama yalnızca çekici bir koku izlenirken bastırılır; itici kokunun yanında
      // sinek aramaya devam eder (yoksa kaçındığı meyvelerin arasında daireler çizer).
      let turn = this.p.turnGain * out.turn + this.p.wander * f.wander * Math.max(0, 1 - 3 * Math.max(0, out.drive));
      let want = this.p.cruise * this.map.cruise + 2.2 * Math.min(1, odorDrive);

      // Son yaklaşma: koku kaynağına yaklaşan sinek yavaşlar ve meyveyi görerek ona yönelir.
      // Bu görsel konma davranışı beyin modelinde yoktur; yalnızca beyin o meyvenin kokusunu
      // çekici buluyorsa devreye girer.
      const target = this.approachTarget();
      if (target) {
        const ang = wrap(Math.atan2(target.fr.y - f.y, target.fr.x - f.x) - f.heading);
        turn = 0.3 * turn + 5 * ang;
        want = Math.min(want, 0.6 + 1.2 * target.d);
      }

      // Arena kenarı (çalılar): yaklaştıkça duvardan kaçınma beyin komutunun önüne geçer.
      // Gerçek sinekler engelleri görerek kaçar; bu görsel devre modelde yoktur.
      // Çekici bir meyveye son yaklaşmadaysa yalnızca en son metrede (fiziksel sınır zaten var).
      const r = Math.hypot(f.x, f.y);
      const zone = target ? 1.2 : this.p.wallZone;
      const k = Math.min(1, Math.max(0, (r - (this.p.arena - zone)) / (zone - 0.3)));
      if (k > 0) turn = (1 - k) * turn + k * 4 * wrap(Math.atan2(-f.y, -f.x) - f.heading);

      turn = Math.max(-this.p.maxTurn, Math.min(this.p.maxTurn, turn));
      f.heading = wrap(f.heading + turn * dt);
      f.speed += (Math.min(this.p.maxSpeed, want) - f.speed) * Math.min(1, dt * 2);
      f.x += Math.cos(f.heading) * f.speed * dt;
      f.y += Math.sin(f.heading) * f.speed * dt;
      f.h += (this.p.altitude + 0.15 * Math.sin(this.time * 3) - f.h) * Math.min(1, dt * 3);
      f.vh = 0;

      // Yakındaki meyveye kon: yalnızca beyin o meyvenin kendi kokusunu çekici buluyorsa
      // (temasla koklama/tatma)
      if (out.drive > 0) {
        for (const fr of this.fruits) {
          if (fr.eaten) continue;
          if (Math.hypot(fr.x - f.x, fr.y - f.y) < this.p.eatRadius
              && (this.typeValence[fr.type] ?? -1) > 0.15) {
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

    // Arena sınırı fiziksel bir engeldir: sinek dışarı çıkamaz, sınırdan seker
    const rr = Math.hypot(f.x, f.y);
    const lim = this.p.arena - 0.3;
    if (rr > lim) {
      const nx = f.x / rr, ny = f.y / rr;
      f.x = nx * lim;
      f.y = ny * lim;
      const vx = Math.cos(f.heading), vy = Math.sin(f.heading);
      const dot = vx * nx + vy * ny;
      if (dot > 0) f.heading = Math.atan2(vy - 2 * dot * ny, vx - 2 * dot * nx);
      if (f.mode === 'escape') f.escapeDir = this.inwardIfNearEdge(f.x, f.y, f.escapeDir, 1);
    }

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

  /** Kenara yakınken dışarıyı gösteren bir yönü arena içine yansıtır. */
  inwardIfNearEdge(x, y, dir, zone) {
    const r = Math.hypot(x, y);
    if (r < this.p.arena - zone || r === 0) return dir;
    const nx = x / r, ny = y / r;
    const dot = dir[0] * nx + dir[1] * ny;
    return dot > 0 ? [dir[0] - 2 * dot * nx, dir[1] - 2 * dot * ny] : dir;
  }

  /** Beynin çekici bulduğu en yakın meyve (son yaklaşma mesafesi içinde). */
  approachTarget() {
    const f = this.fly;
    let best = null;
    for (const fr of this.fruits) {
      if (fr.eaten || (this.typeValence[fr.type] ?? -1) <= 0.15) continue;
      const d = Math.hypot(fr.x - f.x, fr.y - f.y);
      if (d < this.p.approachRadius && (!best || d < best.d)) best = { fr, d };
    }
    return best;
  }

  finishEating(events) {
    const f = this.fly;
    const fr = f.target;
    f.mode = 'fly';
    f.target = null;
    if (!fr || fr.eaten) return;
    fr.eaten = true;
    const info = FRUITS[fr.type];
    // dose: zehirlenme, tek bir şeker ödülünden daha güçlü bir pekiştireçtir
    this.brain.dopamine(info.taste, info.dose ?? 1, { [fr.type]: 1 });
    this.valenceAge = Infinity;   // öğrenme tercihleri değiştirdi: yeniden hesapla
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
