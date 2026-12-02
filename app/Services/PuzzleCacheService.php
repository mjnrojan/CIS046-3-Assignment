<?php

/**
 * Gets puzzles from the Banana API and keeps a small cache in the session.
 *
 * The server calls the API, keeps the solution and sends the browser only the
 * image URL. Serving from the cache takes under 5 ms instead of about 1.5 s.
 */
class PuzzleCacheService
{
    public const MAX_CACHE_SIZE = 50;
    public const REFILL_BATCH_SIZE = 2;

    /** Warmup fetches only when fewer than this many puzzles are cached. */
    public const REFILL_LOW_MARK = 3;

    private const API_URL = 'https://marcconrad.com/uob/banana/api.php?out=json&base64=no';

    /**
     * Fetches one puzzle from the Banana API.
     * Returns ['question' => url, 'solution' => int], or null on failure.
     *
     * verify_peer is off for local XAMPP. Turn it on in production.
     */
    public static function fetchRemote(): ?array
    {
        $context = stream_context_create([
            'http' => [
                'method'        => 'GET',
                'timeout'       => 5,
                'ignore_errors' => true,
            ],
            'ssl' => [
                'verify_peer'      => false,
                'verify_peer_name' => false,
            ],
        ]);

        $response = @file_get_contents(self::API_URL, false, $context);
        if ($response === false) {
            return null;
        }

        $data = json_decode($response, true);
        if (!is_array($data) || !isset($data['question'], $data['solution'])) {
            return null;
        }

        return [
            'question' => (string) $data['question'],
            'solution' => (int) $data['solution'],
        ];
    }

    /** Makes sure the cache array exists in the session. */
    private static function init(): void
    {
        if (!isset($_SESSION['puzzle_cache']) || !is_array($_SESSION['puzzle_cache'])) {
            $_SESSION['puzzle_cache'] = [];
        }
    }

    /**
     * Adds up to $batchCount puzzles. Stops when the cache is full or the API fails.
     */
    public static function replenish(int $batchCount = self::REFILL_BATCH_SIZE): void
    {
        self::init();

        $currentCount = count($_SESSION['puzzle_cache']);
        if ($currentCount >= self::MAX_CACHE_SIZE) {
            return;
        }

        $needed = min($batchCount, self::MAX_CACHE_SIZE - $currentCount);

        for ($i = 0; $i < $needed; $i++) {
            $puzzle = self::fetchRemote();
            if ($puzzle === null) {
                // Stop on a network failure so the response is not slowed down.
                break;
            }
            $_SESSION['puzzle_cache'][] = $puzzle;
        }
    }

    /**
     * Removes and returns the oldest cached puzzle.
     * An empty cache fetches one immediately. Returns null only if the API is down.
     */
    public static function popNext(bool $autoReplenish = false): ?array
    {
        self::init();

        if (empty($_SESSION['puzzle_cache'])) {
            $immediate = self::fetchRemote();
            if ($immediate === null) {
                return null;
            }
            $_SESSION['puzzle_cache'][] = $immediate;
        }

        $puzzle = array_shift($_SESSION['puzzle_cache']);

        if ($autoReplenish && count($_SESSION['puzzle_cache']) < 5) {
            self::replenish(self::REFILL_BATCH_SIZE);
        }

        return $puzzle;
    }

    /** Returns the number of cached puzzles and the capacity. */
    public static function stats(): array
    {
        self::init();

        return [
            'count'    => count($_SESSION['puzzle_cache']),
            'capacity' => self::MAX_CACHE_SIZE,
        ];
    }
}
