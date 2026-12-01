<?php

/**
 * 1v1 battle rating, bot matches and match results.
 *
 * Rating rule: win +25, loss -15, draw 0, never below 100.
 * This is a simplified fixed-step rating, not the full Elo formula
 * (which would scale the change by the rating difference).
 */
class BattleService
{
    public const WIN_DELTA = 25;
    public const LOSS_DELTA = -15;
    public const RATING_FLOOR = 100;

    private const BOT_NAMES = ['Grandmaster Banana', 'Puzzle Striker', 'Ape Rival', 'Monkey Master', 'Blitz Kong'];

    /**
     * Counts a player's live matches: played, wins, losses, draws and win streaks.
     * Why it reads finished rooms instead of battle_matches: the server closes a
     * room exactly once and decides the winner itself. battle_matches also holds
     * unrated bot games and older rows that browsers reported, sometimes twice.
     * Trade-off: matches played before this server-side result are not counted.
     */
    public static function record(int $userId): array
    {
        $stmt = Database::getConnection()->prepare(
            'SELECT winner_id FROM battle_rooms
             WHERE status = "finished" AND (player1_id = ? OR player2_id = ?)
             ORDER BY updated_at ASC, started_at ASC'
        );
        $stmt->execute([$userId, $userId]);

        return self::countResults($stmt->fetchAll(PDO::FETCH_COLUMN), $userId);
    }

    /**
     * Turns a list of winner ids, oldest match first, into totals and streaks.
     * A null winner is a draw. A loss or a draw ends the current win streak.
     * It needs no database, so it is easy to test on its own.
     */
    public static function countResults(array $winnerIds, int $userId): array
    {
        $record = ['played' => 0, 'wins' => 0, 'losses' => 0, 'draws' => 0, 'current_streak' => 0, 'best_streak' => 0];

        foreach ($winnerIds as $winnerId) {
            $record['played']++;

            if ($winnerId !== null && (int) $winnerId === $userId) {
                $record['wins']++;
                $record['current_streak']++;
                $record['best_streak'] = max($record['best_streak'], $record['current_streak']);
                continue;
            }

            $record[$winnerId === null ? 'draws' : 'losses']++;
            $record['current_streak'] = 0;
        }

        return $record;
    }

    /**
     * Returns username, rating, live match record and last 5 matches,
     * or null if the user is missing.
     */
    public static function summary(int $userId): ?array
    {
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('SELECT id, username, battle_rating FROM users WHERE id = ?');
        $stmt->execute([$userId]);
        $user = $stmt->fetch();

        if (!$user) {
            return null;
        }

        $historyStmt = $pdo->prepare(
            'SELECT id, player1_score, player2_score, winner_id, played_at
             FROM battle_matches
             WHERE player1_id = ? OR player2_id = ?
             ORDER BY played_at DESC
             LIMIT 5'
        );
        $historyStmt->execute([$userId, $userId]);

        return [
            'username'       => $user['username'],
            'battle_rating'  => (int) $user['battle_rating'],
            'record'         => self::record($userId),
            'recent_matches' => $historyStmt->fetchAll(),
        ];
    }

    /**
     * Sets up a solo match against a named bot rated close to the player.
     */
    public static function startBotMatch(int $userId): array
    {
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('SELECT battle_rating FROM users WHERE id = ?');
        $stmt->execute([$userId]);
        $userRating = (int) ($stmt->fetchColumn() ?: 500);

        $botName = self::BOT_NAMES[array_rand(self::BOT_NAMES)];
        $botRating = max(self::RATING_FLOOR, $userRating + rand(-35, 45));

        MatchmakingService::leave($userId);

        return [
            'status'          => 'started',
            'duration'        => 180,
            'max_strikes'     => 3,
            'opponent_name'   => $botName,
            'opponent_rating' => $botRating,
            'user_rating'     => $userRating,
            'is_bot'          => true,
        ];
    }

    /**
     * Decides 'win', 'loss' or 'draw'.
     * 1. More solves wins and fewer solves loses.
     * 2. On equal solves, fewer strikes wins.
     * Striking out does not lose by itself. It only stops that player answering,
     * so their score stays as a target the other player has to beat.
     */
    public static function resolveOutcome(int $playerScore, int $opponentScore, int $playerStrikes, int $opponentStrikes): string
    {
        if ($playerScore > $opponentScore) {
            return 'win';
        }
        if ($playerScore < $opponentScore) {
            return 'loss';
        }
        if ($playerStrikes < $opponentStrikes) {
            return 'win';
        }
        if ($playerStrikes > $opponentStrikes) {
            return 'loss';
        }
        return 'draw';
    }

    /**
     * Rating change for an outcome.
     */
    public static function ratingDelta(string $outcome): int
    {
        if ($outcome === 'win') {
            return self::WIN_DELTA;
        }
        if ($outcome === 'loss') {
            return self::LOSS_DELTA;
        }
        return 0;
    }

    /**
     * Ends a match. Live matches are decided from the room row; bot matches have
     * no room. Returns the JSON payload, or null if a live match cannot end yet.
     */
    public static function finish(int $userId, int $playerScore, int $opponentScore, int $playerStrikes, int $opponentStrikes, ?string $roomId): ?array
    {
        if (!empty($roomId)) {
            // The browser's idea of the opponent's numbers is deliberately ignored.
            $result = self::finishRoom($userId, $roomId, $playerScore, $playerStrikes);
        } else {
            $result = self::finishBotMatch($userId, $playerScore, $opponentScore, $playerStrikes, $opponentStrikes);
        }

        if ($result !== null) {
            MatchmakingService::leave($userId);
        }

        return $result;
    }

    /**
     * Decides a live match once, then gives both players that same result.
     * Why a transaction with FOR UPDATE: the room row stays locked until commit,
     * so two finish requests cannot both record the match or pay out rating.
     * The first request records it; later requests only read what was recorded.
     */
    private static function finishRoom(int $userId, string $roomId, int $myScore, int $myStrikes): ?array
    {
        $pdo = Database::getConnection();
        $pdo->beginTransaction();

        try {
            $room = self::lockRoom($roomId);
            $isPlayer1 = ((int) $room['player1_id'] === $userId);
            $me = $isPlayer1 ? 'player1' : 'player2';
            $them = $isPlayer1 ? 'player2' : 'player1';

            if ($room['status'] === 'active') {
                // My last answer may not have been synced yet. Numbers only go up.
                // $me is one of two fixed strings above, never user input.
                $room[$me . '_score'] = max((int) $room[$me . '_score'], $myScore);
                $room[$me . '_strikes'] = max((int) $room[$me . '_strikes'], $myStrikes);

                // A match ends on time, or early when BOTH players have 3 strikes
                // because nobody can score any more. 2 seconds of slack covers
                // the whole-second rounding of the database clock.
                $timeUp = MatchmakingService::secondsLeft($room) <= 2;
                $bothOut = (int) $room['player1_strikes'] >= 3 && (int) $room['player2_strikes'] >= 3;

                if (!$timeUp && !$bothOut) {
                    $pdo->rollBack();
                    return null;
                }

                $room['winner_id'] = self::recordRoomResult($room);
            }

            $pdo->commit();
        } catch (Exception $e) {
            $pdo->rollBack();
            throw $e;
        }

        $winnerId = ($room['winner_id'] === null) ? null : (int) $room['winner_id'];
        $outcome = 'draw';
        if ($winnerId !== null) {
            $outcome = ($winnerId === $userId) ? 'win' : 'loss';
        }

        $stmt = $pdo->prepare('SELECT battle_rating FROM users WHERE id = ?');
        $stmt->execute([$userId]);

        return [
            'outcome'        => $outcome,
            'rating_delta'   => self::ratingDelta($outcome),
            'current_rating' => (int) $stmt->fetchColumn(),
            'player_score'   => (int) $room[$me . '_score'],
            'opponent_score' => (int) $room[$them . '_score'],
            'winner_id'      => $winnerId,
        ];
    }

    /**
     * Reads the room and locks its row until the transaction ends.
     * The controller has already checked that the room exists.
     */
    private static function lockRoom(string $roomId): array
    {
        $stmt = Database::getConnection()->prepare(
            'SELECT *, TIMESTAMPDIFF(SECOND, started_at, NOW()) AS elapsed_seconds
             FROM battle_rooms WHERE room_id = ? FOR UPDATE'
        );
        $stmt->execute([$roomId]);

        return $stmt->fetch();
    }

    /**
     * Saves the final result: closes the room, changes both ratings and stores
     * one match row. Returns the winner's id, or null for a draw.
     * Both ratings change here, so a player who closed the tab is still counted.
     */
    private static function recordRoomResult(array $room): ?int
    {
        $pdo = Database::getConnection();
        $player1 = (int) $room['player1_id'];
        $player2 = (int) $room['player2_id'];

        $outcome = self::resolveOutcome(
            (int) $room['player1_score'],
            (int) $room['player2_score'],
            (int) $room['player1_strikes'],
            (int) $room['player2_strikes']
        );

        $winnerId = null;
        if ($outcome === 'win') {
            $winnerId = $player1;
        } elseif ($outcome === 'loss') {
            $winnerId = $player2;
        }

        $close = $pdo->prepare(
            'UPDATE battle_rooms
             SET status = "finished", winner_id = ?, player1_score = ?, player2_score = ?,
                 player1_strikes = ?, player2_strikes = ?
             WHERE room_id = ?'
        );
        $close->execute([
            $winnerId,
            $room['player1_score'], $room['player2_score'],
            $room['player1_strikes'], $room['player2_strikes'],
            $room['room_id'],
        ]);

        if ($winnerId !== null) {
            $loserId = ($winnerId === $player1) ? $player2 : $player1;
            self::changeRating($winnerId, self::WIN_DELTA);
            self::changeRating($loserId, self::LOSS_DELTA);
        }

        $match = $pdo->prepare(
            'INSERT INTO battle_matches (player1_id, player2_id, player1_score, player2_score, winner_id)
             VALUES (?, ?, ?, ?, ?)'
        );
        $match->execute([$player1, $player2, $room['player1_score'], $room['player2_score'], $winnerId]);

        return $winnerId;
    }

    /**
     * Adds a rating change in one SQL statement, never going below the floor.
     */
    private static function changeRating(int $userId, int $delta): void
    {
        $stmt = Database::getConnection()->prepare(
            'UPDATE users SET battle_rating = GREATEST(?, battle_rating + ?) WHERE id = ?'
        );
        $stmt->execute([self::RATING_FLOOR, $delta, $userId]);
    }

    /**
     * Records a solo bot match as unrated practice: the rating never changes.
     * Why: the bot runs in the browser, so the server cannot check these numbers.
     * If they changed the rating, anyone could send fake wins again and again.
     */
    private static function finishBotMatch(int $userId, int $playerScore, int $opponentScore, int $playerStrikes, int $opponentStrikes): array
    {
        $pdo = Database::getConnection();

        $outcome = self::resolveOutcome($playerScore, $opponentScore, $playerStrikes, $opponentStrikes);
        $winnerId = ($outcome === 'win') ? $userId : null;

        // Read the rating only so the result popup can show it.
        $stmt = $pdo->prepare('SELECT battle_rating FROM users WHERE id = ?');
        $stmt->execute([$userId]);
        $currentRating = (int) $stmt->fetchColumn();

        // player2_id is NULL because the bot is not a user.
        $matchStmt = $pdo->prepare(
            'INSERT INTO battle_matches (player1_id, player2_id, player1_score, player2_score, winner_id)
             VALUES (?, NULL, ?, ?, ?)'
        );
        $matchStmt->execute([$userId, $playerScore, $opponentScore, $winnerId]);

        return [
            'outcome'        => $outcome,
            'rating_delta'   => 0,
            'current_rating' => $currentRating,
            'player_score'   => $playerScore,
            'opponent_score' => $opponentScore,
            'winner_id'      => $winnerId,
        ];
    }
}
