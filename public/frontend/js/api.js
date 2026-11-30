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
