<?php

/**
 * Counts correct answers on the server, in the player's session.
 *
 * Scores from the browser can be faked, so a submitted score is capped
 * at the answers the server saw.
 */
class SolveCounterService
{
    private const KEY = 'solved_since_last_save';

    /** Adds one correct answer to the counter. */
    public static function recordCorrect(): void
    {
        $_SESSION[self::KEY] = self::current() + 1;
    }

    /** Returns the correct answers since the last save. */
    public static function current(): int
    {
        return isset($_SESSION[self::KEY]) ? (int) $_SESSION[self::KEY] : 0;
    }

    /**
     * Returns the lower of the browser's claim and the server's count,
     * then resets the counter so the same solves cannot be saved twice.
     */
    public static function takeVerified(int $claimed): int
    {
        $verified = min($claimed, self::current());
        $_SESSION[self::KEY] = 0;

        return $verified;
    }
}
