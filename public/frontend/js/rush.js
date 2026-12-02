/**
 * Puzzle Rush controller.
 *
 * Runs the countdown, tracks strikes (3, or 1 in Survival), loads puzzles from the
 * cache and submits the score to /api/rush.php when the run ends.
 * Load sound.js before this file.
 */

var durationSeconds = 300; // Default 5 minutes
var timeRemaining = 300;
var isSurvivalMode = false;
var timerInterval = null;

var solvedCount = 0;
var strikeCount = 0;
var isGameOver = false;
var isCheckingGuess = false;
var currentModeKey = '5m';

/**
 * Reads the format from the address, for example rush.html?duration=60
 * or rush.html?mode=survival.
 */
function configureRushMode() {
    var params = new URLSearchParams(window.location.search);
    var modeParam = params.get('mode');
    var durationParam = parseInt(params.get('duration'), 10);

    var modeLabel = document.getElementById('rush-mode-label');
    var timerEl = document.getElementById('rush-timer');

    if (modeParam === 'survival') {
        isSurvivalMode = true;
        currentModeKey = 'survival';
        if (modeLabel) {
            modeLabel.textContent = 'Survival Mode';
            modeLabel.classList.replace('ico-rush', 'ico-skull');
        }
        if (timerEl) timerEl.textContent = 'SURVIVAL';

        // Survival allows 1 strike, so the extra indicators are hidden.
        var s2 = document.getElementById('strike-2');
        var s3 = document.getElementById('strike-3');
        if (s2) s2.style.display = 'none';
        if (s3) s3.style.display = 'none';
    } else {
        if (!isNaN(durationParam) && [60, 300, 600].indexOf(durationParam) !== -1) {
            durationSeconds = durationParam;
        } else {
            durationSeconds = 300;
        }

        timeRemaining = durationSeconds;
        currentModeKey = durationSeconds === 60 ? '1m' : (durationSeconds === 600 ? '10m' : '5m');

        if (modeLabel) {
            modeLabel.textContent = (durationSeconds / 60) + '-Minute Rush';
        }
        updateTimerDisplay();
    }
}

/** Updates the countdown display. */
function updateTimerDisplay() {
    if (isSurvivalMode) return;

    var timerEl = document.getElementById('rush-timer');
    if (!timerEl) return;

    var minutes = Math.floor(timeRemaining / 60);
    var seconds = timeRemaining % 60;
    timerEl.textContent = (minutes < 10 ? '0' : '') + minutes + ':' + (seconds < 10 ? '0' : '') + seconds;

    if (timeRemaining <= 30) {
        timerEl.classList.add('urgent');
    } else {
        timerEl.classList.remove('urgent');
    }
}

/**
 * Ticks the countdown every second. Calls endRushGame when time runs out.
 */
function startRushTimer() {
    if (isSurvivalMode) return;

    timerInterval = setInterval(function () {
        if (isGameOver) {
            clearInterval(timerInterval);
            return;
        }

        timeRemaining--;
        updateTimerDisplay();

        if (timeRemaining <= 0) {
            endRushGame('Time expired!');
        }
    }, 1000);
}

/** Loads the profile to show the all-time best in the header. */
function loadUserHighScore() {
    fetch('/api/me.php', { credentials: 'same-origin' })
        .then(function (res) {
            if (res.status === 401) {
                window.location.href = 'login.html';
                return null;
            }
            return res.json();
        })
        .then(function (data) {
            if (data && document.getElementById('header-high-score')) {
                document.getElementById('header-high-score').textContent = data.rush_high_score;
            }
        });
}

/**
 * Loads a puzzle from the session cache.
 * The first load shows a tip, so the player has something to read.
 */
function loadNextRushPuzzle() {
    if (isGameOver) return;

    var img = document.getElementById('rush-puzzle-img');

    if (solvedCount === 0 && typeof showLoadingTip === 'function') {
        showLoadingTip('Rush Tip');
    }

    // No answering until the new picture is on screen.
    setAnswerControls('rush-input', 'btn-rush-submit', false);

    loadPuzzleInto(img)
        .then(function () {
            if (!isGameOver) setAnswerControls('rush-input', 'btn-rush-submit', true);
        })
        .catch(function (err) {
            console.error('Puzzle load error:', err);
            var feedback = document.getElementById('rush-feedback');
            if (feedback) {
                feedback.textContent = 'Could not load the puzzle. Please refresh the page.';
                feedback.className = 'rush-feedback wrong';
            }
        });
}

/**
 * Ends the run, plays the game-over sound, submits the score
 * to /api/rush.php and shows the summary.
 */
function endRushGame(reason) {
    if (isGameOver) return;
    isGameOver = true;

    if (timerInterval) {
        clearInterval(timerInterval);
    }

    setAnswerControls('rush-input', 'btn-rush-submit', false);

    // Game-over sound.
    if (typeof playSound === 'function') { playSound('gameover'); }

    // Send the finished run to the server.
    fetch('/api/rush.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            solved: solvedCount,
            mode: currentModeKey,
            strikes: strikeCount
        })
    })
        .then(function (res) { return res.json(); })
        .then(function (result) {
            var modal = document.getElementById('rush-summary-modal');
            var scoreVal = document.getElementById('summary-score-val');
            var highBadge = document.getElementById('summary-high-badge');

            if (scoreVal) scoreVal.textContent = solvedCount;
            if (highBadge && result.is_new_high_score) {
                highBadge.hidden = false;
                // A new best gets the cheering pose.
                document.getElementById('summary-monkey').src = 'assets/art/monkey-win.svg';
            }
            if (modal) modal.hidden = false;

            // Announced after the popup is visible, so the mascot has a position.
            if (result.is_new_high_score) {
                announce('game:celebrate', document.getElementById('summary-monkey'));
            }
        })
        .catch(function (err) {
            console.error('Error saving rush score:', err);
        });
}

/**
 * Attaches the submit listeners. Submit plays a click, then a solve or strike sound.
 */
function setupRushEvents() {
    var form = document.getElementById('rush-form');
    if (!form) return;

    setupKeypad('rush-input');

    form.addEventListener('submit', function (event) {
        event.preventDefault();

        if (isGameOver || isCheckingGuess) return;

        var input = document.getElementById('rush-input');
        var feedback = document.getElementById('rush-feedback');
        var guessText = input.value.trim();

        if (!/^[0-9]$/.test(guessText)) {
            return;
        }

        // Click sound on submit.
        if (typeof playSound === 'function') { playSound('click'); }

        isCheckingGuess = true;

        submitAnswer(Number(guessText))
            .then(function (correct) {
                if (correct) {
                    // Correct: count the solve and play the solve sound.
                    solvedCount++;
                    document.getElementById('rush-solve-count').textContent = solvedCount;

                    if (feedback) {
                        feedback.textContent = '✓ Correct!';
                        feedback.className = 'rush-feedback correct';
                    }

                    if (typeof playSound === 'function') { playSound('solve'); }
                    announce('game:correct', input);

                    // Toast: affirmation and maths fact for the solved digit.
                    if (typeof fetchAndShowToast === 'function') {
                        fetchAndShowToast(Number(guessText), '✓ Correct!');
                    }

                    loadNextRushPuzzle();
                } else {
                    // Wrong: add a strike and play the strike sound.
                    strikeCount++;

                    if (feedback) {
                        feedback.textContent = '✗ Strike ' + strikeCount + ' / 3!';
                        feedback.className = 'rush-feedback wrong';
                    }

                    if (typeof playSound === 'function') { playSound('strike'); }
                    announce('game:wrong', input);

                    // Toast: encouragement on a strike.
                    if (typeof fetchAndShowToast === 'function') {
                        fetchAndShowToast(Number(guessText), 'Strike ' + strikeCount + ' / 3');
                    }

                    var strikeBox = document.getElementById('strike-' + strikeCount);
                    if (strikeBox) {
                        strikeBox.classList.add('active');
                        strikeBox.textContent = '✕';
                    }

                    // The game-over sound plays inside endRushGame.
                    if (isSurvivalMode || strikeCount >= 3) {
                        endRushGame('3 Strikes accumulated!');
                    } else {
                        loadNextRushPuzzle();
                    }
                }
            })
            .catch(function () {
                if (feedback) {
                    feedback.textContent = 'Could not submit answer. Check connection.';
                    feedback.className = 'rush-feedback wrong';
                }
            })
            .finally(function () {
                isCheckingGuess = false;
            });
    });

    // Play Again reloads the page.
    var replayBtn = document.getElementById('btn-play-again');
    if (replayBtn) {
        replayBtn.addEventListener('click', function () {
            window.location.reload();
        });
    }
}

// Start the game when the page loads.
window.addEventListener('load', function () {
    configureRushMode();
    loadUserHighScore();
    setupRushEvents();
    loadNextRushPuzzle();
    startRushTimer();
});
