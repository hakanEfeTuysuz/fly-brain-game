// 3D modeller: meyveler, koku bulutları, sinek, terlik. Yalnızca görünüş; davranış world.js'te.
import * as THREE from 'three';

// Yuvarlak, yumuşak kenarlı parçacık dokusu (koku bulutları, ateş böcekleri, ısı parıltısı)
export const dotTexture = (() => {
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

export const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });

export function shadowed(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

export function makeFruit(type) {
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

export function makePlume(type) {
  const n = 26;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    map: dotTexture, color: ODOR_COLORS[type], size: 0.3, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  pts.userData.seeds = Array.from({ length: n }, () => [Math.random(), Math.random() * 6.28, Math.random()]);
  return pts;
}

/** Koku bulutu parçacıklarını meyvenin üstünde yükselen bir sarmalda hareket ettirir. */
export function animatePlume(plume, t, night) {
  const arr = plume.geometry.attributes.position.array;
  plume.userData.seeds.forEach(([a, ang, r], i) => {
    const ph = (t * 0.25 + a) % 1;
    const rad = 0.2 + ph * 2.2 * (0.5 + r);
    arr[i * 3] = Math.cos(ang + t * 0.15) * rad;
    arr[i * 3 + 1] = 0.3 + ph * 1.6;
    arr[i * 3 + 2] = Math.sin(ang + t * 0.15) * rad;
  });
  plume.geometry.attributes.position.needsUpdate = true;
  plume.material.opacity = night ? 0.6 : 0.35;
}

export function makeFly() {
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

/** Sineğin duruşu ve kanat çırpışı (mode: 'fly' | 'eat' | 'escape' | 'stunned'). */
export function poseFly(flyMesh, mode, t) {
  const { body, wings } = flyMesh.userData;
  const flying = mode !== 'eat';
  body.rotation.z = mode === 'escape' ? 0.5 : flying ? 0.08 : 0;
  body.rotation.x = mode === 'stunned' ? Math.sin(t * 20) * 0.4 : 0;
  for (const w of wings) {
    const flap = flying ? Math.sin(t * 70) * 0.9 : 0.15;
    w.rotation.x = w.userData.side * (0.25 + flap);
    w.rotation.y = w.userData.side * (flying ? 0.15 : 0.55);
  }
}

export function makeSlipper() {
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
