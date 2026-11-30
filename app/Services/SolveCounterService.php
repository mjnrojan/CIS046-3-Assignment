<?php

/**
 * Counts correct answers on the server, in the player's session.
 *
 * Why: Rush and Battle scores used to come only from the browser, so a player
 * could POST {"solved": 9999}. The server already checks every answer in
 * PuzzleController::answer, so it can count the correct ones itself.
 * A submitted score is then capped at what the server actually saw.
 */
class SolveCounterService
{
    private const KEY = 'solved_since_last_save';

    /**
     * Adds one correct answer to the session counter.
     */
    public static function recordCorrect(): void
    {
        $_SESSION[self::KEY] = self::current() + 1;
    }

    /**
     * Returns the number of correct answers since the last save.
     */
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
