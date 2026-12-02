<?php

// /api/warmup.php: Pre-fills the puzzle cache from the arena hub.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
AuthMiddleware::requireLogin();
PuzzleController::warmup();
