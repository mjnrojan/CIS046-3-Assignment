/**
 * 1v1 Puzzle Battle controller.
 *
 * Matchmaking queue (ratings within 200), room polling every 1.5 seconds,
 * bot fallback, a shared 3 minute clock, a live race bar and the result
 * (+25 rating for a win, -15 for a loss). Load sound.js before this file.
 */

var MATCH_SECONDS = 180; // 3 minutes, same as MatchmakingService::MATCH_SECONDS
var timeRemaining = MATCH_SECONDS;
var matchEndsAt = 0; // Browser time (ms) when the match ends
var matchTimer = null;
var isBattleOver = false;
var isCheckingGuess = false;

var playerScore = 0;
var opponentScore = 0;
var playerStrikes = 0;
var opponentStrikes = 0;

var userRating = 500;
var opponentRating = 520;
var currentUsername = 'Player';
var opponentUsername = 'Opponent';

// Multiplayer state
var activeRoomId = null;
var isMultiplayer = false;
var queuePollingInterval = null;
var roomSyncInterval = null;
var queueElapsedSeconds = 0;
var maxQueueSeconds = 60; // 1-minute search window

// Timer for the bot opponent (solo matches only).
var opponentBotTimer = null;

/**
 * Starts matchmaking when battle.html opens.
 * Loads the profile for the header and rating.
 */
function startMatchmaking() {
    fetch('/api/me.php', { credentials: 'same-origin' })
        .then(function (res) {
            if (res.status === 401) {
                window.location.href = 'login.html';
                return null;
            }
            return res.json();
        })
        .then(function (user) {
            if (!user) return;

            currentUsername = user.username;
            userRating = user.battle_rating || 500;

            var pNameEl = document.getElementById('player-username');
            var pRatingEl = document.getElementById('player-rating-badge');
            if (pNameEl) pNameEl.textContent = currentUsername;
            if (pRatingEl) pRatingEl.textContent = userRating;

            var qSubtitle = document.getElementById('queue-subtitle');
            if (qSubtitle) {
                qSubtitle.textContent = 'Searching for players near ~' + userRating + ' Elo (±200 rating range).';
            }

            // Join the queue.
            joinQueue();
        });
}

/** Sends queue_join to /api/battle.php and starts polling. */
function joinQueue() {
    fetch('/api/battle.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'queue_join' })
    })
        .then(function (res) { return res.json(); })
        .then(function () {
            queueElapsedSeconds = 0;
            updateQueueTimerDisplay();

            // Poll every 1.5 seconds for an opponent.
            queuePollingInterval = setInterval(pollMatchmakingQueue, 1500);
        });
}

/** Polls /api/battle.php for a matched room and refreshes the heartbeat. */
function pollMatchmakingQueue() {
    queueElapsedSeconds++;
    updateQueueTimerDisplay();

    // After 60 seconds with no match, offer the fallback options.
    if (queueElapsedSeconds >= maxQueueSeconds) {
        clearInterval(queuePollingInterval);
        var qTitle = document.getElementById('queue-title');
        var qStatus = document.getElementById('queue-status');
        if (qTitle) qTitle.textContent = 'No Opponent Found';
        if (qStatus) {
            qStatus.textContent = 'No player within 200 Elo found. Battle Challenger Bot or search again?';
        }
        return;
    }

    fetch('/api/battle.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'queue_poll' })
    })
        .then(function (res) { return res.json(); })
        .then(function (data) {
            if (data.status === 'matched') {
                // Match found.
                clearInterval(queuePollingInterval);
                activeRoomId = data.room_id;
                isMultiplayer = true;

                opponentUsername = data.opponent_name;
                opponentRating = data.opponent_rating;

                launchMatch();
            }
        })
        .catch(function (err) {
            console.error('Error polling matchmaking queue:', err);
        });
}

/** Updates the queue timer on the searching popup. */
function updateQueueTimerDisplay() {
    var timerEl = document.getElementById('queue-timer');
    if (!timerEl) return;

    var minutes = Math.floor(queueElapsedSeconds / 60);
    var seconds = queueElapsedSeconds % 60;
    var str = (minutes < 10 ? '0' : '') + minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
    timerEl.textContent = str + ' / 01:00';
}

/** Starts a solo match against the bot. */
function startSoloBotMatch() {
    if (queuePollingInterval) clearInterval(queuePollingInterval);

    fetch('/api/battle.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start' })
    })
        .then(function (res) { return res.json(); })
        .then(function (data) {
            isMultiplayer = false;
            activeRoomId = null;

            opponentUsername = data.opponent_name;
            opponentRating = data.opponent_rating;

            launchMatch();
            startOpponentBotAI();
        });
}

/** Starts the battle once an opponent (player or bot) is paired. */
function launchMatch() {
    // Hide the matchmaking popup.
    var modal = document.getElementById('matchmaking-modal');
    if (modal) modal.hidden = true;

    // Update the opponent display.
    var oNameEl = document.getElementById('opponent-name');
    var oRatingEl = document.getElementById('opponent-rating-badge');
    if (oNameEl) oNameEl.textContent = opponentUsername;
    var oPlateEl = document.getElementById('opponent-username-plate');
    if (oPlateEl) oPlateEl.textContent = opponentUsername;
    if (oRatingEl) oRatingEl.textContent = opponentRating;

    // A bot match keeps this local end time. A live match takes it from the server.
    timeRemaining = MATCH_SECONDS;
    matchEndsAt = Date.now() + MATCH_SECONDS * 1000;
    updateTimerDisplay();
    startBattleTimer();

    if (isMultiplayer) {
        // Sync once now so the clock is right, then every 1.5 seconds.
        syncMultiplayerRoom();
        roomSyncInterval = setInterval(syncMultiplayerRoom, 1500);
    }

    loadNextBattlePuzzle();
}

/** Syncs the room with the server for live matches. */
function syncMultiplayerRoom() {
    if (isBattleOver || !activeRoomId) return;

    fetch('/api/battle.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            action: 'room_sync',
            room_id: activeRoomId,
            score: playerScore,
            strikes: playerStrikes
        })
    })
        .then(function (res) { return res.json(); })
        .then(function (data) {
            // Ignore error replies, and replies that arrive after the match ended.
            if (!data || data.error || isBattleOver) return;

            applyServerClock(data.seconds_left);

            var opponentWasOut = opponentStrikes >= 3;

            opponentScore = data.opponent_score;
            opponentStrikes = data.opponent_strikes;

            // Update the opponent's score.
            var oScoreEl = document.getElementById('opponent-score');
            if (oScoreEl) oScoreEl.textContent = opponentScore;

            // Update the opponent's strike boxes.
            for (var i = 1; i <= 3; i++) {
                var sBox = document.getElementById('o-strike-' + i);
                if (sBox) {
                    if (i <= opponentStrikes) {
                        sBox.classList.add('struck');
                        sBox.textContent = '✕';
                    } else {
                        sBox.classList.remove('struck');
                        sBox.textContent = '✕';
                    }
                }
            }

            updateRaceBar();

            // Tell the player once when the opponent strikes out. The match goes on.
            if (!opponentWasOut && opponentStrikes >= 3 && playerStrikes < 3) {
                showBattleMessage('Opponent is out! Keep solving until time runs out.', 'correct');
            }

            endIfBothOut();

            // The server closed the room, so this screen ends too.
            // endBattle does nothing if it already ran.
            if (data.room_status === 'finished') {
                endBattle('Match over!');
            }
        })
        .catch(function (err) {
            console.error('Room sync error:', err);
        });
}

/** Shows the countdown as MM:SS. */
function updateTimerDisplay() {
    var timerEl = document.getElementById('battle-timer');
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
 * Moves the end time to match the server clock.
 * The earliest end time wins, so the display never jumps backwards.
 */
function applyServerClock(secondsLeft) {
    if (typeof secondsLeft !== 'number') return;

    matchEndsAt = Math.min(matchEndsAt, Date.now() + secondsLeft * 1000);
}

/**
 * Runs the countdown. Time left comes from the end time on every tick,
 * so a slowed-down tab shows the right time when it wakes up.
 */
function startBattleTimer() {
    matchTimer = setInterval(function () {
        if (isBattleOver) {
            clearInterval(matchTimer);
            return;
        }

        timeRemaining = Math.max(0, Math.ceil((matchEndsAt - Date.now()) / 1000));
        updateTimerDisplay();

        if (timeRemaining <= 0) {
            endBattle('Time expired!');
        }
    }, 500);
}

/**
 * Plays the bot opponent in solo matches.
 * It scores now and then, makes the odd mistake, and stops at 2 strikes
 * so it never knocks itself out.
 */
function startOpponentBotAI() {
    function scheduleNextAction() {
        if (isBattleOver || isMultiplayer) return;

        // The bot answers every 7 to 12 seconds.
        var delay = Math.floor(Math.random() * 5000) + 7000;

        opponentBotTimer = setTimeout(function () {
            if (isBattleOver || isMultiplayer) return;

            // 5% chance of a mistake, capped at 2 strikes.
            var isMistake = Math.random() < 0.05;

            if (isMistake && opponentStrikes < 2) {
                opponentStrikes++;
                var strikeBox = document.getElementById('o-strike-' + opponentStrikes);
                if (strikeBox) {
                    strikeBox.classList.add('struck');
                    strikeBox.textContent = '✕';
                }
            } else {
                opponentScore++;
                var oScoreEl = document.getElementById('opponent-score');
                if (oScoreEl) oScoreEl.textContent = opponentScore;
                updateRaceBar();
            }

            scheduleNextAction();
        }, delay);
    }

    scheduleNextAction();
}

/** Sets the width of the race bar. */
function updateRaceBar() {
    var playerBar = document.getElementById('race-bar-player');
    var opponentBar = document.getElementById('race-bar-opponent');
    if (!playerBar || !opponentBar) return;

    var total = playerScore + opponentScore;
    if (total === 0) {
        playerBar.style.width = '50%';
        opponentBar.style.width = '50%';
        return;
    }

    var playerPercent = Math.round((playerScore / total) * 100);
    playerPercent = Math.max(10, Math.min(90, playerPercent));
    var opponentPercent = 100 - playerPercent;

    playerBar.style.width = playerPercent + '%';
    opponentBar.style.width = opponentPercent + '%';
}

/** Loads the next puzzle. Answering stays locked until its picture loads. */
function loadNextBattlePuzzle() {
    if (isBattleOver) return;

    var img = document.getElementById('battle-puzzle-img');

    isCheckingGuess = true;
    setAnswerControls('battle-input', 'battle-submit-btn', false);

    loadPuzzleInto(img)
        .then(function () {
            // The match may have ended while the picture loaded.
            if (isBattleOver || playerStrikes >= 3) return;

            isCheckingGuess = false;
            setAnswerControls('battle-input', 'battle-submit-btn', true);
        })
        .catch(function (err) {
            console.error('Puzzle load error:', err);
            showBattleMessage('Could not load the puzzle. Please check your connection.', 'wrong');
        });
}

/**
 * Handles a guess and syncs the state.
 * Plays a click, then a solve or strike sound.
 */
function handleBattleSubmit(event) {
    if (event && event.preventDefault) {
        event.preventDefault();
    }

    if (isBattleOver || isCheckingGuess) return;

    var input = document.getElementById('battle-input');
    var feedback = document.getElementById('battle-feedback');
    var guessText = input ? input.value.trim() : '';

    if (!/^[0-9]$/.test(guessText)) {
        return;
    }

    // Click sound on submit.
    if (typeof playSound === 'function') { playSound('click'); }

    isCheckingGuess = true;
    if (input) input.disabled = true;

    submitAnswer(Number(guessText))
        .then(function (correct) {
            if (correct) {
                playerScore++;
                var pScoreEl = document.getElementById('player-score');
                if (pScoreEl) pScoreEl.textContent = playerScore;

                if (feedback) {
                    feedback.textContent = '✓ Correct!';
                    feedback.className = 'battle-feedback correct';
                }

                // Solve sound.
                if (typeof playSound === 'function') { playSound('solve'); }
                announce('game:correct', input);

                updateRaceBar();

                // Sync the score now so the opponent sees it at once.
                if (isMultiplayer) syncMultiplayerRoom();

                loadNextBattlePuzzle();
            } else {
                playerStrikes++;
                var strikeBox = document.getElementById('p-strike-' + playerStrikes);
                if (strikeBox) {
                    strikeBox.classList.add('struck');
                    strikeBox.textContent = '✕';
                }

                if (feedback) {
                    feedback.textContent = '✗ Strike ' + playerStrikes + ' / 3!';
                    feedback.className = 'battle-feedback wrong';
                }

                // Strike sound.
                if (typeof playSound === 'function') { playSound('strike'); }
                announce('game:wrong', input);

                // Sync the strikes now.
                if (isMultiplayer) syncMultiplayerRoom();

                if (playerStrikes >= 3) {
                    lockOutPlayer();
                } else {
                    loadNextBattlePuzzle();
                }
            }
        })
        .catch(function () {
            if (feedback) {
                feedback.textContent = 'Could not submit answer. Check connection.';
                feedback.className = 'battle-feedback wrong';
            }
            isCheckingGuess = false;
            if (input) input.disabled = false;
        });
}

/**
 * Shows a short message under the answer box.
 * type is "correct" (green) or "wrong" (red).
 */
function showBattleMessage(text, type) {
    var feedback = document.getElementById('battle-feedback');
    if (!feedback) return;

    feedback.textContent = text;
    feedback.className = 'battle-feedback ' + type;
}

/**
 * Runs on the third strike. The player can no longer answer, but the timer
 * and sync keep running so the opponent can try to beat the score.
 */
function lockOutPlayer() {
    // isCheckingGuess stays true as a second guard against another submit.
    isCheckingGuess = true;
    setAnswerControls('battle-input', 'battle-submit-btn', false);

    showBattleMessage('3 strikes! You are out. Waiting for your opponent.', 'wrong');
    endIfBothOut();
}

/** Ends the match early when neither player can answer any more. */
function endIfBothOut() {
    if (playerStrikes >= 3 && opponentStrikes >= 3) {
        endBattle('Both players struck out!');
    }
}

/** Stops the duel on this screen, then asks the server for the result. */
function endBattle(reason) {
    if (isBattleOver) return;
    isBattleOver = true;

    if (matchTimer) clearInterval(matchTimer);
    if (queuePollingInterval) clearInterval(queuePollingInterval);
    if (roomSyncInterval) clearInterval(roomSyncInterval);
    if (opponentBotTimer) clearTimeout(opponentBotTimer);

    setAnswerControls('battle-input', 'battle-submit-btn', false);

    sendBattleResult(reason, 5);
}

/**
 * Sends the finish request. The server answers 409 if the match is not over,
 * so this waits 1 second and asks again, a limited number of times.
 */
function sendBattleResult(reason, triesLeft) {
    fetch('/api/battle.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            action: 'finish',
            player_score: playerScore,
            opponent_score: opponentScore,
            player_strikes: playerStrikes,
            opponent_strikes: opponentStrikes,
            room_id: activeRoomId
        })
    })
        .then(function (res) {
            if (res.status === 409 && triesLeft > 1) {
                setTimeout(function () { sendBattleResult(reason, triesLeft - 1); }, 1000);
                return null;
            }
            if (!res.ok) {
                throw new Error('Finish failed with status ' + res.status);
            }
            return res.json();
        })
        .then(function (result) {
            if (result) showBattleResult(result, reason);
        })
        .catch(function (err) {
            console.error('Error finishing battle:', err);
            showBattleError();
        });
}

/**
 * Shows the summary popup. Scores and outcome come from the server,
 * so both players see the same result.
 */
function showBattleResult(result, reason) {
    var modal = document.getElementById('battle-modal');
    var titleEl = document.getElementById('modal-title');
    var subtitleEl = document.getElementById('modal-subtitle');
    var pScoreEl = document.getElementById('modal-player-score');
    var oScoreEl = document.getElementById('modal-opponent-score');
    var ratingBadgeEl = document.getElementById('modal-rating-badge');

    if (pScoreEl) pScoreEl.textContent = result.player_score;
    if (oScoreEl) oScoreEl.textContent = result.opponent_score;
    if (subtitleEl) subtitleEl.textContent = reason;

    // Match the score bar behind the popup to the final result.
    playerScore = result.player_score;
    opponentScore = result.opponent_score;
    var hudPlayerEl = document.getElementById('player-score');
    var hudOpponentEl = document.getElementById('opponent-score');
    if (hudPlayerEl) hudPlayerEl.textContent = playerScore;
    if (hudOpponentEl) hudOpponentEl.textContent = opponentScore;
    updateRaceBar();

    if (titleEl) {
        if (result.outcome === 'win') {
            titleEl.textContent = 'VICTORY!';
            titleEl.className = 'modal-title win';
            // Victory fanfare.
            if (typeof playSound === 'function') { playSound('levelup'); }
        } else if (result.outcome === 'loss') {
            titleEl.textContent = 'DEFEAT';
            titleEl.className = 'modal-title loss';
            // Game-over sound for a loss.
            if (typeof playSound === 'function') { playSound('gameover'); }
        } else {
            titleEl.textContent = 'DRAW';
            titleEl.className = 'modal-title draw';
            // Game-over sound for a draw.
            if (typeof playSound === 'function') { playSound('gameover'); }
        }
    }

    showResultMascot(result.outcome);

    if (ratingBadgeEl) {
        var deltaStr = result.rating_delta >= 0 ? '+' + result.rating_delta : '' + result.rating_delta;
        ratingBadgeEl.textContent = 'Battle Rating: ' + result.current_rating + ' (' + deltaStr + ')';
    }

    if (modal) modal.hidden = false;

    // Announced after the popup is visible, so the mascot has a position.
    if (result.outcome === 'win') {
        announce('game:celebrate', document.getElementById('modal-monkey'));
    }
}

/** Picks the monkey's pose for the result. */
function showResultMascot(outcome) {
    var monkey = document.getElementById('modal-monkey');
    if (!monkey) return;

    var poses = { win: 'win', loss: 'sad', draw: 'idle' };
    monkey.src = 'assets/art/monkey-' + (poses[outcome] || 'idle') + '.svg';
}

/**
 * Shows the popup when no result could be fetched, so the player
 * is not stuck on a frozen screen.
 */
function showBattleError() {
    var modal = document.getElementById('battle-modal');
    var titleEl = document.getElementById('modal-title');
    var subtitleEl = document.getElementById('modal-subtitle');
    var ratingBadgeEl = document.getElementById('modal-rating-badge');

    if (titleEl) {
        titleEl.textContent = 'Result unavailable';
        titleEl.className = 'modal-title draw';
    }
    if (subtitleEl) subtitleEl.textContent = 'Could not get the result from the server.';
    if (ratingBadgeEl) ratingBadgeEl.textContent = 'Check your rating in the Arena.';

    if (modal) modal.hidden = false;
}

/** Leaves the matchmaking queue and returns to the Arena. */
function cancelMatchmaking() {
    if (queuePollingInterval) clearInterval(queuePollingInterval);

    fetch('/api/battle.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'queue_leave' })
    })
        .then(function () {
            window.location.href = 'arena.html';
        })
        .catch(function () {
            window.location.href = 'arena.html';
        });
}

/**
 * Attaches the listeners when the page loads.
 */
function setupBattleEvents() {
    var form = document.getElementById('battle-form');
    if (form) {
        form.addEventListener('submit', handleBattleSubmit);
    }

    // Digit buttons only select a number. Submit sends it.
    setupKeypad('battle-input');

    var btnBot = document.getElementById('btn-force-bot');
    if (btnBot) {
        btnBot.addEventListener('click', startSoloBotMatch);
    }

    var btnCancel = document.getElementById('btn-cancel-queue');
    if (btnCancel) {
        btnCancel.addEventListener('click', cancelMatchmaking);
    }

    startMatchmaking();
}

document.addEventListener('DOMContentLoaded', setupBattleEvents);
