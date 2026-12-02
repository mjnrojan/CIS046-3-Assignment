<?php

/**
 * Shares one PDO connection per request.
 *
 * PDO throws on errors, and prepared statements block SQL injection.
 */
class Database
{
    /** The single connection. */
    private static ?PDO $connection = null;

    /**
     * Returns the connection, creating it on the first call.
     */
    public static function getConnection(): PDO
    {
        if (self::$connection !== null) {
            return self::$connection;
        }

        if (!Env::fileExists()) {
            throw new RuntimeException('.env file not found. Copy .env.example to .env and fill in your values.');
        }

        $dsn = sprintf(
            'mysql:host=%s;port=%s;dbname=%s;charset=%s',
            Env::get('DB_HOST'),
            Env::get('DB_PORT'),
            Env::get('DB_NAME'),
            Env::get('DB_CHARSET')
        );

        // Errors throw, rows come back as arrays, and MySQL does the real preparing.
        self::$connection = new PDO($dsn, Env::get('DB_USER'), Env::get('DB_PASS'), [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);

        return self::$connection;
    }
}
