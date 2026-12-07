import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, ContactShadows, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { buildBody, tagGlb } from './Body.js';
import { VIEW, PARTS } from './data.js';

// Set to '/static/anatomy/models/anatomy.glb' once a real model is added (see README-3D.md).
const MODEL_URL = null;

const HIT = new THREE.Color('#38e1c6');

function Body({ view, focus, onPick, labels }) {
  const procedural = useMemo(() => buildBody(), []);
  const [model, setModel] = useState(procedural);
  const centers = useRef({});

  useEffect(() => {
    if (!MODEL_URL) return;
    import('three/examples/jsm/loaders/GLTFLoader.js').then(({ GLTFLoader }) =>
      new GLTFLoader().load(MODEL_URL, (g) => setModel(tagGlb(g.scene)), undefined, () => {}));
  }, []);

  // centre of each part, for labels
  useEffect(() => {
    const acc = {};
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      const b = new THREE.Box3().setFromObject(o);
      const c = b.getCenter(new THREE.Vector3());
      (acc[o.userData.part] ||= []).push(c);
    });
    centers.current = Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v.reduce((a, c) => a.add(c), new THREE.Vector3()).divideScalar(v.length)]));
  }, [model]);

  const shown = VIEW[view] || VIEW.full;
  const focusSet = new Set(focus);
  useEffect(() => {
    model.traverse((o) => {
      if (!o.isMesh) return;
      const { sys, part } = o.userData;
      const inFocus = focusSet.has(part);
      o.visible = shown.includes(sys) || inFocus;
      const m = o.material;
      if (sys !== 'skin') {
        m.transparent = focusSet.size > 0 && !inFocus;
        m.opacity = m.transparent ? 0.22 : 1;
        m.depthWrite = !m.transparent;
      }
      m.needsUpdate = true;
    });
  }, [model, view, focus.join()]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const pulse = 0.55 + Math.sin(t * 3) * 0.35;
    model.traverse((o) => {
      if (!o.isMesh || !o.material.emissive) return;
      if (focusSet.has(o.userData.part)) { o.material.emissive.copy(HIT); o.material.emissiveIntensity = pulse; }
      else if (o.userData.baseEmissive) { o.material.emissive.copy(o.userData.baseEmissive); o.material.emissiveIntensity = 0.3; }
      if (o.userData.beat) { const k = 1 + Math.max(0, Math.sin(t * 7.5)) ** 8 * 0.08; o.scale.set(0.04 * k, 0.048 * k, 0.038 * k); }
    });
  });

  return (
    <group>
      <primitive object={model} onClick={(e) => { e.stopPropagation(); const o = e.intersections.find((i) => i.object.visible && i.object.userData.sys !== 'skin'); if (o) onPick(o.object.userData.part); }}
        onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }} />
      {labels.map((p, i) => centers.current[p] && (
        <Html key={p} position={centers.current[p]} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`label ${i % 2 ? 'left' : 'right'}`}><span>{PARTS[p]?.name}</span></div>
        </Html>
      ))}
    </group>
  );
}

function Rig({ pose, userMoved }) {
  const { camera, controls } = useThree();
  const t = useRef(new THREE.Vector3(...pose.target));
  const p = useRef(new THREE.Vector3(...pose.pos));
  const { size } = useThree();
  useEffect(() => {
    // push the body to the right of the text on wide screens
    if (size.width > 1000) camera.setViewOffset(size.width, size.height, -size.width * 0.14, 0, size.width, size.height);
    else camera.clearViewOffset();
  }, [size.width, size.height]);
  useFrame((_, dt) => {
    if (!controls || userMoved.current) return;
    const k = 1 - Math.exp(-dt * 2.6);
    t.current.lerp(new THREE.Vector3(...pose.target), k);
    const tg = new THREE.Vector3(...pose.target);
    p.current.lerp(new THREE.Vector3(...pose.pos).sub(tg).multiplyScalar(pose.far ? 1 : 1.7).add(tg), k);
    camera.position.copy(p.current);
    controls.target.copy(t.current);
    controls.update();
  });
  useEffect(() => { userMoved.current = false; t.current.copy(controls?.target || t.current); p.current.copy(camera.position); }, [pose]);
  return null;
}

export default function Scene({ pose, view, focus, labels, onPick, userMoved }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 32, near: 0.02, far: 50, position: pose.pos }} gl={{ antialias: true, localClippingEnabled: true }}
      onPointerMissed={() => onPick(null)}>
      <color attach="background" args={['#05080d']} />
      <fog attach="fog" args={['#05080d', 5, 11]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[2, 4, 3]} intensity={1.6} color="#fff4e6" />
      <directionalLight position={[-3, 2, -2]} intensity={1.2} color="#4fd1ff" />
      <pointLight position={[0, 1.2, 1.5]} intensity={2} distance={4} color="#38e1c6" />
      <Environment resolution={64}>
        <Lightformer form="rect" intensity={2} position={[0, 3, 2]} scale={[4, 2, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.5} position={[-3, 1, -2]} scale={[2, 4, 1]} color="#38e1c6" />
      </Environment>
      <Body view={view} focus={focus} labels={labels} onPick={onPick} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.001}>
        <ringGeometry args={[0.35, 0.37, 64]} />
        <meshBasicMaterial color="#38e1c6" transparent opacity={0.5} />
      </mesh>
      <gridHelper args={[8, 40, '#123', '#0b1a22']} position-y={0} />
      <ContactShadows position={[0, 0.002, 0]} opacity={0.5} scale={2} blur={2.4} far={1} />
      <OrbitControls makeDefault enableDamping minDistance={0.35} maxDistance={6} enablePan
        onStart={() => { userMoved.current = true; }} />
      <Rig pose={pose} userMoved={userMoved} />
    </Canvas>
  );
}
