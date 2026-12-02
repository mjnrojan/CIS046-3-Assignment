<?php

/**
 * HTTP handlers for 1v1 Puzzle Battle.
 */
class BattleController
{
    /** GET /api/battle.php. Returns the rating and history. */
    public static function show(int $userId): void
    {
        $summary = BattleService::summary($userId);

        if ($summary === null) {
            Response::error('User not found', 404);
        }

        Response::json($summary);
    }

    /**
     * POST /api/battle.php with an "action":
     * queue_join, queue_poll, queue_leave, room_sync, start or finish.
     */
    public static function handle(int $userId): void
    {
        $data = Request::json();

        if ($data === null || empty($data['action'])) {
            Response::error('Action parameter is required', 400);
        }

        switch ($data['action']) {
            case 'queue_join':
                $rating = MatchmakingService::join($userId);
                Response::json(['status' => 'searching', 'rating' => $rating]);
                break;

            case 'queue_poll':
                Response::json(MatchmakingService::poll($userId));
                break;

            case 'queue_leave':
                MatchmakingService::leave($userId);
                Response::json(['status' => 'cancelled']);
                break;

            case 'room_sync':
                self::roomSync($userId, $data);
                break;

            case 'start':
                Response::json(BattleService::startBotMatch($userId));
                break;

            case 'finish':
                self::requireRoomMember($userId, $data['room_id'] ?? null);
                $result = BattleService::finish(
                    $userId,
                    self::intField($data, 'player_score'),
                    self::intField($data, 'opponent_score'),
                    self::intField($data, 'player_strikes'),
                    self::intField($data, 'opponent_strikes'),
                    $data['room_id'] ?? null
                );
                if ($result === null) {
                    Response::error('This match has not ended yet', 409);
                }
                Response::json($result);
                break;
        }

        Response::error('Unknown battle action', 400);
    }

    /** Saves this player's live score and strikes, returns the opponent's. */
    private static function roomSync(int $userId, array $data): void
    {
        $roomId = $data['room_id'] ?? '';

        if (empty($roomId)) {
            Response::error('Missing room_id', 400);
        }

        $room = MatchmakingService::findRoom($roomId);

        if ($room === null) {
            Response::error('Room not found', 404);
        }

        // Being logged in is not enough. The player must be in this room.
        if (!MatchmakingService::isPlayerInRoom($room, $userId)) {
            Response::error('You are not a player in this room', 403);
        }

        Response::json(MatchmakingService::syncRoom(
            $room,
            $userId,
            self::intField($data, 'score'),
            self::intField($data, 'strikes')
        ));
    }

    /**
     * Stops with 403 unless the caller is in the room.
     * Bot matches have no room, so they skip the check.
     */
    private static function requireRoomMember(int $userId, $roomId): void
    {
        if (empty($roomId)) {
            return;
        }

        $room = MatchmakingService::findRoom((string) $roomId);

        if ($room === null) {
            Response::error('Room not found', 404);
        }

        if (!MatchmakingService::isPlayerInRoom($room, $userId)) {
            Response::error('You are not a player in this room', 403);
        }
    }

    /** Reads a whole number field of 0 or more, default 0. */
    private static function intField(array $data, string $field): int
    {
        return isset($data[$field]) ? max(0, (int) $data[$field]) : 0;
    }
}
