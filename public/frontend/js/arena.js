/**
 * Arena hub controller.
 *
 * Loads the player from /api/me.php, announces the ladder level, and routes to
 * Classic, Rush or Battle. A background warmup fills the puzzle cache so the
 * first puzzle loads fast.
 */

/**
 * Loads the player's profile from /api/me.php.
 * Redirects to login.html if the session is missing or expired.
 */
function loadUserProfile() {
    fetch('/api/me.php', { credentials: 'same-origin' })
        .then(function (response) {
            if (response.status === 401) {
                // Not logged in: go to the login page.
                window.location.href = 'login.html';
                return null;
            }
            if (!response.ok) {
                throw new Error('Failed to load profile');
            }
            return response.json();
        })
        .then(function (data) {
            if (!data) {
                return;
            }

            var usernameEl = document.getElementById('profile-username');
            if (usernameEl) usernameEl.textContent = data.username;

            // Announce the ladder level. map.js draws the map.
            // The other stats are shown in the profile panel (stats.js).
            document.dispatchEvent(new CustomEvent('profile:loaded', {
                detail: { ladderNode: data.ladder_node }
            }));
        })
        .catch(function (error) {
            console.error('Profile fetch error:', error);
        });
}

/**
 * Fills the puzzle cache in the background while the player browses the hub.
 * A failure is ignored, because each game mode has its own fallback fetch.
 */
function warmUpCaches() {
    fetch('/api/warmup.php', { credentials: 'same-origin' })
        .then(function (res) { return res.json(); })
        .then(function (stats) {
            console.log('[warmup] puzzles cached:', stats.puzzles_cached,
                        '| sounds ready:', stats.sounds_ready);
        })
        .catch(function () {
            // Not critical. Game modes handle a cold cache.
        });
}

/** Logs out through /api/logout.php and redirects. */
function handleLogout() {
    fetch('/api/logout.php', {
        method: 'POST',
        credentials: 'same-origin'
    }).then(function () {
        window.location.href = 'login.html';
    });
}

/** Attaches the modal and navigation listeners. */
function setupArenaEvents() {
    // Logout button
    var logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }

    // Rush duration popup
    var openRushBtn = document.getElementById('btn-open-rush-modal');
    var closeRushBtn = document.getElementById('btn-close-rush');
    var rushModal = document.getElementById('rush-modal');

    if (openRushBtn && rushModal) {
        openRushBtn.addEventListener('click', function () {
            rushModal.hidden = false;
        });
    }

    if (closeRushBtn && rushModal) {
        closeRushBtn.addEventListener('click', function () {
            rushModal.hidden = true;
        });
    }

    // Rush mode buttons (1m, 5m, 10m, survival)
    var rushOptions = document.querySelectorAll('.btn-option');
    rushOptions.forEach(function (btn) {
        btn.addEventListener('click', function () {
            var duration = btn.getAttribute('data-duration');
            if (duration === '0') {
                window.location.href = 'rush.html?mode=survival';
            } else {
                window.location.href = 'rush.html?duration=' + duration;
            }
        });
    });

    // Leaderboard tabs
    var tabLeaderboard = document.getElementById('tab-leaderboard');
    if (tabLeaderboard) {
        tabLeaderboard.addEventListener('click', function () {
            window.location.href = 'leaderboard.html';
        });
    }
}

// Start when the page has loaded.
window.addEventListener('load', function () {
    loadUserProfile();
    setupArenaEvents();
    warmUpCaches();   // kick off background cache fill while player is on hub
});
