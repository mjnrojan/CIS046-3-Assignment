<?php

// /api/leaderboard.php: Public leaderboard for rush, battle or ladder.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
MethodMiddleware::allow('GET');
LeaderboardController::show();
