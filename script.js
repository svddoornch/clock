// ── State ────────────────────────────────────────────────────────────────────
const DEFAULTS = {
    showAnalog:    true,
    showDigital:   true,
    showSeconds:   true,
    theme:         'light',   // 'light' | 'dark' | 'red'
    deviceId:      null,
    timesOpen:     0,
    totalDuration: 0
};

const state = { ...DEFAULTS };

// ── Element refs ─────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const els = {
    analogClock:    $('analog-clock'),
    digitalClock:   $('digital-clock'),
    timeDisplay:    $('time-display'),
    hourHand:       document.querySelector('.hour-hand'),
    minuteHand:     document.querySelector('.minute-hand'),
    secondHand:     document.querySelector('.second-hand'),
    settingsPanel:  $('settings-panel'),
    settingsToggle: $('settings-toggle'),
    clockMarks:     $('clock-marks'),
    inputs: {
        showAnalog:  $('show-analog'),
        showDigital: $('show-digital'),
        showSeconds: $('show-seconds'),
    },
    themeButtons:   document.querySelectorAll('.theme-btn'),
    resetBtn:       $('reset-settings'),
    stats: {
        deviceId: $('stat-device-id'),
        times:    $('stat-times'),
        duration: $('stat-duration'),
    },
    links: {
        share:  $('share-link'),
        coffee: $('coffee-link'),
    },
};

// ── Init ─────────────────────────────────────────────────────────────────────
function init() {
    loadState();
    generateClockMarks();
    setupListeners();
    applyAll();
    incrementTimesOpen();
    startDurationTimer();
    requestAnimationFrame(tick);

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
}

// ── Persistence ───────────────────────────────────────────────────────────────
function loadState() {
    try {
        const saved = JSON.parse(localStorage.getItem('clock-pwa-state') || '{}');
        Object.assign(state, saved);
    } catch {}

    if (!state.deviceId) {
        state.deviceId = 'dev_' + Math.random().toString(36).slice(2, 11);
    }

    // Sync inputs
    els.inputs.showAnalog.checked  = state.showAnalog;
    els.inputs.showDigital.checked = state.showDigital;
    els.inputs.showSeconds.checked = state.showSeconds;
    highlightActiveTheme();
}

function saveState() {
    localStorage.setItem('clock-pwa-state', JSON.stringify(state));
}

// ── Stats ─────────────────────────────────────────────────────────────────────
function incrementTimesOpen() {
    state.timesOpen++;
    saveState();
    updateStatsUI();
}

function startDurationTimer() {
    setInterval(() => {
        state.totalDuration++;
        if (state.totalDuration % 10 === 0) saveState();
        updateStatsUI();
    }, 1000);
}

function updateStatsUI() {
    els.stats.deviceId.textContent = state.deviceId;
    els.stats.times.textContent    = state.timesOpen;

    const h = Math.floor(state.totalDuration / 3600);
    const m = Math.floor((state.totalDuration % 3600) / 60);
    const s = state.totalDuration % 60;
    els.stats.duration.textContent = `${h}h ${m}m ${s}s`;

    const appUrl   = window.location.href.split('?')[0];
    const shareUrl = `${appUrl}?ref=${state.deviceId}`;
    els.links.share.href  = `mailto:?subject=Cool Clock App&body=Check it out: ${shareUrl}`;
    els.links.coffee.href = `https://buymeacoffee.com/doornapps?app=clock&ref=${state.deviceId}&duration=${state.totalDuration}&times=${state.timesOpen}`;
}

// ── Event Listeners ───────────────────────────────────────────────────────────
function setupListeners() {
    els.settingsToggle.addEventListener('click', e => {
        e.stopPropagation();
        els.settingsPanel.classList.toggle('hidden');
    });

    document.addEventListener('click', e => {
        if (!els.settingsPanel.contains(e.target) && e.target !== els.settingsToggle) {
            els.settingsPanel.classList.add('hidden');
        }
    });

    els.inputs.showAnalog.addEventListener('change', e => {
        state.showAnalog = e.target.checked; applyAll(); saveState();
    });
    els.inputs.showDigital.addEventListener('change', e => {
        state.showDigital = e.target.checked; applyAll(); saveState();
    });
    els.inputs.showSeconds.addEventListener('change', e => {
        state.showSeconds = e.target.checked; applyAll(); saveState();
    });

    els.themeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            state.theme = btn.dataset.theme;
            highlightActiveTheme();
            applyTheme();
            saveState();
        });
    });

    els.resetBtn.addEventListener('click', () => {
        localStorage.removeItem('clock-pwa-state');
        location.reload();
    });
}

function highlightActiveTheme() {
    els.themeButtons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.theme === state.theme);
    });
}

// ── Apply UI state ────────────────────────────────────────────────────────────
function applyTheme() {
    document.body.className = `theme-${state.theme}`;
    const metaTheme = { light: '#f0efea', dark: '#111111', red: '#1a0000' };
    document.querySelector('meta[name="theme-color"]').content = metaTheme[state.theme];
}

function applyAll() {
    applyTheme();

    // Toggle analog: hide the SVG (not the container) via body class
    // so that #digital-clock (a sibling) remains accessible when analog is off
    const noAnalog = !state.showAnalog;
    document.body.classList.toggle('no-analog', noAnalog);
    document.getElementById('clock-svg').classList.toggle('hidden-component', noAnalog);

    // Toggle digital independently
    els.digitalClock.classList.toggle('hidden-component', !state.showDigital);

    // Second hand
    els.secondHand.style.display = state.showSeconds ? '' : 'none';
}

// ── Clock Marks ───────────────────────────────────────────────────────────────
function generateClockMarks() {
    const NS = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < 60; i++) {
        const isMajor = i % 5 === 0;
        const angle   = (i * 6) * (Math.PI / 180);
        const r1 = isMajor ? 40 : 43;
        const r2 = 46;
        const line = document.createElementNS(NS, 'line');
        line.setAttribute('x1', 50 + r1 * Math.sin(angle));
        line.setAttribute('y1', 50 - r1 * Math.cos(angle));
        line.setAttribute('x2', 50 + r2 * Math.sin(angle));
        line.setAttribute('y2', 50 - r2 * Math.cos(angle));
        line.setAttribute('class', isMajor ? 'clock-mark' : 'clock-mark-minor');
        els.clockMarks.appendChild(line);
    }
}

// ── Clock Tick ────────────────────────────────────────────────────────────────
const pad = n => String(n).padStart(2, '0');

function tick() {
    const now = new Date();
    const H = now.getHours(), M = now.getMinutes(), S = now.getSeconds();

    // Digital
    els.timeDisplay.textContent = state.showSeconds
        ? `${pad(H)}:${pad(M)}:${pad(S)}`
        : `${pad(H)}:${pad(M)}`;

    // Analog hands
    if (state.showAnalog) {
        const hDeg = (H % 12) * 30 + M * 0.5;
        const mDeg = M * 6 + S * 0.1;
        const sDeg = S * 6;

        els.hourHand.setAttribute('transform',   `rotate(${hDeg})`);
        els.minuteHand.setAttribute('transform', `rotate(${mDeg})`);
        els.secondHand.setAttribute('transform', `rotate(${sDeg})`);
    }

    requestAnimationFrame(tick);
}

init();
