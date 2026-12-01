// True while a refill request is still running.
var isRefillingCache = false;

/**
 * Asks the server to add more puzzles to the session cache, without making the game wait.
 * It reuses warmup.php, so no new endpoint is needed. Only one refill runs at a time,
 * because PHP locks the session and extra requests would just queue behind each other.
 * A failed refill is ignored: the next puzzle load tries again.
 */
function refillPuzzleCache() {
    if (isRefillingCache) {
        return;
    }
    isRefillingCache = true;

    fetch('/api/warmup.php', { credentials: 'same-origin' })
        .catch(function () {
            // The game still works from whatever is already cached.
        })
        .finally(function () {
            isRefillingCache = false;
        });
}

/**
 * Loads one puzzle from our PHP API.
 * The answer stays in the PHP session, so this function returns only the image URL.
 */
async function getPuzzle() {
    const response = await fetch('/api/puzzle.php', {
        credentials: 'same-origin'
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || 'Could not load the puzzle');
    }

    // Not awaited: the puzzle is returned straight away while the refill runs.
    refillPuzzleCache();

    return data.question;
}

/**
 * Puts a picture into an <img> and finishes only when it has really loaded.
 * Setting src alone returns at once, while the old picture is still on screen.
 */
function waitForImage(img, url) {
    return new Promise(function (resolve, reject) {
        img.onload = function () { resolve(); };
        img.onerror = function () { reject(new Error('Puzzle picture did not load')); };
        img.src = url;
    });
}

/**
 * Loads the next puzzle and shows it, trying up to 3 times.
 * The old picture is hidden first, so a player can never answer an old puzzle
 * after the server has already moved to the new answer. A retry asks for a new
 * puzzle, which also replaces the stored answer, so the two stay matched.
 */
async function loadPuzzleInto(img) {
    img.style.visibility = 'hidden';
    var lastError = null;

    for (var attempt = 1; attempt <= 3; attempt++) {
        try {
            var url = await getPuzzle();
            await waitForImage(img, url);
            img.style.visibility = 'visible';
            return;
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError;
}

/**
 * Sends one guess to the answer endpoint.
 * The session cookie from getPuzzle must go with this request, or PHP has no answer to check.
 */
async function submitAnswer(guess) {
    const response = await fetch('/api/answer.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ guess: guess })
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || 'Could not submit the guess');
    }

    return data.correct;
}
