/**
 * stats.js — the "My stats" panel that opens from the player's name.
 *
 * Virtual identity: the browser does not say whose stats it wants. The server
 * reads the user id from the session, so a player only ever gets their own.
 * Numbers are fetched each time the panel opens, so they are never stale, and
 * they are written with textContent, so nothing is treated as HTML.
 */
(function () {
    var openButton = document.getElementById('btn-open-stats');
    var panel = document.getElementById('stats-modal');
    var closeButton = document.getElementById('btn-close-stats');
    var message = document.getElementById('stats-message');
    var body = document.getElementById('stats-body');
    if (!openButton || !panel) return;

    /**
     * Puts one value into the panel.
     */
    function show(id, value) {
        document.getElementById(id).textContent = value;
    }

    /**
     * Gets JSON from our API. A logged-out player is sent to the login page.
     */
    function getJson(url) {
        return fetch(url, { credentials: 'same-origin' }).then(function (response) {
            if (response.status === 401) {
                window.location.href = 'login.html';
            }
            if (!response.ok) {
                throw new Error('Request failed with status ' + response.status);
            }
            return response.json();
        });
    }

    /**
     * Fills the panel. It needs two requests: the profile has the ratings, and
     * the battle endpoint has the win record and streaks the server counted.
     */
    function loadStats() {
        body.hidden = true;
        message.hidden = false;
        message.textContent = 'Loading your stats...';

        Promise.all([getJson('/api/me.php'), getJson('/api/battle.php')])
            .then(function (replies) {
                var profile = replies[0];
                var record = replies[1].record;

                show('stats-name', profile.username);
                show('stats-played', record.played);
                show('stats-wins', record.wins);
                show('stats-losses', record.losses);
                show('stats-draws', record.draws);
                show('stats-streak', record.current_streak);
                show('stats-best-streak', record.best_streak);
                show('stats-elo', profile.battle_rating);
                show('stats-rush', profile.rush_high_score);
                show('stats-level', profile.ladder_node);
                show('stats-points', Number(profile.ladder_points).toLocaleString());

                message.hidden = record.played > 0;
                message.textContent = 'No finished live battles yet. Bot practice does not count.';
                body.hidden = false;
            })
            .catch(function (error) {
                console.error('Stats error:', error);
                message.textContent = 'Could not load your stats. Please try again.';
            });
    }

    /**
     * Opens the panel and moves keyboard focus into it.
     */
    function openPanel() {
        if (typeof playSound === 'function') { playSound('click'); }
        panel.hidden = false;
        closeButton.focus();
        loadStats();
    }

    /**
     * Closes the panel and puts focus back on the button that opened it.
     */
    function closePanel() {
        panel.hidden = true;
        openButton.focus();
    }

    openButton.addEventListener('click', openPanel);
    closeButton.addEventListener('click', closePanel);

    // A click on the dark area around the panel closes it too
    panel.addEventListener('click', function (event) {
        if (event.target === panel) closePanel();
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !panel.hidden) closePanel();
    });
})();
