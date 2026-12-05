import WebSocketManager from './socket.js';

const IDS = ['k1', 'k2', 'm1', 'm2'];

// Each counter has a plain number and an animated one (Odometer).
// The "Animated numbers" setting picks which one shows.
function makeCounter(el) {
    el.innerHTML = '<span class="num">0</span><span class="odo"></span>';
    const num = el.firstChild;
    const odo = window.Odometer ? new window.Odometer({ el: el.lastChild, value: 0, format: 'd' }) : null;
    return {
        set(value) {
            num.textContent = value;
            if (odo) odo.update(value);
        },
        // no animation: jump straight to the value
        jump(value) {
            num.textContent = value;
            if (odo) { odo.value = value; odo.render(); }
        },
    };
}

const keys = Object.fromEntries(IDS.map((id) => {
    const lane = document.querySelector(`[data-key="${id}"]`);
    const canvas = lane.querySelector('canvas');
    return [id, {
        lane,
        canvas,
        ctx: canvas.getContext('2d'),
        names: lane.querySelectorAll('.name'), // name inside the key and in the label beside it
        bind: null,  // key bound in osu! (K1 and K2 only)
        counters: [...lane.querySelectorAll('.count')].map(makeCounter),
        bpm: lane.querySelector('.bpm-value'),
        keyEl: lane.querySelector('.key'),
        times: [],   // click times of this key, for the BPM
        pressed: false,
        count: 0,
        trails: [],
    }];
}));

// Last settings received from tosu, kept in the browser,
// so the overlay opens in the right style without waiting for tosu.
const STORE = 'ivuia-keyoverlay-settings';
let stored = null;
try { stored = JSON.parse(localStorage.getItem(STORE)); } catch { }

let defaults = {};   // values from settings.json
let saved = stored || {};  // values saved in the tosu settings
let cfg = {};
let gameState = 0;

const num = (value, fallback) =>
    value === '' || value == null || Number.isNaN(Number(value)) ? fallback : Number(value);

const isShown = (id) => id.startsWith('k') || cfg.showMouse === true;

// Older versions saved Portuguese option values; map them to the English ones.
const LEGACY = {
    'Padrão': 'Default', 'Simples': 'Default', 'Quadrado': 'Square',
    'Espremer': 'Squeeze', 'Encher pelo tempo segurado': 'Fill while held', 'Pulso a cada clique': 'Pulse on click', 'Desligada': 'Off',
    'Dentro do botão': 'Inside the key', 'Esquerda': 'Left', 'Direita': 'Right', 'Esconder': 'Hidden',
    'Teclas do osu!': 'osu! keybinds', 'K1 e K2': 'K1 and K2',
};
const english = (value) => LEGACY[value] ?? value;

// ---------- Settings ----------

function applySettings() {
    cfg = Object.fromEntries(Object.entries({ ...defaults, ...saved }).map(([k, v]) => [k, english(v)]));
    // older versions had a "Trail to the right" checkbox
    if (saved.trailDir == null && saved.invert === true) cfg.trailDir = 'Right';

    const css = document.documentElement.style;
    if (cfg.radius != null) css.setProperty('--radius', `${num(cfg.radius, 8)}px`);

    // trail fade (% of the trail that fades out) and opacity
    const clamp = (v) => Math.min(100, Math.max(0, v));
    const fade = clamp(num(cfg.trailFade, 60));
    css.setProperty('--trail-fade', `${100 - fade}%`);
    document.body.classList.toggle('no-fade', fade === 0);
    if (cfg.trailOpacity != null && cfg.trailOpacity !== '') {
        css.setProperty('--trail-opacity', clamp(num(cfg.trailOpacity, 80)) / 100);
    } else css.removeProperty('--trail-opacity');

    // colors and key spacing (on body, so they win over the chosen style)
    const colorVars = { '--key-bg': cfg.keyColor, '--text': cfg.textColor, '--border-color': cfg.borderColor,
        '--gap': cfg.keyGap != null && cfg.keyGap !== '' ? `${num(cfg.keyGap, 6)}px` : '' };
    for (const [name, value] of Object.entries(colorVars)) {
        if (value) document.body.style.setProperty(name, value);
        else document.body.style.removeProperty(name);
    }

    // "Default" = thin bar, "Square" = key with a border
    document.body.classList.toggle('simple', cfg.keyStyle !== 'Square');
    // Left = default, Right/Down are mirrored, Up/Down put the keys side by side
    const dir = cfg.trailDir || 'Left';
    document.body.classList.toggle('vertical', dir === 'Up' || dir === 'Down');
    document.body.classList.toggle('invert', dir === 'Right' || dir === 'Down');
    document.body.classList.toggle('hide-count', cfg.showCount === false);
    document.body.classList.toggle('anim-numbers', cfg.animNumbers !== false);
    // older versions saved on/off
    const anim = cfg.pressAnim === false ? 'Off' : cfg.pressAnim === true || !cfg.pressAnim ? 'Squeeze' : cfg.pressAnim;
    const animClass = { 'Squeeze': 'squeeze', 'Fill while held': 'fill', 'Pulse on click': 'pulse' }[anim];
    document.body.classList.remove('anim-squeeze', 'anim-fill', 'anim-pulse');
    if (animClass) document.body.classList.add(`anim-${animClass}`);
    document.body.style.fontFamily = cfg.fontName ? `"${cfg.fontName}", sans-serif` : '';

    const body = document.body;
    renderNames();
    const side = { 'Left': 'left', 'Right': 'right', 'Hidden': 'hide' }[cfg.namePos];
    body.classList.remove('name-left', 'name-right', 'name-hide');
    if (side) body.classList.add(`name-${side}`);
    const bpmSide = { 'Left': 'left', 'Right': 'right' }[cfg.bpmPos];
    body.classList.toggle('bpm-left', bpmSide === 'left');
    body.classList.toggle('bpm-right', bpmSide === 'right');

    // every visible key gets a grid row
    const colors = { k1: cfg.colorK1, k2: cfg.colorK2, m1: cfg.colorMouse, m2: cfg.colorMouse };
    let row = 0;
    for (const id of IDS) {
        const { lane } = keys[id];
        lane.classList.toggle('off', !isShown(id));
        lane.style.setProperty('--accent', colors[id] || '#ffffff');
        if (isShown(id)) lane.style.setProperty('--row', ++row);
    }

    updateVisibility();
}

// "osu! keybinds" shows the bound key (e.g. Z, X); "K1 and K2" shows K1, K2, M1, M2
function renderNames() {
    for (const id of IDS) {
        const key = keys[id];
        const text = cfg.nameText !== 'K1 and K2' && key.bind ? key.bind : id.toUpperCase();
        key.names.forEach((el) => el.textContent = text);
    }
}

// Shows the overlay only after the saved settings are applied.
// The short wait makes sure the right style has been drawn.
function reveal() {
    if (document.body.classList.contains('loading')) {
        setTimeout(() => document.body.classList.remove('loading'), 30);
    }
}

function updateVisibility() {
    const playing = gameState === 2 || gameState === 7; // playing or results screen
    document.body.classList.toggle('concealed', cfg.onlyPlaying === true && !playing);
}

// ---------- Keys ----------

function closeTrail(key, now) {
    const last = key.trails[key.trails.length - 1];
    if (last && last.end === null) last.end = now;
}

function updateKey(id, isPressed, count) {
    const key = keys[id];
    const now = performance.now();
    const clicked = count > key.count;

    if (count < key.count) key.times = []; // new play
    else if (clicked) {
        key.times.push(now);
        if (document.body.classList.contains('anim-pulse')) pulse(key);
    }

    if (isPressed && (!key.pressed || clicked)) {
        closeTrail(key, now);
        key.trails.push({ start: now, end: null });
    } else if (!isPressed && key.pressed) {
        closeTrail(key, now);
    } else if (!isPressed && clicked) {
        // click faster than tosu's polling
        key.trails.push({ start: now, end: now });
    }

    key.pressed = isPressed;
    key.lane.classList.toggle('pressed', isPressed);
    key.count = count;
    if (cfg.animNumbers === false) key.counters.forEach((c) => c.jump(count));
    else key.counters.forEach((c) => c.set(count));
}

// Pulse: a glow comes out of the key on each click, stronger the faster you tap
function pulse(key) {
    const recent = key.times.slice(-5);
    const rate = recent.length < 2 ? 0 : (recent.length - 1) * 1000 / (recent[recent.length - 1] - recent[0]);
    const strength = Math.min(1, Math.max(0.35, (rate * 30) / 220)); // 220 bpm = full glow
    const size = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pulse-size')) || 14;
    const color = key.lane.style.getPropertyValue('--accent') || '#ffffff';
    key.keyEl.animate([
        { boxShadow: `0 0 0 0 ${color}` },
        { boxShadow: `0 0 ${size * strength * 1.5}px ${size * strength * 0.5}px transparent` },
    ], { duration: 250 + 250 * strength, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
}

// ---------- Trail drawing (the key is on the right, or at the bottom when vertical) ----------
// Right and Down are mirrored in css/style.css.

function draw() {
    const now = performance.now();
    const speed = num(cfg.trailSpeed, 350) / 1000; // px per millisecond
    const ratio = window.devicePixelRatio || 1;
    const radius = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--trail-radius')) || 0;
    const vertical = document.body.classList.contains('vertical');

    for (const id of IDS) {
        const key = keys[id];
        const { ctx, canvas } = key;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;

        // resizing also clears the canvas
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.fillStyle = cfg.trailKeyColor === false && cfg.trailColor
            ? cfg.trailColor
            : key.lane.style.getPropertyValue('--accent') || '#ffffff';

        const length = vertical ? height : width;

        // drop what already left the screen
        key.trails = key.trails.filter((t) => t.end === null || (now - t.end) * speed < length);

        for (const trail of key.trails) {
            const near = trail.end === null ? 0 : (now - trail.end) * speed;
            const far = Math.min(length, Math.max((now - trail.start) * speed, near + 3));
            const rect = vertical
                ? [0, height - far, width, far - near]
                : [width - far, 0, far - near, height];

            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(...rect, radius);
            else ctx.rect(...rect);
            ctx.fill();
        }
    }

    requestAnimationFrame(draw);
}

// ---------- BPM ----------

setInterval(() => {
    const now = performance.now();

    // BPM per key: in a stream, each key is pressed twice per beat
    for (const key of Object.values(keys)) {
        key.times = key.times.filter((t) => now - t < 1500);
        const n = key.times.length;
        const rate = n < 2 ? 0 : (n - 1) * 1000 / (key.times[n - 1] - key.times[0]);
        key.bpm.textContent = Math.round(rate * 30);
    }
}, 100);

// ---------- tosu ----------

const socket = new WebSocketManager(window.location.host);

socket.sendCommand('getSettings', encodeURI(window.COUNTER_PATH));
socket.commands(({ command, message }) => {
    if (command !== 'getSettings') return;
    saved = { ...saved, ...message };
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { }
    applySettings();
    reveal();
});

socket.api_v2((data) => {
    gameState = data.state?.number ?? gameState;
    updateVisibility();

    // names of the keys bound in osu!
    for (const id of ['k1', 'k2']) {
        const bind = data.settings?.keybinds?.osu?.[id];
        if (bind && bind !== keys[id].bind) {
            keys[id].bind = bind;
            renderNames();
        }
    }
}, [
    { field: 'state', keys: ['number'] },
    { field: 'settings', keys: [{ field: 'keybinds', keys: [{ field: 'osu', keys: ['k1', 'k2'] }] }] },
]);

socket.api_v2_precise((data) => {
    if (!data.keys) return;
    for (const id of IDS) {
        if (data.keys[id]) updateKey(id, data.keys[id].isPressed, data.keys[id].count);
    }
}, ['keys']);

// ---------- Start ----------

applySettings();
draw();
if (stored) reveal();

fetch('settings.json')
    .then((response) => response.json())
    .then((list) => {
        defaults = Object.fromEntries(list.map((item) => [item.uniqueID, item.value]));
        applySettings();
    })
    .catch((error) => console.error('Could not read settings.json', error));

// no answer from tosu (e.g. opened straight in a browser): show with the defaults
setTimeout(reveal, 3000);
