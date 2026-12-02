/**
 * Leaderboard controller.
 *
 * Loads the rankings, switches tabs and shows the personal standing.
 * Modes: rush (best solves), battle (rating), ladder (points).
 */

var currentMode = 'rush';

/** Formats a rank, with medals for the top 3. */
function formatRank(rank) {
    // rank is a number from the server, so it is safe in the HTML.
    if (rank <= 3) return '<img class="px" src="assets/art/medal-' + rank + '.svg" alt="Rank ' + rank + '"> ' + rank;
    return '<span style="color: var(--muted);">#' + rank + '</span>';
}

/** Fetches rankings from /api/leaderboard.php and updates the page. */
function fetchLeaderboard(mode) {
    var tbody = document.getElementById('leaderboard-body');
    var metricHeader = document.getElementById('metric-header');
    var standingCard = document.getElementById('user-standing-card');

    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-row">Loading rankings...</td></tr>';
    }

    fetch('/api/leaderboard.php?mode=' + encodeURIComponent(mode), { credentials: 'same-origin' })
        .then(function (res) {
            if (!res.ok) throw new Error('Failed to load leaderboard data');
            return res.json();
        })
        .then(function (data) {
            if (!data) return;

            // Update the column header.
            if (metricHeader) {
                metricHeader.textContent = data.metric_label || 'Score';
            }

            // Fill the personal standing card.
            if (standingCard) {
                if (data.user_standing) {
                    standingCard.hidden = false;
                    var sRank = document.getElementById('standing-rank');
                    var sUser = document.getElementById('standing-username');
                    var sScore = document.getElementById('standing-score');
                    var sDesc = document.getElementById('standing-metric-desc');

                    if (sRank) sRank.textContent = '#' + data.user_standing.rank;
                    if (sUser) sUser.textContent = data.user_standing.username;
                    if (sScore) sScore.textContent = Number(data.user_standing.score).toLocaleString();
                    if (sDesc) sDesc.textContent = 'Your ' + data.metric_label;
                } else {
                    standingCard.hidden = true;
                }
            }

            // Draw the table rows.
            if (!tbody) return;

            if (!data.rankings || data.rankings.length === 0) {
                tbody.innerHTML = '<tr><td colspan="3" class="empty-row">No records yet. Be the first to play!</td></tr>';
                return;
            }

            var html = '';
            for (var i = 0; i < data.rankings.length; i++) {
                var row = data.rankings[i];
                var rowClass = row.is_self ? ' class="is-self"' : '';
                var youBadge = row.is_self ? ' <span class="you-badge">YOU</span>' : '';
                var nodeBadge = (mode === 'ladder' && row.node) ? ' <small style="color: var(--muted);">(Node #' + row.node + ')</small>' : '';

                html += '<tr' + rowClass + '>';
                html += '<td class="rank-cell">' + formatRank(row.rank) + '</td>';
                html += '<td><div class="player-cell"><strong>' + row.username + '</strong>' + youBadge + nodeBadge + '</div></td>';
                html += '<td class="score-cell">' + Number(row.score).toLocaleString() + '</td>';
                html += '</tr>';
            }

            tbody.innerHTML = html;
        })
        .catch(function (err) {
            console.error('Leaderboard error:', err);
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="3" class="empty-row" style="color: var(--red);">Failed to load leaderboard. Please try again.</td></tr>';
            }
        });
}

/** Switches the active tab and refreshes the rankings. */
function switchMode(mode) {
    currentMode = mode;

    var tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(function (tab) {
        if (tab.getAttribute('data-mode') === mode) {
            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');
        } else {
            tab.classList.remove('active');
            tab.setAttribute('aria-selected', 'false');
        }
    });

    fetchLeaderboard(mode);
}

/** Attaches the tab listeners and loads the first mode. */
function setupLeaderboardEvents() {
    var tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            var selectedMode = tab.getAttribute('data-mode');
            if (selectedMode && selectedMode !== currentMode) {
                switchMode(selectedMode);
            }
        });
    });

    // Read ?mode=battle or ?mode=ladder from the address.
    var params = new URLSearchParams(window.location.search);
    var urlMode = params.get('mode');
    if (urlMode && ['rush', 'battle', 'ladder'].indexOf(urlMode) !== -1) {
        switchMode(urlMode);
    } else {
        fetchLeaderboard('rush');
    }
}

document.addEventListener('DOMContentLoaded', setupLeaderboardEvents);

