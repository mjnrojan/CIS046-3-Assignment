/**
 * Sends a POST with JSON credentials to an API path.
 * Login and register both use it.
 */
async function sendCredentials(url, username, password) {
    var response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username, password: password })
    });

    var data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || 'Request failed');
    }

    return data;
}

/** Shows a message in the status line. */
function showMessage(text) {
    document.getElementById('message').textContent = text;
}

/**
 * Handles the login form. Success goes to the arena, failure shows the error.
 */
function handleLogin(event) {
    event.preventDefault();

    var username = document.getElementById('login-username').value.trim();
    var password = document.getElementById('login-password').value;

    sendCredentials('/api/login.php', username, password)
        .then(function () {
            showMessage('Logging in...');
            window.location.href = 'arena.html';
        })
        .catch(function (error) {
            showMessage(error.message);
        });
}

/**
 * Handles the register form. Success shows a confirmation and returns to login.
 * Failure shows the error.
 */
function handleRegister(event) {
    event.preventDefault();

    var username = document.getElementById('reg-username').value.trim();
    var password = document.getElementById('reg-password').value;

    sendCredentials('/api/register.php', username, password)
        .then(function () {
            // Switch forms first. toggleForms clears the message line.
            toggleForms();
            showMessage('Account created. You can now log in.');
        })
        .catch(function (error) {
            showMessage(error.message);
        });
}

/**
 * Switches between the login and register forms and updates the link text.
 */
function toggleForms() {
    var loginForm = document.getElementById('login-form');
    var registerForm = document.getElementById('register-form');
    var toggleLink = document.getElementById('toggle-link');

    if (loginForm.hidden) {
        loginForm.hidden = false;
        registerForm.hidden = true;
        toggleLink.textContent = 'Register here';
    } else {
        loginForm.hidden = true;
        registerForm.hidden = false;
        toggleLink.textContent = 'Back to login';
    }

    showMessage('');
}

/** Attaches the form and link listeners. */
function listenForAuthEvents() {
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('register-form').addEventListener('submit', handleRegister);

    document.getElementById('toggle-link').addEventListener('click', function (event) {
        event.preventDefault();
        toggleForms();
    });
}

listenForAuthEvents();
