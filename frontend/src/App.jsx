import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Scene from './Scene.jsx';
import Film from './Film.jsx';
import { SYSTEMS, PARTS, CHAPTERS, SYMPTOMS, findSymptom } from './data.js';

gsap.registerPlugin(ScrollTrigger);

const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function App() {
  const [chapter, setChapter] = useState(0);
  const [view, setView] = useState(null);         // null = follow chapter
  const [symptom, setSymptom] = useState(null);
  const [picked, setPicked] = useState(null);
  const [query, setQuery] = useState('');
  const [miss, setMiss] = useState(false);
  const [inFilm, setInFilm] = useState(true);
  const userMoved = useRef(false);
  const stepRefs = useRef([]);

  useEffect(() => {
    const triggers = stepRefs.current.map((el, i) => ScrollTrigger.create({
      trigger: el, start: 'top 55%', end: 'bottom 55%',
      onToggle: (self) => { if (self.isActive) { setChapter(i); setSymptom(null); setPicked(null); setView(null); } },
    }));
    if (!reduce) stepRefs.current.forEach((el) => {
      const card = el.querySelector('.cap');
      if (card) gsap.fromTo(card, { opacity: 0, y: 60, rotateX: 18 }, { opacity: 1, y: 0, rotateX: 0, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 80%', end: 'top 40%', scrub: true } });
    });
    return () => { triggers.forEach((t) => t.kill()); ScrollTrigger.getAll().forEach((t) => t.kill()); };
  }, []);

  const ch = CHAPTERS[chapter];
  const pose = useMemo(() => symptom ? symptom.cam : { target: ch.target, pos: ch.pos, far: ch.far }, [symptom, chapter]);
  const activeView = view || symptom?.view || ch.view;
  const focus = picked ? [picked] : symptom ? symptom.parts : ch.parts;

  function search(text) {
    const s = typeof text === 'string' ? findSymptom(text) : text;
    setMiss(!s);
    if (!s) return;
    setSymptom(s); setPicked(null); setView(null); setQuery(s.label);
  }
  function pick(part) { setPicked(part); }

  return (
    <div className="relative text-ink">
      <div className="fixed inset-0 z-0" aria-hidden="false">
        <Scene pose={pose} view={activeView} focus={focus} labels={focus.slice(0, 5)} onPick={pick} userMoved={userMoved} />
      </div>
      <div className="pointer-events-none fixed inset-0 z-[1] vignette" />

      <header className="fixed top-0 inset-x-0 z-30 flex items-center justify-between px-5 md:px-8 h-16 glass-bar">
        <a href="/" className="font-semibold tracking-tight text-lg">Medi<span className="text-accent">Predict</span></a>
        <nav className="flex gap-1 text-sm">
          <a className="navl" href="/check">Symptom check</a>
          <a className="navl hidden sm:inline-block" href="/doctors">Doctors</a>
          <a className="navl hidden sm:inline-block" href="/consult">Online consult</a>
          <a className="navl hidden md:inline-block" href="/prescriptions">Prescriptions</a>
        </nav>
      </header>

      {/* system switch */}
      <aside aria-label="Body systems" style={{ opacity: inFilm ? 0 : 1, pointerEvents: inFilm ? 'none' : 'auto', transition: 'opacity .3s' }} className="fixed bottom-11 left-1/2 -translate-x-1/2 z-20 glass rounded-2xl p-1.5 flex gap-1 max-w-[calc(100vw-1.5rem)] overflow-x-auto">
        {SYSTEMS.map((s) => (
          <button key={s.id} onClick={() => { setView(s.id); setPicked(null); setSymptom(null); }}
            className={`sysbtn ${activeView === s.id ? 'on' : ''}`} aria-pressed={activeView === s.id}>{s.label}</button>
        ))}
      </aside>

      <Film onActive={setInFilm} />
      <main className="relative z-10" id="explore">
        {/* hero */}
        <section ref={(el) => (stepRefs.current[0] = el)} className="min-h-screen flex flex-col justify-center px-5 md:px-12 pt-20 max-w-[1400px] mx-auto">
          <motion.div initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }} className="max-w-xl">
            <h1 className="text-4xl md:text-6xl font-semibold leading-[1.05] tracking-tight">Explore the human body in 3D</h1>
            <p className="mt-4 text-lg text-mute max-w-md">Rotate, zoom and look inside. Search a symptom to see which parts of the body are involved.</p>
            <form className="mt-7 glass rounded-2xl p-2 flex gap-2 pointer-events-auto" onSubmit={(e) => { e.preventDefault(); search(query); }}>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a symptom, e.g. headache"
                className="flex-1 bg-transparent px-3 py-3 outline-none text-base placeholder:text-mute" aria-label="Search a symptom" list="symlist" />
              <datalist id="symlist">{SYMPTOMS.map((s) => <option key={s.id} value={s.label} />)}</datalist>
              <button className="btn">Show me</button>
            </form>
            {miss && <p className="mt-2 text-sm text-warn">No guide for that yet. Try one of these:</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {SYMPTOMS.map((s) => <button key={s.id} className={`chip ${symptom?.id === s.id ? 'on' : ''}`} onClick={() => search(s)}>{s.label}</button>)}
            </div>
          </motion.div>
          <div className="scrollhint mt-14 flex items-center gap-3 text-sm text-mute">
            <span className="mouse" /> Scroll to explore the human body
          </div>
        </section>

        {CHAPTERS.slice(1).map((c, i) => (
          <section key={c.id} ref={(el) => (stepRefs.current[i + 1] = el)} className="min-h-[110vh] flex items-center px-5 md:px-12 max-w-[1400px] mx-auto" style={{ perspective: 900 }}>
            <div className="cap glass rounded-2xl p-6 md:p-7 max-w-sm">
              <p className="text-sm text-accent">{String(i + 1).padStart(2, '0')} of {CHAPTERS.length - 1}</p>
              <h2 className="mt-1 text-3xl md:text-4xl font-semibold tracking-tight">{c.title}</h2>
              <p className="mt-3 text-mute leading-relaxed">{c.text}</p>
              {c.parts.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{c.parts.map((p) => <button key={p} className="chip" onClick={() => pick(p)}>{PARTS[p].name}</button>)}</div>}
            </div>
          </section>
        ))}

        <section className="min-h-[70vh] flex flex-col justify-center px-5 md:px-12 max-w-[1400px] mx-auto pb-24">
          <div className="glass rounded-2xl p-7 max-w-lg">
            <h2 className="text-3xl font-semibold tracking-tight">Feeling unwell?</h2>
            <p className="mt-3 text-mute">Tell us your symptoms for a guided check, then find a doctor near you or consult online.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a className="btn" href="/check">Start symptom check</a>
              <a className="btn ghost" href="/doctors">Find doctors</a>
            </div>
          </div>
        </section>
      </main>

      {/* info panel */}
      <AnimatePresence>
        {(picked || symptom) && (
          <motion.aside key={picked || symptom.id} initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16 }}
            transition={{ duration: reduce ? 0 : 0.35 }} className="fixed z-30 left-3 right-3 bottom-28 md:left-auto md:right-6 md:top-24 md:bottom-auto md:w-[360px] glass rounded-2xl p-5" role="dialog" aria-live="polite">
            <button className="absolute top-3 right-3 xbtn" aria-label="Close" onClick={() => { setPicked(null); setSymptom(null); }}>×</button>
            {picked ? (
              <>
                <p className="text-sm text-accent">{PARTS[picked].system}</p>
                <h3 className="mt-1 text-2xl font-semibold">{PARTS[picked].name}</h3>
                <p className="mt-2 text-mute leading-relaxed">{PARTS[picked].fn}</p>
              </>
            ) : (
              <>
                <p className="text-sm text-accent">Symptom guide</p>
                <h3 className="mt-1 text-2xl font-semibold">{symptom.label}</h3>
                <p className="mt-2 text-mute leading-relaxed">{symptom.about}</p>
                <p className="mt-3 text-sm">Areas commonly involved</p>
                <ul className="mt-1 text-sm text-mute list-disc pl-5">{symptom.areas.map((a) => <li key={a}>{a}</li>)}</ul>
                {symptom.urgent && <p className="mt-3 text-sm text-warn">If it is sudden or severe, call 108 now.</p>}
                <a className="btn mt-4 inline-block" href={`/check?q=${encodeURIComponent(symptom.label)}`}>Check my symptoms</a>
              </>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      <footer className="fixed bottom-0 inset-x-0 z-20 px-4 py-2 text-xs text-mute text-center glass-bar">
        Educational information only. This is not a diagnosis, and a symptom alone cannot identify a disease. Consult a doctor.
      </footer>
    </div>
  );
}
