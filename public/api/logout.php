<?php

// /api/logout.php: Logs the current user out.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
MethodMiddleware::allow('POST');
AuthController::logout();
