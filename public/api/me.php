<?php

// /api/me.php: Returns the logged-in player's profile.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
$userId = AuthMiddleware::requireLogin();
AuthController::me($userId);
