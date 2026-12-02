// True while a refill request is running.
var isRefillingCache = false;

/**
 * Asks the server to add puzzles to the session cache, without making the game wait.
 * It reuses warmup.php. Only one refill runs at a time, because PHP locks the session.
 * A failed refill is ignored. The next puzzle load tries again.
 */
function refillPuzzleCache() {
    if (isRefillingCache) {
        return;
    }
    isRefillingCache = true;

    fetch('/api/warmup.php', { credentials: 'same-origin' })
        .catch(function () {
            // The game keeps working from the puzzles already cached.
        })
        .finally(function () {
            isRefillingCache = false;
        });
}

/**
 * Loads one puzzle from the PHP API. Returns only the image URL.
 * The answer stays in the PHP session.
 */
async function getPuzzle() {
    const response = await fetch('/api/puzzle.php', {
        credentials: 'same-origin'
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || 'Could not load the puzzle');
    }

    // Not awaited, so the puzzle returns while the refill runs.
    refillPuzzleCache();

    return data.question;
}

/**
 * Puts a picture into an <img> and finishes only when it has loaded.
 * Setting src alone returns at once, while the old picture is still showing.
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
 * The old picture is hidden first, so a player cannot answer an old puzzle.
 * A retry asks for a new puzzle, which also replaces the stored answer.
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
 * The session cookie must go with it, or PHP has no answer to check.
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
