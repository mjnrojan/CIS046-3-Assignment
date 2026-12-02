<?php

// /api/answer.php: Checks a single guess against the stored solution.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
AuthMiddleware::requireLogin();
MethodMiddleware::allow('POST');
PuzzleController::answer();
