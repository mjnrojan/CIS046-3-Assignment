# Banana Puzzle Arena 🍌

**CIS046-3 Software for Enterprise — Academic Coursework Submission**

A small arithmetic puzzle game with three modes, built with plain PHP, plain JavaScript and MySQL, without frameworks. The puzzles come from the Banana API. The code is kept small so that it can be explained under the four module themes.

---

## Table of Contents

1. [Features](#features)
2. [Setup and Running](#setup-and-running)
3. [Demonstration Accounts](#demonstration-accounts)
4. [Coursework Themes](#coursework-themes)
5. [Automated Tests](#automated-tests)
6. [Known Limitations](#known-limitations)
7. [Project Structure](#project-structure)

---

## Features

- **Classic Ladder (`classic.html`):** A solve is worth 50 points on the first try. Each wrong guess lowers the reward for that puzzle by 15, to a minimum of 10. The player retries the same puzzle until it is solved.
- **Puzzle Rush (`rush.html`):** Runs of 1, 5 or 10 minutes that end after 3 strikes, plus a Survival mode that ends on the first strike.
- **Puzzle Battle (`battle.html`):** A live 3-minute match between two players. A player with 3 strikes is locked out while the opponent keeps playing. The match ends when time runs out or both players are out. The higher score wins; on equal scores, fewer strikes wins.
- **Bot practice:** The search screen has a **Challenge Bot** button. The bot runs in the browser. Bot matches do not change ratings.
- **Answering:** In every mode, a digit button only selects a number. **Submit** or Enter sends it. Answering is locked until the puzzle picture has loaded.
- **Arena:** A pixel-art island map shows the ladder level. The three-banana button opens the game modes, and the player's name opens their profile with battle record, win streaks and ratings.
- **Leaderboards (`leaderboard.html`):** The top 20 for Rush solves, battle rating and ladder points, with the player's own rank.

---

## Setup and Running

### 1. Requirements

- PHP 8.1 or newer with the `pdo_mysql` and `openssl` extensions
- A MySQL or MariaDB server (for example from XAMPP or Laragon)

Python is only needed to redraw the pixel art with `tools/make_art.py`.

### 2. Database

1. Create the database. `banana_game` is the name used in `.env.example`:

   ```sql
   CREATE DATABASE banana_game CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

2. Copy `.env.example` to `.env` and enter your database details. A Freesound API key is optional.

3. Create the tables and demonstration accounts:

   ```bash
   php sql/migrate.php
   ```

   > **Warning:** this drops the existing tables first, so all players and scores in that database are deleted.

### 3. Start the game

Double-click `start.bat`, or run it from the project folder:

```bat
start.bat              :: port 8000
start.bat 9000         :: another port
start.bat --reset      :: delete all game data, recreate it, then start (asks to confirm)
```

The launcher runs `tools/preflight.php` to check the setup, starts PHP's built-in server and opens the browser. One server provides both the pages (`/frontend/`) and the JSON API (`/api/`), so no CORS setup is needed. Only `public/` is the web root: `.env`, `app/`, `sql/`, `tests/` and `.git/` cannot be requested from a browser.

To start it by hand:

```bash
php tools/preflight.php
php -S localhost:8000 -t public
```

Then open `http://localhost:8000/frontend/index.html`.

For development, add `?dev=1` to a page address to make that page reload when frontend files change. It is off by default.

---

## Demonstration Accounts

The migration creates two accounts for trying a live match.

| Username | Password | Rating after a fresh setup |
|---|---|---|
| `pilot_player` | `password123` | 500 |
| `rival_player` | `password123` | 515 |

Ratings change as live matches are played. These are demonstration passwords only.

### Two-player demonstration

1. Log in as `pilot_player` in one browser.
2. Log in as `rival_player` in a second browser, a different browser profile or an Incognito window. Two normal tabs of one profile share a session cookie, so they cannot be two players.
3. In each, open the three-banana menu and choose **Battle**. The search starts straight away and pairs players whose ratings are within 200 of each other.
4. Each screen shows the opponent's name, score and strikes. Both receive the same result from the server.

Both windows connect to the same server and port. With `start.bat` the server only listens on `localhost`, so this shows two players on one computer.

---

## Coursework Themes

Each theme lists what the code does, one alternative and the trade-off.

### Theme 1: Virtual Identity

- **Passwords:** stored with `password_hash()` using `PASSWORD_DEFAULT` (currently bcrypt) and checked with `password_verify()`. A wrong username and a wrong password give the same message (`app/Services/AuthService.php`).
- **Sessions:** after login, `session_regenerate_id(true)` issues a new session ID, which protects against session fixation. The cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` when HTTPS is used. The app ends a session after 30 minutes of inactivity (`app/Middleware/SessionMiddleware.php`). PHP's own session clean-up setting may remove an idle session sooner.
- **Authentication and authorisation:** protected endpoints require a login. A battle room also checks that the logged-in user is one of its two players.
- **Trusting the server:** a saved Rush score is capped at the number of correct answers the server has counted. A live battle result is decided from the saved room, inside a database transaction, so it is recorded once.
- **Database access:** queries that use player input are prepared statements through PDO.

**Alternative:** token-based login such as JWT, or "Sign in with Google" using OpenID Connect.
**Trade-off:** server sessions are simple and easy to end at logout, but the server has to store them. JWTs avoid that storage and are harder to revoke early. An external provider removes password handling for those users but adds a dependency and more setup.

### Theme 2: Interoperability

| Service | Used for | If it fails |
|---|---|---|
| [Banana API](https://marcconrad.com/uob/banana/doc.php) | Puzzle pictures and answers | Cached puzzles are used until they run out |
| Freesound | Sound effects | The browser makes short tones with the Web Audio API |
| affirmations.dev | Encouragement messages in Classic and Rush | A built-in list of messages is used |

- **Server-side proxy:** PHP calls the Banana API with `file_get_contents`. The answer stays in the PHP session (`$_SESSION['solution']`), and the browser receives only the picture address.
- **Puzzle cache:** puzzle links and answers are cached in the player's PHP session. After a puzzle loads, the games ask `warmup.php` to top the cache up. It fetches 2 puzzles only when fewer than 3 are cached, so the cache stays small. Pictures are not cached by the server, and the game still needs the PHP server and an internet connection.
- **Failed sound lookups:** after one fails, the server waits 10 minutes before asking Freesound again in that session.
- **JSON API:** the pages talk to PHP through JSON endpoints in `public/api/`.

**Alternative:** the browser calls the Banana API directly.
**Trade-off:** that is less code, but the answer would be visible in the browser's developer tools.

### Theme 3: Event-Driven Programming

- **User events:** clicks, key presses and form submissions are handled with `addEventListener`.
- **Network and timer events:** puzzle pictures use `onload` and `onerror`. Battle countdowns use a timer with the server's time left.
- **Custom events:** the games announce `game:correct`, `game:wrong`, `game:levelup` and `game:celebrate`, and `js/effects.js` listens and plays the effect. `arena.js` announces `profile:loaded`, and `js/map.js` listens and draws the map. The code that announces an event does not need to know who is listening.
- **Polling:** during a live battle each browser sends `room_sync` every 1.5 seconds. When the server reports that the room is finished, that screen ends too.

**Alternative:** WebSockets, where the server pushes changes to the browsers.
**Trade-off:** updates would arrive immediately, but a long-running socket server and more code would be needed. Polling works with ordinary PHP requests and is slightly delayed.

### Theme 4: Version Control

- **Branches and pull requests:** work was done on `feature/`, `fix/` and `refactor/` branches and merged into `main`. The Git history includes merge commits for pull requests, for example #8 to #15.
- **Stacked branches:** some branches were built on top of each other. The performance and keypad commits reached `main` through the later UI pull request.
- **Tags:** releases are marked from `v1.0.0` to `v8.0.0`. Run `git tag -n` to list them with their messages.

**Alternative:** committing straight to `main`.
**Trade-off:** it is quicker for one person, but unfinished work reaches `main` and there is no pull request where a change can be reviewed. Branches take more steps, and stacked branches have to be merged in order.

---

## Automated Tests

`tests/run_tests.php` runs 33 checks grouped under three of the themes. It needs the database to be set up, and it calls the real Banana API, so it also needs an internet connection.

```bash
php tests/run_tests.php                      # all checks
php tests/run_tests.php --theme=identity
php tests/run_tests.php --theme=interop
php tests/run_tests.php --theme=events
```

Passing does not mean every feature is tested. Some checks only use values created inside the test, not the application's own code. The browser code is not covered, and there are no version control tests.

---

## Known Limitations

- **Live battle scores can be faked.** Each browser still reports its own score and strikes through `room_sync`. Bot results also come from the browser, which is why bot matches are unrated.
- **Rush count:** correct answers from other modes also count towards the Rush score limit.
- **Rating:** the screens call it "Elo", but it is a fixed step (win +25, loss −15, minimum 100), not the Elo formula.
- **Leaving a battle** is not detected. Matching two players at exactly the same moment is not fully protected on a server that handles requests at the same time.
- **Local server:** PHP's built-in server handles requests one at a time in this setup, so a slow external request can delay another player.
- **Security:** there is no login attempt limit, CSRF token or multi-factor login, and the minimum password length is 6. The sound endpoints do not require a login.
- **Certificates:** checking of external HTTPS certificates is turned off for local development. It must be turned on in any real deployment.
- **Sounds:** Freesound lookups failed during development, so the game may play only the browser's backup tones.

---

## Project Structure

```
├── public/                     # Web root: the only folder a browser can reach
│   ├── api/                    # Small entry files: checks first, then one controller
│   └── frontend/
│       ├── index.html  login.html  arena.html  leaderboard.html
│       ├── classic.html  rush.html  battle.html
│       ├── style.css  game.css  art.css
│       ├── assets/art/         # SVG pixel art made by tools/make_art.py
│       └── js/
│           ├── api.js  keypad.js                  # puzzle requests, answer buttons
│           ├── classic.js  rush.js  battle.js     # one file per game mode
│           ├── arena.js  map.js  menu.js  stats.js  # home screen and profile
│           ├── sound.js  effects.js  toast.js     # sounds, effects, messages
│           └── auth.js  leaderboard.js  dev-reload.js
├── app/
│   ├── bootstrap.php           # Loads the classes below
│   ├── Core/                   # Settings, database, request and response helpers
│   ├── Middleware/             # Session, login and HTTP method checks
│   ├── Controllers/            # Read the request, call services, send JSON
│   └── Services/               # Game rules, database queries and outside APIs
├── sql/                        # schema.sql and migrate.php
├── tests/run_tests.php
├── tools/                      # preflight.php (setup checks), make_art.py (art)
├── start.bat                   # Launcher
├── .env.example                # Settings template (the real .env is not committed)
└── AGENTS.md                   # Working rules for the project
```

---

*Created for the CIS046-3 Software for Enterprise module assessment.*
