/**
 * sound.js: the sound engine.
 *
 * Layer 1 (server): /api/sounds_preload.php returns every Freesound URL in one
 * call and keeps them in the session.
 * Layer 2 (browser): each MP3 is downloaded into memory on page load, so
 * playSound() only has to call .play().
 * If a file cannot load, a short tone made by the browser plays instead.
 *
 * Usage: playSound("click" | "solve" | "strike" | "levelup" | "gameover"),
 * toggleMute().
 */

// Buffered Audio objects by category, for example audioPool.click = [Audio, Audio].
var audioPool = {};

// Sound URLs received from /api/sounds_preload.php.
var soundUrls = {};

// Mute state, kept in localStorage across page loads.
var isMuted = (localStorage.getItem('bpa_muted') === 'true');

// True once a user gesture has unlocked browser audio.
var audioUnlocked = false;

/**
 * Fetches every sound URL in one request, then buffers each MP3.
 * Called once on page load.
 */
function preloadAllSounds() {
    fetch('/api/sounds_preload.php', { credentials: 'same-origin' })
        .then(function (res) { return res.json(); })
        .then(function (urls) {
            if (!urls) return;
            soundUrls = urls;

            // Buffer every sound as soon as its URL arrives.
            Object.keys(urls).forEach(function (category) {
                bufferSound(category, urls[category]);
            });
        })
        .catch(function (err) {
            // A sound failure must never break the game.
            console.warn('[SoundEngine] Preload failed:', err);
        });
}

/**
 * Creates two Audio objects for a category and starts the download.
 * Two copies let fast clicks overlap.
 */
function bufferSound(category, url) {
    audioPool[category] = [];
    for (var i = 0; i < 2; i++) {
        var audio = new Audio(url);
        audio.volume = 0.6;
        audio.preload = 'auto'; // tell the browser to download now
        audio.load();           // trigger download immediately
        audioPool[category].push(audio);
    }
}

/**
 * Backup tones made by the browser with the Web Audio API.
 * Each entry is a list of notes: [pitch in Hz, start in s, length in s].
 * "wave" sets the character. Square and sawtooth sound harsher than sine.
 */
var TONES = {
    click:    { wave: 'square',   notes: [[600, 0, 0.04]] },
    solve:    { wave: 'sine',     notes: [[660, 0, 0.09], [990, 0.09, 0.16]] },
    strike:   { wave: 'sawtooth', notes: [[180, 0, 0.12], [130, 0.12, 0.2]] },
    levelup:  { wave: 'triangle', notes: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.24]] },
    gameover: { wave: 'triangle', notes: [[392, 0, 0.16], [311, 0.16, 0.16], [233, 0.32, 0.36]] }
};

var toneContext = null; // one shared AudioContext, created on first use

/**
 * Plays a backup tone. It needs no download, key or internet.
 * Each note fades out to avoid a click when it stops.
 */
function playTone(category) {
    var tone = TONES[category];
    var AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!tone || !AudioContextClass) return;

    if (!toneContext) toneContext = new AudioContextClass();
    // Browsers keep audio paused until the player clicks or presses a key.
    if (toneContext.state === 'suspended') toneContext.resume();

    tone.notes.forEach(function (note) {
        var start = toneContext.currentTime + note[1];
        var end = start + note[2];
        var oscillator = toneContext.createOscillator();
        var volume = toneContext.createGain();

        oscillator.type = tone.wave;
        oscillator.frequency.value = note[0];
        volume.gain.setValueAtTime(0.12, start);
        volume.gain.exponentialRampToValueAtTime(0.001, end);

        oscillator.connect(volume);
        volume.connect(toneContext.destination);
        oscillator.start(start);
        oscillator.stop(end);
    });
}

/**
 * Plays the sound for a category: the file if it is ready, otherwise the tone.
 * Does nothing when muted. It alternates between the two clones.
 */
var poolIndex = {}; // tracks which clone to use next per category

function playSound(category) {
    if (isMuted) return;

    // readyState below 2 means the file has no playable audio yet, or failed.
    if (!audioPool[category] || audioPool[category].length === 0 || audioPool[category][0].readyState < 2) {
        playTone(category);
        return;
    }

    // Pick the next clone.
    if (poolIndex[category] === undefined) poolIndex[category] = 0;
    var idx = poolIndex[category] % audioPool[category].length;
    poolIndex[category]++;

    var audio = audioPool[category][idx];

    // Rewind in case it is still playing.
    audio.currentTime = 0;
    audio.play().catch(function () {
        // Autoplay is blocked before the first gesture. Unlock on the next interaction.
        if (!audioUnlocked) {
            pendingSound = category;
        }
    });
}

// Keep a blocked sound and play it on the first touch or click.
var pendingSound = null;

/**
 * Unlocks browser audio on the first gesture and plays any blocked sound.
 */
function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;

    // Play and pause a silent buffer to satisfy the autoplay guard.
    var silencer = new Audio();
    silencer.play().catch(function () {});

    if (pendingSound) {
        playSound(pendingSound);
        pendingSound = null;
    }
}

/**
 * Toggles mute and saves the choice in localStorage.
 */
function toggleMute() {
    isMuted = !isMuted;
    localStorage.setItem('bpa_muted', isMuted ? 'true' : 'false');
    updateMuteButtons();
}

/** Marks every mute button with the current state. art.css picks the picture. */
function updateMuteButtons() {
    document.querySelectorAll('.btn-toggle-mute').forEach(function (el) {
        el.classList.toggle('is-muted', isMuted);
        el.setAttribute('aria-pressed', String(isMuted));
    });
}

/**
 * Wires the mute buttons and the autoplay unlock, then starts the preload.
 */
function initSoundEngine() {
    updateMuteButtons();

    // Mute buttons
    document.querySelectorAll('.btn-toggle-mute').forEach(function (btn) {
        btn.addEventListener('click', function () {
            toggleMute();
        });
    });

    // Unlock audio on the first gesture anywhere on the page.
    document.addEventListener('click', unlockAudio, { once: true });
    document.addEventListener('keydown', unlockAudio, { once: true });

    // Start the preload in the background.
    preloadAllSounds();
}

document.addEventListener('DOMContentLoaded', initSoundEngine);
