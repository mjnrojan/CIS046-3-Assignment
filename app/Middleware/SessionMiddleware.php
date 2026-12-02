<?php

/**
 * Starts the PHP session with safe cookie flags.
 *
 * httponly hides the cookie from JavaScript. samesite Lax keeps it off cross-site
 * POSTs. secure (HTTPS only) is off on localhost.
 */
class SessionMiddleware
{
    /** Inactivity limit in seconds (30 minutes). */
    private const TIMEOUT_SECONDS = 1800;

    /** Starts the session once per request and applies the timeout. */
    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        // Check whether the request used HTTPS.
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');

        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => '/',
            'domain'   => '',
            'secure'   => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);

        session_start();

        // After 30 minutes of inactivity, destroy the session and start a new one.
        if (isset($_SESSION['last_activity']) && (time() - $_SESSION['last_activity']) > self::TIMEOUT_SECONDS) {
            session_unset();
            session_destroy();
            session_start();
        }

        $_SESSION['last_activity'] = time();
    }
}
