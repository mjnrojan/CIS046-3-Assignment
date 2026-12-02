<?php

// /api/sounds.php: Freesound proxy for one sound category.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
AuthMiddleware::requireLogin();
MediaController::sound();
