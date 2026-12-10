// Mini beyin paneli: male CNS bölge yüzeyleri, iki gerçek yarıküre, her biri kendi aktivitesiyle parlar.
import * as THREE from 'three';

export const REGION_STYLE = {
  AL: { color: '#3ddc6e', label: 'Antennal Lobe', desc: 'koku girişi (PN)' },
  LN: { color: '#8be0a4', label: 'Yerel nöronlar', desc: 'Antennal Lobe inhibisyonu' },
  LH: { color: '#ff8a3d', label: 'Lateral Horn', desc: 'doğuştan değerlik' },
  MB: { color: '#ffc83d', label: 'Mushroom Body', desc: 'öğrenme (KC → MBON)' },
  LO: { color: '#c6f43d', label: 'Lobula', desc: 'LC4 / LPLC2' },
  LOP: { color: '#9be35a', label: 'Lobula plate', desc: '' },
  PVLP: { color: '#ff4d6d', label: 'PVLP', desc: 'Giant Fiber girişi' },
};

/** cv: çizim tuvali; regionData: data/regions.json */
export function createBrainView(cv, regionData) {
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
  // regions.json: male CNS (Janelia FlyEM) bölge yüzeyleri, her bölgenin SOL ve SAĞ yarıküresi ayrı
  // ayrı ve aynı sinekten ölçülmüş (aynalama yok). Birim mikron, eksenler: sağ, ön, üst.
  // Three eksenleri: (x, y = üst, z = −ön).
  const mk = (d) => {
    const pos = new Float32Array(d.v.length);
    for (let i = 0; i < d.v.length; i += 3) {
      pos[i] = d.v[i];
      pos[i + 1] = d.v[i + 2];
      pos[i + 2] = -d.v[i + 1];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(d.f);
    g.computeVertexNormals();
    return g;
  };
  if (regionData.brain) {
    group.add(new THREE.Mesh(mk(regionData.brain), new THREE.MeshStandardMaterial({
      color: '#7f9cc4', transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })));
  }
  const meshes = {};   // ad → [sol, sağ]
  for (const [name, sides] of Object.entries(regionData.regions)) {
    const st = REGION_STYLE[name];
    meshes[name] = ['L', 'R'].map((side) => {
      const m = new THREE.Mesh(mk(sides[side]), new THREE.MeshStandardMaterial({ color: st.color, emissive: st.color,
        emissiveIntensity: 0.05, transparent: true, opacity: 0.75, roughness: 0.5 }));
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
}
