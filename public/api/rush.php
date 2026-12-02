<?php

// /api/rush.php: Saves a finished Puzzle Rush run.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
$userId = AuthMiddleware::requireLogin();
MethodMiddleware::allow('POST');
RushController::save($userId);
