<?php

// /api/puzzle.php: Serves the next Banana puzzle (question only).
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
AuthMiddleware::requireLogin();
PuzzleController::next();
