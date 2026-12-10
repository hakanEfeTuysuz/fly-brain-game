// Oyunun giriş noktası: veriyi yükler, beyni ve dünyayı kurar, kullanıcı etkileşimini ve döngüyü yönetir.
// Beyin modeli (brain.js) ve dünya (world.js) grafikten bağımsızdır; burada yalnızca çizilir.
//   scene.js      Three.js sahnesi ve harita görselleri      models.js   sinek, meyve, terlik modelleri
//   brainview.js  mini beyin (iki yarıküre)                  panel.js    aktivite çubukları, tercihler, günlük
//   summary.js    oyun özeti / ne öğrendi                    autoplay.js otomatik mod (testlerle ortak)
//   audio.js      sesler (Web Audio ile üretilir; kanat vızıltısı gerçek kanat çırpma frekansında)
//   missions.js   görevler (deneyler): oyunun hedefi, ★ yıldızlar
import * as THREE from 'three';
import { FlyBrain, ENVIRONMENTS, withOdors } from './brain.js';
import { World, FRUITS, MAPS } from './world.js';
import { createStage, toV3 } from './scene.js';
import { makeFruit, makePlume, makeFly, makeSlipper, animatePlume, poseFly } from './models.js';
import { createBrainView } from './brainview.js';
import { createPanel, log, floatText } from './panel.js';
import { PREF_ORDER, snapshotPrefs, fillSummary } from './summary.js';
import { AutoPlay, seedFruits } from './autoplay.js';
import { Sound } from './audio.js';
import { Missions } from './missions.js';

const STEP = 1 / 30;            // beyin/dünya adımı (s)
const $ = (id) => document.getElementById(id);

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
    brainView: () => brainView, sound: () => sound, THREE };
}
const BRAIN_DEFAULTS = { ...brain.p };
// Yalnızca bilinen harita adları kabul edilir (Object.hasOwn: ?harita=constructor gibi değerler geçmez).
const askedMap = new URLSearchParams(location.search).get('harita');
let currentMap = askedMap && Object.hasOwn(MAPS, askedMap) ? askedMap : 'gunduz';
let world = new World(brain, { seed: (Math.random() * 1e9) | 0, map: currentMap });
Object.assign(brain.p, ENVIRONMENTS[currentMap]);

// ----------------------------------------------------------------------------
// Sahne ve modeller
// ----------------------------------------------------------------------------
const canvas = $('scene');
const stage = createStage(canvas, world.p.arena);
const { scene, camera, controls, renderer } = stage;

const MAP_DESC = {
  gunduz: 'Görme ve koku tam. Klasik bahçe.',
  gece: 'Az ışık: LC4/LPLC2 sinyali zayıf (%60), gürültülü ve yavaş → Giant Fiber terliği geç fark eder. Koku aynı kalır; sinek yönünü kokuyla bulur ve gündüz hayvanı olduğu için yavaşlar.',
  sicak: 'Kızgın taşlar VP2 sıcak nöronlarını uyarır → Lateral Horn: uzak dur. Meyveler ~40 sn\'de çürür (koku geosmine döner). Sıcakta metabolizma hızlanır, enerji çabuk biter.',
};

function applyMapVisuals(name) {
  stage.applyLook(name);
  for (const m of fruitMeshes.values()) {
    m.plume.material.blending = name === 'gece' ? THREE.AdditiveBlending : THREE.NormalBlending;
  }
  stage.buildHotStones(world.hotSpots);
  $('map-badge').textContent = `${MAPS[name].emoji} ${MAPS[name].label}`;
  $('map-badge').title = MAP_DESC[name];
}

const flyMesh = makeFly();
scene.add(flyMesh);
const flyShadowRing = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20),
  new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false }));
flyShadowRing.rotation.x = -Math.PI / 2;
flyShadowRing.position.y = 0.02;
scene.add(flyShadowRing);

const fruitMeshes = new Map();   // id -> { mesh, plume, type, born }
const obstacleMeshes = new Map();

/** Dünyadaki meyve ve terlikleri sahneyle eşitler. */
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
    if (!m) { m = makeSlipper(); scene.add(m); obstacleMeshes.set(o.id, m); sound.play('throw'); }
    m.position.copy(toV3(o.x, o.y, o.h));
    m.rotation.set(o.spin * 0.7, o.spin, 0);
  }
}

// ----------------------------------------------------------------------------
// Beyin paneli
// ----------------------------------------------------------------------------
const brainView = createBrainView($('brain3d'), regionData);
const panel = createPanel();
const sound = new Sound();

// ----------------------------------------------------------------------------
// Görevler (deneyler): sırayla açılır, her biri bir ★. Yalnızca oyuncu kendisi oynarken ilerler.
// ----------------------------------------------------------------------------
let storage = null;
try { storage = globalThis.localStorage ?? null; } catch { /* gizli pencere vb.: ilerleme kaydedilmez */ }
const missions = new Missions(storage);
const activeLesions = new Set();
let prefNow = null;            // son ölçülen koku tercihleri (panel her 0,5 sn günceller)
const missionCtx = {
  get map() { return currentMap; },
  lesions: activeLesions,
  pref: (odor) => prefNow?.[odor] ?? brain.preference(odor).total,
};

function renderMission() {
  const v = missions.view(missionCtx);
  $('m-stars').textContent = '★'.repeat(v.stars) + '☆'.repeat(v.total - v.stars);
  $('m-stars').title = `${v.stars} / ${v.total} deney tamamlandı`;
  $('m-reset').hidden = Boolean(v.mission);
  if (!v.mission) {
    $('m-title').textContent = '🏆 Tüm deneyler tamam!';
    $('m-goal').textContent = 'Sinek beyninin temel devrelerini kendi deneylerinle gördün. Serbestçe oynamaya devam edebilirsin.';
    $('m-status').textContent = '';
    $('m-auto').hidden = true;
    return;
  }
  $('m-title').textContent = `🎯 Deney ${v.index + 1}/${v.total}: ${v.mission.emoji} ${v.mission.title}`;
  $('m-goal').textContent = v.mission.goal;
  $('m-status').textContent = v.text;
  $('m-auto').hidden = !auto;
}

function checkMission(events) {
  const m = missions.update(events, missionCtx, !auto);
  if (!m) return;
  sound.play('mission');
  float(`★ ${m.title}`, flyPos3(), '#ffd75e');
  log(`★ <b>Deney tamam: ${m.title}</b> — ${m.done}`);
  $('mission').classList.remove('flash');
  void $('mission').offsetWidth;
  $('mission').classList.add('flash');
  renderMission();
}
$('m-auto-off').addEventListener('click', () => { if (auto) $('auto').click(); });
$('m-reset').addEventListener('click', () => { missions.reset(); renderMission(); });

// ----------------------------------------------------------------------------
// Olaylar
// ----------------------------------------------------------------------------
const flyPos3 = () => toV3(world.fly.x, world.fly.y, world.fly.h + 0.3);
const float = (text, pos3, color) => floatText(text, pos3, camera, color);
let shake = 0;

function handleEvents(events) {
  for (const e of events) {
    sound.play(e.type, e);
    if (e.type === 'escape') {
      const side = e.side > 0 ? 'sağdan' : 'soldan';
      const to = e.side > 0 ? 'sola' : 'sağa';
      log(`⚡ <b>Giant Fiber ateşledi</b> — ${side} gelen terlik için ${to} sıçradı`);
      float('⚡ Giant Fiber!', flyPos3(), '#ffc83d');
      $('brain').classList.remove('gf-flash');
      void $('brain').offsetWidth;
      $('brain').classList.add('gf-flash');
    } else if (e.type === 'hit') {
      log('💥 Terlik isabet etti (−15 enerji)');
      float('💥 Pat!', flyPos3(), '#ff4d6d');
      shake = 0.5;
    } else if (e.type === 'dodged') {
      log('✓ Terlik ıskaladı');
    } else if (e.type === 'land') {
      const f = FRUITS[e.fruit.type];
      log(`${f.emoji} ${f.label} kokusunu izleyip üstüne kondu`);
    } else if (e.type === 'rot') {
      const f = FRUITS[e.from];
      log(`🥵 Sıcakta ${f.label.toLowerCase()} çürüdü → kokusu geosmine döndü, artık <b>itici</b>`);
      float('🥵 çürüdü', toV3(e.fruit.x, e.fruit.y, 0.9), '#c8a24a');
    } else if (e.type === 'burn') {
      log('🔥 Kızgın taşın üstünden geçti (enerji yanıyor)');
      float('🔥', flyPos3(), '#ff6b35');
    } else if (e.type === 'eat') {
      const f = FRUITS[e.fruit.type];
      if (e.taste === 'reward') {
        log(`😋 ${f.label} yedi → <b>ödül dopamini (PAM)</b>: bu koku daha çekici`);
        float('+25 😋', flyPos3(), '#3ddc6e');
      } else {
        log(`🤢 ${f.label}! → <b>ceza dopamini (PPL1)</b>: Mushroom Body bu kokudan kaçınmayı öğreniyor`);
        float('🤢 Zehir!', flyPos3(), '#ff4d6d');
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
const autoPlay = new AutoPlay();

document.querySelectorAll('[data-fruit]').forEach((b) => b.addEventListener('click', () => {
  selectedFruit = b.dataset.fruit;
  document.querySelectorAll('[data-fruit]').forEach((x) => x.classList.toggle('on', x === b));
}));

const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let downAt = null;
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  // Dokunmada parmak biraz kayar: eşik dokunmatikte daha geniş (daha fazlası kamerayı döndürmektir)
  const slop = e.pointerType === 'touch' ? 12 : 6;
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > slop) return;
  const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
  if (!hit) return;
  const x = hit.x, y = -hit.z;
  if (Math.hypot(x, y) > world.p.arena - 0.5) return;
  world.addFruit(selectedFruit, x, y);
  sound.play('drop');
});

function throwSlipper() {
  world.throwObstacle();
}
$('throw').addEventListener('click', throwSlipper);
// Klavye: Boşluk = terlik at, 1–5 = meyve seç
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (summaryOpen || $('intro')) return;   // özet/giriş ekranı açıkken oyun tuşları çalışmaz
  if (e.code === 'Space') { e.preventDefault(); throwSlipper(); return; }
  const i = Number(e.key) - 1;
  if (i >= 0 && i < PREF_ORDER.length) document.querySelector(`[data-fruit="${PREF_ORDER[i]}"]`)?.click();
  if (e.key === 'm' || e.key === 'M') toggleSound();
});
function showSound() {
  $('sound').textContent = sound.enabled ? '🔊' : '🔇';
  $('sound').setAttribute('aria-pressed', String(!sound.enabled));
}
function toggleSound() {
  sound.setEnabled(!sound.enabled);
  showSound();
}
$('sound').addEventListener('click', toggleSound);
showSound();
$('auto').addEventListener('click', () => {
  auto = !auto;
  $('auto').classList.toggle('on', auto);
  renderMission();
});
$('cam').addEventListener('click', () => {
  followCam = !followCam;
  $('cam').textContent = followCam ? '🎥 Takip' : '🎥 Serbest';
});
$('brain-toggle').addEventListener('click', () => { $('brain').classList.toggle('open'); brainView.resize(); });
// Beyin paneli ve lezyon menüsü kontrol çubuğunun hemen üstünde dursun: çubuğun yüksekliği ekran
// genişliğine göre 1–3 satır olur, CSS bunu --toolbar-h değişkeninden okur.
// Telefonda beyin paneli, skor/görev kutusunun (#hud) da altında kalır: onun yüksekliği --hud-h.
const panelSizes = new ResizeObserver(() => {
  document.documentElement.style.setProperty('--toolbar-h', `${$('toolbar').offsetHeight}px`);
  document.documentElement.style.setProperty('--hud-h', `${$('hud').offsetHeight}px`);
  brainView.resize();
});
panelSizes.observe($('toolbar'));
panelSizes.observe($('hud'));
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
  activeLesions.clear();
  document.querySelectorAll('[data-lesion]').forEach((cb) => {
    if (cb.checked) { Object.assign(brain.p, LESIONS[cb.dataset.lesion]); activeLesions.add(cb.dataset.lesion); }
  });
  $('lesion-btn').classList.toggle('on', activeLesions.size > 0);
  renderMission();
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
  stage.buildHotStones(world.hotSpots);
  seedFruits(world);
  $('log').innerHTML = '';
  naivePrefs = snapshotPrefs(brain);
  prefNow = null;
  log('↺ Yeni sinek: hafızası boş, doğuştan tercihleri aynı');
}

// ----------------------------------------------------------------------------
// Özet / bitkinlik ekranı: oyunda ne oldu, beyin ne öğrendi?
// ----------------------------------------------------------------------------
let naivePrefs = null;   // sineğin oyuna başladığı andaki tercihleri (öğrenmeyi ölçmek için)
let summaryOpen = false;

function openSummary(exhausted) {
  running = false;
  summaryOpen = true;
  fillSummary({ exhausted, stats: world.stats, seconds: world.time, naive: naivePrefs, now: snapshotPrefs(brain) });
  const v = missions.view(missionCtx);
  $('sum-missions').textContent = `Deneyler: ${'★'.repeat(v.stars)}${'☆'.repeat(v.total - v.stars)} (${v.stars}/${v.total})`
    + (v.mission ? ` · sıradaki: ${v.mission.emoji} ${v.mission.title}` : ' · hepsi tamam 🏆');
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

seedFruits(world);

function setMap(name, announce = true) {
  currentMap = name;
  world.setMap(name);
  sound.setMap(name);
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

// ----------------------------------------------------------------------------
// Döngü
// ----------------------------------------------------------------------------
function resize() {
  stage.resize();
  brainView.resize();
}
addEventListener('resize', resize);
resize();

let running = false;
let acc = 0;
let stepCost = 5;            // bir beyin+dünya adımının bu cihazdaki ortalama süresi (ms)
let last = performance.now();
let prefT = 0;
const lastFly = new THREE.Vector3().copy(toV3(world.fly.x, world.fly.y, world.fly.h));
controls.target.copy(lastFly);

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) {
    acc += dt;
    // Kare başına beyin adımı sayısı, adımın bu cihazdaki süresine göre sınırlanır (~22 ms bütçe).
    // Yavaş cihazda (ör. telefonda adım 30 ms) geride kalan adımlar telafi edilmeye çalışılmaz:
    // simülasyon biraz ağır çekimde akar ama görüntü akıcı kalır (aksi halde kare hızı ~10'a düşüyordu).
    const maxSteps = Math.max(1, Math.min(5, Math.floor(22 / stepCost)));
    let n = 0;
    while (acc >= STEP && n < maxSteps) {
      const t0 = performance.now();
      if (auto) autoPlay.step(world, STEP);
      const events = world.step(STEP);
      handleEvents(events);
      checkMission(events);
      stepCost += (performance.now() - t0 - stepCost) * 0.1;
      acc -= STEP;
      n++;
    }
    if (acc > STEP) acc = STEP;
    if (world.lastOut) panel.update(world.lastOut.panel, brain.p.gfTheta);
    prefT -= dt;
    if (prefT <= 0) { prefT = 0.5; prefNow = panel.updatePrefs(brain); renderMission(); }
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
  poseFly(flyMesh, f.mode, t);
  flyShadowRing.position.set(p.x, 0.02, p.z);
  flyShadowRing.scale.setScalar(Math.max(0.4, 1.3 - f.h * 0.35));

  // Meyveler: belirme animasyonu ve koku bulutları
  for (const { mesh, plume, born } of fruitMeshes.values()) {
    mesh.scale.setScalar(Math.min(1, ((now - born) / 1000) * 3));
    animatePlume(plume, t, currentMap === 'gece');
  }
  stage.animate(t, currentMap, p);

  // Kamera: sineği takip et (kullanıcı yine de etrafında döndürebilir)
  if (followCam) {
    const delta = p.clone().sub(lastFly).multiplyScalar(0.12);
    lastFly.add(delta);
    controls.target.add(delta);
    camera.position.add(delta);
  }
  stage.clampCamera();
  if (shake > 0) {
    shake -= dt;
    camera.position.x += (Math.random() - 0.5) * shake * 0.3;
    camera.position.y += (Math.random() - 0.5) * shake * 0.3;
  }
  controls.update();
  renderer.render(scene, camera);
  sound.update(f, camera.position.distanceTo(p), p.clone().project(camera).x, running);

  if ($('brain3d').clientWidth > 0) brainView.render(t, panel.brainAct());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('start').disabled = false;
$('start').textContent = 'Başla';
$('start').addEventListener('click', () => {
  $('intro').remove();
  sound.start();
  naivePrefs = snapshotPrefs(brain);
  running = true;
  last = performance.now();
  log('🪰 Sinek uyandı. Kokuları izliyor…');
});
