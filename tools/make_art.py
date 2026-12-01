"""
Draws the game's pixel art and saves it as SVG files in public/frontend/assets/art/.

Run:  python tools/make_art.py

Why a script instead of image files made by hand: every picture is built from
simple shapes or text grids, so a change is one small edit, all pictures share
the same colours and outline, and there are no downloaded files to licence.
This art code was written with AI help (list it in the project credits).
"""
import io
import os

OUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'public', 'frontend', 'assets', 'art')

# One palette for every picture (the soft "dusk" colours)
OUTLINE = '#1f1b2e'
FUR, FUR_DARK = '#a9745a', '#8a5a46'
CREAM, CREAM_DARK = '#fbe3c2', '#eac49c'
BANANA, BANANA_DARK, BANANA_LIGHT = '#ffe08a', '#f2b95c', '#fff3c4'
PINK, PEACH, WHITE = '#f2a6a0', '#f6bd8b', '#fffdf6'
MINT, MINT_DARK = '#a8d8a0', '#79b37c'
SKY, SKY_DARK = '#a9c9ee', '#7f9fcc'
GREY, GREY_DARK = '#c9c8d8', '#9391aa'


class Art:
    """A grid of coloured squares. Each (x, y) position holds one colour."""

    def __init__(self, width, height):
        self.width, self.height, self.grid = width, height, {}

    def layer(self, mask, colour):
        """Paints a shape with a 1-pixel dark outline around it."""
        for x, y in mask:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if (x + dx, y + dy) not in mask:
                    self.grid[(x + dx, y + dy)] = OUTLINE
        self.paint(mask, colour)

    def paint(self, mask, colour):
        """Paints a shape with no outline, for details and shading."""
        for point in mask:
            self.grid[point] = colour

    def svg(self):
        """Turns the grid into SVG. Same-colour neighbours become one wider rect."""
        rects = []
        for y in range(self.height):
            x = 0
            while x < self.width:
                colour = self.grid.get((x, y))
                if not colour:
                    x += 1
                    continue
                run = 1
                while x + run < self.width and self.grid.get((x + run, y)) == colour:
                    run += 1
                rects.append('<rect x="%d" y="%d" width="%d" height="1" fill="%s"/>' % (x, y, run, colour))
                x += run
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" shape-rendering="crispEdges">\n  %s\n</svg>\n'
                % (self.width, self.height, '\n  '.join(rects)))


def ellipse(cx, cy, rx, ry):
    """All squares inside an oval."""
    return {(x, y) for x in range(64) for y in range(64) if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0}


def rows(spec):
    """Builds a shape row by row: {row: [(first_column, last_column), ...]}."""
    return {(x, y) for y, runs in spec.items() for first, last in runs for x in range(first, last + 1)}


def points(*items):
    """A shape made of single squares."""
    return set(items)


def from_grid(text):
    """
    Builds a 16x16 icon from a text drawing of up to 14x14. Each letter is a
    colour from COLOURS and '.' is empty. The outline is added automatically.
    """
    art = Art(16, 16)
    cells = {(x + 1, y + 1): ch for y, line in enumerate(text.split()) for x, ch in enumerate(line) if ch != '.'}
    art.layer(set(cells), OUTLINE)
    for point, ch in cells.items():
        art.grid[point] = COLOURS[ch]
    return art


# ---- Mascot --------------------------------------------------------------

def hold_banana(art, dx, dy):
    """Draws the banana the monkey holds, moved by (dx, dy)."""
    def move(shape):
        return {(x + dx, y + dy) for x, y in shape}

    art.layer(move(rows({18: [(6, 7)], 19: [(5, 7)], 20: [(4, 6)], 21: [(3, 6)], 22: [(3, 6)], 23: [(3, 6)],
                         24: [(3, 7)], 25: [(4, 8)], 26: [(5, 10)], 27: [(7, 10)]})), BANANA)
    art.paint(move(rows({21: [(3, 3)], 22: [(3, 3)], 23: [(3, 3)], 24: [(3, 3)], 25: [(4, 4)],
                         26: [(5, 6)], 27: [(7, 10)]})), BANANA_DARK)
    art.paint(move(rows({20: [(5, 5)], 21: [(5, 5)], 22: [(5, 5)], 23: [(5, 5)], 24: [(5, 6)],
                         25: [(6, 7)]})), BANANA_LIGHT)
    art.paint(move(rows({18: [(6, 7)]})), FUR_DARK)


def monkey_face(art, pose):
    """Draws the eyes and mouth. Only the face tells the player the mood."""
    if pose == 'idle':
        for x in (11, 19):
            art.paint(rows({10: [(x, x + 1)], 11: [(x, x + 1)], 12: [(x, x + 1)]}), OUTLINE)
            art.paint(points((x, 10)), WHITE)
        art.paint(points((12, 15), (19, 15), (13, 16), (18, 16)), OUTLINE)
        art.paint(rows({17: [(14, 17)]}), OUTLINE)
        art.paint(rows({16: [(14, 17)]}), PINK)
    elif pose in ('happy', 'win'):
        # closed smiling eyes and an open mouth
        art.paint(points((10, 12), (11, 11), (12, 11), (13, 12), (18, 12), (19, 11), (20, 11), (21, 12)), OUTLINE)
        art.paint(rows({15: [(12, 19)], 16: [(13, 18)], 17: [(14, 17)]}), OUTLINE)
        art.paint(rows({17: [(14, 17)]}), PINK)
    else:
        # sad: raised inner brows, small eyes, a tear and a frown
        art.paint(points((10, 9), (11, 9), (12, 8), (19, 8), (20, 9), (21, 9)), FUR_DARK)
        art.paint(rows({11: [(11, 12), (19, 20)], 12: [(11, 12), (19, 20)]}), OUTLINE)
        art.paint(rows({13: [(10, 10)], 14: [(10, 10)]}), SKY_DARK)
        art.paint(rows({16: [(14, 17)]}), OUTLINE)
        art.paint(points((13, 17), (18, 17)), OUTLINE)


def monkey(pose):
    """The mascot. pose is 'idle', 'happy', 'sad' or 'win'; only face and arms change."""
    art = Art(32, 32)

    # tail, body, belly, feet
    art.layer(rows({20: [(25, 27)], 21: [(24, 25), (27, 28)], 22: [(28, 29)], 23: [(28, 29)], 24: [(27, 29)],
                    25: [(26, 28)], 26: [(22, 27)], 27: [(22, 25)]}), FUR_DARK)
    art.layer(ellipse(15.5, 24, 7.2, 5.8), FUR)
    art.paint(ellipse(15.5, 23.5, 4.4, 4.4), CREAM)
    art.layer(ellipse(11.5, 29, 3, 1.5), CREAM_DARK)
    art.layer(ellipse(19.5, 29, 3, 1.5), CREAM_DARK)

    # ears, then the head with a soft shadow on its lower edge, then a hair tuft
    for cx in (5.5, 25.5):
        art.layer(ellipse(cx, 11, 3.6, 3.6), FUR)
        art.paint(ellipse(cx, 11, 1.7, 1.7), PINK)
    head = ellipse(15.5, 11.5, 9.6, 9.2)
    art.layer(head, FUR)
    art.paint(head - ellipse(15.5, 10, 9.4, 8.8), FUR_DARK)
    art.layer(rows({1: [(14, 16)]}), FUR)

    face = ellipse(12.2, 11, 3.7, 4) | ellipse(18.8, 11, 3.7, 4) | ellipse(15.5, 15.5, 6.4, 3.9)
    art.paint(face & head, CREAM)
    art.paint(rows({14: [(9, 10), (21, 22)]}), PINK)
    art.paint(points((14, 14), (17, 14)), FUR_DARK)
    monkey_face(art, pose)

    if pose == 'win':
        # both arms up, banana held high
        art.layer(rows({19: [(23, 25)], 20: [(22, 24)], 18: [(24, 26)], 17: [(25, 27)]}), FUR)
        art.layer(ellipse(27, 16, 1.7, 1.6), CREAM)
        art.layer(rows({21: [(8, 10)], 22: [(8, 10)]}), FUR)
        hold_banana(art, -2, -4)
        art.layer(rows({20: [(4, 7)], 21: [(5, 7)]}), CREAM)
    else:
        art.layer(ellipse(21.3, 23.8, 1.7, 2.4), FUR)
        art.layer(ellipse(20.2, 25.6, 1.6, 1.4), CREAM)
        drop = 2 if pose == 'sad' else 0     # a sad monkey lets the banana sag
        hold_banana(art, 0, drop)
        art.layer(rows({22 + drop: [(7, 9)], 23 + drop: [(6, 9)], 24 + drop: [(7, 9)]}), CREAM)
    return art


# ---- Icons (text drawings up to 14x14; the outline makes them 16x16) ------

COLOURS = {'y': BANANA, 'd': BANANA_DARK, 'l': BANANA_LIGHT, 'p': PEACH, 'r': PINK, 'g': MINT, 'G': MINT_DARK,
           'b': SKY, 'B': SKY_DARK, 'w': WHITE, 's': GREY, 'S': GREY_DARK, 'f': FUR, 'F': FUR_DARK, 'k': OUTLINE}

ICONS = {
    'rush': '''
        .......ylpp...
        ......ylpp....
        .....ylpp.....
        ....ylpp......
        ...ylppppppp..
        ...pppppppp...
        ......ppp.....
        .....ppp......
        .....pp.......
        ....pp........
        ....p.........
        ...p..........
    ''',
    'battle': '''
        ww..........ww
        wsw........wsw
        .wsw......wsw.
        ..wsw....wsw..
        ...wsw..wsw...
        ....wswwsw....
        .....wssw.....
        .....wssw.....
        ..d.wsw.wsw.d.
        ..ddsw...wsdd.
        ...dd.....dd..
        ..ffdd...ddff.
        .ff.........ff
    ''',
    'ladder': '''
        ..pp......pp..
        ..pppppppppp..
        ..pd......pd..
        ..pd......pd..
        ..pppppppppp..
        ..pd......pd..
        ..pd......pd..
        ..pppppppppp..
        ..pd......pd..
        ..pd......pd..
        ..pppppppppp..
        ..pd......pd..
        ..pd......pd..
    ''',
    'trophy': '''
        ...yyyyyyyy...
        dddyllyyyyyddd
        d.dylyyyyyyd.d
        d.dylyyyyyyd.d
        .ddyyyyyyyydd.
        ....dyyyyd....
        .....dyyd.....
        ......yd......
        ......yd......
        ....dyyyyd....
        ...pppppppp...
        ...pppppppp...
    ''',
    'flame': '''
        ......r.......
        ......rr......
        .....rrr..r...
        ....rrrr.rr...
        ...rrrprrrr...
        ..rrrpprrrr...
        ..rrppppprrr..
        ..rppyyppprr..
        ..rppyyyppr...
        ..rpyyllypr...
        ...ppyllyp....
        ....ppyypp....
    ''',
    'star': '''
        ......yy......
        ......yy......
        .....ylyy.....
        .....ylyy.....
        yyyyylyyyyyyyd
        .yyyllyyyyydd.
        ..yylyyyyydd..
        ...yyyyyydd...
        ...yyyyyydd...
        ..yyydd.yydd..
        ..yyd....ydd..
        .yd........yd.
    ''',
    'lock': '''
        ....ssssss....
        ...ss....ss...
        ...ss....ss...
        ...ss....ss...
        ..pppppppppp..
        ..pyyyyyyydp..
        ..pyyykkyydp..
        ..pyyykkyydp..
        ..pyyyykyydp..
        ..pyyyykyydp..
        ..pppppppppp..
    ''',
    'check': '''
        ...........ggg
        ..........gggG
        .........gggG.
        ........gggG..
        gg.....gggG...
        ggg...gggG....
        .ggg.gggG.....
        ..gggggG......
        ...gggG.......
        ....gG........
    ''',
    'skull': '''
        ....wwwwww....
        ..wwwwwwwwww..
        .wwwwwwwwwwws.
        .wwwwwwwwwwws.
        .wkkkwwwwkkks.
        .wkkkwwwwkkks.
        .wwkkwkkwkkws.
        .wwwwwkkwwwws.
        ..wwwwwwwwws..
        ....wkwkwks...
        ....wkwkwks...
    ''',
    'sound-on': '''
        .....ss.......
        ....sss...bb..
        ...ssss.....b.
        sssssss.bb..b.
        sssssss...b.b.
        sssssss...b.b.
        sssssss...b.b.
        sssssss.bb..b.
        ...ssss.....b.
        ....sss...bb..
        .....ss.......
    ''',
    'sound-off': '''
        .....ss.......
        ....sss.......
        ...ssss.......
        sssssss.r...r.
        sssssss.rr.rr.
        sssssss..rrr..
        sssssss.rr.rr.
        sssssss.r...r.
        ...ssss.......
        ....sss.......
        .....ss.......
    ''',
    'logout': '''
        ffffffff......
        fFFFFFFf......
        fF....Ff..r...
        fF....Ff..rr..
        fF...rrrrrrrr.
        fF...rrrrrrrrr
        fF...rrrrrrrr.
        fF....Ff..rr..
        fF....Ff..r...
        fFFFFFFf......
        ffffffff......
    ''',
}


def banana_icon():
    """The approved banana icon from the style sample."""
    art = Art(16, 16)
    art.layer(rows({2: [(11, 12)], 3: [(11, 12)], 4: [(11, 13)], 5: [(10, 13)], 6: [(10, 13)], 7: [(9, 13)],
                    8: [(8, 13)], 9: [(6, 12)], 10: [(2, 12)], 11: [(3, 11)], 12: [(4, 9)]}), BANANA)
    art.paint(rows({12: [(4, 9)], 11: [(9, 11)], 10: [(11, 12)], 9: [(12, 12)], 8: [(13, 13)], 7: [(13, 13)],
                    6: [(13, 13)]}), BANANA_DARK)
    art.paint(rows({10: [(4, 7)], 9: [(7, 9)], 8: [(9, 10)], 7: [(10, 11)]}), BANANA_LIGHT)
    art.paint(points((11, 2), (12, 2), (2, 10)), FUR_DARK)
    return art


DIGITS = {1: ['.k.', 'kk.', '.k.', '.k.', 'kkk'],
          2: ['kk.', '..k', '.k.', 'k..', 'kkk'],
          3: ['kk.', '..k', '.k.', '..k', 'kk.']}


def medal(place):
    """A medal for 1st, 2nd or 3rd place: one shape with three colours and numbers."""
    face, shade = {1: (BANANA, BANANA_DARK), 2: (GREY, GREY_DARK), 3: (PEACH, FUR)}[place]
    art = Art(16, 16)
    art.layer(rows({1: [(4, 6), (9, 11)], 2: [(4, 6), (9, 11)], 3: [(5, 7), (8, 10)], 4: [(6, 9)]}), SKY)
    disc = ellipse(7.5, 9.5, 5, 5)
    art.layer(disc, face)
    art.paint(disc - ellipse(7.1, 9.1, 4.7, 4.7), shade)
    for y, line in enumerate(DIGITS[place]):
        for x, mark in enumerate(line):
            if mark == 'k':
                art.paint(points((6 + x, 7 + y)), OUTLINE)
    return art


def menu_icon():
    """The menu button: three bananas stacked like the lines of a burger menu."""
    art = Art(18, 18)
    for top in (1, 7, 13):
        banana = rows({top: [(2, 2), (15, 15)], top + 1: [(2, 15)], top + 2: [(4, 13)]})
        art.layer(banana, BANANA)
        art.paint(rows({top + 2: [(4, 13)]}), BANANA_DARK)
        art.paint(rows({top + 1: [(5, 10)]}), BANANA_LIGHT)
        art.paint(points((2, top), (15, top)), FUR_DARK)
    return art


# ---- Island scenery for the Arena map ------------------------------------

def palm():
    """A palm tree: a bent trunk, five leaves and two coconuts."""
    art = Art(32, 40)
    art.layer(rows({14: [(15, 17)], 15: [(15, 17)], 16: [(15, 17)], 17: [(15, 17)], 18: [(15, 17)], 19: [(14, 16)],
                    20: [(14, 16)], 21: [(14, 16)], 22: [(14, 16)], 23: [(14, 16)], 24: [(13, 15)], 25: [(13, 15)],
                    26: [(13, 15)], 27: [(13, 15)], 28: [(13, 16)], 29: [(13, 16)], 30: [(13, 16)], 31: [(13, 16)],
                    32: [(12, 16)], 33: [(12, 16)], 34: [(12, 17)], 35: [(11, 17)], 36: [(11, 17)], 37: [(10, 18)]}), FUR)
    art.paint(rows({y: [(13, 15)] for y in (17, 21, 25, 29, 33)}), FUR_DARK)
    leaves = (rows({3: [(7, 11)], 4: [(4, 13)], 5: [(3, 14)], 6: [(2, 7), (11, 15)], 7: [(1, 4)], 8: [(1, 3)], 9: [(1, 2)]})
              | rows({2: [(20, 25)], 3: [(18, 27)], 4: [(17, 28)], 5: [(16, 20), (24, 29)], 6: [(27, 30)], 7: [(28, 30)], 8: [(29, 30)]})
              | rows({10: [(7, 14)], 11: [(5, 14)], 12: [(4, 8)], 13: [(3, 6)], 14: [(3, 4)], 15: [(3, 3)]})
              | rows({10: [(17, 24)], 11: [(18, 26)], 12: [(23, 27)], 13: [(25, 28)], 14: [(27, 28)], 15: [(28, 28)]})
              | ellipse(15.5, 9, 4, 3.5))
    art.layer(leaves, MINT_DARK)
    art.paint(rows({4: [(6, 12)], 3: [(20, 25)], 11: [(8, 12), (19, 23)]}), MINT)
    for cx in (13.5, 18):
        art.layer(ellipse(cx, 13.5, 2, 2), FUR_DARK)
    return art


def cloud():
    """A soft flat cloud, with no outline so it stays in the background."""
    art = Art(32, 14)
    shape = ellipse(9, 9, 7, 4) | ellipse(17, 6.5, 7, 5.5) | ellipse(24, 9.5, 6, 3.5)
    art.paint(shape, '#d9c9dc')
    art.paint(shape - ellipse(16, 4, 13, 6), '#c3b0cc')
    return art


def bush():
    """A small round bush with two pink flowers."""
    art = Art(20, 12)
    art.layer(ellipse(6, 8, 4.5, 3) | ellipse(11, 6, 5, 4) | ellipse(15, 8.5, 3.5, 2.5), MINT_DARK)
    art.paint(ellipse(10, 5, 3, 1.8), MINT)
    art.paint(points((6, 7), (14, 7)), PINK)
    return art


def boat():
    """A little sailing boat for the sea."""
    art = Art(24, 20)
    art.layer(rows({14: [(3, 20)], 15: [(4, 19)], 16: [(6, 17)]}), FUR)
    art.layer(rows({y: [(11, 11)] for y in range(2, 13)}), FUR_DARK)
    art.layer(rows({3: [(13, 13)], 4: [(13, 14)], 5: [(13, 15)], 6: [(13, 16)], 7: [(13, 17)], 8: [(13, 18)], 9: [(13, 19)]}), CREAM)
    art.layer(rows({6: [(9, 9)], 7: [(8, 9)], 8: [(7, 9)], 9: [(6, 9)], 10: [(5, 9)]}), PINK)
    return art


def flag():
    """The goal flag on top of the hill."""
    art = Art(16, 20)
    art.layer(rows({y: [(3, 3)] for y in range(2, 19)}), CREAM_DARK)
    art.layer(rows({3: [(5, 8)], 4: [(5, 12)], 5: [(5, 13)], 6: [(5, 12)], 7: [(5, 9)]}), BANANA)
    return art


def map_stop(state):
    """The round stone for one level: 'done', 'active' or 'locked'."""
    face, shade = {'done': (CREAM, CREAM_DARK), 'active': (BANANA, BANANA_DARK), 'locked': (GREY, GREY_DARK)}[state]
    art = Art(16, 14)
    art.layer(ellipse(7.5, 7.5, 6.6, 4.8), shade)
    art.paint(ellipse(7.5, 6, 6.2, 3.8), face)
    return art


# ---- Logo ----------------------------------------------------------------

# A 5x7 pixel alphabet with only the letters the game's name needs
LETTERS = {
    'A': '.###. #...# #...# ##### #...# #...# #...#',
    'B': '####. #...# #...# ####. #...# #...# ####.',
    'E': '##### #.... #.... ####. #.... #.... #####',
    'L': '#.... #.... #.... #.... #.... #.... #####',
    'N': '#...# ##..# ##..# #.#.# #..## #..## #...#',
    'P': '####. #...# #...# ####. #.... #.... #....',
    'R': '####. #...# #...# ####. #.#.. #..#. #...#',
    'U': '#...# #...# #...# #...# #...# #...# .###.',
    'Z': '##### ....# ...#. ..#.. .#... #.... #####',
}


def word(text, scale):
    """Returns the squares that spell text (each font pixel scale x scale) and its width."""
    cells, left = set(), 0
    for ch in text:
        if ch == ' ':
            left += 3 * scale
            continue
        for y, line in enumerate(LETTERS[ch].split()):
            for x, mark in enumerate(line):
                if mark == '#':
                    cells |= {(left + x * scale + i, y * scale + j) for i in range(scale) for j in range(scale)}
        left += 6 * scale
    return cells, left - scale


def logo():
    """BANANA in large yellow letters above PUZZLE ARENA in smaller cream ones."""
    top, top_width = word('BANANA', 2)
    bottom, bottom_width = word('PUZZLE ARENA', 1)
    width = max(top_width, bottom_width) + 4
    art = Art(width, 27)

    def centre(cells, cells_width, y_offset):
        x_offset = (width - cells_width) // 2
        return {(x + x_offset, y + y_offset) for x, y in cells}

    big = centre(top, top_width, 2)
    art.layer(big, BANANA)
    art.paint({(x, y) for x, y in big if y >= 12}, BANANA_DARK)
    art.paint({(x, y) for x, y in big if y <= 3}, BANANA_LIGHT)
    art.layer(centre(bottom, bottom_width, 18), CREAM)
    return art


def main():
    """Builds every picture and writes one SVG file for each."""
    os.makedirs(OUT_DIR, exist_ok=True)
    pictures = {'monkey-' + pose: monkey(pose) for pose in ('idle', 'happy', 'sad', 'win')}
    pictures['logo'] = logo()
    pictures['icon-menu'] = menu_icon()
    pictures.update({'palm': palm(), 'cloud': cloud(), 'bush': bush(), 'boat': boat(), 'flag': flag()})
    for state in ('done', 'active', 'locked'):
        pictures['stop-' + state] = map_stop(state)
    pictures['icon-banana'] = banana_icon()
    for name, drawing in ICONS.items():
        pictures['icon-' + name] = from_grid(drawing)
    for place in (1, 2, 3):
        pictures['medal-%d' % place] = medal(place)
    for name, art in pictures.items():
        with io.open(os.path.join(OUT_DIR, name + '.svg'), 'w', encoding='utf-8', newline='\n') as handle:
            handle.write(art.svg())
    print('wrote %d pictures to %s' % (len(pictures), os.path.normpath(OUT_DIR)))


if __name__ == '__main__':
    main()
