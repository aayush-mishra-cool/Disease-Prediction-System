// Nearby doctors from OpenStreetMap (free, no API key) + online consult booking.
(function () {
    const box = document.getElementById('doctors');
    if (box) setupDoctors(box);
    document.querySelectorAll('.book-form').forEach(setupBooking);

    function setupDoctors(box) {
        const speciality = box.dataset.speciality;
        const specialist = box.dataset.specialist;
        const emergency = box.dataset.emergency === 'true';
        const fee = [box.dataset.feeMin, box.dataset.feeMax];
        const statusEl = document.getElementById('doctor-status');
        const list = document.getElementById('doctor-list');
        const status = (msg) => { statusEl.innerHTML = msg; };

        document.getElementById('btn-locate').addEventListener('click', () => {
            if (!navigator.geolocation) return status('Location is not supported here. Type your city instead.');
            status('Getting your location...');
            navigator.geolocation.getCurrentPosition(
                (p) => search(p.coords.latitude, p.coords.longitude),
                () => status('Location permission denied. Type your area or city instead.'),
                {enableHighAccuracy: true, timeout: 15000});
        });

        document.getElementById('city-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const q = document.getElementById('city').value.trim();
            if (!q) return;
            status('Finding "' + escapeHtml(q) + '"...');
            try {
                const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=' + encodeURIComponent(q));
                const j = await r.json();
                if (!j.length) return status('Place not found. Try a bigger area or city name.');
                search(parseFloat(j[0].lat), parseFloat(j[0].lon));
            } catch (err) {
                status('Could not search the place right now. ' + mapsFallback());
            }
        });

        async function search(lat, lon) {
            list.innerHTML = '';
            for (const radius of [3000, 8000, 20000]) {
                status('Searching doctors within ' + radius / 1000 + ' km...');
                let places;
                try {
                    places = await overpass(lat, lon, radius);
                } catch (err) {
                    return status('Doctor search service is busy. ' + mapsFallback(lat, lon));
                }
                if (places.length >= 5 || radius === 20000) return render(places, lat, lon, radius);
            }
        }

        async function overpass(lat, lon, radius) {
            const around = `(around:${radius},${lat},${lon})`;
            const types = emergency ? 'hospital' : 'doctors|clinic|hospital';
            const query = `[out:json][timeout:25];(
                nwr["amenity"~"^(${types})$"]${around};
                nwr["healthcare"~"^(doctor|clinic|hospital)$"]${around};
            );out center tags 150;`;
            const r = await fetch('https://overpass-api.de/api/interpreter', {method: 'POST', body: 'data=' + encodeURIComponent(query)});
            if (!r.ok) throw new Error('overpass ' + r.status);
            const j = await r.json();
            const seen = new Set();
            return j.elements.map((el) => {
                const t = el.tags || {};
                const la = el.lat ?? el.center?.lat, lo = el.lon ?? el.center?.lon;
                return {
                    name: t.name || t['name:en'],
                    kind: t.amenity || t.healthcare,
                    speciality: (t['healthcare:speciality'] || '').toLowerCase(),
                    hours: t.opening_hours,
                    phone: t.phone || t['contact:phone'],
                    address: [t['addr:housenumber'], t['addr:street'], t['addr:suburb'] || t['addr:city']].filter(Boolean).join(', '),
                    lat: la, lon: lo,
                };
            }).filter((p) => {
                if (!p.name || p.lat == null) return false;
                const k = p.name + p.lat.toFixed(4);
                if (seen.has(k)) return false;
                seen.add(k);
                return true;
            });
        }

        function render(places, lat, lon, radius) {
            if (!places.length) return status('No doctors found nearby on the map. ' + mapsFallback(lat, lon));
            places.forEach((p) => {
                p.km = distanceKm(lat, lon, p.lat, p.lon);
                p.match = p.speciality.includes(speciality);
                p.openNow = isOpenNow(p.hours);
            });
            // Specialist match first, then open now, then nearest.
            places.sort((a, b) => (b.match - a.match) || ((b.openNow === true) - (a.openNow === true)) || (a.km - b.km));
            const top = places.slice(0, 10);
            // Fastest = least travel time among places not known to be closed.
            const fastest = top.filter((p) => p.openNow !== false).sort((a, b) => a.km - b.km)[0] || top[0];
            status(`Showing ${top.length} of ${places.length} places within ${radius / 1000} km. ` +
                   `Data from OpenStreetMap, so timings and fees may be missing: call before going.`);
            list.innerHTML = top.map((p) => card(p, p === fastest)).join('');
        }

        function card(p, fastest) {
            const mins = Math.max(3, Math.round(p.km / 20 * 60)); // ~20 km/h city traffic
            const open = p.openNow === true ? '<span class="badge text-bg-success">Open now</span>'
                       : p.openNow === false ? '<span class="badge text-bg-secondary">Closed now</span>' : '';
            const kind = {doctors: 'Doctor / Clinic', doctor: 'Doctor', clinic: 'Clinic', hospital: 'Hospital'}[p.kind] || 'Clinic';
            const feeText = p.kind === 'hospital' ? `OPD approx. ₹${fee[0]}–₹${Number(fee[1]) + 300}` : `Approx. ₹${fee[0]}–₹${fee[1]}`;
            return `<div class="col-md-6"><div class="card h-100 doc-card ${fastest ? 'border-success' : ''}"><div class="card-body">
                <div class="d-flex justify-content-between gap-2">
                    <div><div class="fw-semibold">${escapeHtml(p.name)}</div>
                    <div class="small text-muted">${kind}${p.speciality ? ' · ' + escapeHtml(p.speciality.replaceAll(';', ', ')) : ''}</div></div>
                    <div class="text-end text-nowrap"><div class="fw-semibold">${p.km.toFixed(1)} km</div><div class="small">~${mins} min</div></div>
                </div>
                <div class="d-flex flex-wrap gap-1 my-2">
                    ${fastest ? '<span class="badge text-bg-success">Fastest to reach</span>' : ''}
                    ${p.match ? `<span class="badge text-bg-primary">${escapeHtml(specialist)}</span>` : ''}${open}
                </div>
                ${p.address ? `<div class="small">${escapeHtml(p.address)}</div>` : ''}
                <div class="small"><b>Timing:</b> ${p.hours ? escapeHtml(p.hours) : 'Not listed, please call'}</div>
                <div class="small"><b>Fees:</b> ${feeText} (typical)</div>
                <div class="d-flex gap-2 mt-2">
                    <a class="btn btn-sm btn-main" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}">Directions</a>
                    ${p.phone ? `<a class="btn btn-sm btn-outline-dark" href="tel:${escapeHtml(p.phone.split(';')[0])}">Call</a>` : ''}
                </div></div></div></div>`;
        }

        function mapsFallback(lat, lon) {
            const q = encodeURIComponent(specialist.split(' (')[0].split(' / ')[0] + ' near me');
            const at = lat != null ? `/@${lat},${lon},14z` : '';
            return `<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/${q}${at}">Open Google Maps search</a>`;
        }
    }

    function setupBooking(form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const msg = form.querySelector('.book-msg');
            const fd = new FormData(form);
            const body = {doctor_id: form.dataset.doctor, disease: form.dataset.disease,
                          slot: fd.get('slot'), name: fd.get('name'), phone: fd.get('phone')};
            msg.textContent = 'Booking...';
            const r = await fetch('/api/book', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
            const j = await r.json();
            if (!r.ok) { msg.className = 'book-msg small mt-2 text-danger'; msg.textContent = j.error; return; }
            msg.className = 'book-msg small mt-2 text-success';
            msg.innerHTML = `Booked! Booking #${j.id}. The Google Meet link will appear on <a href="${j.status_url}">your booking page</a> before the slot.`;
            form.querySelectorAll('input,select,button').forEach((el) => { el.disabled = true; });
        });
    }

    function distanceKm(lat1, lon1, lat2, lon2) {
        const R = 6371, rad = Math.PI / 180;
        const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(a));
    }

    // Understands simple OSM opening_hours like "Mo-Sa 09:00-13:00,17:00-21:00; Su off" or "24/7".
    // Returns true / false, or null when it can't tell.
    function isOpenNow(oh) {
        if (!oh) return null;
        if (oh.trim() === '24/7') return true;
        const days = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
        const now = new Date();
        const today = now.getDay(), mins = now.getHours() * 60 + now.getMinutes();
        let known = false;
        for (const rule of oh.split(';')) {
            let m = rule.trim().match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?,?)+)\s+(.+)$/);
            if (!m && /^\d\d:\d\d-/.test(rule.trim())) m = [null, 'Mo-Su', rule.trim()]; // every day
            if (!m) continue;
            const covers = m[1].split(',').some((part) => {
                const [a, b] = part.split('-').map((d) => days.indexOf(d));
                if (b === undefined) return a === today;
                return a <= b ? today >= a && today <= b : today >= a || today <= b;
            });
            if (!covers) continue;
            known = true;
            if (/off|closed/i.test(m[2])) return false;
            for (const span of m[2].split(',')) {
                const t = span.trim().match(/^(\d\d):(\d\d)-(\d\d):(\d\d)$/);
                if (t && mins >= +t[1] * 60 + +t[2] && mins < +t[3] * 60 + +t[4]) return true;
            }
            return false;
        }
        return known ? false : null;
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
    }
})();
