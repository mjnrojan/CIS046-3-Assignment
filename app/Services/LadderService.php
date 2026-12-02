<?php

/**
 * Classic Ladder rules and progress.
 *
 * A first-try solve is worth 50 points. Each wrong guess takes off 15,
 * down to a minimum of 10.
 */
class LadderService
{
    private const ADD_COLUMNS_SQL =
        'ALTER TABLE users ADD COLUMN ladder_points INT NOT NULL DEFAULT 0, ADD COLUMN ladder_node INT NOT NULL DEFAULT 1';

    /** Points left after $attempts wrong guesses: 50, 35, 20, then 10. */
    public static function potentialPoints(int $attempts): int
    {
        return max(10, 50 - ($attempts * 15));
    }

    /**
     * Returns the user's ladder_node and ladder_points.
     * Adds the columns and retries if an older database lacks them.
     */
    public static function getUser(int $userId): array
    {
        $pdo = Database::getConnection();

        try {
            $stmt = $pdo->prepare('SELECT ladder_node, ladder_points FROM users WHERE id = ?');
            $stmt->execute([$userId]);
            $user = $stmt->fetch();
            if ($user) {
                return [
                    'ladder_node'   => isset($user['ladder_node']) ? (int) $user['ladder_node'] : 1,
                    'ladder_points' => isset($user['ladder_points']) ? (int) $user['ladder_points'] : 0,
                ];
            }
        } catch (PDOException $e) {
            try {
                $pdo->exec(self::ADD_COLUMNS_SQL);
                $stmt = $pdo->prepare('SELECT ladder_node, ladder_points FROM users WHERE id = ?');
                $stmt->execute([$userId]);
                $user = $stmt->fetch();
                if ($user) {
                    return [
                        'ladder_node'   => (int) $user['ladder_node'],
                        'ladder_points' => (int) $user['ladder_points'],
                    ];
                }
            } catch (Exception $ex) {
                // Fall through to the default below.
            }
        }

        return ['ladder_node' => 1, 'ladder_points' => 0];
    }

    /**
     * Adds the points, moves to the next node and returns the new state.
     */
    public static function recordSolve(int $userId, int $pointsEarned): array
    {
        $pdo = Database::getConnection();
        $sql = 'UPDATE users
                SET ladder_points = ladder_points + ?,
                    ladder_node   = ladder_node + 1
                WHERE id = ?';

        try {
            $pdo->prepare($sql)->execute([$pointsEarned, $userId]);
        } catch (PDOException $e) {
            try {
                $pdo->exec(self::ADD_COLUMNS_SQL);
                $pdo->prepare($sql)->execute([$pointsEarned, $userId]);
            } catch (Exception $ex) {
                // Leave progress unchanged if the database cannot be updated.
            }
        }

        return self::getUser($userId);
    }
}
