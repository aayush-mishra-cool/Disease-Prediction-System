// AI chat: text + voice (speech-to-text and text-to-speech run in the browser).
(function () {
    const log = document.getElementById('chat-log');
    const form = document.getElementById('chat-form');
    const input = document.getElementById('chat-input');
    const langSel = document.getElementById('lang');
    const autoSpeak = document.getElementById('auto-speak');
    const micBtn = document.getElementById('mic');
    const about = document.querySelector('.chat-wrap').dataset.about;
    const history = [];

    langSel.value = localStorage.getItem('chatLang') || 'en-IN';
    autoSpeak.checked = localStorage.getItem('autoSpeak') === '1';
    langSel.addEventListener('change', () => localStorage.setItem('chatLang', langSel.value));
    autoSpeak.addEventListener('change', () => localStorage.setItem('autoSpeak', autoSpeak.checked ? '1' : '0'));

    if (about) {
        input.value = `Tell me about ${about}. What should I do?`;
    }

    function add(role, text) {
        const div = document.createElement('div');
        div.className = 'msg ' + (role === 'user' ? 'user' : 'bot');
        div.textContent = text;
        if (role !== 'user') {
            const b = document.createElement('button');
            b.className = 'speak d-block';
            b.type = 'button';
            b.innerHTML = '<i class="bi bi-volume-up"></i> Listen';
            b.addEventListener('click', () => speak(text));
            div.appendChild(b);
        }
        log.appendChild(div);
        log.scrollTop = log.scrollHeight;
        return div;
    }

    async function send(text) {
        text = text.trim();
        if (!text) return;
        add('user', text);
        history.push({role: 'user', content: text});
        input.value = '';
        const typing = document.createElement('div');
        typing.className = 'msg bot typing';
        typing.innerHTML = '<span></span><span></span><span></span>';
        log.appendChild(typing);
        log.scrollTop = log.scrollHeight;
        let reply;
        try {
            const r = await fetch('/api/chat', {method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({history, lang: langSel.value, about})});
            reply = (await r.json()).reply || 'Sorry, something went wrong.';
        } catch (e) {
            reply = 'Network problem, please try again.';
        }
        typing.remove();
        history.push({role: 'assistant', content: reply});
        add('assistant', reply);
        if (autoSpeak.checked) speak(reply);
    }

    form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
    document.querySelectorAll('#quick button').forEach((b) => b.addEventListener('click', () => send(b.textContent)));

    // Text to speech
    function speak(text) {
        if (!('speechSynthesis' in window)) return;
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = langSel.value;
        const voice = speechSynthesis.getVoices().find((v) => v.lang === langSel.value) ||
                      speechSynthesis.getVoices().find((v) => v.lang.startsWith(langSel.value.slice(0, 2)));
        if (voice) u.voice = voice;
        speechSynthesis.speak(u);
    }

    // Speech to text
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
        micBtn.title = 'Voice input needs Chrome or Edge';
        micBtn.addEventListener('click', () => add('assistant', 'Voice input works in Chrome or Edge. Please type here instead.'));
        return;
    }
    let rec = null;
    micBtn.addEventListener('click', () => {
        if (!window.isSecureContext) {
            add('assistant', 'The microphone works only when the website is opened at http://localhost:5000 (or an https site). Please open it there, or type here.');
            return;
        }
        if (rec) { rec.stop(); return; }
        rec = new SR();
        rec.lang = langSel.value;
        rec.interimResults = true;
        rec.onresult = (e) => {
            input.value = [...e.results].map((r) => r[0].transcript).join('');
            if (e.results[e.results.length - 1].isFinal) send(input.value);
        };
        rec.onerror = () => { add('assistant', 'Could not hear you. Allow the microphone and try again.'); };
        rec.onend = () => { micBtn.classList.remove('listening'); rec = null; };
        micBtn.classList.add('listening');
        rec.start();
    });
})();
