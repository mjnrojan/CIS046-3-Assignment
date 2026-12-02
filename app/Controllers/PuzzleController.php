<?php

/**
 * HTTP handlers for fetching a puzzle, answering it and warming the cache.
 *
 * The solution stays in $_SESSION. The browser only gets the image URL.
 */
class PuzzleController
{
    /** GET /api/puzzle.php. Returns {"question": imageUrl}. */
    public static function next(): void
    {
        $puzzle = PuzzleCacheService::popNext();

        if ($puzzle === null) {
            Response::error('Failed to retrieve puzzle from cache or remote service', 502);
        }

        $_SESSION['solution']  = (int) $puzzle['solution'];
        $_SESSION['issued_at'] = time();

        Response::json(['question' => $puzzle['question']], 200, JSON_UNESCAPED_SLASHES);
    }

    /**
     * POST /api/answer.php {"guess": 0-9}.
     * The solution is deleted after one guess, so it cannot be replayed.
     */
    public static function answer(): void
    {
        $guess = self::readGuess(Request::json());

        if ($guess === null) {
            Response::error('Guess must be an integer from 0 to 9', 400);
        }

        if (!isset($_SESSION['solution'])) {
            Response::error('No puzzle to answer', 400);
        }

        $expected = (int) $_SESSION['solution'];
        unset($_SESSION['solution'], $_SESSION['issued_at']);

        $correct = ($guess === $expected);

        // The server counts correct answers itself, so saved scores do not trust the browser.
        if ($correct) {
            SolveCounterService::recordCorrect();
        }

        Response::json(['correct' => $correct]);
    }

    /**
     * Accepts an integer 0-9 or a one-character digit string.
     * Returns null for anything else.
     */
    private static function readGuess(?array $data): ?int
    {
        if ($data === null || !array_key_exists('guess', $data)) {
            return null;
        }

        $guess = $data['guess'];

        if (is_int($guess) && $guess >= 0 && $guess <= 9) {
            return $guess;
        }

        if (is_string($guess) && preg_match('/^[0-9]$/', $guess) === 1) {
            return (int) $guess;
        }

        return null;
    }

    /**
     * GET /api/warmup.php. Tops up the puzzle cache when it runs low.
     *
     * It fetches a small batch only. The local PHP server handles one request at a time,
     * so a big fetch would make the other player wait.
     */
    public static function warmup(): void
    {
        if (PuzzleCacheService::stats()['count'] < PuzzleCacheService::REFILL_LOW_MARK) {
            PuzzleCacheService::replenish(PuzzleCacheService::REFILL_BATCH_SIZE);
        }

        $stats = PuzzleCacheService::stats();

        Response::json([
            'puzzles_cached' => $stats['count'],
            'capacity'       => $stats['capacity'],
            // Nothing sets 'sound_cache', so this is always false.
            'sounds_ready'   => isset($_SESSION['sound_cache']),
        ]);
    }
}
