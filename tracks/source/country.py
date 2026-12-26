"""Builds tracks/country/<id>.json: the woods, houses, roads and river around a circuit in open country, from the same
OpenStreetMap tiles as the roads. Where a survey has the tops of things too, trees and buildings get their real places
and heights from that. Run it again after build.py.

    python3 country.py imola

Coordinates are the track's: metres east (x) and south (z) of the start line.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

import geo
from circuits import CIRCUITS
from city import features, joined

HERE = Path(__file__).parent
# Places are metres east and north of the middle of the circuit's box, as in circuits.py.
COUNTRIES = {
    'imola': {
        'start': (218.06, 391.57),  # where build.py puts the start line on the map
        'reach': 330,  # trees this near the lap (m)
        'houses': 260,
        # How many of the places for a tree have one, by what the map says is there.
        'woods': {'wood': 0.9, 'park': 0.62},
        # Woods and rows of trees that aren't on the map, from the 2023 aerial photo.
        'more': [
            [(-880, 60), (-560, 330), (-590, 390), (-430, 400), (-420, 260), (-520, 110), (-530, -90), (-700, -80)],
            [(-430, 95), (-330, 60), (-200, 60), (-200, 110), (-330, 230), (-410, 230)],
            [(-560, -290), (-700, -390), (-880, -380), (-700, -300)],
            [(90, 60), (240, 110), (330, 160), (270, 200), (110, 150)],
            [(400, 180), (520, 260), (500, 290), (420, 230)],
        ],
        'rows': [[(-300, 52), (45, 52)], [(110, 75), (240, 125)], [(300, 85), (480, 230)], [(-880, -120), (-660, -210)], [(-600, 478), (-330, 492), (190, 493)]],
        # Nothing grows on sports fields, or on the hill with the seats at the Rivazza.
        'open': [[(-600, 270), (-400, 270), (-430, 410), (-600, 410)], [(370, 335), (520, 330), (520, 420), (370, 400)], [(-190, 438), (330, 438), (330, 500), (-190, 500)]],
        'river': {'width': 32, 'line': [
            (-1400, -470), (-1290, -400), (-1200, -325), (-1130, -250), (-1080, -180), (-1045, -100), (-1025, -20), (-990, 80), (-950, 180),
            (-905, 290), (-840, 390), (-740, 440), (-660, 490), (-560, 535), (-430, 552), (-330, 540), (-220, 525), (-100, 517), (20, 513),
            (130, 525), (240, 575), (370, 640), (470, 690)]},
    },
    'brno': {
        'start': (-259.97, -238.36),
        'reach': 560,
        'houses': 260,
        # The survey of the ground, and the one with what stands on it.
        'heights': (geo.czechia, lambda name, box: geo.czechia(name, box, 'dmp1g')),
        # Trucks and tents in the paddock and what else isn't a tree, from the aerial photo.
        'open': [
            [(-480, -60), (-250, -125), (-215, -200), (-240, -230), (-480, -150)],
            [(-430, 60), (-310, 40), (-340, -20), (-440, 30)],
            [(-310, -240), (-200, -280), (-215, -310), (-310, -280)],
        ],
        # Buildings drawn by themselves (brnoPits.ts), and stands (looks.ts).
        'own': [[(-475, -95), (-215, -170), (-215, -230), (-470, -150)], [(-310, -240), (-200, -280), (-215, -310), (-310, -280)], [(700, -80), (820, -80), (820, -170), (700, -170)]],
        # The old works in the infield, one building on the map. From the photo: middle, length, depth, and
        # degrees north of east. The survey is older than the fourth, so its height is an estimate.
        'halls': [(-2, -65, 70, 12, -22), (-38, -92, 60, 20, 67), (-32, -132, 60, 15, -22), (-82, -94, 36, 22, -22, 10), (75, -60, 50, 8, -25)],
        # Traced from the aerial photo: how wide, and the line down the middle.
        'roads': [
            (46, [(-447, -84), (-350, -121), (-262, -152)]),
            (7, [(-640, 80), (-570, 62), (-500, 38), (-420, 2), (-330, -38), (-240, -68), (-175, -98), (-100, -132), (-30, -178)]),
            (7, [(338, 385), (355, 335), (347, 272), (312, 197), (255, 150), (195, 100), (150, 78), (60, 62), (-20, 53), (-62, 33), (-100, 4), (-128, -30), (-146, -84)]),
            # The driving school's ground.
            (15, [(195, 29), (223, 16), (229, -8), (216, -31), (193, -38), (169, -26), (161, -3), (172, 20), (195, 29)]),
            (14, [(222, 12), (258, 10), (290, 24), (330, 62)]),
            (46, [(326, 70), (400, 32)]),
            (18, [(390, 36), (460, 8), (520, -18), (562, -40)]),
            (9, [(520, -14), (575, -30), (608, -52), (612, -92), (626, -132), (606, -160), (580, -158), (588, -128), (572, -84), (550, -44), (520, -22)]),
        ],
        # The kart track is on the map.
        'karts': [(-60, -300), (75, -300), (75, -150), (-60, -150)],
    },
}
# Metres between the places for a tree, and how near the lap each of them counts; further off there are fewer.
APART, NEAR = 9, 90


def tops(id_, circuit, net, start, heights):
    """(x, z) -> metres from the ground to the highest thing within 2 m, and whether something stands on the spot itself."""
    ground, top = (source(id_, circuit['box']) for source in heights)

    def at(x, z):
        around = np.array([(x + a, z + b) for a in (-2, 0, 2) for b in (-2, 0, 2)])
        ll = net.lonlat(np.column_stack([around[:, 0] + start[0], start[1] - around[:, 1]]))
        up = top(*ll) - ground(*ll)
        return up.max(), up[4]

    return at


def build(track_id):
    c, circuit = COUNTRIES[track_id], CIRCUITS[track_id]
    track = json.loads((HERE.parent / f'{track_id}.json').read_text())
    net = geo.Network(circuit['data'], circuit['box'], (), [('', [(0, 0), (3, 0)])])
    sx, sy = c['start']
    place = lambda points: [(x - sx, sy - y) for x, y in points]

    def to_track(lon, lat):
        x, y = net.local.transform(lon, lat)
        return np.column_stack([x - sx, sy - y])

    map_ = features(circuit['box'], to_track)
    points = track['paths']['main']['points']
    lap = LineString([*points, points[0]])
    river = LineString(place(c['river']['line'])).buffer(c['river']['width'] / 2 + 4) if 'river' in c else Polygon()
    open_ = unary_union([river, *(Polygon(place(p)) for p in c['open'])])
    woods = [(unary_union([g for t, g in map_['landuse'] if t.get('kind') == kind]), share) for kind, share in c.get('woods', {}).items()]
    woods += [(Polygon(place(p)), 0.8) for p in c.get('more', [])]
    for g, _ in woods:
        shapely.prepare(g)
    buildings = joined([(i, g) for i, (t, g) in enumerate(map_['buildings']) if t.get('kind') == 'building'])
    height = tops(track_id, circuit, net, c['start'], c['heights']) if 'heights' in c else None
    if height:
        roads = [LineString(place(line)).buffer(wide / 2 + 2) for wide, line in c['roads']]
        open_ = unary_union([open_, *roads, *(g.buffer(3) for _, g in buildings)])
    shapely.prepare(open_)

    rng = np.random.default_rng(7)
    trees, high = [], []
    x0, z0, x1, z1 = lap.buffer(c['reach']).bounds
    for x in np.arange(x0, x1, APART):
        for z in np.arange(z0, z1, APART):
            p = Point(x + rng.uniform(-3.5, 3.5), z + rng.uniform(-3.5, 3.5))
            luck = rng.random()
            away = p.distance(lap)
            if away < 24 or away > c['reach']:
                continue
            if height:
                if luck > (1 if away < NEAR else 0.7 if away < 250 else 0.3) or open_.contains(p):
                    continue
                most, here = height(p.x, p.y)
                if here > 3 and 4.5 < most < 36:
                    trees.append((p.x, p.y))
                    high.append(round(float(most)))
                continue
            share = max((share for g, share in woods if g.contains(p)), default=0.0)
            if luck < share * (1 if away < NEAR else 0.42) and not open_.contains(p):
                trees.append((p.x, p.y))
    for row in c.get('rows', []):
        line = LineString(place(row))
        trees += [line.interpolate(d).coords[0] for d in np.arange(0, line.length, 8.5)]

    houses = []
    own = unary_union([Polygon(place(p)) for p in c['own']]) if height else open_
    for _, g in buildings:
        # Where heights are known, big sheds and halls are fine too: they get flat roofs.
        if not 45 < g.area < (6000 if height else 700) or g.distance(lap) > c['houses'] or g.intersects(own):
            continue
        a, b, d = [np.array(p) for p in g.minimum_rotated_rectangle.exterior.coords[:3]]
        long, wide = b - a, d - b
        if np.hypot(*long) < np.hypot(*wide):
            long, wide = wide, long
        m = g.minimum_rotated_rectangle.centroid
        size = np.hypot(*long), np.hypot(*wide)
        if size[1] < 5:
            continue
        # Middle, length, depth, and which way the length runs. Then the height of its roof, if a survey has it.
        house = [round(m.x, 1), round(m.y, 1), round(size[0], 1), round(size[1], 1), round(math.atan2(long[1], long[0]), 2)]
        if height:
            inside = [q for q in rng.uniform(g.bounds[:2], g.bounds[2:], (150, 2)) if g.buffer(-1.5).contains(Point(q))]
            roof = float(np.median([height(*q)[1] for q in inside])) if inside else 0
            if roof < 2.3:
                continue
            house.append(round(roof, 1))
        houses.append(house)
    for east, north, long, deep, way, *guess in c.get('halls', []):
        x, z = place([(east, north)])[0]
        roof = guess[0] if guess else float(np.median([height(x + a, z + b)[1] for a in (-3, 0, 3) for b in (-3, 0, 3)]))
        houses.append([round(x, 1), round(z, 1), long, deep, round(-math.radians(way), 2), round(roof, 1)])
    houses = [h for i, h in enumerate(houses) if all(math.dist(h[:2], o[:2]) > 6 for o in houses[:i])]
    rounded = lambda line: [[round(v, 1) for v in p] for p in line]
    out = {}
    if 'river' in c:
        out['river'] = {'width': c['river']['width'], 'line': rounded(place(c['river']['line']))}
    if 'roads' in c:
        out['roads'] = [{'width': wide, 'line': rounded(place(line))} for wide, line in c['roads']]
    if 'karts' in c:
        # Every other piece of race track in this part of the map.
        part = Polygon(place(c['karts'])).difference(lap.buffer(30))
        lines = [LineString(to_track(*np.array(ll).T)) for q, ll in geo.roads(track_id, circuit['box']) if q.get('kind_detail') == 'raceway' and not q.get('name')]
        merged = shapely.line_merge(unary_union([part.intersection(g) for g in lines]))
        out['roads'] += [{'width': 7, 'line': rounded(g.simplify(0.4).coords)} for g in getattr(merged, 'geoms', [merged]) if g.length > 25]
    out |= {'houses': houses, 'trees': [round(v) for t in trees for v in t]}
    if high:
        out['heights'] = high
    path = HERE.parent / 'country' / f'{track_id}.json'
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    print(f'{track_id}: {len(trees)} trees, {len(houses)} houses, {path.stat().st_size // 1000} kB')


if __name__ == '__main__':
    for name in sys.argv[1:]:
        build(name)
