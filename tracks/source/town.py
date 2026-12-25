"""Builds tracks/town/<id>.json: the buildings, streets, trees and boats of a town on real hills (see land.py), from the
same OpenStreetMap tiles as the roads. city.py does this for a town on flat ground, and lends most of the tools.
Run it again after build.py or land.py.

    python3 town.py monaco

Coordinates are the track's: metres east (x) and south (z) of the start line.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, Polygon, box as rectangle
from shapely.ops import unary_union

import geo
from circuits import CIRCUITS
from city import PARKS, features, flight, joined, lap_of, polygons, ring_of, scattered
from land import LANDS, Raster, heights

HERE = Path(__file__).parent
TOWNS = {
    'monaco': {
        'area': (7.401, 43.720, 7.440, 43.752),
        'reach': 450,  # every building this near the lap (m)
        'far': 1300,  # and the bigger ones, as plain boxes, as far as this
        # What trackside/monaco.ts builds by itself: a place in each (metres east and north of the middle of the box).
        'landmarks': {
            'casino': [(290, 400), (300, 430)], 'hotel': [(407, 445)], 'auditorium': [(369, 280)],
        },
        'harbour': (-330, -420, 480, 330),
    },
}
STREETS = {'major_road': 9, 'minor_road': 6}
# A building in the TV helicopter's way is no higher than this above the road (m).
LOW = 13
#: Kinds of boat: length and width (m), and how many at most.
BOATS = [(46, 9.4, 26), (24, 6.2, 70), (13, 4.2, 60)]


def luck(x, z, k=0):
    return math.modf(abs(math.sin(x * 12.9898 + z * 78.233 + k * 37.7)) * 43758.5453)[0]


def height_of(known, area, x, z):
    """The map's height, unless there is none or it is a floor count nobody checked: a big block of 8 or 11 m."""
    if known and (known > 11 or area < 350):
        return known
    if area < 160:
        return 7 + 4 * luck(x, z)
    return 13 + 12 * luck(x, z) if area < 700 else 17 + 13 * luck(x, z)


def berths(quays, water, rng):
    """Boats side by side, stern to the quay: [x, z, heading, kind]. The big ones choose first."""
    placed, out = [], []
    rings = [ring for p in polygons([quays]) for ring in (p.exterior, *p.interiors)]
    shapely.prepare(water)
    for kind, (long, wide, most) in enumerate(BOATS):
        found = 0
        # Rows of neighbours, from places in no order.
        for ring, start in rng.permutation([(k, s) for k, ring in enumerate(rings) for s in np.arange(0, ring.length, 30)]):
            line = rings[int(ring)]
            for s in start + np.arange(0, 30, wide + 1.5):
                if found >= most or s > line.length:
                    break
                p, q = line.interpolate(max(0, s - 1)), line.interpolate(min(line.length, s + 1))
                d = np.array([q.x - p.x, q.y - p.y]) / (p.distance(q) or 1)
                for n in (np.array([-d[1], d[0]]), np.array([d[1], -d[0]])):
                    middle = np.array([p.x + q.x, p.y + q.y]) / 2 + n * (long / 2 + 1.5)
                    hull = translate(rotate(rectangle(-long / 2, -wide / 2, long / 2, wide / 2), math.atan2(n[1], n[0]), origin=(0, 0), use_radians=True), *middle)
                    if water.contains(hull.buffer(0.7)) and not any(hull.distance(other) < 0.7 for other in placed):
                        placed.append(hull)
                        found += 1
                        # The engine turns from +z towards +x.
                        out.append([round(middle[0], 1), round(middle[1], 1), round(math.atan2(n[0], n[1]), 2), kind])
                        break
    return out


def build(track_id):
    c, circuit, land = TOWNS[track_id], CIRCUITS[track_id], LANDS[track_id]
    track = json.loads((HERE.parent / f'{track_id}.json').read_text())
    net = geo.Network(circuit['data'], circuit['box'], (), [('', [(0, 0), (3, 0)])])
    sx, sy = land['start']
    move = lambda p: (p[0] - sx, sy - p[1])

    def to_track(lon, lat):
        x, y = net.local.transform(lon, lat)
        return np.column_stack([x - sx, sy - y])

    map_ = features(c['area'], to_track)
    track['data'].setdefault('walls', {side: [[0, 1.5], [1e5, 1.5]] for side in ('left', 'right')})
    points, _ = lap_of(track)
    lap = LineString([*points, points[0]])
    profile = np.array(track['elevation']['profiles']['main'], float)
    ground = Raster(heights(net, track_id, land['near']), land['near'], 2)
    wide = Raster(heights(net, track_id + '-14', land['near'] + 700, 14), land['near'] + 700, 5)

    def height(x, z):
        """Metres above the start line."""
        x, y = np.asarray(x) + sx, sy - np.asarray(z)
        inside = np.maximum(np.abs(x), np.abs(y)) < land['near'] - 5
        return np.where(inside, np.nan_to_num(ground(x, y)), np.nan_to_num(wide(x, y))) - land['altitude']

    pit = LineString(track['paths']['pit']['points'])
    clear = unary_union([lap.buffer(track['paths']['main']['width'] / 2 + 3.6), pit.buffer(9)])
    # The island between the two halves of the harbour front is for the pits and the pool.
    island = Polygon([move(p) for p in land['flat']])
    air = flight(points[::3])
    water = unary_union([g.buffer(0.2) for t, g in map_['water'] if t['kind'] == 'ocean' and 'Polygon' in g.geom_type])
    piers = unary_union([g.buffer(0.3) for t, g in map_['landuse'] if t['kind'] == 'pier' and 'Polygon' in g.geom_type])

    whole = joined([(t.get('height'), g) for t, g in map_['buildings'] if t['kind'] == 'building'])
    outlines = {name: unary_union([g for _, g in whole if any(g.contains(Point(move(p))) for p in places)]).buffer(0.3) for name, places in c['landmarks'].items()}
    # On the map the hotel goes on as the gardens over the tunnel, which are part of the land.
    taken = unary_union(list(outlines.values())).buffer(1)
    outlines['hotel'] = outlines['hotel'].intersection(rectangle(*move((300, 600)), *move((500, 400))))
    outlines['casino'] = outlines['casino'].difference(clear.buffer(1))
    outlines['casino roof'] = outlines['casino'].buffer(-3.5, join_style='mitre')

    cut = unary_union([clear, taken, water.difference(piers).buffer(-2)])
    for shaped in (cut, air):
        shapely.prepare(shaped)

    buildings = []
    for known, g in whole:
        away = g.distance(lap)
        middle = g.centroid
        if away > c['far'] or (away > c['reach'] and g.area < 260) or island.contains(middle) or g.intersection(taken).area > 0.3 * g.area:
            continue
        high = height_of(known, g.area, middle.x, middle.y)
        around = g.buffer(45)
        if around.intersection(water).area > 0.4 * around.area:
            high = 5  # sheds on the piers and the breakwater
        if g.intersects(cut):
            g = g.difference(cut)
        near = away < 45
        if away > c['reach']:
            g = g.minimum_rotated_rectangle
        elif not near:
            g = shapely.simplify(g, 1.5 if away < 200 else 3)
        base = max(height(*np.array(g.exterior.coords if g.geom_type == 'Polygon' else g.envelope.exterior.coords).T)) if not g.is_empty else 0
        s = lap.project(middle)
        limit = max(4, np.interp(s, np.linspace(0, lap.length, len(profile)), profile) + LOW - base)
        pieces = [(high, g)] if high <= limit or not g.intersects(air) else [(high, g.difference(air)), (limit, g.intersection(air))]
        for top, piece in pieces:
            for p in polygons([piece]):
                for q in polygons([shapely.simplify(p.buffer(-0.15, join_style='mitre'), 0.7 if near else 1.2)]):
                    if q.area < (30 if near else 60) or (top > 25 and q.area < 90):
                        continue
                    detail = 2 if near else 1 if away < 300 else 0
                    buildings.append([0, round(float(top), 1), detail, *ring_of(shapely.geometry.polygon.orient(q))])
    buildings.sort(key=lambda b: (b[3], b[4]))

    streets = []
    solid = unary_union([Polygon(np.reshape(b[3:], (-1, 2))).buffer(0) for b in buildings] + list(outlines.values()))
    for kind, width in STREETS.items():
        lines = [g for t, g in map_['roads'] if t['kind'] == kind and t.get('kind_detail') != 'service' and not t.get('is_tunnel') and not t.get('is_bridge') and 'Line' in g.geom_type]
        merged = shapely.line_merge(unary_union(lines)).intersection(lap.buffer(c['reach'])).difference(unary_union([lap.buffer(12), clear, solid]))
        for g in getattr(merged, 'geoms', [merged]):
            if 'Line' in g.geom_type and g.length > 25:
                streets.append([width, *[round(v, 1) for p in shapely.simplify(g, 0.8).coords for v in p]])

    rng = np.random.default_rng(3)
    green = unary_union([g.buffer(0.2) for t, g in map_['landuse'] if t['kind'] in PARKS and 'Polygon' in g.geom_type])
    lawns = green.intersection(lap.buffer(380)).difference(unary_union([clear.buffer(4), solid.buffer(3), water.buffer(4), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2 + 2) for s in streets)]))
    trees = scattered(rng, lawns, 9, 330)
    # Palms along the harbour front and around the Place du Casino.
    palms = []
    for line in (LineString([move(p) for p in ((-312, -60), (-311, 20), (-300, 90))]), LineString([move(p) for p in ((-290, 150), (-190, 160), (-120, 180))]), Point(move((214, 408))).buffer(17).exterior):
        for s in np.arange(4, line.length, 13):
            p = line.interpolate(s)
            if not clear.buffer(1).contains(p) and not solid.buffer(1.5).contains(p):
                palms.append(p)

    x0, y0, x1, y1 = c['harbour']
    basin = Polygon([move(p) for p in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))])
    inside = water.difference(piers).intersection(basin)
    inside = max(polygons([inside.buffer(-0.5)]), key=lambda g: g.area)
    quays = unary_union([basin.difference(water), piers]).buffer(0.1).simplify(0.6)
    # Nothing where the cars could splash into it: the camera needs to see the road along the harbour front.
    boats = berths(quays, inside.difference(lap.buffer(17)), rng)

    out = {
        'notes': 'Built by tracks/source/town.py from OpenStreetMap. (c) OpenStreetMap contributors, ODbL.',
        'landmarks': {name: [ring_of(shapely.geometry.polygon.orient(p)) for p in polygons([shapely.simplify(g, 0.9)]) if p.area > 100] for name, g in outlines.items()},
        'buildings': buildings,
        'streets': streets,
        'trees': [round(float(v), 1) for p in trees for v in p],
        'palms': [round(v, 1) for p in palms for v in p.coords[0]],
        'boats': boats,
    }
    folder = HERE.parent / 'town'
    folder.mkdir(exist_ok=True)
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    for key in list(out)[1:]:
        text = text.replace(f',"{key}":', f',\n"{key}":', 1)
    (folder / f'{track_id}.json').write_text(text + '\n')
    print(f'{track_id}: {len(buildings)} blocks ({sum(b[2] == 2 for b in buildings)} beside the track), about {sum(3 * (len(b) - 3) // 2 - 2 for b in buildings)} triangles,',
          f'{len(streets)} streets, {len(trees)} trees, {len(palms)} palms, boats {[sum(b[3] == k for b in boats) for k in range(3)]}, {len(text) / 1000:.0f} kB')


if __name__ == '__main__':
    for track in sys.argv[1:] or TOWNS:
        build(track)
