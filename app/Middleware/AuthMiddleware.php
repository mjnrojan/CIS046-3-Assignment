<?php

/**
 * Guards endpoints that need a logged-in user.
 */
class AuthMiddleware
{
    /** Returns the user's id, or sends 401 and stops. */
    public static function requireLogin(): int
    {
        if (isset($_SESSION['user_id'])) {
            return (int) $_SESSION['user_id'];
        }

        Response::error('You must be logged in', 401);
        return 0; // Never reached: Response::error() exits.
    }
}
