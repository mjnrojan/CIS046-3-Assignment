/**
 * keypad.js: the 0-9 buttons shared by Classic, Rush and Battle.
 *
 * A digit button only selects a number. Nothing is sent until Submit or Enter,
 * so an accidental tap cannot cost a strike.
 */

/** Highlights the button for the chosen digit. Pass "" to clear. */
function markSelectedDigit(value) {
    document.querySelectorAll('.btn-digit').forEach(function (btn) {
        btn.classList.toggle('selected', btn.getAttribute('data-val') === value);
    });
}

/**
 * Turns the answer box, Submit button and digit buttons on or off together.
 * Turning them on also clears the old answer.
 */
function setAnswerControls(inputId, submitId, enabled) {
    var input = document.getElementById(inputId);
    var submitBtn = document.getElementById(submitId);

    if (input) input.disabled = !enabled;
    if (submitBtn) submitBtn.disabled = !enabled;

    document.querySelectorAll('.btn-digit').forEach(function (btn) {
        btn.disabled = !enabled;
    });

    if (enabled && input) {
        input.value = '';
        markSelectedDigit('');
        input.focus();
    }
}

/**
 * Connects the digit buttons to the answer box. Typing in the box updates the
 * highlight. Focus returns to the box so Enter submits.
 */
function setupKeypad(inputId) {
    var input = document.getElementById(inputId);
    if (!input) return;

    document.querySelectorAll('.btn-digit').forEach(function (btn) {
        btn.addEventListener('click', function () {
            if (input.disabled) return;

            if (typeof playSound === 'function') { playSound('click'); }

            input.value = btn.getAttribute('data-val');
            markSelectedDigit(input.value);
            input.focus();
        });
    });

    input.addEventListener('input', function () {
        markSelectedDigit(input.value.trim());
    });
}
