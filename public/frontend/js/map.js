/**
 * map.js — draws the banana island map on the Arena page.
 *
 * The player's ladder levels are stops on a path that climbs from the beach to
 * a hill, with the mascot standing on the current level. Land and sea are drawn
 * as square blocks so they match the pixel art. It makes no server calls:
 * arena.js announces the level with a 'profile:loaded' event.
 */
(function () {
    var canvas = document.getElementById('world-canvas');
    var ladderLevel = 1; // until the profile arrives
    if (!canvas) return;
    var ctx = canvas.getContext('2d');

    var STOPS_PER_MAP = 10;

    // Positions are fractions of the canvas, so the map fits any screen size.
    // Each pair is [across, down] for one stop, from first to last.
    var WIDE_PATH = [[0.09, 0.84], [0.18, 0.72], [0.28, 0.83], [0.38, 0.69], [0.47, 0.80],
                     [0.56, 0.66], [0.65, 0.77], [0.72, 0.61], [0.80, 0.51], [0.88, 0.40]];
    var TALL_PATH = [[0.20, 0.91], [0.50, 0.87], [0.80, 0.82], [0.66, 0.73], [0.36, 0.69],
                     [0.18, 0.60], [0.44, 0.54], [0.74, 0.51], [0.52, 0.43], [0.74, 0.35]];

    // The skyline of the island: [across, down] points joined by straight lines
    var WIDE_LAND = [[0, 0.78], [0.12, 0.63], [0.34, 0.58], [0.52, 0.60], [0.68, 0.50], [0.80, 0.36], [0.90, 0.28], [1, 0.40]];
    var TALL_LAND = [[0, 0.62], [0.25, 0.50], [0.50, 0.36], [0.75, 0.26], [1, 0.33]];

    // Scenery: [picture, across, down (where its bottom sits), size]
    var WIDE_SCENERY = [['cloud', 0.15, 0.20, 1.4], ['cloud', 0.45, 0.13, 1], ['cloud', 0.70, 0.22, 0.8],
        ['boat', 0.04, 0.58, 1], ['palm', 0.15, 0.70, 1], ['palm', 0.33, 0.66, 1.15], ['bush', 0.42, 0.90, 1],
        ['palm', 0.51, 0.65, 0.9], ['bush', 0.23, 0.97, 1.1], ['bush', 0.61, 0.62, 0.9], ['palm', 0.96, 0.66, 1.1],
        ['bush', 0.84, 0.82, 1.2], ['palm', 0.74, 0.97, 0.9]];
    var TALL_SCENERY = [['cloud', 0.22, 0.14, 1], ['cloud', 0.75, 0.08, 0.8], ['boat', 0.12, 0.44, 0.8],
        ['palm', 0.10, 0.76, 0.8], ['palm', 0.90, 0.66, 0.8], ['bush', 0.40, 0.80, 0.9], ['bush', 0.82, 0.93, 1]];

    var SPRITE_NAMES = ['cloud', 'boat', 'palm', 'bush', 'flag', 'monkey-idle',
        'stop-done', 'stop-active', 'stop-locked', 'icon-check', 'icon-star', 'icon-lock'];
    var sprites = {};

    /**
     * Loads every picture. Each one redraws the map when it arrives, because a
     * canvas cannot show a picture that is still downloading.
     */
    function loadSprites() {
        SPRITE_NAMES.forEach(function (name) {
            var image = new Image();
            image.onload = draw;
            image.src = 'assets/art/' + name + '.svg';
            sprites[name] = image;
        });
    }

    /**
     * Draws one picture centred on x with its bottom edge at y, width pixels wide.
     */
    function drawSprite(name, x, y, width) {
        var image = sprites[name];
        if (!image || !image.complete || !image.naturalWidth) return;

        var height = width * image.naturalHeight / image.naturalWidth;
        ctx.drawImage(image, Math.round(x - width / 2), Math.round(y - height), Math.round(width), Math.round(height));
    }

    /**
     * Height of the island skyline at a point, found between the two nearest points.
     */
    function heightAt(skyline, across) {
        for (var i = 1; i < skyline.length; i++) {
            var left = skyline[i - 1];
            var right = skyline[i];
            if (across <= right[0]) {
                return left[1] + (right[1] - left[1]) * (across - left[0]) / (right[0] - left[0]);
            }
        }
        return skyline[skyline.length - 1][1];
    }

    /**
     * Paints the sunset sky, sun and sea.
     */
    function drawSkyAndSea(w, h, block) {
        var bands = ['#3b3a62', '#4b4673', '#665580', '#8a6788', '#b57f8d', '#d79c95'];
        var horizon = Math.round(h * 0.46);

        bands.forEach(function (colour, i) {
            ctx.fillStyle = colour;
            ctx.fillRect(0, Math.floor(i * horizon / bands.length), w, Math.ceil(horizon / bands.length) + 1);
        });

        // A low sun, built from rows of blocks so its edge stays pixel-shaped
        ctx.fillStyle = '#ffe08a';
        var radius = block * 7;
        for (var dy = -radius; dy < 0; dy += block) {
            var half = Math.round(Math.sqrt(radius * radius - dy * dy) / block) * block;
            ctx.fillRect(Math.round(w * 0.30) - half, horizon + dy, half * 2, block);
        }

        ctx.fillStyle = '#5c75a3';
        ctx.fillRect(0, horizon, w, h - horizon);

        // Short light dashes make the water read as waves
        ctx.fillStyle = '#8aa6cf';
        for (var row = 0; horizon + block * 3 + row * block * 6 < h; row++) {
            for (var x = (row % 2) * block * 9; x < w; x += block * 18) {
                ctx.fillRect(x, horizon + block * 3 + row * block * 6, block * 4, block);
            }
        }
    }

    /**
     * Paints the island one column of blocks at a time: sand underneath, grass on
     * top, with a beach left showing along the bottom and the left side.
     */
    function drawIsland(w, h, block, skyline) {
        for (var x = 0; x < w; x += block) {
            var across = (x + block / 2) / w;
            var top = Math.round(heightAt(skyline, across) * h / block) * block;

            ctx.fillStyle = '#eac49c';
            ctx.fillRect(x, top, block, h - top);

            // The beach gets wider towards the left, where the path starts
            var beach = across < 0.14 ? h * 0.30 : h * 0.07;
            var grassBottom = Math.round((h - beach) / block) * block;
            if (grassBottom > top + block * 2) {
                ctx.fillStyle = '#668f74';
                ctx.fillRect(x, top, block, grassBottom - top);
                ctx.fillStyle = '#8cb98a';
                ctx.fillRect(x, top, block, block * 2);
            }
        }
    }

    /**
     * Draws the trail as square stepping dots. The part already walked is yellow.
     */
    function drawTrail(stops, reached, block) {
        for (var i = 1; i < stops.length; i++) {
            var from = stops[i - 1];
            var to = stops[i];
            var length = Math.hypot(to.x - from.x, to.y - from.y);
            var dots = Math.max(1, Math.floor(length / (block * 4)));

            ctx.fillStyle = stops[i].level <= reached ? '#ffe08a' : '#cfc3b4';
            for (var d = 1; d < dots; d++) {
                var x = from.x + (to.x - from.x) * d / dots;
                var y = from.y + (to.y - from.y) * d / dots;
                ctx.fillRect(Math.round(x - block), Math.round(y - block / 2), block * 2, block);
            }
        }
    }

    /**
     * Draws one level: its stone, a symbol for its state and a readable label.
     */
    function drawStop(stop, current, size) {
        var state = stop.level < current ? 'done' : (stop.level === current ? 'active' : 'locked');
        var icon = { done: 'icon-check', active: 'icon-star', locked: 'icon-lock' }[state];

        drawSprite('stop-' + state, stop.x, stop.y + size * 0.45, size);
        if (state !== 'active') {
            drawSprite(icon, stop.x, stop.y + size * 0.2, size * 0.55);
        }

        // A dark plate behind the text keeps it readable on any background
        var text = 'LVL ' + stop.level;
        ctx.font = '700 ' + Math.max(10, Math.round(size * 0.22)) + 'px system-ui, sans-serif';
        var plateWidth = ctx.measureText(text).width + 10;
        var plateTop = stop.y + size * 0.48;
        ctx.fillStyle = 'rgba(31, 27, 46, 0.85)';
        ctx.fillRect(Math.round(stop.x - plateWidth / 2), Math.round(plateTop), Math.round(plateWidth), 17);
        ctx.fillStyle = state === 'active' ? '#ffe08a' : '#fdf6e3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, stop.x, plateTop + 9);
    }

    /**
     * Draws the whole map once.
     */
    function draw() {
        var w = canvas.offsetWidth;
        var h = canvas.offsetHeight;
        if (!w || !h) return;
        canvas.width = w;
        canvas.height = h;
        ctx.imageSmoothingEnabled = false; // keeps the pixel art sharp when scaled

        var tall = w < 620;
        var block = Math.max(3, Math.round(w / 300));
        var stopSize = Math.max(40, Math.min(68, Math.round(Math.min(w / (tall ? 7 : 17), h / 7))));
        var current = ladderLevel;

        // Levels 1-10 share the first map, 11-20 the next one, and so on
        var firstLevel = Math.floor((current - 1) / STOPS_PER_MAP) * STOPS_PER_MAP + 1;
        var stops = (tall ? TALL_PATH : WIDE_PATH).map(function (point, i) {
            return { level: firstLevel + i, x: point[0] * w, y: point[1] * h };
        });

        drawSkyAndSea(w, h, block);
        drawIsland(w, h, block, tall ? TALL_LAND : WIDE_LAND);

        (tall ? TALL_SCENERY : WIDE_SCENERY).forEach(function (item) {
            drawSprite(item[0], item[1] * w, item[2] * h, stopSize * item[3] * (item[0] === 'palm' ? 1.7 : 1.5));
        });

        var goal = stops[stops.length - 1];
        drawSprite('flag', goal.x + stopSize * 1.1, goal.y + stopSize * 0.3, stopSize * 0.8);

        drawTrail(stops, current, Math.max(3, Math.round(stopSize / 12)));
        stops.forEach(function (stop) { drawStop(stop, current, stopSize); });

        // The mascot is drawn last, so it stands in front of everything
        var here = stops[current - firstLevel];
        drawSprite('monkey-idle', here.x, here.y + stopSize * 0.18, stopSize * 1.35);

        canvas.setAttribute('aria-label', 'Banana island map. You are on level ' + current + '.');
    }

    // The map changes only on these events, so there is no nonstop drawing loop:
    // 1. The window changes size.
    window.addEventListener('resize', draw);

    // 2. arena.js announces the player's current level.
    document.addEventListener('profile:loaded', function (event) {
        ladderLevel = parseInt(event.detail.ladderNode, 10) || 1;
        draw();
    });

    // 3. The page layout is final, and each picture finishes loading.
    window.addEventListener('load', draw);
    canvas.setAttribute('role', 'img');
    loadSprites();
    draw();
})();
