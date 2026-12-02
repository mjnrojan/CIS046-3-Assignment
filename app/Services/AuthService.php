<?php

/**
 * Creates accounts, checks passwords and manages the login session.
 *
 * A user is a row in `users` with a bcrypt hash. After login the session holds
 * the user id. Logout destroys it.
 */
class AuthService
{
    /**
     * Inserts a user with a bcrypt-hashed password. Returns false if the name is taken.
     *
     * bcrypt is slow on purpose, which makes brute-force guessing expensive.
     */
    public static function createUser(string $username, string $password): bool
    {
        $db = Database::getConnection();

        $check = $db->prepare('SELECT id FROM users WHERE username = ?');
        $check->execute([$username]);

        if ($check->fetch()) {
            return false;
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);

        $insert = $db->prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)');
        $insert->execute([$username, $hash]);

        return true;
    }

    /**
     * Returns the user row when the username and password match, otherwise null.
     *
     * Both failures return null, so the message cannot reveal which names exist.
     */
    public static function verifyUser(string $username, string $password): ?array
    {
        $db = Database::getConnection();

        $stmt = $db->prepare('SELECT id, username, password_hash FROM users WHERE username = ?');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user) {
            return null;
        }

        // Compare the plain password with the stored bcrypt hash.
        if (!password_verify($password, $user['password_hash'])) {
            return null;
        }

        return $user;
    }

    /**
     * Stores the user in the session after login.
     * A new session id blocks session fixation.
     */
    public static function startUserSession(array $user): void
    {
        session_regenerate_id(true);

        $_SESSION['user_id']  = $user['id'];
        $_SESSION['username'] = $user['username'];
    }

    /**
     * Clears the session data and cookie and destroys the session,
     * so the old id cannot be reused.
     */
    public static function endUserSession(): void
    {
        $_SESSION = [];

        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }

        session_destroy();
    }
}
