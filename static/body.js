// Hologram body: lights up the parts for the picked symptoms (amber),
// then zooms to the predicted problem area (red) and points at it with a label.
(function () {
    const svg = document.getElementById('body-svg');
    if (!svg) return;
    const NS = 'http://www.w3.org/2000/svg';
    const panel = document.getElementById('body-panel');
    const zoom = document.getElementById('body-zoom');
    const pins = document.getElementById('body-pins');
    const tip = document.getElementById('body-tip');
    const roSymptoms = document.getElementById('ro-symptoms');
    const roFlagged = document.getElementById('ro-flagged');

    // symptom words -> body part
    const KEYWORDS = [
        [/head|migraine|concentration|sensorium|coma|slurred|depression|anxiety|irritab|mood|weakness of one/, 'brain'],
        [/eye|vision|visual/, 'eyes'],
        [/spinning|balance|unsteadi|dizz/, 'ears'],
        [/nose|sneez|sinus|congestion|throat|smell|phlegm|runny/, 'nose'],
        [/thyroid|puffy face|brittle nails/, 'thyroid'],
        [/cough|breath|sputum|mucoid|chest pain/, 'lungs'],
        [/chest pain|heart rate|palpitation/, 'heart'],
        [/yellow|liver|dark urine|alcohol|swelling of stomach|distention/, 'liver'],
        [/stomach|acidity|vomit|nausea|indigestion|appetite|ulcers on tongue|belly|abdominal|passage of gases/, 'stomach'],
        [/sugar|excessive hunger|polyuria|increased appetite/, 'pancreas'],
        [/diarrh|constipation|stool|bowel|anal|anus|abdominal/, 'intestines'],
        [/urin|micturition|bladder/, 'bladder'],
        [/flank|kidney/, 'kidneys'],
        [/halos|to light|eyelid|night vision/, 'eyes'],
        [/wheez|chest tightness|snoring/, 'lungs'],
        [/seizure|fits|confusion|sleep|worry|sadness|loss of interest|facial droop/, 'brain'],
        [/numbness|tingling|wrist|toe joint|redness of joint/, 'joints'],
        [/hair|scalp|bumps|burrow|graying|hot dry/, 'skin'],
        [/thirst|body temperature/, 'blood'],
        [/radiating to leg/, 'spine'],
        [/facial pain|taste/, 'nose'],
        [/fatty meals|upper right abdominal/, 'liver'],
        [/right lower abdominal/, 'intestines'],
        [/menstrua|period|pelvic|facial hair/, 'uterus'],
        [/ear pain|ear discharge|hearing/, 'ears'],
        [/tooth|gum|jaw|swallow|breath$|bad breath/, 'nose'],
        [/neck|back pain|stiff/, 'spine'],
        [/joint|knee|hip|movement stiffness|swelling joints|painful walking|muscle/, 'joints'],
        [/calf|swollen legs|blood vessels|veins|swollen extrem/, 'legs'],
        [/skin|rash|itch|pimple|blister|peel|eruption|patches|nail|blackhead|scurring|red spots|crust|bruis|dusting|sore/, 'skin'],
        [/fever|chills|shivering|fatigue|sweating|malaise|lethargy|weight|dehydration|toxic|transfusion|injections|lymph/, 'blood'],
    ];
    const parts = {};
    svg.querySelectorAll('.part').forEach((g) => { parts[g.dataset.part] = g; });

    function partsFor(symptoms) {
        const out = new Set();
        symptoms.forEach((s) => KEYWORDS.forEach(([re, p]) => { if (re.test(s.toLowerCase())) out.add(p); }));
        return out;
    }

    function setOn(set, count) {
        Object.entries(parts).forEach(([name, g]) => g.classList.toggle('on', set.has(name)));
        if (roSymptoms && count != null) roSymptoms.textContent = count;
        if (roFlagged) roFlagged.textContent = set.size;
        const callout = document.getElementById('body-callout');
        if (callout) {
            const labels = [...set].map((p) => parts[p]?.dataset.label || p);
            callout.textContent = labels.length ? 'Showing: ' + labels.join(', ') : 'Pick symptoms to see them here';
        }
        const status = document.getElementById('scan-status');
        if (status && !panel.dataset.hit) status.textContent = set.size ? 'Tracking ' + set.size + ' area' + (set.size > 1 ? 's' : '') : 'Waiting for symptoms';
    }

    // Live highlight while picking symptoms (check page). The 3D viewer (anatomy3d.js) hooks in here too.
    window.bodyPartsFor = partsFor;
    window.bodyHighlightSymptoms = (symptoms) => {
        window.__bodySymptoms = symptoms;
        setOn(partsFor(symptoms), symptoms.length);
        if (window.anatomy3d) window.anatomy3d.highlight(partsFor(symptoms));
    };

    // Result page: problem area gets a red pulse, the body zooms in and a label points at it.
    const hit = (panel.dataset.hit || '').split(',').filter(Boolean);
    if (hit.length) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const symptomSet = partsFor(JSON.parse(panel.dataset.symptoms || '[]'));
        setTimeout(() => {
            setOn(symptomSet);
            hit.forEach((p) => {
                if (p === 'skin') svg.classList.add('skin-hit');
                if (p === 'blood') svg.classList.add('blood-hit');
                const g = parts[p];
                if (!g) return;
                g.classList.remove('on');
                g.classList.add('hit');
                if (p !== 'skin' && p !== 'blood') addRings(g);
            });
            if (roFlagged) roFlagged.textContent = hit.length;
            const focus = hit.filter((p) => p !== 'skin' && p !== 'blood');
            const t = zoomTo(focus.length ? focus : []);
            setTimeout(() => pointAt(focus.length ? focus[0] : hit[0], t), reduce ? 0 : 1400);
        }, reduce ? 0 : 3000); // after the drawing animation
    }

    function addRings(g) {
        const b = g.getBBox();
        ['', ' r2'].forEach((cls) => {
            const ring = document.createElementNS(NS, 'circle');
            ring.setAttribute('class', 'ring' + cls);
            ring.setAttribute('cx', b.x + b.width / 2);
            ring.setAttribute('cy', b.y + b.height / 2);
            ring.setAttribute('r', Math.max(7, Math.min(16, Math.max(b.width, b.height) / 2)));
            g.appendChild(ring);
        });
    }

    function boxOf(names) {
        const boxes = names.map((n) => parts[n]?.getBBox()).filter(Boolean);
        if (!boxes.length) return null;
        const x1 = Math.min(...boxes.map((b) => b.x)), y1 = Math.min(...boxes.map((b) => b.y));
        const x2 = Math.max(...boxes.map((b) => b.x + b.width)), y2 = Math.max(...boxes.map((b) => b.y + b.height));
        return {x1, y1, x2, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2};
    }

    // Returns the transform so the pin can be placed in screen (viewBox) space.
    function zoomTo(names) {
        const b = boxOf(names);
        if (!b) return {s: 1, tx: 0, ty: 0};
        const s = Math.max(1.2, Math.min(1.7, 220 / Math.max(b.x2 - b.x1, b.y2 - b.y1, 60)));
        const tx = 150 - b.cx * s, ty = 300 - b.cy * s;
        zoom.style.transformOrigin = '0 0';
        zoom.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
        const status = document.getElementById('scan-status');
        if (status) status.textContent = 'Problem area found';
        return {s, tx, ty};
    }

    function pointAt(name, t) {
        const g = parts[name];
        if (!g || !pins) return;
        const bb = g.getBBox();
        const px = (bb.x + bb.width / 2) * t.s + t.tx, py = (bb.y + bb.height / 2) * t.s + t.ty;
        const right = px <= 150;
        const ex = right ? 292 : 8, ky = Math.max(40, py - 70);
        const kx = right ? Math.min(px + 60, 230) : Math.max(px - 60, 70);
        const line = document.createElementNS(NS, 'path');
        line.setAttribute('class', 'pin-line');
        line.setAttribute('d', `M${px},${py} L${kx},${ky} L${ex},${ky}`);
        const dot = document.createElementNS(NS, 'circle');
        dot.setAttribute('class', 'pin-dot');
        dot.setAttribute('cx', px); dot.setAttribute('cy', py); dot.setAttribute('r', 3);
        const text = document.createElementNS(NS, 'text');
        text.setAttribute('class', 'pin-text');
        text.setAttribute('x', ex); text.setAttribute('y', ky - 8);
        text.setAttribute('text-anchor', right ? 'end' : 'start');
        text.textContent = g.dataset.label;
        const sub = document.createElementNS(NS, 'text');
        sub.setAttribute('class', 'pin-text pin-sub');
        sub.setAttribute('x', ex); sub.setAttribute('y', ky + 16);
        sub.setAttribute('text-anchor', right ? 'end' : 'start');
        sub.textContent = 'problem area';
        pins.append(line, dot, text, sub);
    }

    // Hover labels
    Object.values(parts).forEach((g) => {
        g.addEventListener('mousemove', (e) => {
            const r = panel.getBoundingClientRect();
            tip.textContent = g.dataset.label;
            tip.style.left = (e.clientX - r.left + 14) + 'px';
            tip.style.top = (e.clientY - r.top + 14) + 'px';
            tip.style.opacity = 1;
        });
        g.addEventListener('mouseleave', () => { tip.style.opacity = 0; });
    });
})();
