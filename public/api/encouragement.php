<?php

// /api/encouragement.php: Affirmation + maths fact for the toast.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
AuthMiddleware::requireLogin();
AuthMiddleware::requireLogin();
MediaController::encouragement();
