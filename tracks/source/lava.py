"""Lava Coast, an invented circuit: its lap, heights, banking and the volcano it climbs, all made here.

Luke picked the layout "Sea to Summit" in December 2026 from a drawn map (the project's files, lava-coast/layout-b2.png).
Places are metres east and north of the middle of the map. `python3 lava.py` prints the lap's corners.
"""
import numpy as np

# The lap, anticlockwise, as straight lines between these places with each corner rounded to its own radius:
# (name, east, north, radius, metres above the sea, degrees of banking into the corner, metres the banking holds, metres it fades over).
CRATER = (-476, 480, 125)  # the cone the Carousel runs round: its middle, and the radius of the road on its rim
_RIM = [(CRATER[0] + CRATER[2] / np.cos(np.radians(21)) * np.cos(np.radians(a)), CRATER[1] + CRATER[2] / np.cos(np.radians(21)) * np.sin(np.radians(a))) for a in (6, 48, 90, 132, 174)]
LAP = [
    ('Harbour Wall', 0, -522, 1500, 4, 0, 0, 0),
    ('Lighthouse', 690, -543, 40, 6, 2, 15, 20),  # brake hard, turn in tight...
    ('', 705, -300, 110, 22, 6, 60, 30),  # ...then it opens, climbs and is banked
    ('The Ladder', 430, -215, 70, 32, 3, 15, 20),
    ('', 300, -290, 60, 38, 3, 15, 20),
    ('', 170, -215, 75, 44, 3, 15, 20),
    ('', 40, -250, 90, 50, 3, 15, 20),
    ('The Hook', -120, -155, 32, 56, 4.5, 20, 20),  # a horseshoe tilted in like a bowl
    ('', -125, -75, 32, 59, 4.5, 20, 20),
    ('Twin Vents', 650, -10, 40, 79, 3, 10, 20),  # two apexes with a crest between them
    ('', 655, 130, 65, 90, 3, 15, 20),
    ('The Saddle', 330, 215, 160, 86, 2, 20, 30),
    ('', 90, 170, 130, 80, 2, 20, 30),  # the bottom of the dip
    ('Rim Gate', -390, 320, 80, 102, 3, 15, 20),
    ('The Carousel', *_RIM[0], CRATER[2], 116, 0, 0, 0),
    ('', *_RIM[1], CRATER[2], 123, 0, 0, 0),
    ('', *_RIM[2], CRATER[2], 128, 8, 195, 40),  # 210 degrees round the rim on banking
    ('', *_RIM[3], CRATER[2], 130, 0, 0, 0),
    ('', *_RIM[4], CRATER[2], 127, 0, 0, 0),
    ('The Brow', -563, 322, 200, 113, 0, 0, 0),  # over the edge, blind
    ('The Chute', -650, -330, 150, 30, 0, 0, 0),
    # Luke: tight and wide, off camber at the apex, and less of it the further from the apex.
    ('Breakwater', -770, -560, 20, 5.5, -4.5, 0, 12),
]
SEA = -640  # the shore is about here; the harbour wall stands in front of it


def curve(corners=LAP, step=4.0):
    """The lap as points about `step` metres apart, (east, north, height), and where each corner's apex is on it."""
    p, r = np.array([c[1:3] for c in corners], float), [c[3] for c in corners]
    n, out, apexes, marks = len(p), [], [], []
    for i in range(n):
        a, b = p[i - 1], p[(i + 1) % n]
        u1, u2 = (p[i] - a) / np.hypot(*(p[i] - a)), (b - p[i]) / np.hypot(*(b - p[i]))
        turn = np.arccos(np.clip(u1 @ u2, -1, 1))
        t = min(r[i] * np.tan(turn / 2), np.hypot(*(p[i] - a)) / 2, np.hypot(*(b - p[i])) / 2)
        radius, left = t / np.tan(turn / 2), np.sign(u1[0] * u2[1] - u1[1] * u2[0])
        middle = p[i] - u1 * t + np.array([-u1[1], u1[0]]) * left * radius
        start = np.arctan2(*(p[i] - u1 * t - middle)[::-1])
        angles = start + left * np.linspace(0, turn, max(2, int(radius * turn / step) + 1))
        arc = middle + radius * np.column_stack([np.cos(angles), np.sin(angles)])
        if out:  # the straight up to this corner
            gap = np.hypot(*(arc[0] - out[-1]))
            out += [out[-1] + (arc[0] - out[-1]) * k / max(1, int(gap / step)) for k in range(1, max(1, int(gap / step)))]
        marks.append(len(out) + len(arc) // 2)
        out += list(arc)
    gap = np.hypot(*(out[0] - out[-1]))
    out += [out[-1] + (out[0] - out[-1]) * k / max(1, int(gap / step)) for k in range(1, max(1, int(gap / step)))]
    out = np.array(out)
    h = np.interp(np.arange(len(out)), np.r_[marks[-1] - len(out), marks, marks[0] + len(out)], np.r_[corners[-1][4], [c[4] for c in corners], corners[0][4]])
    return np.column_stack([out, h]), marks


def beside(line, a, b, metres, ramp=70):
    """A lane to the right of the line from point a to point b, moving out to `metres` and back in."""
    seg = line[a : b + 1, :2]
    t = np.gradient(seg, axis=0)
    t /= np.hypot(*t.T)[:, None]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(seg, axis=0).T))]
    ease = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))
    return seg + np.column_stack([t[:, 1], -t[:, 0]]) * (metres * np.minimum(ease(s / ramp), ease((s[-1] - s) / ramp)))[:, None], s


def land(x, y):
    """Metres above the sea of the ground at places east and north: a shore, a slope up to the north-west, and a cinder cone with a crater."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    slope = np.clip((y - SEA) / 1300, 0, None) ** 1.15 * 135 * (1 - 0.25 * np.clip((x + 300) / 1200, 0, 1))
    r = np.hypot(x - CRATER[0], y - CRATER[1])
    cone = 22 * np.exp(-((r - CRATER[2] * 0.7) ** 2) / (2 * 45**2)) - 30 * np.exp(-(r**2) / (2 * 50**2))
    under = np.clip((SEA - y) / 60, 0, 1) * -6
    return slope + cone + under + 1.5


def land_at(box):
    """The same ground for build.py, which asks by longitude and latitude."""
    from pyproj import CRS, Transformer

    lon, lat = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    local = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={lat} +lon_0={lon} +k=1 +ellps=WGS84'), always_xy=True)
    return lambda lons, lats: land(*local.transform(lons, lats))


def entry():
    lap, marks = curve()
    near = lambda p: int(np.argmin(np.hypot(*(lap[:, :2] - p).T)))
    apex = [lap[m, :2] for m in marks]
    turn = np.roll(np.arange(len(lap)), -near((-640, -553)))  # so that the pit lane does not run over the end of the list
    spots = lap[marks]
    lap = lap[turn]
    fmt = lambda pts: [(round(float(x), 1), round(float(y), 1)) for x, y in pts]
    pit, s = beside(lap, near((-540, -547)), near((330, -532)), 16.5, 110)
    h = np.interp(np.arange(len(pit)), [0, len(pit) - 1], [4, 4.4])
    start = tuple(np.round(lap[near((-250, -534)), :2], 1))
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(lap[:, :2], axis=0).T))]
    via = [lap[np.searchsorted(along, d) % len(lap), :2] for d in (along[near(start)] + np.arange(250, along[-1] - 100, 250)) % along[-1]]
    at = lambda metres: pit[np.searchsorted(s, metres)]
    total = float(along[-1] + np.hypot(*(lap[0, :2] - lap[-1, :2])))
    from_start = lambda p: float((along[near(p)] - along[near(start)]) % total)
    wide = []  # the road is 14 m, and wider where two or three cars should fit side by side
    for place, metres, reach in (((-770, -560), 22, 70), ((690, -543), 17, 120), ((-125, -115), 17, 60), (CRATER[:2] + np.array([0, CRATER[2]]), 17, 230), ((650, -10), 17, 100)):
        d = from_start(place)
        wide += [((d - reach - 60) % total, 14), ((d - reach) % total, metres), ((d + reach) % total, metres), ((d + reach + 60) % total, 14)]
    return {
        'name': 'Lava Coast',
        'country': 'Cabo Verde',
        'data': 'lava-coast',
        'box': (-24.44, 14.80, -24.36, 14.87),  # only says where on Earth the middle of the map is: the south coast of Fogo
        # An invented circuit, "Sea to Summit": Luke picked it from three drawn layouts in December 2026 and asked for corners that are not square
        # and not alike. From the harbour wall up a volcano in banked and cambered bends, round the rim of a crater 130 m above the sea, and
        # straight back down through a lava tube to the slowest corner of the lap. There is no official length: this is the built one.
        'length': 6164,
        'width': 14,
        'widths': [(0, 15.0)] + sorted(w for w in wide if 0 < w[0] < total - 1) + [(round(total), 15.0)],
        'heights': 'spots',
        'altitude': 4,
        'banking': 'designed',
        'stiff': 20,
        'spots': [(round(float(x), 1), round(float(y), 1), round(float(z), 1)) for x, y, z in spots] + [(-712.0, -449.0, 13.0), (-300.0, -537.0, 4.0), (400.0, -534.0, 4.0)],
        'pit_spots': [(round(float(x), 1), round(float(y), 1), round(float(z), 2)) for (x, y), z in zip(pit[::15], h[::15])],
        'tilts': [(tuple(np.round(a, 1)), c[5], c[6], c[7]) for a, c in zip(apex, LAP) if c[5]],
        'bank_width': ('road', 4),
        'trace': [('lap', fmt(np.r_[lap[:, :2], lap[:1, :2]])), ('Pit Lane', fmt(pit))],
        'start': start,
        'via': fmt(via),
        'pit': fmt(pit[[0, len(pit) // 3, 2 * len(pit) // 3, -1]]),
        'boxes': fmt([at(230), at(470)]),
        'limit': fmt([at(110), at(s[-1] - 110)]),
        'stops': 'estimate',
        # Tarmac outside the corners where a car that brakes too late would otherwise meet a wall at speed.
        'paved': [('right', [((-742, -500), 10), ((-790, -575), 26), ((-740, -590), 12)]), ('right', [((640, -541), 8), ((728, -520), 22), ((712, -440), 8)]), ('right', [((610, -14), 8), ((690, 20), 20), ((660, 80), 6)])],
        'tunnels': [((-584, 165), (-633, -205), 'Lava Tube')],
        'turns': [(i + 1, c[0], tuple(np.round(a, 1))) for i, (a, c) in enumerate((a, c) for a, c in zip(apex, LAP) if c[0] not in ('Harbour Wall', 'The Chute') and not (c[0] == '' and c[3] == CRATER[2]))],
    }


KINDS = ['road', 'lava', 'clinker', 'cinder', 'ash', 'scrub', 'blacksand', 'quay', 'glow']
BIG = (-250, 1750, 620)  # the main volcano behind the circuit: east, north and metres high. Scenery only


def scenery(x, y):
    """The ground as drawn: `land`, with the main volcano behind it and the rough skin of a lava field."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    far = BIG[2] * np.exp(-np.hypot(x - BIG[0], y - BIG[1]) / 520) * np.clip((y - 500) / 500, 0, 1)
    rough = 1.6 * np.sin(x * 0.071 + 1.3 * np.sin(y * 0.043)) * np.cos(y * 0.063 + x * 0.021)
    island = np.clip(1 - ((x + 100) / 2100) ** 6 - (np.clip(y - 900, 0, None) / 2100) ** 6, 0, 1)  # it sinks into the sea all round
    return (land(x, y) + far + rough * np.clip((y - SEA - 20) / 80, 0, 1) + 8) * island - 8


def write_land():
    """tracks/land/lava-coast.json: the volcano, the lava fields and the shore, and the lava tube's roof. See client/src/race/land.ts."""
    import json
    from pathlib import Path

    from scipy.spatial import Delaunay, cKDTree

    root = Path(__file__).resolve().parents[2]
    track = json.loads((root / 'tracks/lava-coast.json').read_text())
    lap, _ = curve()
    start = lap[int(np.argmin(np.hypot(*(lap[:, :2] - entry()['start']).T))), :2]
    east = lambda p: np.column_stack([p[:, 0] + start[0], start[1] - p[:, 1]])  # the game's x and z as east and north
    sea = -track['data']['altitude']

    def road(path, step):
        p = np.array(path['points'], float)[:, :2]
        p = np.vstack([p, p[:1]]) if path.get('closed', True) else p
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        at = np.arange(0, s[-1], step)
        q = np.column_stack([np.interp(at, s, p[:, 0]), np.interp(at, s, p[:, 1])])
        t = np.gradient(q, axis=0)
        t /= np.hypot(*t.T)[:, None]
        w = np.array(path.get('widths') or [[0, path['width']], [s[-1], path['width']]], float)
        return q, np.column_stack([-t[:, 1], t[:, 0]]), np.interp(at, w[:, 0], w[:, 1]) / 2, at

    main, right, half, along = road(track['paths']['main'], 9)
    pit, pit_right, _, _ = road({**track['paths']['pit'], 'closed': False}, 9)
    tree = cKDTree(np.vstack([main, pit]))
    reach = np.r_[half, np.full(len(pit), 3.0)]
    tube = track['data']['tunnels'][0]
    in_tube = (along > tube['from']) & (along < tube['to'])

    # Beside the roads the land is a shelf at the road's own height: the game puts these corners on the road.
    shelf = []
    for q, r, h in zip(main, right, half):
        shelf += [q + r * lateral for lateral in (0, h + 1, -h - 1, h + 17, -h - 17, h + 34, -h - 34)]
    for q, r in zip(pit, pit_right):
        shelf += [q + r * lateral for lateral in (0, -5, 14, 34)]
    shelf = np.array(shelf)
    d, _ = tree.query(shelf)
    lateral = np.r_[np.tile([0, 1, 1, 17, 17, 34, 34], len(main)) + np.repeat(half, 7) * np.tile([0, 1, 1, 1, 1, 1, 1], len(main)), np.tile([0, 5, 14, 34], len(pit))]
    shelf = shelf[d > 0.85 * lateral - 0.5]  # not where another stretch of road is nearer
    keep, seen = [], set()
    for k, (x, z) in enumerate(shelf):
        cell = (round(x / 5), round(z / 5))
        if cell not in seen:
            seen.add(cell)
            keep.append(k)
    shelf = shelf[keep]

    # The open land: fine near the circuit, coarse far away, never on the shelf.
    rng = np.random.default_rng(7)
    x0, z0, x1, z1 = main[:, 0].min(), main[:, 1].min(), main[:, 0].max(), main[:, 1].max()
    grid = lambda step, margin: np.array([(x, z) for x in np.arange(x0 - margin[0], x1 + margin[0], step) for z in np.arange(z0 - margin[1], z1 + margin[2], step)]) + rng.uniform(-0.3, 0.3, (len(np.arange(x0 - margin[0], x1 + margin[0], step)) * len(np.arange(z0 - margin[1], z1 + margin[2], step)), 2)) * step
    near, far = grid(36, (260, 260, 200)), grid(130, (1500, 2300, 500))
    inner = (far[:, 0] > x0 - 240) & (far[:, 0] < x1 + 240) & (far[:, 1] > z0 - 240) & (far[:, 1] < z1 + 180)
    open_land = np.vstack([near, far[~inner]])
    d, _ = tree.query(open_land)
    open_land = open_land[d > 62]

    points = np.vstack([shelf, open_land])
    on_road = np.arange(len(points)) < len(shelf)
    e = east(points)
    height = scenery(e[:, 0], e[:, 1]) - track['data']['altitude']
    corners = [[x, 0.0, z] if road else [x, h, z] for (x, z), h, road in zip(points, height, on_road)]

    faces = {'land': [[] for _ in KINDS], 'roof': [[] for _ in KINDS]}
    for tri in Delaunay(points).simplices:
        a, b, c = points[tri]
        if (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0:
            tri = tri[::-1]
        m = points[tri].mean(0)
        me = east(m[None])[0]
        h = height[tri]
        d, k = tree.query(m)
        if on_road[tri].all() and d < reach[k] + 17.5:
            kind = 'road'
        elif not on_road[tri].any() and h.max() < sea + 0.2:
            continue  # the sea
        else:
            crater = np.hypot(me[0] - CRATER[0], me[1] - CRATER[1])
            patch = np.sin(me[0] * 0.013 + 2 * np.sin(me[1] * 0.009)) + np.sin(me[1] * 0.017 - me[0] * 0.006)
            if on_road[tri].any() and me[1] < -470 and -660 < me[0] < 760:
                kind = 'quay'
            elif crater < 34:
                kind = 'glow'
            elif crater < CRATER[2] - 12 or h.mean() > 330:
                kind = 'cinder'
            elif not on_road[tri].any() and h.mean() < sea + 3.5:
                kind = 'blacksand'
            elif h.mean() > 150:
                kind = 'ash'
            elif patch > 1.6 and h.mean() < 90:
                kind = 'scrub'
            else:
                kind = 'clinker' if patch < -0.5 else 'lava'
        faces['land'][KINDS.index(kind)] += [int(i) for i in tri]

    # The lava tube: a vault of rock over the Chute, as arches every few metres. Its corners are given above the road.
    arches = []
    for k in np.flatnonzero(in_tube):
        h = half[k]
        arch = [(-h - 17, 0.05), (-h - 8, 6.0), (-h * 0.55, 9.0), (0, 9.8), (h * 0.55, 9.0), (h + 8, 6.0), (h + 17, 0.05)]
        ends = min(along[k] - tube['from'], tube['to'] - along[k]) < 10  # the mouths hang lower, like a lip
        arches.append([])
        for j, (lat, above) in enumerate(arch):
            x, z = main[k] + right[k] * lat
            arches[-1].append(len(corners))
            corners.append([x, above + (rng.uniform(-0.9, 0.9) if 0 < j < 6 else 0) - (1.6 if ends and 0 < j < 6 else 0), z, 1])
    for one, two in zip(arches, arches[1:]):
        for j in range(6):
            faces['roof'][KINDS.index('lava' if j in (0, 5) else 'clinker')] += [one[j], two[j], two[j + 1], one[j], two[j + 1], one[j + 1]]

    out = {
        'sea': round(sea, 2),
        'origin': [round(float(start[0]), 1), round(float(start[1]), 1)],  # the start line, metres east and north on the drawing
        'kinds': KINDS,
        'corners': [round(float(v), 1) for c in corners for v in c[:3]],
        'onRoad': [i for i, c in enumerate(corners) if len(c) == 4 or (i < len(points) and on_road[i])],
        **faces,
        'tunnel': [tube['from'], tube['to']],
        'colours': {'road': '#3b3632'},  # the shelf beside the road is raked ash, not a town's streets
    }
    path = root / 'tracks/land/lava-coast.json'
    text = lambda values: json.dumps(values, separators=(',', ':'))
    path.write_text('{\n' + ',\n'.join(f'"{key}": {text(value)}' for key, value in out.items()) + '\n}\n')
    print(len(corners), 'corners', sum(len(f) for g in faces.values() for f in g) // 3, 'triangles', path.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    import sys

    if sys.argv[1:] == ['land']:
        write_land()
        sys.exit()
    lap, marks = curve()
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(lap[:, :2], axis=0).T))]
    print(f'{along[-1]:.0f} m')
    for m, c in zip(marks, LAP):
        print(f'{c[0] or "-":14} at {along[m]:5.0f} m, radius {c[3]:5.0f} m, {c[4]:5.1f} m up, grade after it {100 * (lap[(m + 25) % len(lap), 2] - lap[m, 2]) / 100:+.1f}%')
