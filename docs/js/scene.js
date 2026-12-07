// Three.js sahnesi: ışıklar, zemin, arena kenarı ve haritaya özgü görseller
// (gece: ay, yıldızlar, ateş böcekleri; sıcak: kızgın taşlar).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { dotTexture } from './models.js';

// Dünya (x, y) düzlemi → Three (x, h, -y). Yön: rotation.y = heading.
export const toV3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);

const MAP_LOOK = {
  gunduz: { bg: '#9fd3f5', fog: [35, 80], hemi: ['#dff1ff', '#4f7a3a', 1.1], sun: ['#fff3dc', 2.2, [12, 22, 8]],
            ground: '#ffffff', exposure: 1.0, night: false },
  gece:   { bg: '#0a1028', fog: [18, 60], hemi: ['#4a5d9a', '#0d1a10', 0.35], sun: ['#9fb4ff', 0.7, [-15, 25, -10]],
            ground: '#8494b8', exposure: 0.95, night: true },
  sicak:  { bg: '#f3dcae', fog: [28, 75], hemi: ['#fff1d0', '#a08b4a', 1.25], sun: ['#fff0c8', 3.3, [4, 30, 3]],
            ground: '#f0dc9a', exposure: 1.05, night: false },
};

/** Ana sahneyi kurar. arena: arena yarıçapı (dünya birimi). */
export function createStage(canvas, arena) {
  // Dokunmatik cihazlarda (telefon/tablet) çözünürlük ve gölge ayrıntısı biraz düşük: GPU yükü azalır,
  // küçük ekranda fark edilmez.
  const touch = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fd3f5');
  scene.fog = new THREE.Fog('#9fd3f5', 35, 80);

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
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 70 });
  scene.add(sun);

  // Zemin: hafif dalgalı renkli çimen
  let groundMat;
  {
    const R = arena + 22;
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
      const r = arena + 1.5 + Math.random() * 2.5;
      const s = 0.9 + Math.random() * 1.4;
      m.compose(new THREE.Vector3(r * Math.cos(a), s * 0.5, r * Math.sin(a)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)),
        new THREE.Vector3(s, s * (0.7 + Math.random() * 0.4), s));
      bush.setMatrixAt(i, m);
    }
    bush.castShadow = true;
    scene.add(bush);
  }

  // Gece: yıldızlar, ay, ateş böcekleri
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

  // Sıcak: kızgın taşlar ve ısı parıltısı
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

  function buildHotStones(hotSpots) {
    hotGroup.clear();
    for (const spot of hotSpots) {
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

  /** Haritanın ışık, sis ve gökyüzü görünümünü uygular. */
  function applyLook(name) {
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
  }

  /** Haritaya özgü animasyonlar. flyPos: sineğin Three konumu (gece feneri onu izler). */
  function animate(t, map, flyPos) {
    if (map === 'gece') {
      const arr = fireflies.geometry.attributes.position.array;
      fireflies.userData.seeds.forEach(([x, z, h, ph], i) => {
        arr[i * 3] = x + Math.sin(t * 0.3 + ph) * 1.5;
        arr[i * 3 + 1] = h + Math.sin(t * 0.7 + ph * 2) * 0.3;
        arr[i * 3 + 2] = z + Math.cos(t * 0.25 + ph) * 1.5;
      });
      fireflies.geometry.attributes.position.needsUpdate = true;
      fireflies.material.opacity = 0.55 + 0.45 * Math.sin(t * 3);
      lantern.position.set(flyPos.x - 1.5, flyPos.y + 2.5, flyPos.z + 1.5);
    }
    if (map === 'sicak') {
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
  }

  /** Kamera çalıların içine girmesin: arena içinde ve yerden yukarıda kal. */
  function clampCamera() {
    const camR = Math.hypot(camera.position.x, camera.position.z);
    const maxR = arena - 0.5;
    if (camR > maxR) {
      const k = maxR / camR;
      const nx = camera.position.x * k, nz = camera.position.z * k;
      camera.position.y += (camR - maxR) * 0.6;   // dışarı itilen kadar yukarı kaldır
      camera.position.x = nx;
      camera.position.z = nz;
    }
    camera.position.y = Math.max(camera.position.y, 1.2);
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }

  return { renderer, scene, camera, controls, buildHotStones, applyLook, animate, clampCamera, resize };
}
