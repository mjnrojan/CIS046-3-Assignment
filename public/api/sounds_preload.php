<?php

// /api/sounds_preload.php: All sound effect URLs in one response.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
AuthMiddleware::requireLogin();
MediaController::preloadSounds();
