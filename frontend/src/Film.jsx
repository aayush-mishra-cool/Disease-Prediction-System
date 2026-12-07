// Scroll-driven anatomy film: 120 frames of a rotating body (AI-generated video,
// see README-3D.md) drawn on a canvas. Scrolling moves a virtual camera (zoom +
// pan) through the body and turns it around, with labelled organs per chapter.
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const SETS = {
  film: { n: 120, w: 720, h: 720, fit: 'h' },
  brain: { n: 80, w: 1024, h: 576, fit: 'cover' },
  heart: { n: 80, w: 1024, h: 576, fit: 'cover' },
  gut: { n: 80, w: 1024, h: 576, fit: 'cover' },
  legs: { n: 80, w: 1024, h: 576, fit: 'cover' },
};
const url = (set, i) => `${import.meta.env.BASE_URL}${set}/f${String(i + 1).padStart(3, '0')}.webp`;
const C = [512, 288];

// set = which video, f = frame, z = zoom, c = point of the frame to centre on, labels in frame pixels
const STOPS = [
  { id: 'intro', set: 'film', f: 0, z: 1, c: [360, 380], title: 'Your body, layer by layer', text: 'Muscles, bones, organs, nerves and vessels in one body. Keep scrolling to travel inside.', labels: [] },
  { id: 'head', set: 'brain', f: 0, z: 1, c: C, title: 'Inside the head', text: 'The skull protects the brain. The eyes, ears and face are wired straight to it by cranial nerves.', labels: [['Brain', 512, 150], ['Eyes', 461, 276], ['Skull and jaw', 512, 380]] },
  { id: 'brain', set: 'brain', f: 79, z: 1, c: C, title: 'Brain', text: 'About 86 billion nerve cells fire electrical signals to think, remember and control every movement.', labels: [['Cerebrum', 243, 230], ['Nerve signals', 646, 288], ['Optic nerves', 473, 530]] },
  { id: 'chest', set: 'heart', f: 0, z: 1, c: C, title: 'Chest', text: 'The rib cage and breastbone shield the lungs and heart. The aorta carries blood down to the body.', labels: [['Lungs', 380, 230], ['Sternum', 512, 288], ['Ribs', 691, 415], ['Aorta', 536, 461]] },
  { id: 'heart', set: 'heart', f: 39, z: 1, c: C, title: 'Heart and lungs', text: 'The heart beats about 100,000 times a day. The lungs swap oxygen for carbon dioxide with every breath.', labels: [['Heart', 485, 311], ['Left lung', 635, 253], ['Aorta', 508, 438]] },
  { id: 'stomach', set: 'gut', f: 0, z: 1, c: C, title: 'Stomach and liver', text: 'Under the diaphragm the stomach mixes food with acid while the liver cleans the blood and makes bile.', labels: [['Liver', 415, 230], ['Stomach', 541, 346], ['Small intestine', 507, 507]] },
  { id: 'gut', set: 'gut', f: 79, z: 1, c: C, title: 'Intestines and bladder', text: 'About 6 metres of small intestine absorb nutrients. The large intestine takes back water; the bladder stores urine.', labels: [['Small intestine', 520, 230], ['Large intestine', 289, 173], ['Bladder', 485, 443], ['Pelvis', 796, 484]] },
  { id: 'hips', set: 'legs', f: 0, z: 1, c: C, title: 'Pelvis and hips', text: 'The pelvis carries the weight of the upper body onto the legs through the hip joints.', labels: [['Spine', 507, 69], ['Pelvis', 346, 173], ['Sacrum', 507, 230], ['Hip joint', 311, 403]] },
  { id: 'legs', set: 'legs', f: 79, z: 1, c: C, title: 'Legs and feet', text: 'Calf muscles pump blood back up the veins. Each foot has 26 bones that spread your weight with every step.', labels: [['Shin bone', 416, 230], ['Calf muscle', 589, 173], ['Ankle', 404, 438], ['Foot bones', 658, 530]] },
  { id: 'back', set: 'film', f: 55, z: 1.75, c: [360, 290], title: 'Spine and back', text: '33 vertebrae protect the spinal cord, the cable that carries messages between the brain and the body.', labels: [['Spine', 360, 300], ['Shoulder blade', 290, 222]] },
  { id: 'outro', set: 'film', f: 119, z: 1, c: [360, 380], title: 'Now explore it yourself', text: 'Below is an interactive 3D body: rotate it, switch systems or search a symptom.', labels: [] },
];
const N = STOPS.length;
const TOTAL = Object.values(SETS).reduce((a, S) => a + S.n, 0);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export default function Film({ onActive }) {
  const wrap = useRef(null), canvas = useRef(null), labelBox = useRef(null);
  const imgs = useRef([]), target = useRef(0), cur = useRef(0);
  const [stop, setStop] = useState(0);
  const [loaded, setLoaded] = useState(0);

  useEffect(() => {
    let n = 0;
    imgs.current = Object.fromEntries(Object.entries(SETS).map(([k, S]) => [k, Array.from({ length: S.n }, (_, i) => {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => setLoaded(++n); im.src = url(k, i); return im;
    })]));
    const st = ScrollTrigger.create({
      trigger: wrap.current, start: 'top top', end: 'bottom bottom',
      onUpdate: (s) => { target.current = s.progress; },
      onToggle: (s) => onActive?.(s.isActive),
    });
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf, last = -1;
    const draw = () => {
      cur.current = reduce ? target.current : lerp(cur.current, target.current, 0.12);
      const p = cur.current * (N - 1), i = Math.min(Math.floor(p), N - 2), fr = p - i;
      const u = ease(Math.min(1, Math.max(0, (fr - 0.2) / 0.6)));
      const a = STOPS[i], b = STOPS[i + 1];
      const cv = canvas.current, W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(devicePixelRatio, 2);
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      const view = (st, f, z, cx, cy) => {
        const S = SETS[st.set], ox = W > 1000 ? W * (S.fit === 'h' ? 0.14 : 0.1) : 0;
        const sc = (S.fit === 'h' ? H / S.h : Math.max(W / S.w, H / S.h)) * z;
        return { S, f, sc, x: W / 2 + ox - cx * sc, y: H / 2 - cy * sc };
      };
      const paint = (v, alpha) => {
        const arr = imgs.current[v.S === SETS.film ? 'film' : Object.keys(SETS).find((k) => SETS[k] === v.S)];
        let im = arr[v.f];
        for (let k = v.f; (!im || !im.complete) && k >= 0; k--) im = arr[k];
        if (!im || !im.complete) return;
        g.globalAlpha = alpha; g.imageSmoothingQuality = 'high';
        g.drawImage(im, v.x, v.y, v.S.w * v.sc, v.S.h * v.sc);
      };
      let v;
      if (a.set === b.set) {
        v = view(a, Math.round(lerp(a.f, b.f, u)), lerp(a.z, b.z, u), lerp(a.c[0], b.c[0], u), lerp(a.c[1], b.c[1], u));
        paint(v, 1);
      } else {
        const va = view(a, a.f, a.z * (1 + u * 0.25), a.c[0], a.c[1]), vb = view(b, b.f, b.z * (1.25 - u * 0.25), b.c[0], b.c[1]);
        paint(va, 1 - u); paint(vb, u); v = u < 0.5 ? va : vb;
      }
      g.globalAlpha = 1;
      // labels for the nearest stop, only while settled on it
      const near = fr < 0.5 ? i : i + 1, settled = fr < 0.2 || fr > 0.8;
      if (near !== last) { last = near; setStop(near); }
      const box = labelBox.current;
      if (box) {
        box.style.opacity = settled ? 1 : 0;
        [...box.children].forEach((el, k) => {
          const L = STOPS[near].labels[k]; if (!L) return;
          const sv = view(STOPS[near], 0, STOPS[near].z, STOPS[near].c[0], STOPS[near].c[1]);
          el.style.transform = `translate(${sv.x + L[1] * sv.sc}px, ${sv.y + L[2] * sv.sc}px)`;
        });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); st.kill(); };
  }, []);

  const S = STOPS[stop];
  return (
    <section ref={wrap} className="relative z-10 bg-black" style={{ height: `${N * 100}vh` }} aria-label="Anatomy film">
      <div className="sticky top-0 h-screen overflow-hidden">
        <canvas ref={canvas} className="absolute inset-0 w-full h-full" aria-hidden="true" />
        <div className="absolute inset-0 pointer-events-none film-shade" />
        <div ref={labelBox} className="absolute inset-0 pointer-events-none transition-opacity duration-300">
          {S.labels.map(([name], k) => (
            <div key={S.id + name} className={`flabel ${k % 2 ? 'l' : 'r'}`}><span>{name}</span></div>
          ))}
        </div>
        <div key={S.id} className="fcap absolute left-5 md:left-12 bottom-24 md:bottom-auto md:top-1/2 md:-translate-y-1/2 max-w-sm">
          {stop === 0
            ? <h1 className="text-4xl md:text-6xl font-semibold leading-[1.05] tracking-tight">Travel inside the human body</h1>
            : <><p className="text-sm text-accent">{String(stop).padStart(2, '0')} of {N - 1}</p><h2 className="mt-1 text-3xl md:text-5xl font-semibold tracking-tight">{S.title}</h2></>}
          <p className="mt-3 text-mute text-lg leading-relaxed">{S.text}</p>
          {stop === 0 && <div className="mt-8 flex items-center gap-3 text-sm text-mute"><span className="mouse" /> Scroll to explore</div>}
          {stop === N - 1 && <a href="#explore" className="btn mt-5 inline-block pointer-events-auto">Open the 3D body</a>}
        </div>
        <ol className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 flex flex-col gap-2" aria-hidden="true">
          {STOPS.map((s, k) => <li key={s.id} className={`fdot ${k === stop ? 'on' : ''}`} />)}
        </ol>
        {loaded < TOTAL && <p className="absolute bottom-14 right-5 text-xs text-mute">Loading {Math.round((loaded / TOTAL) * 100)}%</p>}
      </div>
    </section>
  );
}
