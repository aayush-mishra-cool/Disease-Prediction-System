// Scroll-driven anatomy film: 120 frames of a rotating body (AI-generated video,
// see README-3D.md) drawn on a canvas. Scrolling moves a virtual camera (zoom +
// pan) through the body and turns it around, with labelled organs per chapter.
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const COUNT = 120, SRC = 720;
const url = (i) => `${import.meta.env.BASE_URL}film/f${String(i + 1).padStart(3, '0')}.webp`;

// f = frame, z = zoom, c = point of the frame (720x720 px) to centre on
const STOPS = [
  { id: 'intro', f: 0, z: 1, c: [360, 380], title: 'Your body, layer by layer', text: 'Muscles, bones, organs, nerves and vessels in one body. Keep scrolling to travel inside.', labels: [] },
  { id: 'brain', f: 3, z: 3.2, c: [360, 80], title: 'Brain', text: 'The control centre. It reads every signal from the senses and sends orders to every muscle and organ through nerves.', labels: [['Brain', 360, 52], ['Skull', 330, 92], ['Facial muscles', 382, 112]] },
  { id: 'chest', f: 1, z: 2.5, c: [362, 210], title: 'Heart and lungs', text: 'Behind the rib cage the heart beats about 100,000 times a day while the lungs swap oxygen for carbon dioxide.', labels: [['Lungs', 318, 212], ['Heart', 368, 228], ['Rib cage', 402, 190], ['Neck vessels', 360, 150]] },
  { id: 'stomach', f: 2, z: 2.6, c: [360, 275], title: 'Stomach and liver', text: 'Under the diaphragm the stomach mixes food with acid while the liver cleans the blood and makes bile.', labels: [['Liver', 318, 268], ['Stomach', 386, 272], ['Diaphragm', 360, 244]] },
  { id: 'gut', f: 4, z: 2.3, c: [356, 345], title: 'Intestines and bladder', text: 'About 6 metres of small intestine absorb nutrients. The large intestine takes back water; the bladder stores urine.', labels: [['Small intestine', 362, 322], ['Large intestine', 309, 318], ['Bladder', 360, 378], ['Pelvis', 330, 402]] },
  { id: 'legs', f: 6, z: 1.6, c: [360, 560], title: 'Legs and joints', text: 'The thigh holds the biggest muscles and the longest bone. Knees and ankles carry your whole weight with every step.', labels: [['Thigh muscles', 318, 470], ['Knee joint', 320, 545], ['Shin bone', 400, 612]] },
  { id: 'back', f: 55, z: 1.75, c: [360, 290], title: 'Spine and back', text: '33 vertebrae protect the spinal cord, the cable that carries messages between the brain and the body.', labels: [['Spine', 360, 300], ['Shoulder blade', 290, 222], ['Gluteal muscles', 312, 482], ['Back of the brain', 360, 62]] },
  { id: 'outro', f: 119, z: 1, c: [360, 380], title: 'Now explore it yourself', text: 'Below is an interactive 3D body: rotate it, switch systems or search a symptom.', labels: [] },
];
const N = STOPS.length;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export default function Film({ onActive }) {
  const wrap = useRef(null), canvas = useRef(null), labelBox = useRef(null);
  const imgs = useRef([]), target = useRef(0), cur = useRef(0);
  const [stop, setStop] = useState(0);
  const [loaded, setLoaded] = useState(0);

  useEffect(() => {
    let n = 0;
    imgs.current = Array.from({ length: COUNT }, (_, i) => {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => setLoaded(++n); im.src = url(i); return im;
    });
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
      const f = Math.round(lerp(a.f, b.f, u)), z = lerp(a.z, b.z, u);
      const cx = lerp(a.c[0], b.c[0], u), cy = lerp(a.c[1], b.c[1], u);
      const cv = canvas.current, W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(devicePixelRatio, 2);
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      const s = (H / SRC) * z, ox = W > 1000 ? W * 0.14 : 0;
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      let im = imgs.current[f];
      for (let k = f; (!im || !im.complete) && k >= 0; k--) im = imgs.current[k];
      if (im && im.complete) { g.imageSmoothingQuality = 'high'; g.drawImage(im, W / 2 + ox - cx * s, H / 2 - cy * s, SRC * s, SRC * s); }
      // labels for the nearest stop, only while settled on it
      const near = fr < 0.5 ? i : i + 1, settled = fr < 0.2 || fr > 0.8;
      if (near !== last) { last = near; setStop(near); }
      const box = labelBox.current;
      if (box) {
        box.style.opacity = settled ? 1 : 0;
        [...box.children].forEach((el, k) => {
          const L = STOPS[near].labels[k]; if (!L) return;
          el.style.transform = `translate(${W / 2 + ox + (L[1] - cx) * s}px, ${H / 2 + (L[2] - cy) * s}px)`;
        });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); st.kill(); };
  }, []);

  const S = STOPS[stop];
  return (
    <section ref={wrap} className="relative z-10 bg-black" style={{ height: `${N * 110}vh` }} aria-label="Anatomy film">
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
        {loaded < COUNT && <p className="absolute bottom-14 right-5 text-xs text-mute">Loading {Math.round((loaded / COUNT) * 100)}%</p>}
      </div>
    </section>
  );
}
