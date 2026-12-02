<?php

/**
 * Sends JSON responses with one content type.
 */
class Response
{
    /**
     * Sends $data as JSON with the status code, then stops.
     */
    public static function json(array $data, int $status = 200, int $flags = 0): void
    {
        http_response_code($status);
        header('Content-Type: application/json');
        echo json_encode($data, $flags);
        exit;
    }

    /** Sends {"error": "..."} with the status code, then stops. */
    public static function error(string $message, int $status): void
    {
        self::json(['error' => $message], $status);
    }
}
