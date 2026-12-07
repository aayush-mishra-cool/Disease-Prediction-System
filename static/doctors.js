// Nearby doctors on a map (OpenStreetMap data, free, no API key),
// star reviews from our own users, and online consult booking.
(function () {
    const box = document.getElementById('doctors');
    if (box) setupDoctors(box);
    document.querySelectorAll('.book-form').forEach(setupBooking);

    function setupDoctors(box) {
        const speciality = box.dataset.speciality;
        const specialist = box.dataset.specialist;
        const emergency = box.dataset.emergency === 'true';
        const loggedIn = box.dataset.loggedIn === 'true';
        const fee = [Number(box.dataset.feeMin), Number(box.dataset.feeMax)];
        const statusEl = document.getElementById('doctor-status');
        const list = document.getElementById('doctor-list');
        const status = (msg) => { statusEl.innerHTML = msg; };

        // HD map layers that need no API key: Esri streets (default), OpenStreetMap and Esri satellite.
        const map = L.map('map', {zoomControl: false, scrollWheelZoom: true}).setView([22.5, 79], 5);
        L.control.zoom({position: 'topright'}).addTo(map);
        const esri = 'Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';
        const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'});
        const bases = {
            'Streets HD': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: esri}),
            'OpenStreetMap': osm,
            'Satellite': L.layerGroup([
                L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Imagery &copy; Esri, Maxar'}),
                L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19}),
            ]),
        };
        const first = bases['Streets HD'];
        first.addTo(map);
        // If the default tiles fail to load (blocked network), switch to OpenStreetMap.
        let tileErrors = 0, tileOk = false;
        first.on('tileload', () => { tileOk = true; });
        first.on('tileerror', () => {
            if (!tileOk && ++tileErrors === 4 && map.hasLayer(first)) { map.removeLayer(first); osm.addTo(map); }
        });
        L.control.layers(bases, null, {position: 'topright'}).addTo(map);
        L.control.scale({imperial: false}).addTo(map);
        const layer = L.layerGroup().addTo(map);
        const markers = {};
        let places = [], fastestId = null, reviews = {}, origin = null, radiusUsed = 0, filter = 'all';

        const pinIcon = (cls, label) => L.divIcon({className: '', html: `<div class="pin ${cls}"><span class="head"><b>${label}</b></span></div>`, iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28]});
        const meIcon = L.divIcon({className: '', html: '<div class="me"></div>', iconSize: [18, 18], iconAnchor: [9, 9]});

        document.querySelectorAll('.filter').forEach((b) => b.addEventListener('click', () => {
            filter = b.dataset.f;
            document.querySelectorAll('.filter').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            if (places.length) draw();
        }));

        document.getElementById('btn-locate').addEventListener('click', () => {
            if (!window.isSecureContext) return status('Browsers allow location only on <b>http://localhost:5000</b> or an https site. Open the website at <a href="http://localhost:5000">http://localhost:5000</a>, or type your city.');
            if (!navigator.geolocation) return status('Location is not supported here. Type your city instead.');
            status('<span class="spinner-border spinner-border-sm me-1"></span>Getting your location...');
            navigator.geolocation.getCurrentPosition(
                (p) => search(p.coords.latitude, p.coords.longitude),
                () => status('Location permission denied. Type your area or city instead.'),
                {enableHighAccuracy: true, timeout: 15000});
        });

        document.getElementById('city-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const q = document.getElementById('city').value.trim();
            if (!q) return;
            status('<span class="spinner-border spinner-border-sm me-1"></span>Finding "' + esc(q) + '"...');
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
            layer.clearLayers();
            origin = [lat, lon];
            L.marker(origin, {icon: meIcon, zIndexOffset: 1000}).addTo(layer).bindPopup('You are here');
            map.flyTo(origin, 14, {duration: 1.2});
            for (const radius of [5000, 20000]) {
                status(`<span class="spinner-border spinner-border-sm me-1"></span>Searching within ${radius / 1000} km...`);
                let found;
                try {
                    found = await overpass(lat, lon, radius);
                } catch (err) {
                    return status('Doctor search service is busy, try again in a minute. ' + mapsFallback(lat, lon));
                }
                if (found.length >= 5 || radius === 20000) return render(found, lat, lon, radius);
            }
        }

        async function overpass(lat, lon, radius) {
            const around = `(around:${radius},${lat},${lon})`;
            const amenity = emergency ? 'hospital' : 'doctors|clinic|hospital';
            const healthcare = emergency ? 'hospital' : 'doctor|clinic|hospital';
            const query = `[out:json][timeout:12];(
                nwr["amenity"~"^(${amenity})$"]${around};
                nwr["healthcare"~"^(${healthcare})$"]${around};
            );out center tags 60;`;
            // Ask all servers at once and use the first answer (much faster than one by one).
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 15000);
            const ask = (server) => fetch(server, {method: 'POST', body: 'data=' + encodeURIComponent(query), signal: ctrl.signal})
                .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
            let j;
            try {
                j = await Promise.any(['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter',
                    'https://maps.mail.ru/osm/tools/overpass/api/interpreter'].map(ask));
            } catch (e) { throw new Error('overpass busy'); } finally { clearTimeout(timer); ctrl.abort(); }
            const seen = new Set();
            return j.elements.map((el) => {
                const t = el.tags || {};
                return {
                    id: `${el.type}/${el.id}`,
                    name: t.name || t['name:en'],
                    doctor: t['healthcare:doctor'] || t.doctor || t.operator,
                    kind: t.amenity || t.healthcare,
                    speciality: (t['healthcare:speciality'] || '').toLowerCase(),
                    hours: t.opening_hours,
                    phone: t.phone || t['contact:phone'],
                    address: [t['addr:housenumber'], t['addr:street'], t['addr:suburb'] || t['addr:city']].filter(Boolean).join(', '),
                    lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon,
                };
            }).filter((p) => {
                if (!p.name || p.lat == null) return false;
                const k = p.name + p.lat.toFixed(4);
                if (seen.has(k)) return false;
                seen.add(k);
                return true;
            });
        }

        async function render(found, lat, lon, radius) {
            if (!found.length) return status('No doctors found nearby on the map. ' + mapsFallback(lat, lon));
            found.forEach((p) => {
                p.km = distanceKm(lat, lon, p.lat, p.lon);
                p.match = !!speciality && speciality !== 'general' && p.speciality.includes(speciality);
                p.openNow = isOpenNow(p.hours);
            });
            // Right specialist first, then open now, then nearest.
            found.sort((a, b) => (b.match - a.match) || ((b.openNow === true) - (a.openNow === true)) || (a.km - b.km));
            places = found.slice(0, 15);
            const fastest = places.filter((p) => p.openNow !== false).sort((a, b) => a.km - b.km)[0] || places[0];
            fastestId = fastest.id;
            radiusUsed = radius;
            try { reviews = await (await fetch('/api/reviews?ids=' + encodeURIComponent(places.map((p) => p.id).join(',')))).json(); } catch (e) { reviews = {}; }
            draw(true);
        }

        function draw(fit) {
            layer.eachLayer((l) => { if (l.options.icon !== meIcon) layer.removeLayer(l); });
            const shown = places.filter((p) => filter === 'all' || (filter === 'hospital' ? p.kind === 'hospital'
                : filter === 'clinic' ? p.kind !== 'hospital' : p.openNow === true));
            const bounds = [origin];
            shown.forEach((p, i) => {
                const cls = p.id === fastestId ? 'is-fastest' : p.kind === 'hospital' ? 'is-hospital' : '';
                const m = L.marker([p.lat, p.lon], {icon: pinIcon(cls, i + 1), riseOnHover: true}).addTo(layer)
                    .bindPopup(`<b>${esc(p.name)}</b><br>${p.km.toFixed(1)} km away`);
                m.on('click', () => focusCard(p.id));
                markers[p.id] = m;
                bounds.push([p.lat, p.lon]);
            });
            if (fit && bounds.length > 1) map.flyToBounds(bounds, {padding: [50, 50], duration: 1});
            status(shown.length
                ? `<b>${shown.length}</b> of ${places.length} places within ${radiusUsed / 1000} km. Call before you go: timings can be missing and fees are typical ranges.`
                : 'Nothing matches this filter. Try "All".');
            list.innerHTML = shown.map((p, i) => card(p, i + 1, p.id === fastestId, reviews[p.id])).join('');
            list.querySelectorAll('.doc-card').forEach((el) => {
                el.addEventListener('click', (e) => {
                    if (e.target.closest('a,button,textarea,input')) return;
                    const m = markers[el.dataset.id];
                    if (m) { map.flyTo(m.getLatLng(), 17, {duration: .8}); m.openPopup(); }
                    activate(el.dataset.id);
                });
            });
            list.querySelectorAll('.rate-btn').forEach((b) => b.addEventListener('click', () => openRating(b.closest('.doc-card'))));
            list.querySelectorAll('.read-reviews').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); showReviews(b.closest('.doc-card')); }));
        }

        function activate(id) {
            list.querySelectorAll('.doc-card').forEach((c) => c.classList.toggle('active', c.dataset.id === id));
            Object.entries(markers).forEach(([k, m]) => m.getElement()?.querySelector('.pin')?.classList.toggle('is-active', k === id));
        }

        function focusCard(id) {
            activate(id);
            const el = [...list.querySelectorAll('.doc-card')].find((c) => c.dataset.id === id);
            if (el) el.scrollIntoView({behavior: 'smooth', block: 'nearest'});
        }

        function card(p, n, fastest, rv) {
            const mins = Math.max(3, Math.round(p.km / 20 * 60)); // ~20 km/h city traffic
            const open = p.openNow === true ? '<span class="tag is-good">Open now</span>'
                : p.openNow === false ? '<span class="tag">Closed now</span>' : '';
            const kind = {doctors: 'Doctor / clinic', doctor: 'Doctor', clinic: 'Clinic', hospital: 'Hospital'}[p.kind] || 'Clinic';
            const feeText = p.kind === 'hospital' ? `OPD about ₹${fee[0]} to ₹${fee[1] + 300}` : `About ₹${fee[0]} to ₹${fee[1]}`;
            const r = rv ? Math.round(rv.avg) : 0;
            const stars = rv ? `<span class="stars">${'★'.repeat(r)}${'☆'.repeat(5 - r)}</span> ${rv.avg} <a href="#" class="read-reviews">${rv.count} review${rv.count > 1 ? 's' : ''}</a>`
                : 'No reviews yet';
            return `<div class="doc-card ${fastest ? 'fastest' : ''}" data-id="${esc(p.id)}" data-name="${esc(p.name)}" tabindex="0">
                <div class="d-flex justify-content-between gap-3">
                    <div><div class="n">${n}. ${esc(p.name)}</div>
                    <div class="k">${kind}${p.speciality ? ', ' + esc(p.speciality.replaceAll(';', ', ')) : ''}${p.doctor ? ', ' + esc(p.doctor) : ''}</div></div>
                    <div class="text-end text-nowrap"><div class="km">${p.km.toFixed(1)} km</div><div class="k">about ${mins} min</div></div>
                </div>
                ${fastest || p.match || open ? `<div class="d-flex flex-wrap gap-1 mt-2">${fastest ? '<span class="tag is-good">Fastest to reach</span>' : ''}${p.match ? `<span class="tag is-accent">${esc(specialist)}</span>` : ''}${open}</div>` : ''}
                <div class="meta">
                    <span><i class="bi bi-star"></i>${stars}</span>
                    <span><i class="bi bi-clock"></i>${p.hours ? esc(p.hours) : 'Timing not listed, please call'}</span>
                    <span><i class="bi bi-currency-rupee"></i>${feeText} (typical)</span>
                    ${p.address ? `<span><i class="bi bi-geo-alt"></i>${esc(p.address)}</span>` : ''}
                </div>
                <div class="acts">
                    <a class="btn btn-main" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}">Directions</a>
                    ${p.phone ? `<a class="btn btn-soft" href="tel:${esc(p.phone.split(';')[0])}">Call</a>` : ''}
                    <button class="btn btn-soft rate-btn" type="button">Rate</button>
                </div>
                <div class="extra mt-2"></div>
            </div>`;
        }

        function openRating(cardEl) {
            const extra = cardEl.querySelector('.extra');
            if (!loggedIn) {
                extra.innerHTML = '<div class="small"><a href="/login">Log in</a> to rate this doctor.</div>';
                return;
            }
            extra.innerHTML = `<div class="star-input">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}">★</button>`).join('')}</div>
                <textarea class="form-control form-control-sm my-1" rows="2" maxlength="500" placeholder="How was your visit? (optional)"></textarea>
                <button class="btn btn-sm btn-main save-review" type="button">Save review</button> <span class="small msg"></span>`;
            let rating = 0;
            extra.querySelectorAll('.star-input button').forEach((b) => b.addEventListener('click', () => {
                rating = Number(b.dataset.n);
                extra.querySelectorAll('.star-input button').forEach((x) => x.classList.toggle('on', Number(x.dataset.n) <= rating));
            }));
            extra.querySelector('.save-review').addEventListener('click', async () => {
                const msg = extra.querySelector('.msg');
                const r = await fetch('/api/reviews', {method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({place_id: cardEl.dataset.id, place_name: cardEl.dataset.name, rating,
                                          comment: extra.querySelector('textarea').value})});
                const j = await r.json();
                msg.textContent = r.ok ? 'Thanks! Saved.' : j.error;
                msg.className = 'small msg ' + (r.ok ? 'text-success' : 'text-danger');
            });
        }

        async function showReviews(cardEl) {
            const extra = cardEl.querySelector('.extra');
            const rows = await (await fetch('/api/reviews/' + cardEl.dataset.id)).json();
            extra.innerHTML = rows.map((r) => `<div class="small pt-2 mt-2" style="border-top:1px solid var(--rule)"><span class="stars">${'★'.repeat(r.rating)}</span> <b>${esc(r.name)}</b> <span class="text-muted">${esc(r.date)}</span><br>${esc(r.comment || '')}</div>`).join('');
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
            msg.innerHTML = `Booked! #${j.id}. Your Google Meet link will appear on <a href="${j.status_url}">your booking page</a>.`;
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

    function esc(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
    }
})();
