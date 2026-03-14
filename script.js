// ── State ────────────────────────────────────────────────────────────────────
const DEFAULTS = {
    showAnalog:    true,
    showDigital:   true,
    showSeconds:   true,
    theme:         'light',   // 'light' | 'dark' | 'red'
    deviceId:      null,
    timesOpen:     0,
    totalDuration: 0,
    recentTimers:  [],        // Array of durations in seconds (last 10)
};

const state = { ...DEFAULTS };
let timers = [];  // Active timers array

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
    themeToggle:   $('theme-toggle'),
    clockMarks:     $('clock-marks'),
    clockWrapper:   $('clock-wrapper'),
    timerDialog:    $('timer-dialog'),
    timersContainer: $('timers-container'),
    inputs: {
        showAnalog:  $('show-analog'),
        showDigital: $('show-digital'),
        showSeconds: $('show-seconds'),
    },
    themeButtons:   document.querySelectorAll('.theme-btn'),  // Keep for legacy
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
    timer: {
        hours:   $('timer-hours'),
        minutes: $('timer-minutes'),
        seconds: $('timer-seconds'),
        startBtn: $('timer-start-btn'),
        recentList: $('timer-recent-list'),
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
    renderRecentTimers();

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
    els.links.share.href  = `/shareapp`;
    els.links.coffee.href = `https://buymeacoffee.com/doornapps?app=clock&ref=${state.deviceId}&duration=${state.totalDuration}&times=${state.timesOpen}`;
}

// ── Timer Functions ──────────────────────────────────────────────────────────
function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
        return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDuration(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
        return `${h}h ${m}m ${s}s`;
    }
    if (m > 0) {
        return `${m}m ${s}s`;
    }
    return `${s}s`;
}

function getTimerDuration() {
    const h = parseInt(els.timer.hours.value) || 0;
    const m = parseInt(els.timer.minutes.value) || 0;
    const s = parseInt(els.timer.seconds.value) || 0;
    return h * 3600 + m * 60 + s;
}

function addToRecentTimers(duration) {
    if (duration <= 0) return;
    // Remove if already exists
    state.recentTimers = state.recentTimers.filter(d => d !== duration);
    // Add to front
    state.recentTimers.unshift(duration);
    // Keep only last 10
    state.recentTimers = state.recentTimers.slice(0, 10);
    saveState();
    renderRecentTimers();
}

function renderRecentTimers() {
    els.timer.recentList.innerHTML = '';
    state.recentTimers.forEach(duration => {
        const btn = document.createElement('button');
        btn.className = 'timer-recent-item';
        btn.textContent = formatDuration(duration);
        btn.addEventListener('click', () => {
            startTimer(duration);
        });
        els.timer.recentList.appendChild(btn);
    });
}

function openTimerDialog() {
    els.timerDialog.classList.remove('hidden');
    els.timer.hours.value = '0';
    els.timer.minutes.value = '5';
    els.timer.seconds.value = '0';
    els.timer.hours.focus();
}

function closeTimerDialog() {
    els.timerDialog.classList.add('hidden');
}

function startTimer(duration) {
    if (duration <= 0) return;
    
    addToRecentTimers(duration);
    closeTimerDialog();
    
    const timer = {
        id: Date.now(),
        totalDuration: duration,
        elapsed: 0,
        paused: false,
        intervalId: null,
    };
    
    timers.push(timer);
    renderTimers();
    
    timer.intervalId = setInterval(() => {
        if (!timer.paused) {
            timer.elapsed++;
            updateTimerBar(timer.id);
        }
    }, 1000);
}

function renderTimers() {
    els.timersContainer.innerHTML = '';
    timers.forEach((timer, index) => {
        const bar = document.createElement('div');
        bar.className = 'timer-bar';
        bar.id = `timer-bar-${timer.id}`;
        bar.dataset.index = index;
        
        const elapsed = document.createElement('div');
        elapsed.className = 'timer-elapsed';
        elapsed.id = `timer-elapsed-${timer.id}`;
        
        const progress = document.createElement('div');
        progress.className = 'timer-progress';
        
        const progressBg = document.createElement('div');
        progressBg.className = 'timer-progress-bg';
        
        const progressFill = document.createElement('div');
        progressFill.className = 'timer-progress-fill';
        progressFill.id = `timer-fill-${timer.id}`;
        
        const progressText = document.createElement('div');
        progressText.className = 'timer-progress-text';
        progressText.id = `timer-text-${timer.id}`;
        
        progress.appendChild(progressBg);
        progress.appendChild(progressFill);
        progress.appendChild(progressText);
        
        const total = document.createElement('div');
        total.className = 'timer-total';
        total.id = `timer-total-${timer.id}`;
        
        const controls = document.createElement('div');
        controls.className = 'timer-controls hidden';
        controls.id = `timer-controls-${timer.id}`;
        
        const playBtn = document.createElement('button');
        playBtn.className = 'timer-control-btn timer-play-btn';
        playBtn.innerHTML = '▶';
        playBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            togglePauseTimer(timer.id);
        });
        
        const stopBtn = document.createElement('button');
        stopBtn.className = 'timer-control-btn timer-stop-btn';
        stopBtn.innerHTML = '■';
        stopBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            stopTimer(timer.id);
        });
        
        controls.appendChild(playBtn);
        controls.appendChild(stopBtn);
        
        bar.appendChild(elapsed);
        bar.appendChild(progress);
        bar.appendChild(total);
        bar.appendChild(controls);
        
        // Click to pause
        bar.addEventListener('click', () => {
            togglePauseTimer(timer.id);
        });
        
        els.timersContainer.appendChild(bar);
        updateTimerBar(timer.id);
    });
}

function updateTimerBar(timerId) {
    const timer = timers.find(t => t.id === timerId);
    if (!timer) return;
    
    const bar = document.getElementById(`timer-bar-${timerId}`);
    const elapsedEl = document.getElementById(`timer-elapsed-${timerId}`);
    const fillEl = document.getElementById(`timer-fill-${timerId}`);
    const textEl = document.getElementById(`timer-text-${timerId}`);
    const totalEl = document.getElementById(`timer-total-${timerId}`);
    const controlsEl = document.getElementById(`timer-controls-${timerId}`);
    
    if (!bar) return;
    
    const remaining = timer.totalDuration - timer.elapsed;
    const percent = Math.max(0, (remaining / timer.totalDuration) * 100);
    const isOvertime = remaining < 0;
    const isWarning = !isOvertime && remaining <= timer.totalDuration * 0.2;
    const isLastMinute = !isOvertime && remaining <= 60;
    
    // Update elapsed time display
    elapsedEl.textContent = formatTime(timer.elapsed);
    
    // Update total - always show requested time, red bg when overtime
    totalEl.textContent = formatTime(timer.totalDuration);
    if (isOvertime) {
        totalEl.style.background = '#e74c3c';
        totalEl.style.color = '#fff';
        totalEl.style.padding = '4px 8px';
        totalEl.style.borderRadius = '4px';
    } else {
        totalEl.style.background = '';
        totalEl.style.color = '';
    }
    
    // Update progress bar
    fillEl.style.width = `${Math.max(0, percent)}%`;
    
    // Update bar classes
    bar.classList.toggle('warning', isWarning && !isOvertime);
    bar.classList.toggle('overtime', isOvertime);
    bar.classList.toggle('paused', timer.paused);
    
    // Show remaining in center (minus when overtime)
    if (isOvertime) {
        textEl.textContent = '-' + formatTime(Math.abs(remaining));
    } else {
        textEl.textContent = formatTime(remaining);
    }
    textEl.style.background = 'var(--fg)';
    textEl.style.color = 'var(--bg)';
    textEl.style.padding = '4px 12px';
    textEl.style.borderRadius = '4px';
    
    // Show controls only when paused (clicked to pause)
    if (timer.paused) {
        controlsEl.classList.remove('hidden');
    } else {
        controlsEl.classList.add('hidden');
    }
}

function togglePauseTimer(timerId) {
    const timer = timers.find(t => t.id === timerId);
    if (!timer) return;
    
    timer.paused = !timer.paused;
    updateTimerBar(timerId);
}

function stopTimer(timerId) {
    const index = timers.findIndex(t => t.id === timerId);
    if (index === -1) return;
    
    const timer = timers[index];
    if (timer.intervalId) {
        clearInterval(timer.intervalId);
    }
    
    timers.splice(index, 1);
    renderTimers();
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
        // Close timer dialog when clicking outside
        if (!els.timerDialog.contains(e.target) && !els.timerDialog.classList.contains('hidden')) {
            // Don't close when clicking on the clock area
            if (!els.clockWrapper.contains(e.target)) {
                closeTimerDialog();
            }
        }
    });

    // Clock click opens timer dialog
    els.clockWrapper.addEventListener('click', e => {
        // Don't open if clicking on settings or already open dialog
        if (els.settingsPanel.contains(e.target)) return;
        if (!els.timerDialog.classList.contains('hidden')) return;
        openTimerDialog();
    });

    // Timer dialog controls
    els.timer.startBtn.addEventListener('click', () => {
        const duration = getTimerDuration();
        if (duration > 0) {
            startTimer(duration);
        }
    });

    // Input validation
    [els.timer.hours, els.timer.minutes, els.timer.seconds].forEach(input => {
        input.addEventListener('change', () => {
            let val = parseInt(input.value) || 0;
            const max = input.id === 'timer-hours' ? 99 : 59;
            if (val < 0) val = 0;
            if (val > max) val = max;
            input.value = val;
        });
    });

    // Close timer dialog on backdrop click
    els.timerDialog.addEventListener('click', e => {
        if (e.target === els.timerDialog) {
            closeTimerDialog();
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

    // Theme toggle button cycles through themes
    els.themeToggle.addEventListener('click', () => {
        const themes = ['light', 'dark', 'red'];
        const currentIndex = themes.indexOf(state.theme);
        state.theme = themes[(currentIndex + 1) % themes.length];
        updateThemeIcon();
        applyTheme();
        saveState();
    });
    updateThemeIcon();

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

function updateThemeIcon() {
    const icons = { light: '☀️', dark: '🌙', red: '🔴' };
    els.themeToggle.textContent = icons[state.theme] || '🌙';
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
