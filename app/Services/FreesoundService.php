<?php

/**
 * Looks up short game sounds on the Freesound API.
 *
 * The browser never calls Freesound. The server adds the API key from .env
 * and returns only the public MP3 preview URL.
 */
class FreesoundService
{
    private const SEARCH_URL = 'https://freesound.org/apiv2/search/text/?';

    /** Game event => search query and maximum length in seconds. */
    public const SOUND_MAP = [
        'click'    => ['query' => '8bit button click',               'max_duration' => 1],
        'solve'    => ['query' => 'success ding correct',            'max_duration' => 3],
        'strike'   => ['query' => 'error wrong buzz',                'max_duration' => 2],
        'levelup'  => ['query' => 'level up success jingle',         'max_duration' => 5],
        'gameover' => ['query' => 'game over retro 8bit',            'max_duration' => 5],
        'bgm'      => ['query' => 'chiptune puzzle background loop', 'max_duration' => 60],
    ];

    /** Seconds to wait after a failed lookup before trying again. */
    public const RETRY_AFTER_SECONDS = 600;

    /** Categories loaded by the batch preload. Background music loads on demand. */
    public const PRELOAD_CATEGORIES = ['click', 'solve', 'strike', 'levelup', 'gameover'];

    /** Returns the API key from .env ('' if missing). */
    public static function apiKey(): string
    {
        return Env::get('FREESOUND_API_KEY');
    }

    /** Returns the cached preview URL for a category, or null. */
    public static function cached(string $category): ?string
    {
        $key = 'freesound_' . $category;

        return !empty($_SESSION[$key]) ? $_SESSION[$key] : null;
    }

    /**
     * Returns a preview URL from the session cache or the Freesound API.
     * Returns null on failure.
     */
    public static function previewFor(string $category): ?string
    {
        $cached = self::cached($category);
        if ($cached !== null) {
            return $cached;
        }

        // A failed lookup is slow, so it is not repeated on every page load.
        if (self::failedRecently()) {
            return null;
        }

        $config = self::SOUND_MAP[$category];
        $url = self::search($config['query'], $config['max_duration'], self::apiKey());

        if ($url !== null) {
            $_SESSION['freesound_' . $category] = $url;
        } else {
            $_SESSION['freesound_failed_at'] = time();
        }

        return $url;
    }

    /**
     * True if a lookup failed within the last RETRY_AFTER_SECONDS.
     * One flag covers all sounds, because Freesound usually fails for all of them.
     */
    public static function failedRecently(): bool
    {
        return isset($_SESSION['freesound_failed_at'])
            && (time() - $_SESSION['freesound_failed_at']) < self::RETRY_AFTER_SECONDS;
    }

    /**
     * Searches Freesound and returns the first low-quality MP3 preview URL.
     * verify_peer is off for local development. Turn it on in production.
     */
    public static function search(string $query, int $maxDuration, string $apiKey): ?string
    {
        $params = http_build_query([
            'query'     => $query,
            'filter'    => 'duration:[0 TO ' . $maxDuration . ']',
            'fields'    => 'id,name,previews',
            'page_size' => 5,
            'token'     => $apiKey,
        ]);

        $context = stream_context_create([
            'http' => [
                'method'        => 'GET',
                'timeout'       => 6,
                'ignore_errors' => true,
                'header'        => 'Accept: application/json',
            ],
            'ssl' => [
                'verify_peer'      => false,
                'verify_peer_name' => false,
            ],
        ]);

        $response = @file_get_contents(self::SEARCH_URL . $params, false, $context);
        if (!$response) {
            return null;
        }

        $data = json_decode($response, true);
        if (empty($data['results'])) {
            return null;
        }

        foreach ($data['results'] as $sound) {
            if (!empty($sound['previews']['preview-lq-mp3'])) {
                return $sound['previews']['preview-lq-mp3'];
            }
        }

        return null;
    }
}
