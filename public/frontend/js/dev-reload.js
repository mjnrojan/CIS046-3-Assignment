/**
 * Development live reload.
 *
 * Polls /api/dev_watch.php and reloads the page when an HTML, JS or CSS file changes.
 */

(function () {
    // Only runs in local development.
    var isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocalhost) {
        return;
    }

    // Off unless the address contains ?dev=1. Polling every 1.2 seconds keeps the
    // local server busy and fills the console with errors when the server is stopped.
    if (new URLSearchParams(window.location.search).get('dev') !== '1') {
        return;
    }

    var initialTimestamp = null;
    var pollIntervalMs = 1200;

    /**
     * Checks whether any frontend file changed.
     * cache: "no-cache" avoids browser caching.
     */
    function checkForFileChanges() {
        fetch('/api/dev_watch.php', { cache: 'no-cache' })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error('Watch endpoint unavailable');
                }
                return response.json();
            })
            .then(function (data) {
                if (typeof data.timestamp !== 'number') {
                    return;
                }

                // The first check sets the baseline time.
                if (initialTimestamp === null) {
                    initialTimestamp = data.timestamp;
                    return;
                }

                // A newer time means a file was modified.
                if (data.timestamp > initialTimestamp) {
                    console.log('[LiveReload] Change detected. Reloading page...');
                    window.location.reload();
                }
            })
            .catch(function (error) {
                // Ignore short network errors while editing.
            });
    }

    // Start polling after the page loads.
    window.addEventListener('load', function () {
        setInterval(checkForFileChanges, pollIntervalMs);
    });
})();
