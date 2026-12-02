<?php

// Output buffering lets the session functions run from the command line.
ob_start();

/**
 * Test runner for the three testable themes. It calls the real services and
 * the real database. Temporary users are deleted at the end.
 *
 *   php tests/run_tests.php                   all themes
 *   php tests/run_tests.php --theme=identity  virtual identity only
 *   php tests/run_tests.php --theme=interop   interoperability only
 *   php tests/run_tests.php --theme=events    event handling only
 *
 * The fourth theme, version control, is shown in the Git history.
 */

require_once __DIR__ . '/../app/bootstrap.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

// Read --theme=name from the command line.
$selectedTheme = 'all';
foreach ($argv as $arg) {
    if (str_starts_with($arg, '--theme=')) {
        $selectedTheme = strtolower(substr($arg, 8));
    }
}
if (!in_array($selectedTheme, ['identity', 'interop', 'events'], true)) {
    $selectedTheme = 'all';
}

$passed = 0;
$failed = 0;
$createdUserIds = [];

/**
 * Prints one result and updates the totals.
 */
function check(string $description, bool $condition, string $detail = ''): void
{
    global $passed, $failed;

    if ($condition) {
        $passed++;
        echo "  [PASS] {$description}" . ($detail !== '' ? " ({$detail})" : '') . "\n";
    } else {
        $failed++;
        echo "  [FAIL] {$description}" . ($detail !== '' ? " ({$detail})" : '') . "\n";
    }
}

/**
 * Creates a temporary user with the given battle rating and returns its id.
 */
function makeUser(string $name, int $rating = 500): int
{
    global $createdUserIds;

    $pdo = Database::getConnection();
    AuthService::createUser($name, 'TestPassword2026!');

    $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ?');
    $stmt->execute([$name]);
    $id = (int) $stmt->fetchColumn();

    $pdo->prepare('UPDATE users SET battle_rating = ? WHERE id = ?')->execute([$rating, $id]);
    $createdUserIds[] = $id;

    return $id;
}

/**
 * Reads one column of one user.
 */
function userValue(int $userId, string $column): int
{
    $stmt = Database::getConnection()->prepare("SELECT {$column} FROM users WHERE id = ?");
    $stmt->execute([$userId]);
    return (int) $stmt->fetchColumn();
}

$pdo = Database::getConnection();
$prefix = 'qt_' . time() . '_';

echo "\nBanana Puzzle Arena - tests (" . strtoupper($selectedTheme) . ")\n\n";

// ---------------------------------------------------------------------
// Theme 1: virtual identity
// ---------------------------------------------------------------------
if ($selectedTheme === 'all' || $selectedTheme === 'identity') {
    echo "THEME 1: VIRTUAL IDENTITY\n";

    $name = $prefix . 'id';
    $password = 'EnterpriseSecret2026!';

    check('A new account is created', AuthService::createUser($name, $password));
    $createdUserIds[] = (int) $pdo->query("SELECT id FROM users WHERE username = '{$name}'")->fetchColumn();

    check('A duplicate username is refused', AuthService::createUser($name, 'AnotherPass1!') === false);

    $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE username = ?');
    $stmt->execute([$name]);
    $hash = (string) $stmt->fetchColumn();
    check(
        'The stored password is a bcrypt hash, not the plain text',
        $hash !== $password && strlen($hash) === 60 && str_starts_with($hash, '$2y$'),
        substr($hash, 0, 7)
    );

    $user = AuthService::verifyUser($name, $password);
    check('The right password logs in', $user !== null && $user['username'] === $name);
    check('A wrong password is refused', AuthService::verifyUser($name, 'WrongPassword!') === null);
    check('An unknown username is refused', AuthService::verifyUser($prefix . 'nobody', $password) === null);

    $oldSessionId = session_id();
    AuthService::startUserSession($user);
    check(
        'Login stores the user in the session and issues a new session id',
        (int) $_SESSION['user_id'] === (int) $user['id'] && session_id() !== $oldSessionId
    );
    check('The login guard returns the logged-in user id', AuthMiddleware::requireLogin() === (int) $user['id']);

    AuthService::endUserSession();
    check('Logout clears the session', empty($_SESSION['user_id']));

    // Start a session again for the later tests.
    if (session_status() !== PHP_SESSION_ACTIVE) {
        session_start();
    }
    $_SESSION = [];

    $rows = [['id' => 1, 'username' => '<script>alert(1)</script>', 'score' => 5]];
    [$ranked] = LeaderboardService::rank($rows, 'rush', null);
    check(
        'Leaderboard names are escaped before they reach the page',
        !str_contains($ranked[0]['username'], '<script>')
    );

    echo "\n";
}

// ---------------------------------------------------------------------
// Theme 2: interoperability
// ---------------------------------------------------------------------
if ($selectedTheme === 'all' || $selectedTheme === 'interop') {
    echo "THEME 2: INTEROPERABILITY\n";

    $start = microtime(true);
    $remote = PuzzleCacheService::fetchRemote();
    $remoteMs = (microtime(true) - $start) * 1000;
    check(
        'The Banana API answer is turned into a question URL and a solution',
        $remote !== null && str_starts_with($remote['question'], 'http'),
        sprintf('%.0f ms', $remoteMs)
    );
    check(
        'The solution is a single digit',
        $remote !== null && $remote['solution'] >= 0 && $remote['solution'] <= 9
    );

    $_SESSION['puzzle_cache'] = [
        ['question' => 'https://example.test/1.png', 'solution' => 4],
        ['question' => 'https://example.test/2.png', 'solution' => 7],
    ];
    $start = microtime(true);
    $first = PuzzleCacheService::popNext();
    $cacheMs = (microtime(true) - $start) * 1000;
    $second = PuzzleCacheService::popNext();
    check(
        'The session cache hands out puzzles oldest first and under 10 ms',
        $first['solution'] === 4 && $second['solution'] === 7 && $cacheMs < 10,
        sprintf('%.3f ms', $cacheMs)
    );

    $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ?');
    $stmt->execute(["student' OR '1'='1"]);
    check('An SQL injection string finds nothing', $stmt->fetch() === false);

    // Matchmaking: 500 should pair with 515 and never with 750.
    $a = makeUser($prefix . 'a', 500);
    $b = makeUser($prefix . 'b', 515);
    $c = makeUser($prefix . 'c', 750);
    MatchmakingService::join($c);
    MatchmakingService::join($b);
    MatchmakingService::join($a);

    $result = MatchmakingService::poll($a);
    $statusOfC = $pdo->query("SELECT status FROM matchmaking_queue WHERE user_id = {$c}")->fetchColumn();
    check(
        'Matchmaking pairs players within 200 rating points and skips the rest',
        $result['status'] === 'matched' && $statusOfC === 'searching'
    );
    MatchmakingService::leave($a);
    MatchmakingService::leave($b);
    MatchmakingService::leave($c);

    // A queue row that stopped refreshing counts as an abandoned player.
    $d = makeUser($prefix . 'd', 505);
    $e = makeUser($prefix . 'e', 500);
    MatchmakingService::join($d);
    $pdo->exec("UPDATE matchmaking_queue SET updated_at = NOW() - INTERVAL 60 SECOND WHERE user_id = {$d}");
    MatchmakingService::join($e);
    $result = MatchmakingService::poll($e);
    check('A player who stopped polling is not matched', $result['status'] === 'searching');
    MatchmakingService::leave($d);
    MatchmakingService::leave($e);

    echo "\n";
}

// ---------------------------------------------------------------------
// Theme 3: event handling
// ---------------------------------------------------------------------
if ($selectedTheme === 'all' || $selectedTheme === 'events') {
    echo "THEME 3: EVENT HANDLING\n";

    check(
        'Wrong guesses lower the ladder reward: 50, 35, 20, then 10',
        LadderService::potentialPoints(0) === 50
            && LadderService::potentialPoints(1) === 35
            && LadderService::potentialPoints(2) === 20
            && LadderService::potentialPoints(3) === 10
            && LadderService::potentialPoints(9) === 10
    );

    $ladderUser = makeUser($prefix . 'ladder');
    $state = LadderService::recordSolve($ladderUser, 35);
    check(
        'A ladder solve adds the points and moves to the next node',
        (int) $state['ladder_points'] === 35 && (int) $state['ladder_node'] === 2
    );

    $rushUser = makeUser($prefix . 'rush');
    $firstRun = RushService::saveRun($rushUser, '5m', 5, 3);
    $secondRun = RushService::saveRun($rushUser, '5m', 3, 3);
    check(
        'Rush keeps the best run and flags only a new record',
        $firstRun['is_new_high_score'] === true
            && $secondRun['is_new_high_score'] === false
            && userValue($rushUser, 'rush_high_score') === 5
    );

    $_SESSION['solved_since_last_save'] = 0;
    SolveCounterService::recordCorrect();
    SolveCounterService::recordCorrect();
    $saved = SolveCounterService::takeVerified(9999);
    check('A claimed score is capped at the answers the server counted', $saved === 2);
    check('The same solves cannot be saved twice', SolveCounterService::takeVerified(5) === 0);

    check('More solves wins', BattleService::resolveOutcome(5, 3, 3, 0) === 'win');
    check('Fewer solves loses', BattleService::resolveOutcome(3, 5, 0, 3) === 'loss');
    check('Equal solves go to the player with fewer strikes', BattleService::resolveOutcome(4, 4, 1, 2) === 'win');
    check('Equal solves and strikes is a draw', BattleService::resolveOutcome(4, 4, 2, 2) === 'draw');
    check(
        'A win gives +25 and a loss gives -15',
        BattleService::ratingDelta('win') === 25 && BattleService::ratingDelta('loss') === -15
    );

    // changeRating is private, so reflection reaches it.
    $lowUser = makeUser($prefix . 'low', 105);
    $changeRating = new ReflectionMethod(BattleService::class, 'changeRating');
    $changeRating->invoke(null, $lowUser, -15);
    check('A loss never takes the rating below 100', userValue($lowUser, 'battle_rating') === 100);

    $botUser = makeUser($prefix . 'bot', 500);
    BattleService::finish($botUser, 99, 0, 0, 0, null);
    check('A bot match leaves the rating unchanged', userValue($botUser, 'battle_rating') === 500);

    $mtime = DevWatchService::latestMtime(__DIR__ . '/../public/frontend');
    check('Dev reload finds the newest frontend file time', $mtime > 0);

    echo "\n";
}

// Delete the temporary users. Related rows are removed by the foreign keys.
foreach ($createdUserIds as $id) {
    $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
}

echo sprintf("Summary: %d passed, %d failed\n", $passed, $failed);

ob_end_flush();
exit($failed === 0 ? 0 : 1);
