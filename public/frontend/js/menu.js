/**
 * menu.js — the Arena's game mode drawer and leaderboard button.
 *
 * The three-banana button opens a drawer over the bottom bar. It can be closed
 * with its ✕ button, the Escape key or a click anywhere else, and keyboard
 * focus moves in and back out so it works without a mouse.
 */
(function () {
    var openButton = document.getElementById('btn-open-modes');
    var drawer = document.getElementById('mode-drawer');

    /**
     * Shows or hides the drawer and tells screen readers which it is.
     */
    function setDrawer(open) {
        drawer.hidden = !open;
        openButton.setAttribute('aria-expanded', String(open));
    }

    if (openButton && drawer) {
        openButton.addEventListener('click', function (event) {
            // Stops this same click reaching the "click anywhere else" listener
            event.stopPropagation();
            playSound('click');
            setDrawer(true);
            // Play Now is the chosen mode, so pressing Enter starts it
            // preventScroll: the drawer is still sliding in from below the screen,
            // and without it the browser scrolls the whole page to reach the button
            document.getElementById('drawer-play').focus({ preventScroll: true });
        });

        document.getElementById('btn-close-modes').addEventListener('click', function () {
            setDrawer(false);
            openButton.focus();
        });

        // Rush needs a duration first: close the drawer (arena.js opens the popup)
        document.getElementById('btn-open-rush-modal').addEventListener('click', function () {
            playSound('click');
            setDrawer(false);
        });

        document.addEventListener('click', function (event) {
            if (!drawer.hidden && !drawer.contains(event.target)) setDrawer(false);
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !drawer.hidden) {
                setDrawer(false);
                openButton.focus();
            }
        });
    }

    var leaderboardButton = document.getElementById('btn-open-lb');
    if (leaderboardButton) {
        leaderboardButton.addEventListener('click', function () {
            playSound('click');
            window.location.href = 'leaderboard.html';
        });
    }
})();
