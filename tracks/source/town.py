"""Builds tracks/town/<id>.json: the buildings, streets, trees and boats of a town on real hills (see land.py), from the
same OpenStreetMap tiles as the roads. city.py does this for a town on flat ground, and lends most of the tools.
Run it again after build.py or land.py.

    python3 town.py monaco bern hong-kong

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
from land import CLOSE, LANDS, TOWNSHIP, WOODS, Raster, between_walls, heights

HERE = Path(__file__).parent
TOWNS = {
    'monaco': {
        'area': (7.401, 43.720, 7.440, 43.752),
        'reach': 450,  # every building this near the lap (m)
        'far': 1300,  # and the bigger ones (`big`, m2), as plain boxes, as far as this
        # What trackside/monaco.ts builds by itself: a place in each (metres east and north of the middle of the box).
        'landmarks': {
            'casino': [(290, 400), (300, 430)], 'hotel': [(407, 445)], 'auditorium': [(369, 280)],
        },
        'harbour': (-330, -420, 480, 330),
        'beside': 12,  # streets end this far from the lap (m)
    },
    'bern': {
        'area': (7.4385, 46.936, 7.4785, 46.9585),
        'reach': 450,
        'far': 1300,
        'big': 420,
        'tiled': True,  # pitched roofs, and a guess of heights for a town of terraces and villas
        # What trackside/bern.ts builds by itself (track's x and z).
        'landmarks': {'minster': [(-700, 580)], 'clock tower': [(-974, 502)], 'palace': [(-1245, 650)], 'nydegg': [(-248, 408)]},
        'beside': 9,
        # The church has houses against it: this much is church (track's x and z).
        'only': {'nydegg': [(-245, 394), (-264, 410), (-256, 424), (-250, 424), (-231, 407), (-240, 396)]},
        # Bridges by name: how they are built, how wide they are (m), and the shares of their arches.
        'bridges': {'Nydeggbrücke': ('stone', 14, [1, 1, 3.2, 1, 1]), 'Untertorbrücke': ('stone', 7.5, [1, 1.1, 1]), 'Kirchenfeldbrücke': ('steel', 13.5, [0.3, 1, 1, 0.3]),
                    'Kornhausbrücke': ('steel', 13, [1, 1, 3, 1, 1, 1]), 'Lorrainebrücke': ('stone', 18, [1, 1, 5, 1, 1])},
        'heights': {(-77, 504): 3.6},  # known better: the shop at the Bear Pit (track's x and z, m)
        'open': [[(-95, 5), (-40, -15), (15, 65), (-35, 105)]],  # the rose garden, without trees
        # Rows of trees beside the lap: from and to (m along it), on the left (-1) or right of the road, and how far behind the wall.
        'avenues': [(215, 660, -1, 5), (215, 660, 1, 5), (835, 1070, -1, 5), (835, 1430, 1, 5), (1160, 1430, -1, 5)],
        'woods': 900,  # so many trees at most in woods and parks
    },
    'hong-kong': {
        'area': (114.140, 22.270, 114.182, 22.312),
        'reach': 450,
        'far': 1000,
        # Beyond that only towers, as plain boxes: at least this high (m), as far as this from the lap, and as big as this (m2).
        'skyline': (75, 2700, 450),
        # What trackside/hongKong.ts builds by itself (metres east and north of the middle of the box).
        'landmarks': {
            'ifc': [(-178, 88)], 'jardine house': [(-190, -166)], 'bank of china': [(60, -580)], 'city hall': [(78, -238)], 'city hall tower': [(-20, -258)],
            'pla building': [(330, -320)], 'government': [(440, -430)], 'icc': [(-80, 2091)], 'ferry piers': [(0, 225), (45, 200), (85, 185)],
        },
        # Sites where they were building after the races of 2016 to 2019 (metres east and north of the middle of the box): open ground then.
        'later': [[(-140, -30), (-80, -100), (20, -50), (20, 80), (-20, 180), (-60, 180), (-130, 60)], [(140, -60), (260, -60), (260, 10), (140, 10)]],
        'beside': 9,
        'trees': 700,
    },
}
#: A pitched roof goes up over this distance at most (m), this steeply. A block wider than twice that has yards inside.
PITCH, STEEP, YARD = 6, 0.85, 12.5
STREETS = {'major_road': 9, 'minor_road': 6}
# A building in the TV helicopter's way is no higher than this above the road (m).
LOW = 13
#: Kinds of boat: length and width (m), and how many at most.
BOATS = [(46, 9.4, 26), (24, 6.2, 70), (13, 4.2, 60)]


def luck(x, z, k=0):
    return math.modf(abs(math.sin(x * 12.9898 + z * 78.233 + k * 37.7)) * 43758.5453)[0]


def height_of(known, area, x, z, tiled=False, terraced=False):
    """The map's height, unless there is none or it is a floor count nobody checked: a big block of 8 or 11 m."""
    if tiled:
        # On top of this comes the roof.
        if known and known > 14:
            return known - 3
        if terraced:
            return 11.5 + 3.5 * luck(x, z)
        return 5.5 + 2 * luck(x, z) if area < 160 else 7.5 + 3 * luck(x, z) if area < 800 else 9 + 5 * luck(x, z)
    if known and (known > 11 or area < 350):
        return known
    if area < 160:
        return 7 + 4 * luck(x, z)
    return 13 + 12 * luck(x, z) if area < 700 else 17 + 13 * luck(x, z)


def roof_over(ring):
    """For a pitched roof: how high it is, and for each part of its top the outline and those of yards inside. All from the outline of the walls."""
    wall = Polygon(np.reshape(ring, (-1, 2)))
    deep = PITCH
    while deep > 1.5 and not polygons([wall.buffer(-deep - 0.3, join_style='mitre')]):
        deep *= 0.85
    top = polygons([shapely.simplify(wall.buffer(-deep, join_style='mitre', mitre_limit=2), 0.4)])
    if deep <= 1.5 or not top:
        return 0
    yards = [p for p in polygons([shapely.simplify(wall.buffer(-YARD, join_style='mitre', mitre_limit=2), 0.6)]) if p.area > 60]
    return [round(deep * STEEP, 1), *([ring_of(q), *(ring_of(p) for p in yards if q.buffer(-1).contains(p))] for q in top if q.area > 0.5)]


def bridges_of(roads, wanted, height):
    """The bridges with these names: [kind, width, shares of its arches, x, height and z of either end]."""
    out = []
    for name, (kind, width, arches) in wanted.items():
        points = np.concatenate([shapely.get_coordinates(g) for t, g in roads if t.get('is_bridge') and t.get('name') == name])
        middle = points.mean(0)
        way = np.linalg.svd(points - middle, full_matrices=False)[2][0]
        along = (points - middle) @ way
        ends = []
        for at, out_ in ((along.min(), -1), (along.max(), 1)):
            x, z = middle + way * at
            # The survey has the road beside the bridge, but not the bridge: the highest within a few steps of its end.
            over = height(*(middle + way * (at + out_ * np.array([[0, 3, 6, 9, 12]]).T)).T).max()
            ends += [round(float(x), 1), round(float(over), 1), round(float(z), 1)]
        out.append([kind, width, arches, *ends])
    return out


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
    if land.get('walls'):
        clear = between_walls(track, land['edge'] + 0.6, lambda p: p, pit, -1)
    # The island between the two halves of the harbour front is for the pits and the pool.
    island = Polygon([move(p) for p in land.get('flat', ())])
    air = flight(points[::3])
    water = unary_union([g.buffer(0.2) for t, g in map_['water'] if t['kind'] == ('water' if land.get('inland') else 'ocean') and 'Polygon' in g.geom_type])
    piers = unary_union([g.buffer(0.3) for t, g in map_['landuse'] if t['kind'] == 'pier' and 'Polygon' in g.geom_type])

    whole = joined([(t.get('height'), g) for t, g in map_['buildings'] if t['kind'] == 'building'])
    outlines = {name: unary_union([g for _, g in whole if any(g.contains(Point(p if land.get('inland') else move(p))) for p in places)]).buffer(0.3) for name, places in c['landmarks'].items()}
    for name, part in c.get('only', {}).items():
        whole += [(None, p) for p in polygons([outlines[name].difference(Polygon(part))])]
        outlines[name] = outlines[name].intersection(Polygon(part))
        whole = [(known, g) for known, g in whole if g.intersection(outlines[name]).area < 20]
        taken = unary_union(list(outlines.values())).buffer(1)
    # On the map the hotel goes on as the gardens over the tunnel, which are part of the land.
    taken = unary_union(list(outlines.values())).buffer(1)
    if track_id == 'monaco':
        outlines['hotel'] = outlines['hotel'].intersection(rectangle(*move((300, 600)), *move((500, 400))))
        outlines['casino'] = outlines['casino'].difference(clear.buffer(1))
        outlines['casino roof'] = outlines['casino'].buffer(-3.5, join_style='mitre')
    tiled = c.get('tiled', False)
    later = unary_union([Polygon([move(p) for p in site]) for site in c.get('later', ())])
    # Houses wall to wall, as land.py has it.
    old = unary_union([p for p in polygons([unary_union([g for _, g in whole]).buffer(CLOSE, quad_segs=1).buffer(-CLOSE - 2, quad_segs=1)]) if p.area > TOWNSHIP]) if tiled else Polygon()
    shapely.prepare(old)

    cut = unary_union([clear, taken, water.difference(piers).buffer(-2)])
    for shaped in (cut, air):
        shapely.prepare(shaped)

    buildings, terraced = [], set()
    for known, g in whole:
        away = g.distance(lap)
        middle = g.centroid
        if later.contains(middle):
            continue
        if 'skyline' in c and away > c['far']:
            least, reach, size = c['skyline']
            if known and known >= least and away < reach and g.area > size and g.intersection(taken).area < 1:
                buildings.append([0, round(float(known), 1), 0, *ring_of(shapely.geometry.polygon.orient(g.minimum_rotated_rectangle))])
            continue
        if away > c['far'] or (away > c['reach'] and g.area < c.get('big', 260)) or island.contains(middle) or g.intersection(taken).area > 0.3 * g.area:
            continue
        terrace = tiled and old.contains(middle)
        high = height_of(known, g.area, middle.x, middle.y, tiled, terrace)
        high = next((better for place, better in c.get('heights', {}).items() if g.contains(Point(place))), high)
        around = g.buffer(45)
        if not tiled and around.intersection(water).area > 0.4 * around.area:
            high = 5  # sheds on the piers and the breakwater
        if g.intersects(cut):
            g = g.difference(cut)
        near = away < 45
        if away > c['reach'] and not (terrace and away < c['reach'] + 500):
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
                    if terrace:
                        terraced.add(tuple(buildings[-1][3:5]))
    buildings.sort(key=lambda b: (b[3], b[4]))

    streets = []
    solid = unary_union([Polygon(np.reshape(b[3:], (-1, 2))).buffer(0) for b in buildings] + list(outlines.values()))
    for kind, width in STREETS.items():
        lines = [g for t, g in map_['roads'] if t['kind'] == kind and t.get('kind_detail') != 'service' and not t.get('is_tunnel') and not t.get('is_bridge') and 'Line' in g.geom_type]
        merged = shapely.line_merge(unary_union(lines)).intersection(lap.buffer(c['reach'])).difference(unary_union([lap.buffer(c['beside']), clear, solid]))
        for g in getattr(merged, 'geoms', [merged]):
            if 'Line' in g.geom_type and g.length > 25:
                streets.append([width, *[round(v, 1) for p in shapely.simplify(g, 0.8).coords for v in p]])

    rng = np.random.default_rng(3)
    green = unary_union([g.buffer(0.2) for t, g in map_['landuse'] if t['kind'] in PARKS and 'Polygon' in g.geom_type])
    lawns = green.intersection(lap.buffer(380)).difference(unary_union([clear.buffer(4), solid.buffer(3), water.buffer(4), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2 + 2) for s in streets)]))
    trees = []
    for start, end, side, off in c.get('avenues', ()):
        walls = track['data']['walls']['right' if side > 0 else 'left']
        for s in np.arange(start, end, 11):
            p, q = (lap.interpolate(v) for v in (s - 1, s + 1))
            n = np.array([p.y - q.y, q.x - p.x]) / p.distance(q) * side
            half = np.interp(s, *np.array(track['paths']['main']['widths'], float).T) / 2 + np.interp(s, *np.array(walls, float).T)
            at = np.array(lap.interpolate(s).coords[0]) + n * (half + off)
            if not solid.buffer(2.5).contains(Point(at)) and not clear.contains(Point(at)):
                trees.append(at)
    avenues = len(trees)
    if tiled:
        wood = unary_union([g.buffer(0.2) for t, g in map_['landuse'] if t['kind'] in WOODS and 'Polygon' in g.geom_type]).intersection(lawns)
        row = shapely.MultiPoint(trees).buffer(8)
        trees += scattered(rng, wood.difference(row), 7, c['woods'] // 2)
        # Gardens are green too, but nobody mapped them.
        lawns = unary_union([lawns.difference(wood), lap.buffer(330).difference(unary_union([green, old, clear.buffer(4), solid.buffer(4), water.buffer(6), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2 + 3) for s in streets)]))]).difference(unary_union([row, *(Polygon(p) for p in c.get('open', ()))]))
        trees += scattered(rng, lawns, 13, c['woods'] // 2)
    else:
        trees = scattered(rng, lawns, 9, c.get('trees', 330))
    # Palms along the harbour front and around the Place du Casino.
    palms = []
    for line in () if 'harbour' not in c else (LineString([move(p) for p in ((-312, -60), (-311, 20), (-300, 90))]), LineString([move(p) for p in ((-290, 150), (-190, 160), (-120, 180))]), Point(move((214, 408))).buffer(17).exterior):
        for s in np.arange(4, line.length, 13):
            p = line.interpolate(s)
            if not clear.buffer(1).contains(p) and not solid.buffer(1.5).contains(p):
                palms.append(p)

    boats = []
    if 'harbour' in c:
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
    if tiled:
        out |= {
            # For each building in turn: whether it is one of the terraces of the old town, and its roof (see roof_over).
            'terraces': [int(tuple(b[3:5]) in terraced) for b in buildings],
            'roofs': [roof_over(b[3:]) for b in buildings],
            'bridges': bridges_of(map_['roads'], c['bridges'], height),
        }
        print(f"{sum(out['terraces'])} in the old town, {out['roofs'].count(0)} flat roofs, {avenues} trees in rows, bridges {out['bridges']}")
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
