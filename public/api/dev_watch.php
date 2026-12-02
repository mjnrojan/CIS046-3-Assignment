<?php

// /api/dev_watch.php: Development live-reload: newest frontend file time. No session needed.
require_once __DIR__ . '/../../app/bootstrap.php';

header('Cache-Control: no-store, no-cache, must-revalidate');
Response::json(['timestamp' => DevWatchService::latestMtime(__DIR__ . '/../frontend')]);
