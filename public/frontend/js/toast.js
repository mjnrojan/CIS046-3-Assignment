/**
 * toast.js: the shared encouragement toast.
 *
 * Provides showEncouragementToast(), fetchAndShowToast() and showLoadingTip()
 * for Classic, Rush and Battle. Load it before the mode scripts.
 */

/**
 * Shows the toast with an affirmation and an optional number fact.
 * It sits under the top bar and hides after 4.5 seconds.
 */
function showEncouragementToast(message, fact, label) {
    var toast   = document.getElementById('encouragement-toast');
    var labelEl = document.getElementById('toast-label');
    var msgEl   = document.getElementById('toast-message');
    var factEl  = document.getElementById('toast-fact');

    if (!toast) return;

    if (labelEl) labelEl.textContent = label || 'Keep it up!';
    if (msgEl)   msgEl.textContent   = message || 'You are doing great!';

    if (fact && factEl) {
        factEl.textContent = fact;
        factEl.hidden = false;
    } else if (factEl) {
        factEl.hidden = true;
    }

    toast.hidden = false;

    // Reset the timer so quick solves or strikes do not cut the toast short.
    if (window._toastTimer) {
        clearTimeout(window._toastTimer);
    }
    window._toastTimer = setTimeout(function () {
        toast.hidden = true;
    }, 4500);
}

/**
 * Fetches an affirmation and maths fact from /api/encouragement.php.
 * With a digit (0-9) it gets that digit's fact. Otherwise the server picks one.
 */
function fetchAndShowToast(digit, label) {
    var url = '/api/encouragement.php';
    if (typeof digit === 'number' && digit >= 0 && digit <= 9) {
        url += '?answer=' + digit;
    }

    fetch(url, { credentials: 'same-origin' })
        .then(function (res) {
            if (!res.ok) return null;
            return res.json();
        })
        .then(function (enc) {
            if (!enc) return;
            showEncouragementToast(enc.affirmation, enc.fact, label);
        })
        .catch(function () {
            // Toast errors never disturb the game.
        });
}

/** Shows a loading tip with a maths fact while a puzzle or match is prepared. */
function showLoadingTip(customLabel) {
    fetchAndShowToast(null, customLabel || 'Math Fact');
}
