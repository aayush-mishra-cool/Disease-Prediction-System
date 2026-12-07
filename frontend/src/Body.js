// Procedural anatomy model built from three.js primitives. Every mesh carries
// userData.part (an id in PARTS) and userData.sys (a mesh system used by VIEW).
// To use a real model instead, see loadGlb() at the bottom and README-3D.md.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function striated(base, line) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 64, 256);
  for (let x = 0; x < 64; x += 3) {
    g.strokeStyle = line; g.globalAlpha = 0.25 + Math.random() * 0.35;
    g.lineWidth = 1 + Math.random();
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + Math.random() * 4 - 2, 256); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o });
}

export function buildBody() {
  const root = new THREE.Group();
  const add = (mesh, part, sys) => { mesh.userData = { part, sys }; mesh.castShadow = false; root.add(mesh); return mesh; };
  const seg = (a, b, r, m, part, sys, rb) => {
    const len = a.distanceTo(b);
    const geo = new THREE.CapsuleGeometry(r, Math.max(len - r * 2, 0.001), 6, 14);
    if (rb) geo.scale(1, 1, rb);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    return add(mesh, part, sys);
  };
  const blob = (p, s, m, part, sys, seg = 24) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, seg, seg), m);
    mesh.position.set(...p); mesh.scale.set(...s);
    return add(mesh, part, sys);
  };
  const tube = (pts, r, m, part, sys) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
    return add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, pts.length * 10), r, 8), m), part, sys);
  };
  const both = (fn) => { fn(1); fn(-1); };

  // Joint landmarks (x is the body's left/right)
  const J = {
    shoulder: (s) => V(0.19 * s, 1.44, 0), elbow: (s) => V(0.25 * s, 1.15, -0.01), wrist: (s) => V(0.29 * s, 0.9, 0.04),
    hip: (s) => V(0.095 * s, 0.93, 0), knee: (s) => V(0.1 * s, 0.5, 0.01), ankle: (s) => V(0.1 * s, 0.08, -0.01),
  };

  // ---------- materials
  const bone = mat('#e8e0cc', { roughness: 0.7 });
  const muscleTex = striated('#a8323a', '#5e1018');
  const muscle = mat('#c8505a', { map: muscleTex, roughness: 0.6 });
  const nerve = mat('#f2c94c', { emissive: '#7a5a00', emissiveIntensity: 0.35 });
  const artery = mat('#d63a3a', { emissive: '#4a0000', emissiveIntensity: 0.3 });
  const vein = mat('#3d6fd6', { emissive: '#001a4a', emissiveIntensity: 0.3 });
  const lymphM = mat('#5fd38a', { emissive: '#0a3a1a', emissiveIntensity: 0.4 });

  // ---------- skin (translucent shell)
  const skin = new THREE.MeshPhysicalMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.08, roughness: 0.2, depthWrite: false, side: THREE.FrontSide });
  blob([0, 1.67, 0], [0.105, 0.125, 0.115], skin, 'skin', 'skin');
  seg(V(0, 1.5, 0), V(0, 1.58, 0), 0.055, skin, 'skin', 'skin');
  seg(V(0, 1.0, 0), V(0, 1.4, 0), 0.165, skin, 'skin', 'skin', 0.62);
  both((s) => { seg(J.shoulder(s), J.elbow(s), 0.048, skin, 'skin', 'skin'); seg(J.elbow(s), J.wrist(s), 0.04, skin, 'skin', 'skin');
    seg(J.hip(s), J.knee(s), 0.075, skin, 'skin', 'skin'); seg(J.knee(s), J.ankle(s), 0.055, skin, 'skin', 'skin'); });

  // ---------- skeleton
  blob([0, 1.685, -0.005], [0.085, 0.1, 0.098], bone, 'bones', 'skeletal');
  blob([0, 1.6, 0.03], [0.06, 0.035, 0.06], bone, 'bones', 'skeletal'); // jaw
  for (let i = 0; i < 24; i++) {
    const y = 1.56 - i * 0.025;
    const z = -0.045 - Math.sin((i / 24) * Math.PI) * 0.025;
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.014 + i * 0.0006, 0.014 + i * 0.0006, 0.017, 10), bone);
    v.position.set(0, y, z); add(v, 'spine', 'skeletal');
  }
  for (let i = 0; i < 10; i++) {
    const y = 1.42 - i * 0.033, r = 0.1 + Math.sin(Math.min(i, 7) / 7 * Math.PI * 0.6) * 0.045;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0065, 6, 40, Math.PI * (i < 7 ? 1.75 : 1.45)), bone);
    rib.rotation.set(Math.PI / 2 + 0.25, 0, -Math.PI / 2 + Math.PI * (i < 7 ? 0.875 : 0.725) - Math.PI);
    rib.scale.set(1, 0.72, 1); rib.position.set(0, y, -0.01); add(rib, 'ribs', 'skeletal');
  }
  seg(V(0, 1.4, 0.085), V(0, 1.24, 0.09), 0.012, bone, 'ribs', 'skeletal'); // sternum
  both((s) => {
    seg(V(0.02 * s, 1.455, 0.05), J.shoulder(s).clone().add(V(0, 0.01, 0)), 0.01, bone, 'bones', 'skeletal'); // clavicle
    seg(J.shoulder(s), J.elbow(s), 0.014, bone, 'bones', 'skeletal');
    seg(J.elbow(s), J.wrist(s), 0.011, bone, 'bones', 'skeletal');
    seg(J.hip(s), J.knee(s), 0.02, bone, 'bones', 'skeletal');
    seg(J.knee(s), J.ankle(s), 0.017, bone, 'bones', 'skeletal');
    seg(J.ankle(s), J.ankle(s).clone().add(V(0, -0.05, 0.13)), 0.02, bone, 'bones', 'skeletal'); // foot
    blob(J.wrist(s).clone().add(V(0.01 * s, -0.06, 0)).toArray(), [0.03, 0.06, 0.014], bone, 'bones', 'skeletal');
    for (const k of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) {
      const j = blob(J[k](s).toArray(), [0.026, 0.026, 0.026], mat('#f4efe2', { roughness: 0.4 }), 'joints', 'skeletal', 14);
      j.userData.joint = true;
    }
    const ilium = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14, 0, Math.PI), bone);
    ilium.scale.set(0.085, 0.07, 0.03); ilium.position.set(0.075 * s, 0.98, -0.01); ilium.rotation.y = s > 0 ? -0.6 : Math.PI + 0.6;
    add(ilium, 'pelvis', 'skeletal');
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 30), bone);
  ring.rotation.x = Math.PI / 2 - 0.4; ring.position.set(0, 0.92, 0.0); add(ring, 'pelvis', 'skeletal');

  // ---------- muscles (sheets over bones)
  const ms = (a, b, r, part = 'muscles', rb = 0.8) => { const m = seg(a, b, r, muscle, part, 'muscular', rb); return m; };
  both((s) => {
    ms(V(0.07 * s, 1.38, 0.06), V(0.13 * s, 1.3, 0.07), 0.05, 'muscles', 0.4); // pectoral
    ms(J.shoulder(s).clone().add(V(0.02 * s, 0, 0)), J.shoulder(s).clone().add(V(0.035 * s, -0.12, 0)), 0.04); // deltoid
    ms(J.shoulder(s).clone().add(V(0, -0.05, 0.01)), J.elbow(s), 0.032); // biceps
    ms(J.elbow(s), J.wrist(s), 0.026);
    ms(J.hip(s).clone().add(V(0.01 * s, -0.03, 0.02)), J.knee(s).clone().add(V(0, 0.05, 0.02)), 0.058, 'legMuscles'); // quads
    ms(J.knee(s).clone().add(V(0, -0.03, -0.02)), J.ankle(s).clone().add(V(0, 0.1, -0.01)), 0.042, 'legMuscles'); // calf
    ms(V(0.04 * s, 1.18, 0.07), V(0.04 * s, 0.98, 0.08), 0.04, 'muscles', 0.35); // abs
    ms(V(0.1 * s, 1.25, 0.03), V(0.1 * s, 1.0, 0.05), 0.035, 'muscles', 0.5); // obliques
    ms(V(0.08 * s, 1.4, -0.07), V(0.06 * s, 1.08, -0.09), 0.05, 'muscles', 0.4); // back
    ms(V(0.045 * s, 1.58, 0.065), V(0.04 * s, 1.52, 0.07), 0.018, 'facial'); // cheek/jaw
    blob([0.075 * s, 0.86, -0.07], [0.07, 0.07, 0.05], muscle, 'muscles', 'muscular'); // glutes
  });
  ms(V(0, 1.72, 0.08), V(0, 1.66, 0.09), 0.02, 'facial', 0.4);
  ms(V(-0.03, 1.48, 0.04), V(0.03, 1.55, 0.05), 0.012, 'muscles');

  // ---------- brain + head organs
  const brainM = mat('#f0a6b4', { roughness: 0.75, emissive: '#3a0812', emissiveIntensity: 0.2 });
  both((s) => blob([0.035 * s, 1.715, -0.008], [0.05, 0.06, 0.085], brainM, 'brain', 'brain', 32));
  blob([0, 1.66, -0.06], [0.04, 0.025, 0.03], mat('#d98e9c'), 'brain', 'brain'); // cerebellum
  blob([0, 1.665, 0.0], [0.01, 0.01, 0.01], mat('#ff8a5c', { emissive: '#7a2a00', emissiveIntensity: 0.6 }), 'hypothalamus', 'brain', 12);
  blob([0, 1.648, 0.012], [0.008, 0.008, 0.008], mat('#c77dff', { emissive: '#3a005a', emissiveIntensity: 0.6 }), 'pituitary', 'endocrine', 12);
  both((s) => {
    blob([0.034 * s, 1.685, 0.08], [0.014, 0.014, 0.014], mat('#ffffff', { roughness: 0.2 }), 'eyes', 'sense', 16);
    blob([0.034 * s, 1.685, 0.093], [0.006, 0.006, 0.003], mat('#2a6f97'), 'eyes', 'sense', 10);
    blob([0.092 * s, 1.672, 0.0], [0.012, 0.022, 0.014], mat('#e6b8a2'), 'ears', 'sense', 12);
    tube([[0.02 * s, 1.67, 0.02], [0.05 * s, 1.64, 0.06], [0.06 * s, 1.61, 0.08]], 0.0025, nerve, 'cranialNerves', 'nervous');
    tube([[0.02 * s, 1.67, 0.02], [0.07 * s, 1.67, 0.03], [0.09 * s, 1.67, 0.0]], 0.0025, nerve, 'cranialNerves', 'nervous');
  });

  // ---------- neck
  tube([[0, 1.6, 0.03], [0, 1.54, 0.02], [0, 1.47, 0.0]], 0.012, mat('#e0897a'), 'throat', 'digestive');
  tube([[0, 1.57, 0.045], [0, 1.5, 0.045], [0, 1.42, 0.03]], 0.01, mat('#d7e6ee', { roughness: 0.4 }), 'trachea', 'respiratory');
  both((s) => blob([0.016 * s, 1.5, 0.05], [0.014, 0.02, 0.008], mat('#a77bd6', { emissive: '#2a0a4a', emissiveIntensity: 0.4 }), 'thyroid', 'endocrine', 14));
  both((s) => tube([[0.03 * s, 1.42, 0.02], [0.03 * s, 1.52, 0.03], [0.035 * s, 1.62, 0.02], [0.03 * s, 1.7, 0.0]], 0.0055, artery, 'carotid', 'circulatory'));

  // ---------- chest
  const lungM = mat('#f08fa0', { roughness: 0.8, transparent: true, opacity: 0.92 });
  both((s) => blob([0.06 * s, 1.32, 0.0], [0.055, 0.1, 0.06], lungM, 'lungs', 'respiratory', 28));
  both((s) => tube([[0, 1.42, 0.03], [0.03 * s, 1.37, 0.02], [0.05 * s, 1.33, 0.01]], 0.006, mat('#d7e6ee'), 'lungs', 'respiratory'));
  const heart = blob([0.012, 1.3, 0.04], [0.04, 0.048, 0.038], mat('#c0283a', { roughness: 0.45, emissive: '#400008', emissiveIntensity: 0.4 }), 'heart', 'heart', 28);
  heart.rotation.z = 0.5; heart.userData.beat = true;
  tube([[0.01, 1.34, 0.04], [0.0, 1.39, 0.03], [-0.025, 1.38, 0.0], [-0.02, 1.3, -0.04], [-0.01, 1.0, -0.035]], 0.009, artery, 'arteries', 'circulatory'); // aorta
  const dia = new THREE.Mesh(new THREE.SphereGeometry(0.12, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2.6), mat('#b8485a', { map: muscleTex, side: THREE.DoubleSide }));
  dia.scale.set(1, 0.4, 0.7); dia.position.set(0, 1.19, 0); add(dia, 'diaphragm', 'respiratory');

  // ---------- abdomen
  blob([-0.05, 1.15, 0.03], [0.09, 0.045, 0.06], mat('#8b3a2a', { roughness: 0.5 }), 'liver', 'digestive', 28);
  blob([-0.055, 1.11, 0.07], [0.012, 0.02, 0.012], mat('#5aa84a'), 'gallbladder', 'digestive', 14);
  const stom = blob([0.055, 1.13, 0.04], [0.045, 0.055, 0.035], mat('#e59a7e', { roughness: 0.6 }), 'stomach', 'digestive', 24);
  stom.rotation.z = -0.6;
  seg(V(-0.02, 1.1, 0.0), V(0.08, 1.11, 0.0), 0.012, mat('#f2c27a'), 'pancreas', 'digestive');
  both((s) => {
    blob([0.065 * s, 1.08, -0.05], [0.022, 0.04, 0.018], mat('#9e3a3a', { roughness: 0.45 }), 'kidneys', 'urinary', 20);
    blob([0.06 * s, 1.125, -0.048], [0.014, 0.01, 0.01], mat('#e8b04a', { emissive: '#4a2a00', emissiveIntensity: 0.4 }), 'adrenals', 'endocrine', 12);
    tube([[0.06 * s, 1.05, -0.04], [0.045 * s, 0.97, -0.01], [0.015 * s, 0.9, 0.04]], 0.003, mat('#e8d48a'), 'kidneys', 'urinary');
  });
  const coil = [];
  for (let i = 0; i < 90; i++) { const t = i / 90; const a = t * Math.PI * 9; coil.push([Math.cos(a) * 0.05 * (1 - t * 0.3), 1.05 - t * 0.09 + Math.sin(a * 2) * 0.006, 0.05 + Math.sin(a) * 0.02]); }
  tube(coil, 0.011, mat('#f0b49a', { roughness: 0.6 }), 'smallIntestine', 'digestive');
  tube([[-0.075, 0.93, 0.04], [-0.085, 1.06, 0.04], [-0.04, 1.08, 0.06], [0.04, 1.08, 0.06], [0.085, 1.06, 0.04], [0.08, 0.95, 0.04], [0.03, 0.91, 0.02], [0.0, 0.88, -0.01]], 0.017, mat('#c98a6a', { roughness: 0.6 }), 'largeIntestine', 'digestive');

  // ---------- pelvis organs
  blob([0, 0.895, 0.055], [0.03, 0.026, 0.026], mat('#e8c86a', { roughness: 0.4 }), 'bladder', 'urinary', 18);
  blob([0, 0.92, 0.015], [0.03, 0.022, 0.018], mat('#d8789a'), 'reproductive', 'reproductive', 18);
  both((s) => blob([0.05 * s, 0.93, 0.01], [0.012, 0.01, 0.01], mat('#e6a0bc'), 'reproductive', 'reproductive', 12));

  // ---------- nervous system
  tube([[0, 1.62, -0.03], [0, 1.45, -0.04], [0, 1.25, -0.065], [0, 1.05, -0.06], [0, 0.97, -0.05]], 0.007, nerve, 'spinalCord', 'nervous');
  both((s) => {
    tube([[0, 1.5, -0.04], J.shoulder(s).clone().add(V(0, -0.02, 0)).toArray(), J.elbow(s).clone().add(V(-0.01 * s, 0, 0.015)).toArray(), J.wrist(s).toArray()], 0.0032, nerve, 'nerves', 'nervous');
    tube([[0.01 * s, 0.98, -0.05], [0.07 * s, 0.88, -0.05], J.knee(s).clone().add(V(0, 0.05, -0.04)).toArray(), J.ankle(s).clone().add(V(0, 0.03, -0.02)).toArray()], 0.0045, nerve, 'sciatic', 'nervous');
    for (let i = 0; i < 6; i++) { const y = 1.38 - i * 0.05; tube([[0, y, -0.05], [0.06 * s, y - 0.01, -0.03], [0.12 * s, y - 0.025, 0.02]], 0.0018, nerve, 'nerves', 'nervous'); }
  });

  // ---------- vessels
  both((s) => {
    tube([[-0.01, 1.0, -0.03], [0.06 * s, 0.9, 0.0], J.knee(s).clone().add(V(0.01 * s, 0, 0.0)).toArray(), J.ankle(s).clone().add(V(0.01 * s, 0.02, 0.01)).toArray()], 0.0045, artery, 'arteries', 'circulatory');
    tube([[0.012, 1.0, -0.02], [0.08 * s, 0.9, 0.025], J.knee(s).clone().add(V(-0.012 * s, 0, 0.02)).toArray(), J.ankle(s).clone().add(V(-0.012 * s, 0.03, 0.02)).toArray()], 0.0045, vein, 'veins', 'circulatory');
    tube([[0.02 * s, 1.4, 0.02], J.shoulder(s).toArray(), J.elbow(s).clone().add(V(0, 0, 0.02)).toArray(), J.wrist(s).toArray()], 0.0035, artery, 'arteries', 'circulatory');
    tube([[0.03 * s, 1.42, 0.01], J.shoulder(s).clone().add(V(0, -0.01, 0.02)).toArray(), J.elbow(s).clone().add(V(0.012 * s, 0, 0.03)).toArray(), J.wrist(s).clone().add(V(0.01 * s, 0, 0.01)).toArray()], 0.0035, vein, 'veins', 'circulatory');
    tube([[0.04 * s, 1.42, 0.0], [0.04 * s, 1.55, 0.02], [0.05 * s, 1.66, 0.04]], 0.0045, vein, 'veins', 'circulatory'); // jugular
  });
  tube([[0.02, 1.35, 0.02], [0.02, 1.2, -0.02], [0.015, 1.0, -0.02]], 0.009, vein, 'veins', 'circulatory'); // vena cava

  // ---------- lymph nodes
  const nodes = [[0.04, 1.52, 0.03], [0.05, 1.56, 0.02], [0.15, 1.38, 0.0], [0.08, 0.9, 0.06], [0.0, 1.05, -0.02], [0.03, 1.3, -0.02]];
  for (const [x, y, z] of nodes) for (const s of [1, -1]) blob([x * s, y, z], [0.009, 0.009, 0.009], lymphM, 'lymph', 'lymphatic', 10);
  both((s) => tube([[0.04 * s, 1.52, 0.03], [0.1 * s, 1.44, 0.0], [0.15 * s, 1.38, 0.0]], 0.0015, lymphM, 'lymph', 'lymphatic'));

  root.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (!o.material.emissive) return; } if (o.isMesh) o.userData.baseEmissive = o.material.emissive ? o.material.emissive.clone() : null; });
  return root;
}

// Placeholder slot for a real anatomy model. Drop a GLB at
// static/anatomy/models/anatomy.glb with meshes named after PARTS ids
// (e.g. "heart", "lungs_L") and set MODEL_URL in Scene.jsx. Mesh names are
// mapped to parts by prefix; anything unmatched becomes "skin".
export const GLB_SYSTEM = {
  brain: 'brain', hypothalamus: 'brain', pituitary: 'endocrine', eyes: 'sense', ears: 'sense', facial: 'muscular', cranialNerves: 'nervous',
  throat: 'digestive', trachea: 'respiratory', thyroid: 'endocrine', carotid: 'circulatory', lungs: 'respiratory', heart: 'heart', ribs: 'skeletal',
  diaphragm: 'respiratory', liver: 'digestive', gallbladder: 'digestive', stomach: 'digestive', pancreas: 'digestive', kidneys: 'urinary', adrenals: 'endocrine',
  smallIntestine: 'digestive', largeIntestine: 'digestive', bladder: 'urinary', reproductive: 'reproductive', pelvis: 'skeletal', spine: 'skeletal',
  spinalCord: 'nervous', nerves: 'nervous', sciatic: 'nervous', arteries: 'circulatory', veins: 'circulatory', lymph: 'lymphatic', muscles: 'muscular',
  legMuscles: 'muscular', bones: 'skeletal', joints: 'skeletal', skin: 'skin',
};
export function tagGlb(scene) {
  const ids = Object.keys(GLB_SYSTEM).sort((a, b) => b.length - a.length);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.name.toLowerCase();
    const part = ids.find((id) => n.startsWith(id.toLowerCase())) || 'skin';
    o.material = o.material.clone();
    o.userData = { part, sys: GLB_SYSTEM[part], baseEmissive: o.material.emissive ? o.material.emissive.clone() : null };
  });
  return scene;
}
