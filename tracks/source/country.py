"""Builds tracks/country/<id>.json: the woods, houses and river around a circuit in open country, from the same
OpenStreetMap tiles as the roads. Run it again after build.py.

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
}
# Metres between the places for a tree, and how near the lap each of them counts; further off there are fewer.
APART, NEAR = 9, 90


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
    river = LineString(place(c['river']['line'])).buffer(c['river']['width'] / 2 + 4)
    open_ = unary_union([river, *(Polygon(place(p)) for p in c['open'])])
    woods = [(unary_union([g for t, g in map_['landuse'] if t.get('kind') == kind]), share) for kind, share in c['woods'].items()]
    woods += [(Polygon(place(p)), 0.8) for p in c['more']]
    for g, _ in woods:
        shapely.prepare(g)

    rng = np.random.default_rng(7)
    trees = []
    x0, z0, x1, z1 = lap.buffer(c['reach']).bounds
    for x in np.arange(x0, x1, APART):
        for z in np.arange(z0, z1, APART):
            p = Point(x + rng.uniform(-3.5, 3.5), z + rng.uniform(-3.5, 3.5))
            luck = rng.random()
            away = p.distance(lap)
            if away < 24 or away > c['reach']:
                continue
            share = max((share for g, share in woods if g.contains(p)), default=0.0)
            if luck < share * (1 if away < NEAR else 0.42) and not open_.contains(p):
                trees.append((p.x, p.y))
    for row in c['rows']:
        line = LineString(place(row))
        trees += [line.interpolate(d).coords[0] for d in np.arange(0, line.length, 8.5)]

    houses = []
    for _, g in joined([(i, g) for i, (t, g) in enumerate(map_['buildings']) if t.get('kind') == 'building']):
        if not 45 < g.area < 700 or g.distance(lap) > c['houses'] or g.intersects(open_):
            continue
        a, b, d = [np.array(p) for p in g.minimum_rotated_rectangle.exterior.coords[:3]]
        long, wide = b - a, d - b
        if np.hypot(*long) < np.hypot(*wide):
            long, wide = wide, long
        m = g.minimum_rotated_rectangle.centroid
        size = np.hypot(*long), np.hypot(*wide)
        if size[1] < 5:
            continue
        # Middle, length, depth, and which way the length runs.
        houses.append([round(m.x, 1), round(m.y, 1), round(size[0], 1), round(size[1], 1), round(math.atan2(long[1], long[0]), 2)])
    houses = [h for i, h in enumerate(houses) if all(math.dist(h[:2], o[:2]) > 6 for o in houses[:i])]
    water = [[round(v, 1) for v in p] for p in place(c['river']['line'])]
    out = {'river': {'width': c['river']['width'], 'line': water}, 'houses': houses, 'trees': [round(v) for t in trees for v in t]}
    path = HERE.parent / 'country' / f'{track_id}.json'
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    print(f'{track_id}: {len(trees)} trees, {len(houses)} houses, {path.stat().st_size // 1000} kB')


if __name__ == '__main__':
    for name in sys.argv[1:]:
        build(name)
