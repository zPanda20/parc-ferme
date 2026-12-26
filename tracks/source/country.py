"""Builds tracks/country/<id>.json: the woods, houses and river around a circuit in open country, from the same
OpenStreetMap tiles as the roads. For one round a lake also the lake, its reeds, and the real hills from the
laser survey as far as they can be seen (client/src/race/basin.ts draws those). Run it again after build.py.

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
    'enna-pergusa': {
        'start': (-58, 790),
        'reach': 430,
        'houses': 620,
        'thin': 150,  # trees thin out this far from the lap, not NEAR
        'woods': {'wood': 0.95, 'forest': 0.9, 'park': 0.5, 'residential': 0.2},
        # Trees that aren't on the map, from satellite pictures and photos of the lake.
        'more': [
            [(500, 700), (545, 640), (640, 560), (590, 480), (560, 600)],
            [(760, 640), (1100, 640), (1000, -500), (560, -560), (480, -330), (640, -100), (790, 300), (815, 480)],
            [(480, -330), (560, -560), (40, -740), (40, -600), (330, -440)],
            [(-330, 760), (-190, 850), (-250, 930), (-420, 800)],
            [(-20, 880), (120, 950), (180, 1060), (60, 1050), (-60, 930)],
            # The hillside over Zagaria, with the hotel.
            [(-600, 330), (-470, 330), (-420, 560), (-330, 720), (-230, 860), (-300, 1000), (-520, 980), (-760, 700), (-760, 480)],
            [(-1000, 480), (-760, 480), (-760, 700), (-520, 980), (-640, 1060), (-900, 860)],
        ],
        'share': 0.34,
        'rows': [
            # Along the inside of the lap, with gaps that show the lake.
            [(470, 1000), (560, 880)], [(560, 760), (650, 610)], [(690, 440), (640, 280)], [(570, 100), (500, -60)],
            [(330, -320), (180, -430)], [(40, -520), (-190, -580)], [(-300, -600), (-440, -610)],
            [(-560, -70), (-520, 60)], [(-480, 170), (-440, 270)],
            # Beside the garages and the tower.
            [(-245, 625), (-225, 640)], [(-30, 740), (-12, 744)], [(15, 760), (40, 778)],
            # In front of the big stand, and along the road round the outside.
            [(-160, 752), (-40, 824)], [(785, 480), (640, 60)], [(640, 60), (520, -190)], [(-760, -330), (-640, 30)], [(-640, 30), (-480, 400)],
        ],
        # The pits, the paddock, the grass and old road inside Vivaio and Piscine, the football pitch, the big stand.
        'open': [
            [(-330, 560), (-215, 640), (-10, 740), (60, 790), (285, 915), (260, 975), (150, 935), (-60, 800), (-340, 640)],
            [(180, 920), (290, 965), (430, 985), (530, 900), (620, 790), (640, 860), (560, 1000), (470, 1050), (200, 1030)],
            [(365, 1060), (490, 1075), (490, 1150), (365, 1140)], [(-185, 768), (-25, 846), (-46, 900), (-205, 810)],
            [(-1100, -800), (-730, -700), (-735, -200), (-900, -190), (-1100, -300)],
        ],
        'fields': {
            'ochre': [[(-1010, -120), (-880, -170), (-905, -470), (-1050, -600)]],
            'ploughed': [[(-790, -170), (-745, -170), (-775, -430), (-815, -420)], [(-1000, -480), (-770, -480), (-640, -700), (-760, -780), (-1000, -760)]],
            'lawn': [[(175, 930), (290, 975), (430, 995), (540, 900), (640, 790), (700, 800), (600, 1000), (490, 1060), (190, 1060)]],
        },
        'lake': {'bank': 32},
        'roads': 420,
    },
}
# Sides of the squares the hills are measured in (m), and how far each kind reaches from their middle. The nearest are
# those of ground.ts. Each must fit into the next.
SQUARES = ((24, 1248), (96, 3072), (384, 9216))
# What covers the ground, by its letter in the file.
COVERS = {'grass': '.', 'wood': 'w', 'village': 'v', 'ochre': 'o', 'ploughed': 'p', 'lawn': 'l', 'reeds': 'r'}
# Metres between the places for a clump of reeds.
REEDS = 7.4
# Metres between the places for a tree, and how near the lap each of them counts; further off there are fewer.
APART, NEAR = 9, 90


def lake_of(map_, bank):
    """The outline of the lake, a point every 13 m or so, and a line `bank` metres outside it."""
    lake = max(joined([(0, g) for t, g in map_['water'] if t.get('kind') in ('water', 'lake')]), key=lambda found: found[1].area)[1]
    lake = lake.buffer(12).buffer(-24).buffer(12)
    ring = shapely.geometry.polygon.orient(Polygon(lake.exterior), 1).exterior
    count = round(ring.length / 13)
    at = lambda s: np.array(ring.interpolate(s % ring.length).coords[0])
    points = [at(i * ring.length / count) for i in range(count)]
    lake = Polygon(points)
    out = []
    for i, p in enumerate(points):
        along = points[(i + 1) % count] - points[i - 1]
        out.append(p + np.array([along[1], -along[0]]) / np.hypot(*along) * bank)
    return lake, points, out


def hills_of(height, middle, lake, points, bank, level, lap):
    """Heights of the land in squares of each size, sunk under the lake and its shore, which are drawn on top."""
    grids = []
    for size, reach in SQUARES:
        steps = np.arange(-reach, reach + 1, size)
        x, z = np.meshgrid(middle[0] + steps, middle[1] + steps)
        h = height(x, z, size)
        if size == SQUARES[0][0]:
            away = shapely.distance(lake, shapely.points(x, z))
            inside = shapely.contains_xy(lake, x, z)
            h = np.where(inside, level - 1.5, np.where(away < bank, np.minimum(h, level + 0.4) - 0.7, h))
        grids.append(h)
    # The edge of each follows the straight sides of the larger squares around it.
    for (size, _), (big, reach), h, wide in zip(SQUARES, SQUARES[1:], grids, grids[1:]):
        k, first = big // size, (reach - (len(h) - 1) * size / 2) / big
        n = np.arange(len(h)) / k + first
        a, b = int(round(first)), int(round(first + (len(h) - 1) / k))
        line = lambda values: np.interp(n, np.arange(len(values)), values)
        h[0], h[-1], h[:, 0], h[:, -1] = line(wide[a]), line(wide[b]), line(wide[:, a]), line(wide[:, b])
    return grids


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
    out = {}
    if 'river' in c:
        water = LineString(place(c['river']['line'])).buffer(c['river']['width'] / 2 + 4)
        out['river'] = {'width': c['river']['width'], 'line': [[round(v, 1) for v in p] for p in place(c['river']['line'])]}
    else:
        lake, points_, banks = lake_of(map_, c['lake']['bank'])
        water = lake.buffer(c['lake']['bank'] * 0.6)
    open_ = unary_union([water, *(Polygon(place(p)) for p in c['open'])])
    woods = [(unary_union([g for t, g in map_['landuse'] if t.get('kind') == kind]), share) for kind, share in c['woods'].items()]
    woods += [(Polygon(place(p)), c.get('share', 0.8)) for p in c['more']]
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
            if away < (16 if 'lake' in c else 24) or away > c['reach']:
                continue
            share = max((share for g, share in woods if g.contains(p)), default=0.0)
            if luck < share * (1 if away < c.get('thin', NEAR) else 0.42) and not open_.contains(p):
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
    out |= {'houses': houses, 'trees': [round(v) for t in trees for v in t]}
    if 'lake' in c:
        out |= basin(track_id, c, net, track, map_, lap, open_, woods, (lake, points_, banks))
    path = HERE.parent / 'country' / f'{track_id}.json'
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    print(f'{track_id}: {len(trees)} trees, {len(houses)} houses, {path.stat().st_size // 1000} kB')


def basin(track_id, c, net, track, map_, lap, open_, woods, shore):
    """The lake with its shore and reeds, the hills all round, what covers them, and the roads outside the lap."""
    lake, points, banks = shore
    sx, sy = c['start']
    place = lambda shapes: unary_union([Polygon([(x - sx, sy - y) for x, y in p]) for p in shapes])
    surveys = {}

    def height(x, z, size):
        """From the start line, averaged over about half a square."""
        zoom = {24: 14, 96: 13, 384: 11}[size]
        reach = dict(SQUARES)[size] + size
        if size not in surveys:
            lon, lat = net.lonlat(np.array([[sx + dx, sy + dy] for dx in (-reach - 500, reach + 500) for dy in (-reach - 500, reach + 500)], float))
            surveys[size] = geo.survey(f'{track_id}-{zoom}', (lon.min(), lat.min(), lon.max(), lat.max()), zoom)
        found = [surveys[size](*net.lonlat(np.stack([x + dx + sx, sy - z - dz], -1))) for dx in (-size / 4, 0, size / 4) for dz in (-size / 4, 0, size / 4)]
        return np.mean(found, 0) - track['data']['altitude']

    x0, z0, x1, z1 = lap.bounds
    middle = round((x0 + x1) / 2), round((z0 + z1) / 2)
    inner = lake.representative_point()
    level = float(height(np.array([inner.x]), np.array([inner.y]), 24)[0])
    bank = c['lake']['bank']
    grids = hills_of(height, middle, lake, points, bank, level, lap)
    edge = height(np.array([p[0] for p in banks]), np.array([p[1] for p in banks]), 24)

    ring = Polygon(lap.coords)
    size, reach = SQUARES[0]
    covers = {'wood': woods[0][0].union(woods[1][0]), 'village': next(g for (g, _), kind in zip(woods, c['woods']) if kind == 'residential')}
    covers |= {kind: place(shapes) for kind, shapes in c['fields'].items()}
    covers['reeds'] = ring.buffer(-16).difference(open_).union(lake.buffer(bank + 24))
    steps = np.arange(-reach, reach + 1, size)
    x, z = np.meshgrid(middle[0] + steps, middle[1] + steps)
    cover = np.full(x.shape, COVERS['grass'])
    for kind in ('village', 'wood', 'ochre', 'ploughed', 'reeds', 'lawn'):
        cover[shapely.contains_xy(covers[kind], x, z)] = COVERS[kind]

    rng = np.random.default_rng(9)
    belt = ring.buffer(-13).difference(lake.buffer(5)).difference(open_.difference(lake.buffer(bank)))
    x0, z0, x1, z1 = belt.bounds
    x, z = (v.ravel() + rng.uniform(-3, 3, v.size) for v in np.meshgrid(np.arange(x0, x1, REEDS), np.arange(z0, z1, REEDS)))
    grown = shapely.contains_xy(belt, x, z)

    roads = []
    near = lap.buffer(c['roads'])
    for wide, kinds in ((7, ('major_road',)), (5, ('minor_road',))):
        lines = [g.intersection(near) for t, g in map_['roads'] if t.get('kind') in kinds and t.get('kind_detail') != 'raceway' and 'Line' in g.geom_type]
        merged = shapely.line_merge(unary_union(lines))
        for g in getattr(merged, 'geoms', [merged]):
            if 'Line' in g.geom_type and g.length > 60:
                roads.append([wide, *(round(v) for p in g.simplify(1.5).coords for v in p)])
    return {
        'lake': {
            'level': round(level, 2),
            # x and z of the water's edge, and how high the land is `bank` metres outside it.
            'outline': [round(float(v), 1) for p in points for v in p],
            'bank': bank,
            'edge': [round(float(v), 1) for v in edge],
        },
        'middle': middle,
        # Row by row from the north-west: half metres would show as steps on a slope, so these are decimetres.
        'hills': [{'size': size, 'heights': [round(float(v) * 10) for v in grid.ravel()]} for (size, _), grid in zip(SQUARES, grids)],
        'cover': [''.join(row) for row in cover],
        'reeds': [round(v) for p in zip(x[grown], z[grown]) for v in p],
        'roads': roads,
    }


if __name__ == '__main__':
    for name in sys.argv[1:]:
        build(name)
