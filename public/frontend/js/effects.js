/**
 * effects.js — short visual effects that play after something happens.
 *
 * Events: the game files only announce what happened, for example
 *     announce('game:correct', input);
 * and this file listens and decides how it looks. The game rules do not depend
 * on this file: if it were removed, the games would still work.
 *
 * Every effect lasts under a second, never blocks a click, and is skipped when
 * the player's device asks for reduced motion.
 */

/**
 * Sends a custom event. 'element' is the thing on screen it happened to.
 */
function announce(name, element) {
    document.dispatchEvent(new CustomEvent(name, { detail: { element: element } }));
}

(function () {
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    /**
     * Runs an effect when its event arrives, unless motion should be reduced.
     * The setting is checked each time, so changing it needs no page reload.
     */
    function on(name, effect) {
        document.addEventListener(name, function (event) {
            var element = event.detail && event.detail.element;
            if (element && !reducedMotion.matches) effect(element);
        });
    }

    /**
     * Throws small pictures or squares out from the middle of an element.
     * options: count, spreadX, up, down (pixels), duration (ms), and
     * either image (a picture path) or colours (for confetti squares).
     * Each piece removes itself when it has finished.
     */
    function burst(element, options) {
        var box = element.getBoundingClientRect();
        var startX = box.left + box.width / 2;
        var startY = box.top + box.height / 2;

        for (var i = 0; i < options.count; i++) {
            var piece = document.createElement(options.image ? 'img' : 'span');
            piece.className = 'fx-piece';
            if (options.image) {
                piece.src = options.image;
                piece.alt = '';
            } else {
                piece.style.background = options.colours[i % options.colours.length];
            }
            piece.style.left = startX + 'px';
            piece.style.top = startY + 'px';
            document.body.appendChild(piece);

            // Spread the pieces evenly from left to right, with random heights
            var across = (i / Math.max(1, options.count - 1) - 0.5) * 2 * options.spreadX;
            var rise = -Math.random() * options.up;
            var fall = Math.random() * options.down;

            piece.animate([
                { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 1 },
                { transform: 'translate(calc(-50% + ' + across * 0.7 + 'px), calc(-50% + ' + rise + 'px)) scale(1)', opacity: 1, offset: 0.5 },
                { transform: 'translate(calc(-50% + ' + across + 'px), calc(-50% + ' + fall + 'px)) rotate(' + (across * 2) + 'deg)', opacity: 0 }
            ], { duration: options.duration, easing: 'ease-out', fill: 'forwards' });

            // A timer, not the animation's own finish event: browsers pause
            // animations in hidden tabs, and the pieces must still be removed.
            setTimeout(piece.remove.bind(piece), options.duration);
        }
    }

    /**
     * Restarts a CSS animation, so two quick events in a row both play.
     */
    function replay(element, className) {
        element.classList.remove(className);
        void element.offsetWidth; // reading the size makes the browser notice the removal
        element.classList.add(className);

        // Remove the class after the longest animation. An earlier timer for the
        // same element is cancelled, so it cannot cut the new animation short.
        clearTimeout(element.fxTimer);
        element.fxTimer = setTimeout(function () {
            element.classList.remove(className);
        }, 850);
    }

    // Correct answer: a few bananas pop out sideways from the answer box.
    // The small rise keeps them away from the puzzle.
    on('game:correct', function (element) {
        burst(element, { count: 6, spreadX: 90, up: 18, down: 40, duration: 700, image: 'assets/art/icon-banana.svg' });
    });

    // Wrong answer: the answer box shakes and flashes coral
    on('game:wrong', function (element) {
        replay(element, 'fx-wrong');
    });

    // Classic level-up: a small burst of stars beside the level number
    on('game:levelup', function (element) {
        burst(element, { count: 6, spreadX: 60, up: 14, down: 16, duration: 800, image: 'assets/art/icon-star.svg' });
    });

    // Win or new high score: the mascot jumps and confetti falls around it
    on('game:celebrate', function (element) {
        replay(element, 'fx-jump');
        burst(element, {
            count: 28, spreadX: 150, up: 70, down: 110, duration: 950,
            colours: ['#ffe08a', '#a8d8a0', '#f2a6a0', '#a9c9ee', '#f6bd8b']
        });
    });
})();
