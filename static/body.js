// Human body animation: highlights the parts for the picked symptoms (yellow)
// and zooms to the predicted problem area (red).
(function () {
    const svg = document.getElementById('body-svg');
    if (!svg) return;
    const panel = document.getElementById('body-panel');
    const zoom = document.getElementById('body-zoom');
    const tip = document.getElementById('body-tip');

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
        symptoms.forEach((s) => KEYWORDS.forEach(([re, p]) => { if (re.test(s)) out.add(p); }));
        return out;
    }

    function setOn(set) {
        Object.entries(parts).forEach(([name, g]) => g.classList.toggle('on', set.has(name)));
        svg.classList.toggle('skin-on', set.has('skin'));
        const callout = document.getElementById('body-callout');
        if (callout) {
            const labels = [...set].map((p) => parts[p]?.dataset.label || p);
            callout.innerHTML = labels.length
                ? '<i class="bi bi-crosshair me-1"></i>' + labels.join(', ')
                : '<i class="bi bi-hand-index me-1"></i>Pick symptoms to see them on the body';
        }
    }

    // Live highlight while picking symptoms.
    window.bodyHighlightSymptoms = (symptoms) => setOn(partsFor(symptoms));

    // Predicted problem area: red pulse + zoom.
    const hit = (panel.dataset.hit || '').split(',').filter(Boolean);
    if (hit.length) {
        const symptomSet = partsFor(JSON.parse(panel.dataset.symptoms || '[]'));
        setTimeout(() => {
            // drawing finished: drop the fade-in animation so the pulse animation can take over
            svg.querySelectorAll('.fade-in').forEach((el) => el.classList.remove('fade-in'));
            setOn(symptomSet);
            svg.classList.add('has-hit');
            hit.forEach((p) => {
                if (p === 'skin') svg.classList.add('skin-hit');
                if (p === 'blood') svg.classList.add('blood-hit');
                const g = parts[p];
                if (!g) return;
                g.classList.add('hit');
                if (p !== 'skin') addRings(g);
            });
            zoomTo(hit.filter((p) => p !== 'skin' && p !== 'blood'));
        }, 3600); // after the drawing animation
    }

    function addRings(g) {
        const b = g.getBBox();
        const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        ring.setAttribute('class', 'ring');
        ring.setAttribute('cx', b.x + b.width / 2);
        ring.setAttribute('cy', b.y + b.height / 2);
        ring.setAttribute('r', Math.max(6, Math.min(18, Math.max(b.width, b.height) / 2)));
        g.appendChild(ring);
    }

    function zoomTo(names) {
        const boxes = names.map((n) => parts[n]?.getBBox()).filter(Boolean);
        if (!boxes.length) return;
        const x1 = Math.min(...boxes.map((b) => b.x)), y1 = Math.min(...boxes.map((b) => b.y));
        const x2 = Math.max(...boxes.map((b) => b.x + b.width)), y2 = Math.max(...boxes.map((b) => b.y + b.height));
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        const scale = Math.max(1.3, Math.min(2.2, 160 / Math.max(x2 - x1, y2 - y1, 40)));
        // keep the zoomed part in the middle of the 200x440 view
        zoom.style.transformOrigin = '0 0';
        zoom.style.transform = `translate(${100 - cx * scale}px, ${200 - cy * scale}px) scale(${scale})`;
        const status = document.getElementById('scan-status');
        if (status) status.textContent = 'Problem found';
    }

    // Hover labels
    Object.values(parts).forEach((g) => {
        g.addEventListener('mousemove', (e) => {
            const r = panel.getBoundingClientRect();
            tip.textContent = g.dataset.label;
            tip.style.left = (e.clientX - r.left + 12) + 'px';
            tip.style.top = (e.clientY - r.top + 12) + 'px';
            tip.style.opacity = 1;
        });
        g.addEventListener('mouseleave', () => { tip.style.opacity = 0; });
    });
})();
