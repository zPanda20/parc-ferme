"""Chongqing, The Slipstream: an invented circuit, so its road, heights and land are worked out here instead of read from a map.

Luke picked layout E of five (December 2026) and asked for hard braking into Lantern Hairpin and Pagoda with wide entries.
Metres east and north of the middle of the box. The lap runs: river straight (south), Lantern Hairpin, Stairs, The Wall (east, uphill),
Sky Bowl (banked, tightening), ridge straight (west), Pagoda, the Viaduct (north, downhill, then level on its bridge), the Spiral
(banked, opening, down and under the Viaduct), Ferry Corner.
"""
import numpy as np
from pyproj import CRS, Transformer

BOX = (106.560, 29.545, 106.610, 29.590)  # the Yuzhong peninsula, only to give the place a spot on the globe
STEP = 5

RIVER_X, RIVER_TOP = -457.0, 399.0
START = (RIVER_X, -130.0)
BOWL_R = (110.0, 60.0)  # Sky Bowl's radius where the Wall meets it and where it lets go: it tightens
SPIRAL_R = (55.0, 160.0)  # the Spiral opens
FERRY_R = (120.0, 60.0)  # Ferry Corner tightens onto the river straight
FLAT_ENTRY = 0.3  # of the way round the Spiral before its banking starts
BANKED = 9  # degrees, in the Spiral and Sky Bowl. More makes them flat out for cars with wings.

# The lap from the top of the river straight: ('straight', metres), ('arc', radius, degrees) or ('sweep', radius in, radius out, degrees).
# Left is positive. The Viaduct and the low straight are as long as it takes to close the lap.
PARTS = [
    ('river', 'straight', 700),
    ('kink', 'arc', 520, 9),  # flat out, along the bank
    ('river2', 'straight', 395),
    ('lantern', 'arc', 20, 180),
    ('alley', 'straight', 150),
    ('stairs', 'arc', 45, -84),
    ('wall', 'straight', 700),
    ('bowl', 'sweep', *BOWL_R, 195),
    ('ridge', 'straight', 340),
    ('pagoda', 'arc', 22, -120),
    ('viaduct', 'straight', None),
    ('spiral', 'sweep', *SPIRAL_R, -270),
    ('low', 'straight', None),
    ('ferry', 'sweep', *FERRY_R, 90),
]


def _sweep(start, heading, r0, r1, degrees):
    """A corner whose radius changes evenly from r0 to r1 along it, turning by degrees (left is positive). Points, without the last one, and where it ends."""
    turn = np.radians(degrees)
    length = abs(turn) * 2 / (1 / r0 + 1 / r1)
    n = max(8, round(length / STEP))
    ds, p, a = length / n / 8, np.array(start, float), np.radians(heading)
    out = []
    for i in range(n * 8):
        if i % 8 == 0:
            out.append(p.copy())
        k = np.sign(turn) * (1 / r0 + (1 / r1 - 1 / r0) * (i + 0.5) / (n * 8))
        a += k * ds / 2
        p = p + ds * np.array([np.cos(a), np.sin(a)])
        a += k * ds / 2
    return out, p


def _draw(parts, lengths):
    """Points about STEP apart along the parts, for each part's name the index of its first point, and where the last part ends."""
    p, a = np.array([RIVER_X, RIVER_TOP]), -90.0
    out, marks = [], {}
    for name, kind, *size in parts:
        marks[name] = len(out)
        if kind == 'straight':
            long = lengths.get(name, size[0])
            n = max(1, round(long / STEP))
            way = np.array([np.cos(np.radians(a)), np.sin(np.radians(a))])
            out += [p + way * long * i / n for i in range(n)]
            p = p + way * long
        else:
            r0, r1, turn = (size[0], size[0], size[1]) if kind == 'arc' else size
            points, p = _sweep(p, a, r0, r1, turn)
            out += points
            a += turn
    marks['end'] = len(out)
    return np.array(out), marks, p


def along(line):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]


def nearest(line, place):
    return int(np.argmin(np.hypot(*(line - np.array(place, float)).T)))


# With neither of the two free straights the lap ends this far from where it began: the Viaduct runs north and the low straight west.
_, _, _open = _draw(PARTS, {'viaduct': 0, 'low': 0})
FREE = {'viaduct': float(RIVER_TOP - _open[1]), 'low': float(_open[0] - RIVER_X)}
LAP, MARK, _closed = _draw(PARTS, FREE)
assert np.hypot(*(_closed - (RIVER_X, RIVER_TOP))) < 0.5 and min(FREE.values()) > 200, (FREE, _closed)
S = along(LAP)
TOTAL = S[-1] + np.hypot(*(LAP[0] - LAP[-1]))
VIADUCT_X = float(LAP[MARK['viaduct']][0])
SPIRAL_Y, LOW_Y = float(LAP[MARK['spiral']][1]), float(LAP[MARK['low']][1])


def at(name, part=0.0, metres=0.0):
    """Metres along the lap of a place in a part: this share of the way through it, and so many metres further."""
    names = [n for n, *_ in PARTS] + ['end']
    a, b = MARK[name], MARK[names[names.index(name) + 1]]
    first, last = S[a], (S[b] if b < len(S) else TOTAL)
    return float(first + (last - first) * part + metres)


def place(name, part=0.0, metres=0.0):
    s = at(name, part, metres) % TOTAL
    i = min(int(np.searchsorted(S, s)), len(LAP) - 1)
    return (float(LAP[i][0]), float(LAP[i][1]))


# Height above the rivers along the lap (metres), all invented. The Viaduct is level on its bridge, from where the land falls away to the mouth of the Spiral.
CROSSING = at('low', 0, LAP[MARK['low']][0] - VIADUCT_X)  # where the low straight is under the Viaduct
DECK_FROM = at('spiral', 0, -(SPIRAL_Y - LOW_Y) - 160)
HEIGHTS = [
    (at('river'), 10), (at('lantern'), 10), (at('alley'), 10.5), (at('stairs'), 12), (at('wall'), 13.5), (at('wall', 0, 120), 21), (at('bowl', 0, -60), 65),
    (at('bowl'), 68.5), (at('bowl', 0.55), 72), (at('ridge'), 72), (at('pagoda'), 71), (at('viaduct'), 70.5), (at('viaduct', 0, 120), 67), (DECK_FROM - 20, 46.5),
    (DECK_FROM, 46), (at('spiral', 0, -30), 46), (at('spiral'), 45.5), (at('spiral', 0.2), 41.5), (at('spiral', 0.4), 37), (at('spiral', 0.6), 32.5), (at('spiral', 0.8), 28),
    (at('low'), 24), (CROSSING, 22.5), (at('ferry', 0, -120), 13.5), (at('ferry'), 10.5), (at('ferry', 1), 10),
]
DECK = {'up': 12, 'flat': round(SPIRAL_Y - LOW_Y + 60), 'down': 8}
BRIDGE = (VIADUCT_X, LOW_Y)


def road_heights(s):
    """Height of the road at distances along the lap."""
    return np.interp(np.asarray(s, float) % TOTAL, [d for d, _ in HEIGHTS], [h for _, h in HEIGHTS])


# The peninsula between the two rivers, clockwise from the south-west. Outside it the land falls below the water.
SHORE = np.array([(-520, -1500), (-520, 380), (-470, 580), (-330, 780), (-120, 900), (130, 900), (340, 780), (530, 500), (690, 100), (770, -400), (810, -1500)], float)
WATER = 6.5  # the rivers, on the scale of HEIGHTS


def _outside(p):
    """Metres from points to the peninsula, 0 on it."""
    a, b = SHORE, np.roll(SHORE, -1, 0)
    x, y = p[:, 0, None], p[:, 1, None]
    crosses = (a[:, 1] > y) != (b[:, 1] > y)
    with np.errstate(divide='ignore', invalid='ignore'):
        at_x = a[:, 0] + (y - a[:, 1]) * (b[:, 0] - a[:, 0]) / (b[:, 1] - a[:, 1])
    on = ((crosses & (x < at_x)).sum(1) % 2).astype(bool)
    ab = b - a
    t = np.clip(((p[:, None] - a[None]) * ab[None]).sum(2) / (ab**2).sum(1), 0, 1)
    d = np.hypot(*np.moveaxis(p[:, None] - (a[None] + t[..., None] * ab[None]), 2, 0)).min(1)
    return np.where(on, 0, d)


LEVEL, STEEP = 22.0, 22.0  # metres


def land(name, box):
    """The invented ground: what the road stands on, spread out sideways, falling to the river banks far from it. (lon, lat) -> metres."""
    local = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={(box[1] + box[3]) / 2} +lon_0={(box[0] + box[2]) / 2} +k=1 +ellps=WGS84'), always_xy=True)
    h = road_heights(S)
    under = ~((S > DECK_FROM + 10) & (S < at('spiral', 0, -15)))  # not the bridge
    road, h = LAP[under], h[under]

    def height(lon, lat):
        p = np.column_stack(local.transform(np.atleast_1d(lon), np.atleast_1d(lat)))
        d2 = ((p[:, None] - road[None]) ** 2).sum(2)
        near = np.exp(-d2 / (2 * 60.0**2)) + 1e-9
        mean = (near * h).sum(1) / near.sum(1)
        away = np.sqrt(d2.min(1))
        far = np.clip(away / 240, 0, 1)
        # Level with the nearest road for LEVEL m, so that its walls stand at its height, then a steep fall to the hillside:
        # the city stands on terraces. Without this the outside of Pagoda was a slope down to The Wall, 35 m below.
        t = np.clip((away - LEVEL) / STEEP, 0, 1)
        t = t * t * (3 - 2 * t)
        dry = h[d2.argmin(1)] * (1 - t) + (mean * (1 - far) + 8.5 * far) * t
        wet = np.clip(_outside(p) / 50, 0, 1)
        return dry * (1 - wet) + 1.0 * wet

    return height


PIT = (330.0, -210.0)  # northings where the pit lane leaves and joins the river straight


def pit_lane():
    """Left of the river straight as you drive it (east, the city side), 15 m from its middle."""
    ys = np.arange(PIT[0], PIT[1] - 1, -STEP, dtype=float)
    ease = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))
    off = 15 * np.minimum(ease((PIT[0] - ys) / 80), ease((ys - PIT[1]) / 80))
    return np.column_stack([RIVER_X + off, ys])


def _tilts():
    """Degrees of banking into the corner, at places round each banked corner. build.py adds them up, so they stand about 36 m apart."""
    out = []
    # The Spiral's entry, its tightest part, is flat (Luke): a slower way in and a longer braking zone off the Viaduct.
    for name, degrees, start in (('spiral', BANKED, FLAT_ENTRY), ('bowl', BANKED, 0), ('ferry', 4, 0), ('stairs', 3, 0)):
        first, last = at(name, start, 10), at(name, 1, -10)
        n = max(1, round((last - first) / 36))
        for want in first + (np.arange(n) + 0.5) * (last - first) / n:
            x, y = LAP[min(int(np.searchsorted(S, want)), len(LAP) - 1)]
            out.append(((round(float(x), 1), round(float(y), 1)), degrees))
    return out


def entry():
    pit = pit_lane()
    clear = np.hypot(*(LAP - BRIDGE).T) > 14  # two roads meet there: a height at that spot would belong to both
    spots = [(float(x), float(y), float(h)) for (x, y), h in zip(LAP[clear][::4], road_heights(S[clear][::4]))]
    pit_h = road_heights(RIVER_TOP - pit[:, 1])
    tup = lambda line: [(round(float(x), 1), round(float(y), 1)) for x, y in line]
    first = nearest(LAP, START)
    via = [tuple(LAP[(first + i) % len(LAP)]) for i in range(20, len(LAP) - 10, 20)]
    wide = [  # (metres along the lap, metres wide): 14 m, wider into the big stops
        (at('river'), 14), (at('river2', 0, 60), 14), (at('lantern', 0, -150), 20), (at('lantern', 1), 20), (at('alley', 0, 70), 15), (at('stairs', 1), 14),
        (at('bowl', 0, -260), 14), (at('bowl', 0, -90), 18), (at('bowl', 0.6), 18), (at('ridge', 0, 30), 15), (at('ridge', 0, 110), 14), (at('pagoda', 0, -170), 19), (at('pagoda', 1, 10), 19),
        (at('viaduct', 0, 100), 14), (at('spiral', 0, -260), 14), (at('spiral', 0, -90), 19), (at('spiral', 0.25), 19), (at('spiral', 0.7), 16), (at('low'), 15), (at('low', 0, 150), 14),
    ]
    zero = S[first]
    widths = sorted(((s - zero) % TOTAL, w) for s, w in wide)
    room = [  # (metres along the lap, most metres from the road to the wall on the outside)
        (at('lantern', 0.5), 16), (at('lantern', 0.15), 14), (at('lantern', 0.85), 16), 
        (at('spiral', 0.05), 12), (at('spiral', 0.15), 12), (at('spiral', 0.3), 10), (at('stairs', 0.5), 10), (at('stairs', 0.85), 10), (at('bowl', 0.6), 8), (at('bowl', 0.85), 8), (at('ferry', 0.7), 10),
    ]
    spot = lambda s: LAP[min(int(np.searchsorted(S, s % TOTAL)), len(LAP) - 1)]
    return {
        'name': 'Chongqing: The Slipstream',
        'country': 'China',
        'data': 'chongqing',
        'box': BOX,
        # An invented circuit for a city on a ridge between two rivers. No official length: this is the built one.
        'length': round(float(TOTAL)),
        'width': 14,
        'widths': [(0, 14)] + [(round(float(s)), w) for s, w in widths if s > 0] + [(round(float(TOTAL)), 14)],
        'heights': 'spots',
        'altitude': 240,
        'banking': 'estimate',  # invented, see BANKED
        'terraces': True,  # small bumps in the land too, see `land`
        'stiff': 6,  # the corners are drawn as they should be
        'spots': spots,
        'pit_spots': [(float(x), float(y), float(h)) for (x, y), h in zip(pit[::8], pit_h[::8])],
        'tilts': _tilts(),
        'bridge': BRIDGE,
        'deck': DECK,
        # Walls 4 m from the road, further back on the outside of the corners. Not at Pagoda (Luke): it is on the ridge,
        # so room there was a slope down to tyres. It has a wall with a catch fence, close to the road.
        'room': (4, [(tuple(float(v) for v in spot(s)), most) for s, most in room]),
        'trace': [('lap', tup(np.r_[LAP, LAP[:1]])), ('Pit Lane', tup(pit))],
        'start': START,
        'via': tup(via),
        'pit': tup(pit[[0, len(pit) // 3, 2 * len(pit) // 3, -1]]),
        'boxes': tup(pit[[nearest(pit, (RIVER_X + 15, PIT[0] - 120)), nearest(pit, (RIVER_X + 15, PIT[1] + 140))]]),
        'limit': tup(pit[[nearest(pit, (RIVER_X + 15, PIT[0] - 85)), nearest(pit, (RIVER_X + 15, PIT[1] + 85))]]),
        'stops': 'estimate',
        'turns': [
            (1, 'Lantern Hairpin', place('lantern', 0.5)),
            (2, 'Stairs', place('stairs', 0.5)),
            (3, 'Sky Bowl', place('bowl', 0.6)),
            (4, 'Pagoda', place('pagoda', 0.5)),
            (5, 'The Spiral', place('spiral', 0.3)),
            (6, 'Ferry Corner', place('ferry', 0.6)),
        ],
    }
