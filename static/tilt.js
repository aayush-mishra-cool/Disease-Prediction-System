// 3D effects for the whole site:
// - .tilt cards lean toward the mouse with a light shine
// - .r3d blocks swing up in 3D when they scroll into view
(function () {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(pointer: fine)').matches;

    if (!reduce && finePointer) {
        document.querySelectorAll('.tilt').forEach((el) => {
            el.addEventListener('pointermove', (e) => {
                const r = el.getBoundingClientRect();
                const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
                el.style.setProperty('--ry', ((x - 0.5) * 14).toFixed(2) + 'deg');
                el.style.setProperty('--rx', ((0.5 - y) * 12).toFixed(2) + 'deg');
                el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
                el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
                el.classList.add('is-tilting');
            });
            el.addEventListener('pointerleave', () => {
                el.style.setProperty('--rx', '0deg');
                el.style.setProperty('--ry', '0deg');
                el.classList.remove('is-tilting');
            });
        });
    }

    const items = document.querySelectorAll('.r3d');
    if (!('IntersectionObserver' in window) || reduce) { items.forEach((el) => el.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
            e.target.classList.add('in'); io.unobserve(e.target);
            setTimeout(() => { e.target.style.transitionDelay = ''; }, 1200);
        }
    }), {rootMargin: '0px 0px -8% 0px'});
    items.forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
})();
