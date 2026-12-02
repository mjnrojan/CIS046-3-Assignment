<?php

/**
 * Helpers for reading the incoming request.
 */
class Request
{
    /** Returns the HTTP method, such as GET or POST. */
    public static function method(): string
    {
        return $_SERVER['REQUEST_METHOD'] ?? 'GET';
    }

    /**
     * Decodes the JSON body. Returns null when it is missing or not JSON.
     */
    public static function json(): ?array
    {
        $data = json_decode(file_get_contents('php://input'), true);

        return is_array($data) ? $data : null;
    }
}
