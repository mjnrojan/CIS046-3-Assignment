/**
 * Classic Ladder controller.
 *
 * Loads puzzles and sends guesses. The server does the scoring.
 * Uses toast.js for messages and sound.js for audio.
 */

var currentLadderNode = 1;
var totalLadderPoints = 0;
var isSubmitting = false;

/**
 * Draws the stepping stone trail.
 * Does nothing if #stones-container is missing.
 */
function renderSteppingStones(activeNode) {
    var container = document.getElementById('stones-container');
    if (!container) return;   // wide layout has no sidebar, so this does nothing

    container.innerHTML = '';
    var maxNodeToShow = Math.max(10, activeNode + 5);

    for (var i = 1; i <= maxNodeToShow; i++) {
        var nodeEl = document.createElement('div');
        nodeEl.className = 'stone-node';

        if (i < activeNode) {
            nodeEl.classList.add('completed');
            nodeEl.innerHTML = 'Node #' + i + ' ✔';
        } else if (i === activeNode) {
            nodeEl.classList.add('active');
            nodeEl.innerHTML = 'Node #' + i;
        } else {
            nodeEl.textContent = 'Node #' + i;
        }

        container.appendChild(nodeEl);
    }
}

/** Loads the ladder state from /api/ladder.php. */
function loadLadderState() {
    fetch('/api/ladder.php', { credentials: 'same-origin' })
        .then(function (response) {
            if (response.status === 401) {
                window.location.href = 'login.html';
                return null;
            }
            return response.json();
        })
        .then(function (data) {
            if (!data) return;

            currentLadderNode = data.ladder_node;
            totalLadderPoints = data.ladder_points;

            var pointsEl  = document.getElementById('header-ladder-points');
            var nodeIndEl = document.getElementById('header-node-indicator');

            if (pointsEl)  pointsEl.textContent  = totalLadderPoints.toLocaleString();
            if (nodeIndEl) nodeIndEl.textContent  = 'Node #' + currentLadderNode;

            renderSteppingStones(currentLadderNode);
        })
        .catch(function () {
            // Header stats are not critical.
            renderSteppingStones(1);
        });
}

/**
 * Loads a new puzzle image from /api/puzzle.php.
 * A number fact shows in the toast while the image loads.
 */
function loadNextLadderPuzzle() {
    var img       = document.getElementById('ladder-puzzle-img');
    var loader    = document.getElementById('ladder-puzzle-loader');
    var statusMsg = document.getElementById('ladder-status-msg');

    if (loader) loader.style.display = 'block';
    if (img)    img.style.display    = 'none';
    if (statusMsg) {
        statusMsg.textContent = '';
        statusMsg.className   = 'status-line';
    }

    // Show a number fact while the puzzle loads.
    if (typeof showLoadingTip === 'function') { showLoadingTip(); }

    // No answering until the new picture is on screen.
    setAnswerControls('ladder-guess-input', 'btn-ladder-submit', false);

    loadPuzzleInto(img)
        .then(function () {
            if (loader) loader.style.display = 'none';
            img.style.display = 'block';
            setAnswerControls('ladder-guess-input', 'btn-ladder-submit', true);
        })
        .catch(function () {
            if (loader) loader.style.display = 'none';
            if (statusMsg) {
                statusMsg.textContent = 'Could not load puzzle. Please refresh the page.';
                statusMsg.className   = 'status-line error';
            }
        });
}

/** Attaches the submit logic. Right and wrong answers both give feedback. */
function setupLadderEvents() {
    var form = document.getElementById('ladder-form');
    if (!form) return;

    setupKeypad('ladder-guess-input');

    form.addEventListener('submit', function (event) {
        event.preventDefault();

        if (isSubmitting) return;

        var input     = document.getElementById('ladder-guess-input');
        var statusMsg = document.getElementById('ladder-status-msg');
        var submitBtn = document.getElementById('btn-ladder-submit');
        var guessText = input.value.trim();

        if (!/^[0-9]$/.test(guessText)) {
            statusMsg.textContent = 'Please enter a single digit (0–9).';
            statusMsg.className   = 'status-line error';
            return;
        }

        // Click sound on submit.
        if (typeof playSound === 'function') { playSound('click'); }

        isSubmitting = true;
        submitBtn.disabled = true;

        fetch('/api/ladder.php', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ guess: Number(guessText) })
        })
            .then(function (res) { return res.json(); })
            .then(function (result) {
                if (!result.correct) {
                    // Wrong answer: buzz and an encouraging toast.
                    statusMsg.textContent = '✗ Wrong answer — try again!';
                    statusMsg.className   = 'status-line error';
                    input.select();

                    if (typeof playSound === 'function') { playSound('strike'); }
                    announce('game:wrong', input);

                    if (typeof fetchAndShowToast === 'function') {
                        fetchAndShowToast(Number(guessText), 'Keep trying!');
                    }

                } else {
                    // Correct answer: points, jingle and toast.
                    statusMsg.textContent = '+' + result.points_earned + ' pts!';
                    statusMsg.className   = 'status-line correct';

                    totalLadderPoints = result.total_ladder_points;
                    currentLadderNode = result.next_node;

                    var pointsEl  = document.getElementById('header-ladder-points');
                    var nodeIndEl = document.getElementById('header-node-indicator');
                    if (pointsEl)  pointsEl.textContent  = totalLadderPoints.toLocaleString();
                    if (nodeIndEl) nodeIndEl.textContent  = 'Node #' + currentLadderNode;

                    renderSteppingStones(currentLadderNode);

                    if (typeof playSound === 'function') { playSound('levelup'); }

                    announce('game:correct', input);
                    announce('game:levelup', nodeIndEl);

                    // Toast: affirmation and a number fact for the solved digit.
                    if (typeof fetchAndShowToast === 'function') {
                        fetchAndShowToast(Number(guessText), '✓ Correct!');
                    }

                    // This puzzle is used up, so lock answering during the pause.
                    setAnswerControls('ladder-guess-input', 'btn-ladder-submit', false);

                    // Load the next puzzle after a short pause.
                    setTimeout(function () { loadNextLadderPuzzle(); }, 1200);
                }
            })
            .catch(function () {
                statusMsg.textContent = 'Could not submit answer. Check your connection.';
                statusMsg.className   = 'status-line error';
            })
            .finally(function () {
                isSubmitting = false;
                // Stay locked if the answer box is locked for the next puzzle.
                submitBtn.disabled = input.disabled;
            });
    });
}

// Start ladder mode when the page has loaded.
window.addEventListener('load', function () {
    renderSteppingStones(1);
    loadLadderState();
    loadNextLadderPuzzle();
    setupLadderEvents();
});
