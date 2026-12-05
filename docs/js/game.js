// 3D oyun: Three.js sahnesi, kullanıcı etkileşimi ve beyin paneli.
// Beyin modeli (brain.js) ve dünya (world.js) grafikten bağımsızdır; burada yalnızca çizilir.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FlyBrain, ENVIRONMENTS, withOdors } from './brain.js';
import { World, FRUITS, MAPS } from './world.js';

const STEP = 1 / 30;            // beyin/dünya adımı (s)
const $ = (id) => document.getElementById(id);

// Dünya (x, y) düzlemi → Three (x, h, -y). Yön: rotation.y = heading.
const toV3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);

// ----------------------------------------------------------------------------
// Veri ve beyin
// ----------------------------------------------------------------------------
// Veri dosyaları da sayfanın sürüm etiketiyle (index.html) yüklenir: önbellek eski veriyi vermesin
const VERSION = new URL(import.meta.url).searchParams.get('v') ?? '';
const load = (file) => fetch(`data/${file}?v=${VERSION}`).then((r) => r.json());
const [connectome, regionData, odorData] = await Promise.all([
  load('brain.json'), load('regions.json'), load('odors.json'),
]);
const brainData = withOdors(connectome, odorData);   // DoOR'dan ölçülmüş koku profilleri
const nNeurons = Object.values(brainData.groups).reduce((s, g) => s + g.type.length, 0);
const nSynapses = Object.values(brainData.mats).reduce((s, m) => s + m.synapses, 0);
$('n-neurons').textContent = nNeurons.toLocaleString('tr-TR');
$('n-edges').textContent = `${(nSynapses / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} milyon`;

let brain = new FlyBrain(brainData);
// Konsoldan inceleme/test için (yalnızca ?debug ile): __sinek.world().fly, __sinek.brain().preference('muz')
if (new URLSearchParams(location.search).has('debug')) {
  globalThis.__sinek = { world: () => world, brain: () => brain, fruitMeshes: () => fruitMeshes,
    brainView: () => brainView, THREE };
}
const BRAIN_DEFAULTS = { ...brain.p };
let currentMap = new URLSearchParams(location.search).get('harita') in MAPS
  ? new URLSearchParams(location.search).get('harita') : 'gunduz';
let world = new World(brain, { seed: (Math.random() * 1e9) | 0, map: currentMap });
Object.assign(brain.p, ENVIRONMENTS[currentMap]);

// ----------------------------------------------------------------------------
// Sahne
// ----------------------------------------------------------------------------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fd3f5');
scene.fog = new THREE.Fog('#9fd3f5', 35, 80);

// Yuvarlak, yumuşak kenarlı parçacık dokusu (koku bulutları, ateş böcekleri, ısı parıltısı)
const dotTexture = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
camera.position.set(-7, 5, 7);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 2.5;
controls.maxDistance = 45;

const hemi = new THREE.HemisphereLight('#dff1ff', '#4f7a3a', 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
sun.position.set(12, 22, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 70 });
scene.add(sun);

// Zemin: hafif dalgalı renkli çimen
let groundMat;
{
  const R = world.p.arena + 22;
  const geo = new THREE.CircleGeometry(R, 96, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const colors = [];
  const c = new THREE.Color();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = Math.sin(x * 0.35) * Math.cos(z * 0.29) + Math.sin((x + z) * 0.11);
    c.setHSL(0.27 + n * 0.015, 0.45, 0.42 + n * 0.035);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  ground.name = 'ground';
  groundMat = ground.material;
  scene.add(ground);

  // Piknik örtüsü
  const tex = new THREE.CanvasTexture((() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      g.fillStyle = (i + j) % 2 ? '#f4f1ea' : '#d9534f';
      g.fillRect(i * 16, j * 16, 16, 16);
    }
    return cv;
  })());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  cloth.rotation.x = -Math.PI / 2;
  cloth.rotation.z = 0.25;
  cloth.position.y = 0.01;
  cloth.receiveShadow = true;
  scene.add(cloth);

  // Arena kenarı: çalılar ve taşlar
  const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: '#3f7d34', roughness: 0.9, flatShading: true }), 70);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + Math.random() * 0.05;
    const r = world.p.arena + 1.5 + Math.random() * 2.5;
    const s = 0.9 + Math.random() * 1.4;
    m.compose(new THREE.Vector3(r * Math.cos(a), s * 0.5, r * Math.sin(a)),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)),
      new THREE.Vector3(s, s * (0.7 + Math.random() * 0.4), s));
    bush.setMatrixAt(i, m);
  }
  bush.castShadow = true;
  scene.add(bush);
}

// ----------------------------------------------------------------------------
// Harita görselleri: gece (ay, yıldızlar, ateş böcekleri), sıcak (kızgın taşlar)
// ----------------------------------------------------------------------------
const nightGroup = new THREE.Group();
{
  const n = 700;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.08 + Math.random() * 1.4;
    pos.set([95 * Math.cos(e) * Math.cos(a), 95 * Math.sin(e), 95 * Math.cos(e) * Math.sin(a)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  nightGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false })));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), new THREE.MeshBasicMaterial({ color: '#f6f1d5', fog: false }));
  moon.position.set(-45, 40, -55);
  nightGroup.add(moon);
}
const fireflies = (() => {
  const n = 60;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: dotTexture, color: '#d8ff6a', size: 0.32, transparent: true,
    opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.userData.seeds = Array.from({ length: n }, () => [Math.random() * 40 - 20, Math.random() * 40 - 20, 0.4 + Math.random() * 2.5, Math.random() * 6.28]);
  return pts;
})();
nightGroup.add(fireflies);
const lantern = new THREE.PointLight('#bcd0ff', 0, 14, 1.5);   // gece sineğin görünmesi için hafif ay ışığı
scene.add(lantern);

const glowTexture = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,120,40,0.85)');
  grd.addColorStop(0.5, 'rgba(255,90,30,0.35)');
  grd.addColorStop(1, 'rgba(255,80,20,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const hotGroup = new THREE.Group();
scene.add(hotGroup);
const rockMat = new THREE.MeshStandardMaterial({ color: '#6b5446', emissive: '#ff5a1f', emissiveIntensity: 0.35,
  roughness: 0.9, flatShading: true });

function buildHotStones() {
  hotGroup.clear();
  for (const spot of world.hotSpots) {
    const p = toV3(spot.x, spot.y);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(spot.r * 1.35, 40),
      new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(p.x, 0.03, p.z);
    hotGroup.add(glow);
    for (let i = 0; i < 5; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + Math.random() * 0.4, 0), rockMat);
      const a = Math.random() * 6.28, r = Math.random() * spot.r * 0.45;
      rock.position.set(p.x + r * Math.cos(a), 0.12, p.z + r * Math.sin(a));
      rock.scale.y = 0.45;
      rock.rotation.y = Math.random() * 6;
      rock.castShadow = rock.receiveShadow = true;
      hotGroup.add(rock);
    }
    const n = 36;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const shimmer = new THREE.Points(g, new THREE.PointsMaterial({ map: dotTexture, color: '#ffd0a0', size: 0.24, transparent: true,
      opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    shimmer.position.copy(p);
    shimmer.userData = { r: spot.r, seeds: Array.from({ length: n }, () => [Math.random(), Math.random() * 6.28, Math.random()]) };
    hotGroup.add(shimmer);
  }
}

const MAP_LOOK = {
  gunduz: { bg: '#9fd3f5', fog: [35, 80], hemi: ['#dff1ff', '#4f7a3a', 1.1], sun: ['#fff3dc', 2.2, [12, 22, 8]],
            ground: '#ffffff', exposure: 1.0, night: false },
  gece:   { bg: '#0a1028', fog: [18, 60], hemi: ['#4a5d9a', '#0d1a10', 0.35], sun: ['#9fb4ff', 0.7, [-15, 25, -10]],
            ground: '#8494b8', exposure: 0.95, night: true },
  sicak:  { bg: '#f3dcae', fog: [28, 75], hemi: ['#fff1d0', '#a08b4a', 1.25], sun: ['#fff0c8', 3.3, [4, 30, 3]],
            ground: '#f0dc9a', exposure: 1.05, night: false },
};
const MAP_DESC = {
  gunduz: 'Görme ve koku tam. Klasik bahçe.',
  gece: 'Az ışık: LC4/LPLC2 sinyali zayıf (%60), gürültülü ve yavaş → Giant Fiber terliği geç fark eder. Koku aynı kalır; sinek yönünü kokuyla bulur ve gündüz hayvanı olduğu için yavaşlar.',
  sicak: 'Kızgın taşlar VP2 sıcak nöronlarını uyarır → Lateral Horn: uzak dur. Meyveler ~40 sn\'de çürür (koku geosmine döner). Sıcakta metabolizma hızlanır, enerji çabuk biter.',
};

function applyMapVisuals(name) {
  const L = MAP_LOOK[name];
  scene.background.set(L.bg);
  document.body.style.background = L.bg;
  scene.fog.color.set(L.bg);
  [scene.fog.near, scene.fog.far] = L.fog;
  hemi.color.set(L.hemi[0]);
  hemi.groundColor.set(L.hemi[1]);
  hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]);
  sun.intensity = L.sun[1];
  sun.position.set(...L.sun[2]);
  groundMat.color.set(L.ground);
  renderer.toneMappingExposure = L.exposure;
  lantern.intensity = L.night ? 6 : 0;
  if (L.night) scene.add(nightGroup); else scene.remove(nightGroup);
  for (const m of fruitMeshes.values()) {
    m.plume.material.blending = L.night ? THREE.AdditiveBlending : THREE.NormalBlending;
  }
  buildHotStones();
  $('map-badge').textContent = `${MAPS[name].emoji} ${MAPS[name].label}`;
  $('map-badge').title = MAP_DESC[name];
}

// ----------------------------------------------------------------------------
// Modeller
// ----------------------------------------------------------------------------
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });

function shadowed(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

function makeFruit(type) {
  const g = new THREE.Group();
  if (type === 'muz') {
    const body = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.13, 10, 24, Math.PI * 0.8), mat('#f6d743'));
    body.rotation.set(Math.PI / 2, 0, 0.5);
    body.position.y = 0.13;
    g.add(body);
  } else if (type === 'elma') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), mat('#d7263d', { roughness: 0.35 }));
    body.scale.y = 0.9;
    body.position.y = 0.33;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.18), mat('#6b4423'));
    stem.position.y = 0.7;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat('#3f9b38'));
    leaf.scale.set(1.4, 0.25, 0.6);
    leaf.position.set(0.1, 0.72, 0);
    g.add(body, stem, leaf);
  } else if (type === 'cilek') {
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 14), mat('#e3263f', { roughness: 0.4 }));
    body.rotation.x = Math.PI;
    body.position.y = 0.27;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.1, 7), mat('#3f9b38'));
    top.position.y = 0.55;
    g.add(body, top);
  } else if (type === 'mersin') {
    const m2 = mat('#3b2f73', { roughness: 0.25, metalness: 0.1 });
    for (const [x, z, y] of [[0, 0, 0.17], [0.2, 0.08, 0.15], [-0.12, 0.17, 0.15], [0.06, -0.19, 0.15], [0.05, 0.03, 0.42]]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), m2);
      b.position.set(x, y, z);
      g.add(b);
    }
  } else {
    const geo = new THREE.SphereGeometry(0.38, 16, 12);
    const p = geo.attributes.position;
    const colors = [];
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const n = Math.sin(p.getX(i) * 13) * Math.cos(p.getZ(i) * 11) * Math.sin(p.getY(i) * 9);
      p.setXYZ(i, p.getX(i) * (1 + n * 0.08), p.getY(i) * 0.75, p.getZ(i) * (1 + n * 0.08));
      c.set(n > 0.25 ? '#3d5a1f' : '#6e4b2a');
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    body.position.y = 0.28;
    g.add(body);
  }
  return shadowed(g);
}

const ODOR_COLORS = { muz: '#ffe066', elma: '#ff6b6b', cilek: '#ff8fab', mersin: '#9d8cff', curuk: '#8fbf3f' };

function makePlume(type) {
  const n = 26;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    map: dotTexture, color: ODOR_COLORS[type], size: 0.3, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  pts.userData.seeds = Array.from({ length: n }, () => [Math.random(), Math.random() * 6.28, Math.random()]);
  return pts;
}

function makeFly() {
  const fly = new THREE.Group();
  const body = new THREE.Group();
  const dark = mat('#2b2620', { roughness: 0.6 });
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), mat('#5b4a3a', { roughness: 0.55 }));
  thorax.scale.set(1.1, 0.95, 1);
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), mat('#3a332c'));
  abdomen.scale.set(1.55, 0.85, 0.95);
  abdomen.position.x = -0.27;
  for (const x of [-0.2, -0.3, -0.39]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.125 - Math.abs(x + 0.3) * 0.4, 0.018, 6, 20), dark);
    band.rotation.y = Math.PI / 2;
    band.position.x = x;
    body.add(band);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mat('#6b5848'));
  head.position.x = 0.21;
  const eyeMat = mat('#b3001b', { roughness: 0.25 });
  for (const z of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), eyeMat);
    eye.position.set(0.24, 0.02, z);
    body.add(eye);
  }
  const wingMat = new THREE.MeshStandardMaterial({ color: '#dce9ff', transparent: true, opacity: 0.45,
    side: THREE.DoubleSide, roughness: 0.2, depthWrite: false });
  const wings = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.1, 0.05 * s);
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), wingMat);
    w.scale.set(1.7, 0.6, 1);
    w.rotation.x = -Math.PI / 2;
    w.position.set(-0.24, 0, 0.12 * s);
    pivot.add(w);
    pivot.userData.side = s;
    wings.push(pivot);
    body.add(pivot);
  }
  for (const x of [0.08, 0, -0.08]) for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.26), dark);
    leg.position.set(x, -0.12, 0.09 * s);
    leg.rotation.x = 0.6 * s;
    leg.rotation.z = x * 3;
    body.add(leg);
  }
  body.add(thorax, abdomen, head);
  fly.add(body);
  fly.userData = { body, wings };
  return shadowed(fly);
}

function makeSlipper() {
  const g = new THREE.Group();
  const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 6, 14), mat('#1f4e8c', { roughness: 0.7 }));
  sole.rotation.z = Math.PI / 2;
  sole.scale.set(1, 1, 0.3);
  sole.rotation.x = Math.PI / 2;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 18, Math.PI), mat('#ff6b35'));
  strap.position.set(0.12, 0.05, 0);
  strap.rotation.y = Math.PI / 2;
  g.add(sole, strap);
  return shadowed(g);
}

const flyMesh = makeFly();
scene.add(flyMesh);
const flyShadowRing = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20),
  new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false }));
flyShadowRing.rotation.x = -Math.PI / 2;
flyShadowRing.position.y = 0.02;
scene.add(flyShadowRing);

const fruitMeshes = new Map();   // id -> { mesh, plume }
const obstacleMeshes = new Map();
let showPlumes = true;

function syncMeshes() {
  const byId = new Map(world.fruits.map((f) => [f.id, f]));
  for (const [id, m] of fruitMeshes) {
    // yenen meyveyi kaldır; çürüyen meyvenin modelini ve koku bulutunu değiştir
    if (!byId.has(id) || byId.get(id).type !== m.type) { scene.remove(m.mesh, m.plume); fruitMeshes.delete(id); }
  }
  for (const f of world.fruits) {
    if (fruitMeshes.has(f.id)) continue;
    const mesh = makeFruit(f.type);
    mesh.position.copy(toV3(f.x, f.y));
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.01);
    const plume = makePlume(f.type);
    plume.position.copy(mesh.position);
    scene.add(mesh, plume);
    if (currentMap === 'gece') plume.material.blending = THREE.AdditiveBlending;
    fruitMeshes.set(f.id, { mesh, plume, type: f.type, born: performance.now() });
  }
  const live = new Set(world.obstacles.map((o) => o.id));
  for (const [id, m] of obstacleMeshes) {
    if (!live.has(id)) { scene.remove(m); obstacleMeshes.delete(id); }
  }
  for (const o of world.obstacles) {
    let m = obstacleMeshes.get(o.id);
    if (!m) { m = makeSlipper(); scene.add(m); obstacleMeshes.set(o.id, m); }
    m.position.copy(toV3(o.x, o.y, o.h));
    m.rotation.set(o.spin * 0.7, o.spin, 0);
  }
}

// ----------------------------------------------------------------------------
// Mini beyin paneli (bölge yüzeyleri, aktiviteyle parlar)
// ----------------------------------------------------------------------------
const REGION_STYLE = {
  AL: { color: '#3ddc6e', label: 'Antennal Lobe', desc: 'koku girişi (PN)' },
  LN: { color: '#8be0a4', label: 'Yerel nöronlar', desc: 'Antennal Lobe inhibisyonu' },
  LH: { color: '#ff8a3d', label: 'Lateral Horn', desc: 'doğuştan değerlik' },
  MB: { color: '#ffc83d', label: 'Mushroom Body', desc: 'öğrenme (KC → MBON)' },
  LO: { color: '#c6f43d', label: 'Lobula', desc: 'LC4 / LPLC2' },
  LOP: { color: '#9be35a', label: 'Lobula plate', desc: '' },
  PVLP: { color: '#ff4d6d', label: 'PVLP', desc: 'Giant Fiber girişi' },
};
const brainView = (() => {
  const cv = $('brain3d');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const s = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  s.add(new THREE.AmbientLight('#ffffff', 0.6));
  const dl = new THREE.DirectionalLight('#ffffff', 1.4);
  dl.position.set(0, 300, -500);
  s.add(dl);
  const group = new THREE.Group();
  s.add(group);
  // regions.json: hemibrain'in sağ yarıküre bölgeleri (mikron, eksenler: sağ, ön, üst).
  // Sol yarıküre, veriden hesaplanan orta hatta (EB/FB/PB merkezi) göre aynalanır.
  // Three eksenleri: (x, y = üst, z = −ön).
  const mid = regionData.midline_x ?? -206.72;
  const mk = (v, f, mirror) => {
    const pos = new Float32Array(v.length);
    for (let i = 0; i < v.length; i += 3) {
      pos[i] = mirror ? 2 * mid - v[i] : v[i];
      pos[i + 1] = v[i + 2];
      pos[i + 2] = -v[i + 1];
    }
    const idx = f.slice();
    if (mirror) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // Beyin dış hattı: hemibrain hacmi sağ yarıküreyi ve solun bir kısmını kapsar; yalnız sağ
  // yarısı alınıp aynalanır, böylece iki yanı simetrik bir kabuk oluşur.
  const rightHalf = (d) => {
    const f = [];
    for (let i = 0; i < d.f.length; i += 3) {
      if ([0, 1, 2].every((k) => d.v[3 * d.f[i + k]] >= mid - 1)) f.push(d.f[i], d.f[i + 1], d.f[i + 2]);
    }
    return f;
  };
  const meshes = {};   // ad → [sol, sağ]
  for (const [name, d] of Object.entries(regionData)) {
    if (!d || !d.v) continue;
    const st = REGION_STYLE[name];
    const material = () => (name === 'brain'
      ? new THREE.MeshStandardMaterial({ color: '#7f9cc4', transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: st.color, emissive: st.color, emissiveIntensity: 0.05,
          transparent: true, opacity: 0.75, roughness: 0.5 }));
    const f = name === 'brain' ? rightHalf(d) : d.f;
    meshes[name] = [true, false].map((mirror) => {
      const m = new THREE.Mesh(mk(d.v, f, mirror), material());
      group.add(m);
      return m;
    });
  }
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  group.position.sub(center);
  const size = box.getSize(new THREE.Vector3()).length();
  cam.position.set(0, size * 0.2, -size * 1.25);   // önden (anterior), biraz yukarıdan
  cam.lookAt(0, 0, 0);
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  return {
    meshes, resize, camera: cam,
    /** act: bölge → [sol, sağ] aktivite (0–1) */
    render(t, act) {
      group.rotation.y = Math.sin(t * 0.25) * 0.45;
      for (const [k, v] of Object.entries(act)) {
        const pair = meshes[k];
        if (pair) pair.forEach((m, side) => { m.material.emissiveIntensity = 0.05 + 1.6 * v[side]; });
      }
      r.render(s, cam);
    },
  };
})();

// Aktivite çubukları
const ACT_ROWS = [
  ['AL', 'Antennal Lobe · PN'], ['LN', 'Yerel nöronlar (LN)'], ['LH', 'Lateral Horn'],
  ['MB', 'Kenyon hücreleri'], ['LO', 'LC4 / LPLC2 · görme'], ['GF', 'Giant Fiber'], ['TH', 'VP2 · sıcaklık'],
];
$('activity').innerHTML = ACT_ROWS.map(([k, label]) => `
  <div class="row" title="${label}"><span class="dot" style="background:${(REGION_STYLE[k] || { color: '#ff4d6d' }).color}"></span>
  <span>${label}</span><div class="bar"><i id="act-${k}" style="background:${(REGION_STYLE[k] || { color: '#ff4d6d' }).color}"></i></div></div>`).join('');
const PREF_ORDER = ['muz', 'elma', 'cilek', 'mersin', 'curuk'];
$('prefs').innerHTML = PREF_ORDER.map((o) => `
  <div class="pref" title="${FRUITS[o].label}"><span>${FRUITS[o].emoji}</span>
  <div class="sbar"><i id="pl-${o}" style="background:#ff8a3d"></i><i id="pm-${o}" style="background:#ffc83d"></i></div>
  <span id="pv-${o}">0</span></div>`).join('');

const maxSeen = { AL: 0.05, LN: 0.05, LH: 0.02, MB: 0.05, LO: 0.05 };
const smooth = { AL: 0, LN: 0, LH: 0, MB: 0, LO: 0, GF: 0, PVLP: 0, TH: 0 };

// Mini beyin: yarıküre başına [sol, sağ] aktivite (ölçek iki yan için ortak)
const hemiAct = { AL: [0, 0], LH: [0, 0], MB: [0, 0], LO: [0, 0], GF: [0, 0] };
const hemiMax = { AL: 0.05, LH: 0.02, MB: 0.05, LO: 0.05 };

function updatePanel(panel) {
  // Yarıküre verisi yoksa (ör. eski bir beyin modülü) iki yana ortalama yazılır
  const H = panel.hemi ?? Object.fromEntries(['AL', 'LH', 'MB', 'LO', 'GF'].map((k) => {
    const v = { AL: panel.AL, LH: panel.LH, MB: panel.MB, LO: panel.LO, GF: panel.GF }[k];
    return [k, [v, v]];
  }));
  for (const k of ['AL', 'LH', 'MB', 'LO']) {
    const v = H[k];
    hemiMax[k] = Math.max(v[0], v[1], hemiMax[k] * 0.9995);
    for (const side of [0, 1]) hemiAct[k][side] += (v[side] / hemiMax[k] - hemiAct[k][side]) * 0.25;
  }
  for (const side of [0, 1]) {
    hemiAct.GF[side] += (Math.min(1, H.GF[side] / brain.p.gfTheta) - hemiAct.GF[side]) * 0.35;
  }
  for (const k of ['AL', 'LN', 'LH', 'MB', 'LO']) {
    maxSeen[k] = Math.max(panel[k], maxSeen[k] * 0.9995);
    smooth[k] += (panel[k] / maxSeen[k] - smooth[k]) * 0.25;
  }
  smooth.GF += (Math.min(1, panel.GF / brain.p.gfTheta) - smooth.GF) * 0.35;
  smooth.PVLP = Math.max(smooth.GF, panel.evade * 3);
  smooth.TH += (panel.TH - smooth.TH) * 0.25;
  for (const k of ['AL', 'LN', 'LH', 'MB', 'LO', 'GF', 'TH']) $(`act-${k}`).style.width = `${Math.min(100, smooth[k] * 100)}%`;
}

function updatePrefs() {
  const scale = 4;   // çubuk ölçeği (değerlik birimi)
  for (const o of PREF_ORDER) {
    const p = brain.preference(o);
    const seg = (el, from, to) => {
      const a = Math.max(-1, Math.min(1, from / scale)), b = Math.max(-1, Math.min(1, to / scale));
      el.style.left = `${50 + 50 * Math.min(a, b)}%`;
      el.style.width = `${50 * Math.abs(b - a)}%`;
    };
    seg($(`pl-${o}`), 0, p.lh);
    seg($(`pm-${o}`), p.lh, p.lh + p.mb);
    $(`pv-${o}`).textContent = p.total.toFixed(1);
    $(`pv-${o}`).style.color = p.total > 0.2 ? 'var(--good)' : p.total < -0.2 ? 'var(--bad)' : 'var(--muted)';
  }
}

function log(html) {
  const li = document.createElement('li');
  li.innerHTML = html;
  $('log').prepend(li);
  while ($('log').children.length > 7) $('log').lastChild.remove();
}

function floatText(text, pos3, color = '#fff') {
  const p = pos3.clone().project(camera);
  if (p.z > 1) return;
  const el = document.createElement('div');
  el.className = 'float';
  el.textContent = text;
  el.style.color = color;
  el.style.left = `${(p.x * 0.5 + 0.5) * innerWidth}px`;
  el.style.top = `${(-p.y * 0.5 + 0.5) * innerHeight}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

// ----------------------------------------------------------------------------
// Olaylar
// ----------------------------------------------------------------------------
const flyPos3 = () => toV3(world.fly.x, world.fly.y, world.fly.h + 0.3);
let shake = 0;

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'escape') {
      const side = e.side > 0 ? 'sağdan' : 'soldan';
      const to = e.side > 0 ? 'sola' : 'sağa';
      log(`⚡ <b>Giant Fiber ateşledi</b> — ${side} gelen terlik için ${to} sıçradı`);
      floatText('⚡ Giant Fiber!', flyPos3(), '#ffc83d');
      $('brain').classList.remove('gf-flash');
      void $('brain').offsetWidth;
      $('brain').classList.add('gf-flash');
    } else if (e.type === 'hit') {
      log('💥 Terlik isabet etti (−15 enerji)');
      floatText('💥 Pat!', flyPos3(), '#ff4d6d');
      shake = 0.5;
    } else if (e.type === 'dodged') {
      log('✓ Terlik ıskaladı');
    } else if (e.type === 'land') {
      const f = FRUITS[e.fruit.type];
      log(`${f.emoji} ${f.label} kokusunu izleyip üstüne kondu`);
    } else if (e.type === 'rot') {
      const f = FRUITS[e.from];
      log(`🥵 Sıcakta ${f.label.toLowerCase()} çürüdü → kokusu geosmine döndü, artık <b>itici</b>`);
      floatText('🥵 çürüdü', toV3(e.fruit.x, e.fruit.y, 0.9), '#c8a24a');
    } else if (e.type === 'burn') {
      log('🔥 Kızgın taşın üstünden geçti (enerji yanıyor)');
      floatText('🔥', flyPos3(), '#ff6b35');
    } else if (e.type === 'eat') {
      const f = FRUITS[e.fruit.type];
      if (e.taste === 'reward') {
        log(`😋 ${f.label} yedi → <b>ödül dopamini (PAM)</b>: bu koku daha çekici`);
        floatText('+25 😋', flyPos3(), '#3ddc6e');
      } else {
        log(`🤢 ${f.label}! → <b>ceza dopamini (PPL1)</b>: Mushroom Body bu kokudan kaçınmayı öğreniyor`);
        floatText('🤢 Zehir!', flyPos3(), '#ff4d6d');
      }
    }
  }
}

// ----------------------------------------------------------------------------
// Kullanıcı etkileşimi
// ----------------------------------------------------------------------------
let selectedFruit = 'muz';
let auto = true;
let followCam = true;

document.querySelectorAll('[data-fruit]').forEach((b) => b.addEventListener('click', () => {
  selectedFruit = b.dataset.fruit;
  document.querySelectorAll('[data-fruit]').forEach((x) => x.classList.toggle('on', x === b));
}));

const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
  if (!hit) return;
  const x = hit.x, y = -hit.z;
  if (Math.hypot(x, y) > world.p.arena - 0.5) return;
  world.addFruit(selectedFruit, x, y);
});

function throwSlipper() {
  world.throwObstacle();
}
$('throw').addEventListener('click', throwSlipper);
// Klavye: Boşluk = terlik at, 1–5 = meyve seç
const FRUIT_KEYS = ['muz', 'elma', 'cilek', 'mersin', 'curuk'];
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (summaryOpen || $('intro')) return;   // özet/giriş ekranı açıkken oyun tuşları çalışmaz
  if (e.code === 'Space') { e.preventDefault(); throwSlipper(); return; }
  const i = Number(e.key) - 1;
  if (i >= 0 && i < FRUIT_KEYS.length) document.querySelector(`[data-fruit="${FRUIT_KEYS[i]}"]`)?.click();
});
$('auto').addEventListener('click', () => { auto = !auto; $('auto').classList.toggle('on', auto); });
$('cam').addEventListener('click', () => {
  followCam = !followCam;
  $('cam').textContent = followCam ? '🎥 Takip' : '🎥 Serbest';
});
$('brain-toggle').addEventListener('click', () => { $('brain').classList.toggle('open'); brainView.resize(); });
$('lesion-btn').addEventListener('click', () => $('lesions').classList.toggle('open'));

const LESIONS = {
  gf: { gfTheta: Infinity },
  lh: { lhGain: 0 },
  mb: { learnRate: 0 },
  lc: { lcScale: Infinity },
  th: { thermoGain: 0 },
};
function applyLesions() {
  Object.assign(brain.p, BRAIN_DEFAULTS, ENVIRONMENTS[currentMap]);
  let any = false;
  document.querySelectorAll('[data-lesion]').forEach((cb) => {
    if (cb.checked) { Object.assign(brain.p, LESIONS[cb.dataset.lesion]); any = true; }
  });
  $('lesion-btn').classList.toggle('on', any);
}
document.querySelectorAll('[data-lesion]').forEach((cb) => cb.addEventListener('change', () => {
  applyLesions();
  const label = cb.parentElement.querySelector('span').firstChild.textContent.trim();
  log(`🔬 ${cb.checked ? 'Lezyon' : 'Geri açıldı'}: ${label}`);
}));

$('reset').addEventListener('click', resetFly);
function resetFly() {
  // Yeni dünyada meyve/terlik numaraları yeniden 1'den başlar: eski modeller temizlenmezse
  // aynı numara ve türdeki yeni meyve ekranda eskisinin konumunda görünürdü.
  for (const m of fruitMeshes.values()) scene.remove(m.mesh, m.plume);
  fruitMeshes.clear();
  for (const m of obstacleMeshes.values()) scene.remove(m);
  obstacleMeshes.clear();
  brain = new FlyBrain(brainData);
  world = new World(brain, { seed: (Math.random() * 1e9) | 0, map: currentMap });
  applyLesions();
  buildHotStones();
  seedFruits();
  $('log').innerHTML = '';
  naivePrefs = snapshotPrefs();
  log('↺ Yeni sinek: hafızası boş, doğuştan tercihleri aynı');
}

// ----------------------------------------------------------------------------
// Özet / bitkinlik ekranı: oyunda ne oldu, beyin ne öğrendi?
// ----------------------------------------------------------------------------
let naivePrefs = null;   // sineğin oyuna başladığı andaki tercihleri (öğrenmeyi ölçmek için)
let summaryOpen = false;

function snapshotPrefs() {
  return Object.fromEntries(PREF_ORDER.map((o) => [o, brain.preference(o).total]));
}

const fmt = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);

function openSummary(exhausted) {
  running = false;
  summaryOpen = true;
  const s = world.stats;
  const now = snapshotPrefs();
  const secs = Math.round(world.time);
  const rows = PREF_ORDER.map((o) => {
    const d = now[o] - (naivePrefs?.[o] ?? now[o]);
    const cls = d < -0.3 ? 'down' : d > 0.3 ? 'up' : '';
    return `<tr><td>${FRUITS[o].emoji} ${FRUITS[o].label}</td><td>${fmt(naivePrefs?.[o] ?? now[o])}</td>
      <td>${fmt(now[o])}</td><td class="${cls}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}</td></tr>`;
  }).join('');
  const biggest = PREF_ORDER.reduce((a, o) => {
    const d = now[o] - (naivePrefs?.[o] ?? now[o]);
    return Math.abs(d) > Math.abs(a.d) ? { o, d } : a;
  }, { o: null, d: 0 });
  let lesson = 'Henüz belirgin bir şey öğrenmedi: tercihleri doğuştan geldiği gibi.';
  if (biggest.o && Math.abs(biggest.d) > 0.3) {
    lesson = biggest.d < 0
      ? `En büyük değişiklik <b>${FRUITS[biggest.o].label}</b> kokusunda: <b>ceza dopamini</b> (PPL1) Mushroom Body'de bu kokuyu itici yaptı.`
      : `En büyük değişiklik <b>${FRUITS[biggest.o].label}</b> kokusunda: <b>ödül dopamini</b> (PAM) bu kokuyu daha çekici yaptı.`;
  }
  $('sum-title').textContent = exhausted ? '🪫 Sinek bitkin düştü' : '📊 Oyun özeti';
  $('sum-sub').textContent = exhausted
    ? 'Enerjisi tükendi. Bu oyunda beyni şunları yaşadı:'
    : 'Oyun duraklatıldı. Şu ana kadar:';
  $('sum-stats').innerHTML = `
    <div><b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</b><span>süre</span></div>
    <div><b>${s.good}</b><span>😋 iyi meyve</span></div>
    <div><b>${s.poison + s.rotten}</b><span>🤢 zehir/çürük</span></div>
    <div><b>${s.escapes}</b><span>⚡ kaçış</span></div>
    <div><b>${s.hits}</b><span>🥿 isabet</span></div>`;
  $('sum-table').innerHTML = `<tr><th>Koku</th><th>Başta</th><th>Şimdi</th><th>Değişim</th></tr>${rows}`;
  $('sum-lesson').innerHTML = lesson;
  $('sum-continue').textContent = exhausted ? '🔋 Aynı sinekle devam (hafıza korunur)' : '▶ Devam et';
  $('summary').classList.add('open');
  $('sum-continue').focus();
}

function closeSummary() {
  $('summary').classList.remove('open');
  summaryOpen = false;
  running = true;
  last = performance.now();
}

$('sum-continue').addEventListener('click', () => {
  if (world.fly.energy <= 0) {
    world.fly.energy = 60;
    log('🔋 Sinek dinlendi (+60 enerji). Hafızası korunuyor.');
  }
  closeSummary();
});
$('sum-new').addEventListener('click', () => { resetFly(); closeSummary(); });
$('summary-btn').addEventListener('click', () => { if (!$('intro') && !summaryOpen) openSummary(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && summaryOpen) closeSummary(); });

function seedFruits() {
  for (const t of ['muz', 'elma', 'cilek', 'muz', 'mersin', 'mersin', 'curuk']) world.randomFruit(t);
}
seedFruits();

function setMap(name, announce = true) {
  currentMap = name;
  world.setMap(name);
  applyLesions();             // ortam parametreleri + açık lezyonlar
  applyMapVisuals(name);
  document.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('on', b.dataset.map === name));
  $('map').value = name;
  if ($('map-desc')) $('map-desc').textContent = MAP_DESC[name];
  const url = new URL(location.href);
  url.searchParams.set('harita', name);
  history.replaceState(null, '', url);
  if (announce) log(`${MAPS[name].emoji} <b>${MAPS[name].label}</b>: ${MAP_DESC[name]} <i>(hafıza korunur)</i>`);
}
$('map').addEventListener('change', (e) => setMap(e.target.value));
document.querySelectorAll('[data-map]').forEach((b) => b.addEventListener('click', () => setMap(b.dataset.map, false)));
setMap(currentMap, false);

let autoFruitT = 0;
let autoThrowT = 6;
function autoPlay(dt) {
  if (!auto) return;
  autoFruitT -= dt;
  autoThrowT -= dt;
  if (autoFruitT <= 0) {
    autoFruitT = 1.5;
    world.autoFruits(Math.random);
  }
  if (autoThrowT <= 0) {
    autoThrowT = 5 + Math.random() * 5;
    if (world.fly.mode === 'fly') world.throwObstacle();
  }
}

// ----------------------------------------------------------------------------
// Döngü
// ----------------------------------------------------------------------------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  brainView.resize();
}
addEventListener('resize', resize);
resize();

let running = false;
let acc = 0;
let last = performance.now();
let prefT = 0;
const lastFly = new THREE.Vector3().copy(toV3(world.fly.x, world.fly.y, world.fly.h));
controls.target.copy(lastFly);

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      autoPlay(STEP);
      handleEvents(world.step(STEP));
      acc -= STEP;
      n++;
    }
    if (world.lastOut) updatePanel(world.lastOut.panel);
    prefT -= dt;
    if (prefT <= 0) { prefT = 0.5; updatePrefs(); }
    const s = world.stats;
    $('s-good').textContent = s.good;
    $('s-poison').textContent = s.poison + s.rotten;
    $('s-escapes').textContent = s.escapes;
    $('s-hits').textContent = s.hits;
    $('energy').style.width = `${world.fly.energy}%`;
    if (world.fly.energy <= 0 && !summaryOpen) openSummary(true);
  }
  syncMeshes();

  // Sinek
  const f = world.fly;
  const t = now / 1000;
  const p = toV3(f.x, f.y, f.h);
  flyMesh.position.copy(p);
  flyMesh.rotation.y = f.heading;
  const { body, wings } = flyMesh.userData;
  const flying = f.mode !== 'eat';
  body.rotation.z = f.mode === 'escape' ? 0.5 : flying ? 0.08 : 0;
  body.rotation.x = f.mode === 'stunned' ? Math.sin(t * 20) * 0.4 : 0;
  for (const w of wings) {
    const flap = flying ? Math.sin(t * 70) * 0.9 : 0.15;
    w.rotation.x = w.userData.side * (0.25 + flap);
    w.rotation.y = w.userData.side * (flying ? 0.15 : 0.55);
  }
  flyShadowRing.position.set(p.x, 0.02, p.z);
  flyShadowRing.scale.setScalar(Math.max(0.4, 1.3 - f.h * 0.35));

  // Meyveler: belirme animasyonu ve koku bulutları
  for (const { mesh, plume, born } of fruitMeshes.values()) {
    const age = (now - born) / 1000;
    mesh.scale.setScalar(Math.min(1, age * 3));
    plume.visible = showPlumes;
    if (showPlumes) {
      const arr = plume.geometry.attributes.position.array;
      plume.userData.seeds.forEach(([a, ang, r], i) => {
        const ph = (t * 0.25 + a) % 1;
        const rad = 0.2 + ph * 2.2 * (0.5 + r);
        arr[i * 3] = Math.cos(ang + t * 0.15) * rad;
        arr[i * 3 + 1] = 0.3 + ph * 1.6;
        arr[i * 3 + 2] = Math.sin(ang + t * 0.15) * rad;
      });
      plume.geometry.attributes.position.needsUpdate = true;
      plume.material.opacity = currentMap === 'gece' ? 0.6 : 0.35;
    }
  }

  // Harita animasyonları
  if (currentMap === 'gece') {
    const arr = fireflies.geometry.attributes.position.array;
    fireflies.userData.seeds.forEach(([x, z, h, ph], i) => {
      arr[i * 3] = x + Math.sin(t * 0.3 + ph) * 1.5;
      arr[i * 3 + 1] = h + Math.sin(t * 0.7 + ph * 2) * 0.3;
      arr[i * 3 + 2] = z + Math.cos(t * 0.25 + ph) * 1.5;
    });
    fireflies.geometry.attributes.position.needsUpdate = true;
    fireflies.material.opacity = 0.55 + 0.45 * Math.sin(t * 3);
    lantern.position.set(p.x - 1.5, p.y + 2.5, p.z + 1.5);
  }
  if (currentMap === 'sicak') {
    rockMat.emissiveIntensity = 0.3 + 0.12 * Math.sin(t * 2.2);
    for (const obj of hotGroup.children) {
      if (!obj.isPoints) continue;
      const arr = obj.geometry.attributes.position.array;
      obj.userData.seeds.forEach(([a, ang, r], i) => {
        const ph = (t * 0.35 + a) % 1;
        const rad = r * obj.userData.r * 0.8;
        arr[i * 3] = Math.cos(ang) * rad + Math.sin(t * 3 + i) * 0.05;
        arr[i * 3 + 1] = 0.2 + ph * 2.2;
        arr[i * 3 + 2] = Math.sin(ang) * rad;
      });
      obj.geometry.attributes.position.needsUpdate = true;
    }
  }

  // Kamera: sineği takip et (kullanıcı yine de etrafında döndürebilir)
  if (followCam) {
    const delta = p.clone().sub(lastFly).multiplyScalar(0.12);
    lastFly.add(delta);
    controls.target.add(delta);
    camera.position.add(delta);
  }
  // Kamera çalıların içine girmesin: arena içinde ve yerden yukarıda kal
  const camR = Math.hypot(camera.position.x, camera.position.z);
  const maxR = world.p.arena - 0.5;
  if (camR > maxR) {
    const k = maxR / camR;
    const nx = camera.position.x * k, nz = camera.position.z * k;
    camera.position.y += (camR - maxR) * 0.6;   // dışarı itilen kadar yukarı kaldır
    camera.position.x = nx;
    camera.position.z = nz;
  }
  camera.position.y = Math.max(camera.position.y, 1.2);
  if (shake > 0) {
    shake -= dt;
    camera.position.x += (Math.random() - 0.5) * shake * 0.3;
    camera.position.y += (Math.random() - 0.5) * shake * 0.3;
  }
  controls.update();
  renderer.render(scene, camera);

  const act = { AL: hemiAct.AL, LH: hemiAct.LH, MB: hemiAct.MB, LO: hemiAct.LO, LOP: hemiAct.LO.map((v) => v * 0.7),
    PVLP: hemiAct.GF.map((v, side) => Math.max(v, hemiAct.LO[side] * 0.5)) };
  if ($('brain3d').clientWidth > 0) brainView.render(t, act);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('start').disabled = false;
$('start').textContent = 'Başla';
$('start').addEventListener('click', () => {
  $('intro').remove();
  naivePrefs = snapshotPrefs();
  running = true;
  last = performance.now();
  log('🪰 Sinek uyandı. Kokuları izliyor…');
});
