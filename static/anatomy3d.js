// 3D anatomy viewer (three.js). A see-through human body with skeleton, organs and
// blood vessels that turns slowly and can be dragged to rotate or scrolled to zoom.
// Symptoms light up their organs (amber); on the result page the camera flies to the
// problem organ, which glows red, and a label points at it.
// If WebGL or three.js is not available, the flat SVG body (body.js) stays on screen.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const panel = document.getElementById('body-panel');
const stage = panel && panel.querySelector('.scan-stage');
if (panel && stage) {
    try { start(); } catch (err) { console.warn('3D body not available:', err); }
}

function start() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvasBox = document.createElement('div');
    canvasBox.className = 'anatomy-canvas';
    stage.appendChild(canvasBox);

    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvasBox.appendChild(renderer.domElement);
    panel.classList.add('is-3d');

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 20);
    camera.position.set(0, 1.0, 3.35);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.95, 0);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 0.7;
    controls.maxDistance = 5;
    controls.autoRotate = !reduce;
    controls.autoRotateSpeed = 1.6;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 2.5;

    scene.add(new THREE.HemisphereLight(0xfff4ea, 0x202830, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(1.5, 2.5, 2.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fe8ff, 1.4);
    rim.position.set(-2, 1.5, -2.5);
    scene.add(rim);

    // ---------- reveal (body is "printed" from the feet up) ----------
    const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), reduce ? 3 : -0.05);
    const clips = [clip];

    // ---------- materials ----------
    const organMat = (hex, extra = {}) => new THREE.MeshStandardMaterial({
        color: hex, roughness: 0.42, metalness: 0.05, clippingPlanes: clips, transparent: true, opacity: 1, ...extra});

    // See-through skin: glows at the edges like an x-ray (fresnel).
    const skinUniforms = {
        uColor: {value: new THREE.Color(0x9fe3ee)},
        uHit: {value: 0},
        uReveal: {value: reduce ? 3 : -0.05},
        uDim: {value: 1},
    };
    const skinMat = new THREE.ShaderMaterial({
        uniforms: skinUniforms, transparent: true, depthWrite: false, side: THREE.FrontSide,
        vertexShader: `
            varying vec3 vN; varying vec3 vV; varying float vY;
            void main() {
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vY = wp.y;
                vN = normalize(normalMatrix * normal);
                vec4 mv = viewMatrix * wp;
                vV = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: `
            uniform vec3 uColor; uniform float uHit; uniform float uReveal; uniform float uDim;
            varying vec3 vN; varying vec3 vV; varying float vY;
            void main() {
                if (vY > uReveal) discard;
                float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
                vec3 c = mix(uColor, vec3(0.95, 0.3, 0.28), uHit);
                float edge = smoothstep(uReveal - 0.03, uReveal, vY);
                gl_FragColor = vec4(c + edge * 0.6, (0.05 + f * 0.75) * uDim + edge * 0.5);
            }`,
    });

    const body = new THREE.Group();
    scene.add(body);
    const parts = {};       // part id -> {group, label, meshes}
    const allOrganMeshes = [];

    function part(id, label) {
        if (!parts[id]) {
            const g = new THREE.Group();
            g.name = id;
            body.add(g);
            parts[id] = {group: g, label, meshes: []};
        }
        return parts[id];
    }
    function add(id, mesh) {
        const p = parts[id];
        p.group.add(mesh);
        if (mesh.isMesh) { p.meshes.push(mesh); mesh.userData.part = id; allOrganMeshes.push(mesh); }
        mesh.traverse((m) => { if (m.isMesh && m !== mesh) { p.meshes.push(m); m.userData.part = id; allOrganMeshes.push(m); } });
        return mesh;
    }
    const v = (x, y, z) => new THREE.Vector3(x, y, z);

    function ellipsoid(mat, pos, scale, rot = [0, 0, 0], seg = 32) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, seg / 2 | 0), mat);
        m.position.copy(pos); m.scale.set(...scale); m.rotation.set(...rot);
        return m;
    }
    function tube(mat, pts, r, seg = 64, closed = false) {
        const curve = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.5);
        return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 12, closed), mat);
    }
    // A tapered round limb from a to b.
    function limb(mat, a, b, ra, rb) {
        const g = new THREE.Group();
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, len, 28, 1, true), mat);
        cyl.position.copy(a).addScaledVector(dir, 0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        g.add(cyl);
        return g;
    }

    // ---------- skin (outer shell) ----------
    const skin = part('skin', 'Skin');
    const lathe = (profile, seg = 48) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const torso = new THREE.Mesh(lathe([[0.0, 0.83], [0.09, 0.85], [0.155, 0.9], [0.172, 0.98], [0.163, 1.06], [0.146, 1.13],
        [0.15, 1.2], [0.168, 1.3], [0.18, 1.38], [0.185, 1.43], [0.17, 1.475], [0.12, 1.505], [0.058, 1.525], [0.052, 1.56]]), skinMat);
    torso.scale.set(1, 1, 0.62);
    add('skin', torso);
    add('skin', new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.12, 28, 1, true), skinMat)).position.set(0, 1.58, 0);
    add('skin', ellipsoid(skinMat, v(0, 1.695, 0.005), [0.092, 0.118, 0.105], [0, 0, 0], 48));
    for (const s of [-1, 1]) {
        add('skin', ellipsoid(skinMat, v(0.185 * s, 1.435, 0), [0.062, 0.058, 0.06]));
        add('skin', limb(skinMat, v(0.2 * s, 1.44, 0), v(0.245 * s, 1.15, 0), 0.052, 0.04));
        add('skin', limb(skinMat, v(0.245 * s, 1.15, 0), v(0.275 * s, 0.88, 0.02), 0.04, 0.03));
        add('skin', ellipsoid(skinMat, v(0.28 * s, 0.8, 0.025), [0.032, 0.075, 0.018]));
        add('skin', limb(skinMat, v(0.092 * s, 0.9, 0), v(0.1 * s, 0.49, 0), 0.088, 0.056));
        add('skin', limb(skinMat, v(0.1 * s, 0.49, 0), v(0.1 * s, 0.075, -0.01), 0.056, 0.036));
        add('skin', ellipsoid(skinMat, v(0.1 * s, 0.03, 0.035), [0.042, 0.03, 0.105]));
    }

    // ---------- skeleton ----------
    const boneMat = organMat(0xece3cf, {roughness: 0.6});
    const skullMat = organMat(0xece3cf, {roughness: 0.6, opacity: 0.22, depthWrite: false});
    part('spine', 'Spine / Neck');
    for (let y = 0.96; y < 1.6; y += 0.026) {
        const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.017, 14), boneMat);
        vert.position.set(0, y, -0.065);
        add('spine', vert);
    }
    const frame = part('frame', 'Bones');
    add('frame', ellipsoid(skullMat, v(0, 1.7, 0), [0.085, 0.105, 0.095]));
    for (let i = 0; i < 9; i++) {
        const y0 = 1.43 - i * 0.026, a = 0.105 + 0.035 * Math.sin(Math.PI * (i + 2) / 12), b = 0.092;
        for (const s of [-1, 1]) {
            const pts = [];
            for (let t = 0.04; t <= 0.9; t += 0.06) {
                const ang = t * Math.PI;
                pts.push(v(s * a * Math.sin(ang), y0 - 0.035 * t, -b * Math.cos(ang) * 0.85));
            }
            add('frame', tube(boneMat, pts, 0.006, 32));
        }
    }
    add('frame', new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.16, 0.01), boneMat)).position.set(0, 1.35, 0.083);
    for (const s of [-1, 1]) {
        add('frame', tube(boneMat, [v(0.015 * s, 1.445, 0.075), v(0.09 * s, 1.465, 0.06), v(0.175 * s, 1.45, 0.0)], 0.008, 20));
        add('frame', ellipsoid(organMat(0xece3cf, {roughness: 0.6, opacity: 0.55}), v(0.075 * s, 0.97, -0.03), [0.06, 0.045, 0.02], [0.2, 0.35 * s, -0.5 * s]));
        add('frame', limb(boneMat, v(0.2 * s, 1.42, 0), v(0.243 * s, 1.17, 0), 0.012, 0.011));
        add('frame', limb(boneMat, v(0.245 * s, 1.13, 0), v(0.272 * s, 0.9, 0.02), 0.009, 0.008));
        add('frame', limb(boneMat, v(0.09 * s, 0.88, 0), v(0.1 * s, 0.51, 0), 0.016, 0.014));
        add('frame', limb(boneMat, v(0.1 * s, 0.47, 0), v(0.1 * s, 0.09, -0.01), 0.013, 0.011));
    }
    const joints = part('joints', 'Joints');
    for (const s of [-1, 1]) {
        for (const [x, y, z, r] of [[0.19, 1.43, 0, 0.019], [0.245, 1.15, 0, 0.015], [0.275, 0.88, 0.02, 0.012],
            [0.088, 0.9, 0, 0.02], [0.1, 0.49, 0.01, 0.02], [0.1, 0.075, -0.01, 0.014]]) {
            add('joints', ellipsoid(organMat(0xf2ead6, {roughness: 0.5}), v(x * s, y, z), [r, r, r], [0, 0, 0], 20));
        }
    }

    // ---------- organs ----------
    part('brain', 'Brain / Head');
    const brainMat = organMat(0xe9a5ac, {roughness: 0.55});
    for (const s of [-1, 1]) add('brain', ellipsoid(brainMat, v(0.034 * s, 1.715, -0.002), [0.04, 0.058, 0.08]));
    add('brain', ellipsoid(organMat(0xd98a92), v(0, 1.66, -0.045), [0.035, 0.022, 0.03]));

    part('eyes', 'Eyes');
    for (const s of [-1, 1]) {
        add('eyes', ellipsoid(organMat(0xf7f7f2, {roughness: 0.2}), v(0.034 * s, 1.69, 0.08), [0.012, 0.012, 0.012]));
        add('eyes', ellipsoid(organMat(0x3b2a20, {roughness: 0.2}), v(0.034 * s, 1.69, 0.091), [0.005, 0.005, 0.003]));
    }
    part('ears', 'Ear');
    for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.007, 10, 24), organMat(0xd9a08a));
        ear.position.set(0.095 * s, 1.69, -0.005); ear.rotation.y = Math.PI / 2; ear.scale.set(1, 1.4, 1);
        add('ears', ear);
        add('ears', ellipsoid(organMat(0xe7c3a6), v(0.075 * s, 1.69, -0.005), [0.008, 0.008, 0.008]));
    }
    part('nose', 'Nose & Throat');
    add('nose', ellipsoid(organMat(0xd9a08a), v(0, 1.665, 0.1), [0.014, 0.022, 0.016]));
    add('nose', tube(organMat(0xead1c4), [v(0, 1.64, 0.04), v(0, 1.56, 0.035), v(0, 1.47, 0.03), v(0, 1.4, 0.02)], 0.011, 24));
    for (let y = 1.42; y < 1.6; y += 0.022) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 6, 18), organMat(0xf3e4da));
        ring.position.set(0, y, 0.031); ring.rotation.x = Math.PI / 2;
        add('nose', ring);
    }
    part('thyroid', 'Thyroid (neck)');
    for (const s of [-1, 1]) add('thyroid', ellipsoid(organMat(0xb4553f), v(0.016 * s, 1.535, 0.042), [0.013, 0.022, 0.01], [0, 0, 0.3 * s]));

    part('lungs', 'Lungs');
    const lungMat = organMat(0xe79aa0, {roughness: 0.65});
    const lungL = add('lungs', ellipsoid(lungMat, v(-0.072, 1.33, 0.0), [0.064, 0.125, 0.072], [0, 0, 0.05]));
    const lungR = add('lungs', ellipsoid(lungMat, v(0.076, 1.325, -0.005), [0.058, 0.118, 0.07], [0, 0, -0.05]));
    // bronchi
    add('lungs', tube(organMat(0xf3e4da), [v(0, 1.4, 0.02), v(-0.03, 1.37, 0.01), v(-0.06, 1.33, 0.0)], 0.007, 16));
    add('lungs', tube(organMat(0xf3e4da), [v(0, 1.4, 0.02), v(0.03, 1.37, 0.01), v(0.06, 1.33, 0.0)], 0.007, 16));

    part('heart', 'Heart');
    const heartMat = organMat(0xb0222c, {roughness: 0.35});
    const heart = new THREE.Group();
    heart.position.set(0.022, 1.305, 0.05);
    heart.add(ellipsoid(heartMat, v(0, 0, 0), [0.042, 0.054, 0.04], [0, 0, -0.5]));
    heart.add(ellipsoid(heartMat, v(-0.018, 0.026, 0), [0.025, 0.025, 0.028]));
    heart.add(tube(organMat(0xc4343a), [v(-0.005, 0.03, -0.005), v(-0.01, 0.085, -0.01), v(-0.04, 0.09, -0.04), v(-0.03, 0.05, -0.07)], 0.011, 24));
    add('heart', heart);

    part('liver', 'Liver');
    add('liver', ellipsoid(organMat(0x7b2d24, {roughness: 0.38}), v(-0.05, 1.175, 0.035), [0.105, 0.05, 0.068], [0, 0.1, 0.28]));
    add('liver', ellipsoid(organMat(0x5f7f3a), v(-0.04, 1.14, 0.075), [0.014, 0.022, 0.012]));
    part('stomach', 'Stomach');
    add('stomach', ellipsoid(organMat(0xe0977f, {roughness: 0.5}), v(0.065, 1.155, 0.045), [0.058, 0.042, 0.04], [0, 0, -0.65]));
    part('pancreas', 'Pancreas');
    add('pancreas', ellipsoid(organMat(0xe9c47c, {roughness: 0.7}), v(0.015, 1.105, 0.005), [0.065, 0.013, 0.016], [0, 0, 0.18]));
    part('kidneys', 'Kidneys');
    for (const s of [-1, 1]) add('kidneys', ellipsoid(organMat(0x8c2d29), v(0.072 * s, 1.09, -0.045), [0.026, 0.045, 0.022], [0, 0, 0.15 * s]));

    part('intestines', 'Intestines');
    const large = [v(-0.105, 0.96, 0.03), v(-0.11, 1.03, 0.04), v(-0.1, 1.085, 0.045), v(0, 1.095, 0.06), v(0.1, 1.08, 0.045),
        v(0.11, 1.02, 0.04), v(0.1, 0.96, 0.035), v(0.05, 0.935, 0.03), v(0.0, 0.93, 0.01)];
    add('intestines', tube(organMat(0xc7856a, {roughness: 0.6}), large, 0.02, 80));
    const small = [];
    for (let row = 0; row < 5; row++) {
        const y = 1.055 - row * 0.022;
        for (let i = 0; i <= 6; i++) {
            const x = (row % 2 ? 1 : -1) * (0.07 - i * 0.0233);
            small.push(v(x, y + Math.sin(i * 1.7) * 0.006, 0.055 + Math.cos(i * 1.3 + row) * 0.012));
        }
    }
    add('intestines', tube(organMat(0xe9ab92, {roughness: 0.55}), small, 0.0105, 260));

    part('bladder', 'Bladder & Urinary tract');
    add('bladder', ellipsoid(organMat(0xe7c27f, {roughness: 0.45}), v(0, 0.915, 0.05), [0.032, 0.027, 0.028]));
    for (const s of [-1, 1]) add('bladder', tube(organMat(0xe8cf9c), [v(0.068 * s, 1.06, -0.04), v(0.05 * s, 1.0, -0.02), v(0.02 * s, 0.93, 0.04)], 0.004, 16));
    part('uterus', 'Uterus / Pelvis');
    add('uterus', ellipsoid(organMat(0xd46f7d, {roughness: 0.5}), v(0, 0.955, 0.01), [0.03, 0.035, 0.022]));

    // blood vessels: arteries red, veins blue
    part('blood', 'Blood vessels');
    const art = organMat(0xc62a2a, {roughness: 0.4}), vein = organMat(0x3e5bb8, {roughness: 0.4});
    add('blood', tube(art, [v(0.0, 1.34, -0.01), v(-0.005, 1.2, -0.04), v(0, 1.0, -0.045), v(0, 0.93, -0.03)], 0.008, 40));
    add('blood', tube(vein, [v(0.02, 1.34, -0.02), v(0.025, 1.2, -0.045), v(0.02, 1.0, -0.05), v(0.015, 0.93, -0.035)], 0.007, 40));
    for (const s of [-1, 1]) {
        add('blood', tube(art, [v(0, 0.93, -0.03), v(0.07 * s, 0.86, 0.01), v(0.095 * s, 0.6, 0.02), v(0.1 * s, 0.45, -0.01), v(0.1 * s, 0.1, 0.0)], 0.0055, 60));
        add('blood', tube(vein, [v(0.015 * s, 0.93, -0.035), v(0.08 * s, 0.86, 0.0), v(0.105 * s, 0.6, 0.01), v(0.108 * s, 0.45, -0.02), v(0.105 * s, 0.1, -0.01)], 0.005, 60));
        add('blood', tube(art, [v(0, 1.38, 0.0), v(0.1 * s, 1.43, 0.0), v(0.2 * s, 1.42, 0.0), v(0.245 * s, 1.15, 0.01), v(0.275 * s, 0.86, 0.025)], 0.0045, 60));
        add('blood', tube(art, [v(0.012 * s, 1.4, 0.01), v(0.022 * s, 1.55, 0.02), v(0.03 * s, 1.64, 0.0)], 0.0045, 24));
    }
    part('legs', 'Leg veins');
    for (const s of [-1, 1]) {
        add('legs', tube(organMat(0x4c68c9), [v(0.12 * s, 0.47, -0.03), v(0.128 * s, 0.35, -0.035), v(0.12 * s, 0.22, -0.03), v(0.112 * s, 0.1, -0.02)], 0.006, 40));
        add('legs', tube(organMat(0x4c68c9), [v(0.085 * s, 0.46, 0.02), v(0.08 * s, 0.3, 0.03), v(0.088 * s, 0.12, 0.02)], 0.005, 40));
    }

    // every organ material gets the reveal clip; keep originals for highlight reset
    allOrganMeshes.splice(0, allOrganMeshes.length, ...allOrganMeshes.filter((m) => m.userData.part !== 'skin'));
    allOrganMeshes.forEach((m) => {
        m.material = m.material.clone();
        m.material.clippingPlanes = clips;
        m.userData.base = {color: m.material.color.clone(), opacity: m.material.opacity, transparent: m.material.transparent};
        m.material.emissive = new THREE.Color(0x000000);
    });
    skin.meshes.forEach((m) => { m.material = skinMat; });

    // ---------- platform + scan ring ----------
    const platform = new THREE.Group();
    scene.add(platform);
    const ringMat = new THREE.MeshBasicMaterial({color: 0x7fe0e8, transparent: true, opacity: 0.55, side: THREE.DoubleSide});
    const r1 = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.43, 96), ringMat); r1.rotation.x = -Math.PI / 2;
    const r2 = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.36, 96, 1, 0, Math.PI * 1.6), ringMat.clone()); r2.rotation.x = -Math.PI / 2;
    r2.material.opacity = 0.35;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 96), new THREE.MeshBasicMaterial({color: 0x7fe0e8, transparent: true, opacity: 0.06}));
    disc.rotation.x = -Math.PI / 2;
    platform.add(r1, r2, disc);
    const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.004, 8, 96), new THREE.MeshBasicMaterial({color: 0x9ff3f8, transparent: true, opacity: 0.9}));
    scanRing.rotation.x = Math.PI / 2;
    scanRing.scale.set(1, 0.65, 1);
    scene.add(scanRing);
    scanRing.visible = !reduce;

    // ---------- labels / overlay ----------
    const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    overlay.setAttribute('class', 'anatomy-overlay');
    overlay.innerHTML = '<path class="lead" d=""/><circle class="lead-dot" r="4"/>';
    canvasBox.appendChild(overlay);
    const lead = overlay.querySelector('.lead'), dot = overlay.querySelector('.lead-dot');
    const tag = document.createElement('div');
    tag.className = 'anatomy-tag';
    canvasBox.appendChild(tag);
    const tip = document.getElementById('body-tip');

    const hint = document.createElement('div');
    hint.className = 'anatomy-hint';
    hint.textContent = 'Drag to rotate, scroll to zoom';
    canvasBox.appendChild(hint);

    // ---------- state ----------
    let onSet = new Set(), hitSet = new Set(), focus = null, hitColor = 0xff2a1a;
    const center = (id) => {
        const box = new THREE.Box3().setFromObject(parts[id].group);
        return box.getCenter(new THREE.Vector3());
    };

    function paint() {
        const dimOthers = hitSet.size > 0;
        Object.entries(parts).forEach(([id, p]) => {
            if (id === 'skin') return;
            const hit = hitSet.has(id), on = onSet.has(id);
            p.meshes.forEach((m) => {
                const mat = m.material, base = m.userData.base;
                mat.emissive.setHex(hit ? hitColor : on ? 0xffa000 : 0x000000);
                mat.emissiveIntensity = hit ? 0.9 : on ? 0.55 : 0;
                const fade = dimOthers && !hit;
                const isBone = ['frame', 'spine', 'joints'].includes(id);
                mat.opacity = fade ? Math.min(base.opacity, isBone ? 0.12 : 0.3) : base.opacity;
                mat.depthWrite = !fade && base.opacity === 1;
            });
        });
        skinUniforms.uHit.value = hitSet.has('skin') ? 1 : 0;
        skinUniforms.uColor.value.setHex(onSet.has('skin') && !hitSet.size ? 0xffd27a : 0x9fe3ee);
    }

    // Called by body.js while symptoms are picked.
    window.anatomy3d = {
        highlight(set) { onSet = new Set(set); paint(); },
    };
    if (window.__bodySymptoms && window.bodyPartsFor) window.anatomy3d.highlight(window.bodyPartsFor(window.__bodySymptoms));

    // Result page: problem organ(s)
    const hit = (panel.dataset.hit || '').split(',').filter(Boolean);
    const introTime = reduce ? 0 : 2.6;
    if (hit.length) {
        if (window.bodyPartsFor) onSet = window.bodyPartsFor(JSON.parse(panel.dataset.symptoms || '[]'));
        setTimeout(() => {
            hitSet = new Set(hit);
            paint();
            const target = hit.find((h) => parts[h] && !['skin', 'blood'].includes(h));
            if (target) {
                focus = {id: target, label: parts[target].label};
                const c = center(target);
                flyTo(c, 1.35);
            } else {
                focus = {id: hit[0], label: (parts[hit[0]] || {}).label || hit[0], whole: true};
                flyTo(v(0, 1.0, 0), 3.2);
            }
        }, introTime * 1000 + 200);
    }

    let fly = null;
    function flyTo(target, dist, side = 0.32) {
        controls.autoRotate = false;
        const from = {t: controls.target.clone(), p: camera.position.clone()};
        const toP = target.clone().add(v(side * dist, 0.12 * dist, dist));
        fly = {from, to: {t: target.clone(), p: toP}, start: performance.now(), ms: reduce ? 1 : 1600};
    }

    // ---------- scroll tour (home page) ----------
    // Each [data-tour-step] block names a body part; when it scrolls into view the
    // camera flies to that organ and it glows. "all" shows the whole body turning.
    const steps = document.querySelectorAll('[data-tour-step]');
    if (steps.length && !hit.length) {
        panel.classList.add('is-tour');
        let current = null;
        const go = (el) => {
            const id = el.dataset.tourStep;
            if (id === current) return;
            current = id;
            steps.forEach((s) => s.classList.toggle('is-active', s === el));
            if (id === 'all' || !parts[id]) {
                hitSet = new Set(); focus = null; paint();
                const st = document.getElementById('scan-status');
                if (st) st.textContent = 'Whole body';
                overlay.classList.remove('is-on'); tag.classList.remove('is-on');
                flyTo(v(0, 0.95, 0), 3.35, 0);
                setTimeout(() => { if (current === id) controls.autoRotate = !reduce; }, reduce ? 0 : 1700);
                return;
            }
            hitColor = 0x2fd6c2;
            const st = document.getElementById('scan-status');
            if (st) st.textContent = 'Inside: ' + parts[id].label;
            hitSet = new Set([id]);
            paint();
            focus = {id, label: parts[id].label, sub: el.dataset.tourSub || ''};
            overlay.classList.remove('is-on'); tag.classList.remove('is-on');
            flyTo(center(id), Number(el.dataset.tourDist || 1.1), Number(el.dataset.tourSide || 0.32));
        };
        const io = new IntersectionObserver((entries) => {
            const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
            if (visible) go(visible.target);
        }, {rootMargin: '-40% 0px -40% 0px'});
        steps.forEach((s) => io.observe(s));
    }

    // ---------- hover ----------
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    const pickables = allOrganMeshes.filter((m) => m.userData.part !== 'frame');
    renderer.domElement.addEventListener('pointermove', (e) => {
        const r = renderer.domElement.getBoundingClientRect();
        mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(mouse, camera);
        const hitObj = ray.intersectObjects(pickables, false)[0];
        if (!tip) return;
        if (hitObj) {
            const pr = panel.getBoundingClientRect();
            tip.textContent = parts[hitObj.object.userData.part].label;
            tip.style.left = (e.clientX - pr.left + 14) + 'px';
            tip.style.top = (e.clientY - pr.top + 14) + 'px';
            tip.style.opacity = 1;
            renderer.domElement.style.cursor = 'pointer';
        } else {
            tip.style.opacity = 0;
            renderer.domElement.style.cursor = 'grab';
        }
    });
    renderer.domElement.addEventListener('pointerleave', () => { if (tip) tip.style.opacity = 0; });
    controls.addEventListener('start', () => { hint.classList.add('is-gone'); });

    // ---------- size ----------
    function resize() {
        const w = canvasBox.clientWidth, h = canvasBox.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        overlay.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
    new ResizeObserver(resize).observe(canvasBox);
    resize();

    // ---------- loop ----------
    const clock = new THREE.Clock();
    const tmp = new THREE.Vector3();
    renderer.setAnimationLoop(() => {
        const t = clock.getElapsedTime();
        // reveal from the feet up
        if (!reduce) {
            const y = Math.min(1.9, -0.05 + (t / introTime) * 1.95);
            clip.constant = y;
            skinUniforms.uReveal.value = y;
            scanRing.position.y = y;
            scanRing.material.opacity = y >= 1.9 ? Math.max(0, scanRing.material.opacity - 0.03) : 0.9;
            r2.rotation.z = t * 0.6;
            // breathing + heartbeat
            const b = 1 + Math.sin(t * 1.6) * 0.035;
            lungL.scale.set(0.064 * b, 0.125 * b, 0.072 * b);
            lungR.scale.set(0.058 * b, 0.118 * b, 0.07 * b);
            const beat = 1 + Math.max(0, Math.sin(t * 7.5)) ** 8 * 0.12;
            heart.scale.setScalar(beat);
            // pulse highlighted organs
            const pulse = 0.55 + Math.sin(t * 4) * 0.35;
            const k = panel.classList.contains('is-tour') ? 0.35 : 1;
            hitSet.forEach((id) => parts[id] && parts[id].meshes.forEach((m) => { m.material.emissiveIntensity = (pulse + 0.3) * k; }));
        }
        if (fly) {
            const k = Math.min(1, (performance.now() - fly.start) / fly.ms);
            const e = 1 - Math.pow(1 - k, 3);
            controls.target.lerpVectors(fly.from.t, fly.to.t, e);
            camera.position.lerpVectors(fly.from.p, fly.to.p, e);
            if (k === 1) fly = null;
        }
        controls.update();
        renderer.render(scene, camera);

        // label that points at the problem organ
        if (focus && !fly) {
            const w = canvasBox.clientWidth, h = canvasBox.clientHeight;
            tmp.copy(focus.whole ? v(0, 1.2, 0.1) : center(focus.id)).project(camera);
            const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h;
            const right = x < w * 0.62;
            const lx = right ? w - 16 : 16, ly = Math.max(56, y - 70);
            const kx = right ? Math.min(x + 50, w - 150) : Math.max(x - 50, 150);
            lead.setAttribute('d', `M${x},${y} L${kx},${ly} L${lx},${ly}`);
            dot.setAttribute('cx', x); dot.setAttribute('cy', y);
            tag.innerHTML = `<b>${focus.label}</b><span>${focus.sub || 'problem area'}</span>`;
            tag.style.top = (ly - 46) + 'px';
            tag.style.left = right ? 'auto' : '16px';
            tag.style.right = right ? '16px' : 'auto';
            tag.style.textAlign = right ? 'right' : 'left';
            overlay.classList.add('is-on'); tag.classList.add('is-on');
        }
    });
}
