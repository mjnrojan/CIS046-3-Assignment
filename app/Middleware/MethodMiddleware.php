<?php

/**
 * Rejects HTTP methods an endpoint does not allow.
 *
 * Actions that change data must be POST, so a link or image tag cannot trigger them.
 */
class MethodMiddleware
{
    /**
     * Continues if the method is allowed, otherwise sends 405 and stops.
     */
    public static function allow(string ...$allowed): void
    {
        if (in_array(Request::method(), $allowed, true)) {
            return;
        }

        header('Allow: ' . implode(', ', $allowed));
        Response::error('Method not allowed', 405);
    }
}
