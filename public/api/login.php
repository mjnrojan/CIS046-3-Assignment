<?php

// /api/login.php: Logs a user in.
require_once __DIR__ . '/../../app/bootstrap.php';

SessionMiddleware::start();
MethodMiddleware::allow('POST');
AuthController::login();
