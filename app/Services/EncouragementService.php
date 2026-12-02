<?php

/**
 * Builds the encouragement toast: an affirmation and a maths fact.
 *
 * The affirmation pool is cached in the session. The first call also tries
 * affirmations.dev with a 1 second timeout, so a slow API cannot freeze the game.
 */
class EncouragementService
{
    private const DEFAULT_POOL = [
        'You can solve this.',
        'Each puzzle trains your logic.',
        'Progress comes one equation at a time.',
        'Stay calm and check the operators.',
        'Mistakes help you learn.',
        'Look for the patterns first.',
        'Nice pace. Keep going.',
        'Good focus. Keep it steady.',
        'One puzzle at a time.',
        'Good effort. Stay consistent.',
    ];

    private const FACTS = [
        0 => '0 is the additive identity: adding 0 to any number leaves it unchanged.',
        1 => '1 is the multiplicative identity. It is neither prime nor composite.',
        2 => '2 is the only even prime number, and the smallest prime of all.',
        3 => '3 is the first odd prime number and also a Fibonacci number.',
        4 => '4 is the smallest composite number and a perfect square (2²).',
        5 => '5 is both a prime number and a Fibonacci number. It is the only prime ending in 5.',
        6 => '6 is the smallest perfect number. It equals the sum of its proper divisors (1 + 2 + 3).',
        7 => '7 is a prime number and considered lucky across many cultures and games.',
        8 => '8 is the first non-trivial cube number (2³ = 8) and a Fibonacci number.',
        9 => '9 is a perfect square (3²). Any number whose digits sum to 9 is divisible by 9.',
    ];

    /**
     * Returns one affirmation, mixing in a live one from affirmations.dev when it answers in time.
     */
    public static function affirmation(): string
    {
        if (!isset($_SESSION['affirmation_cache']) || !is_array($_SESSION['affirmation_cache'])) {
            $_SESSION['affirmation_cache'] = self::DEFAULT_POOL;

            // verify_peer is off for local development. Turn it on in production.
            $ctx = stream_context_create([
                'http' => ['method' => 'GET', 'timeout' => 1, 'ignore_errors' => true],
                'ssl'  => ['verify_peer' => false, 'verify_peer_name' => false],
            ]);

            $response = @file_get_contents('https://www.affirmations.dev/', false, $ctx);
            if ($response) {
                $data = json_decode($response, true);
                if (!empty($data['affirmation'])) {
                    $_SESSION['affirmation_cache'][] = $data['affirmation'];
                    return $data['affirmation'];
                }
            }
        }

        $pool = $_SESSION['affirmation_cache'];
        return $pool[array_rand($pool)];
    }

    /** Returns a maths fact about a digit 0-9. */
    public static function mathFact(int $n): string
    {
        return self::FACTS[$n] ?? ($n . ' is a single-digit integer.');
    }
}
