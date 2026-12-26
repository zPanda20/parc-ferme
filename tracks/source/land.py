"""The real land around a circuit, as few triangles as it can do with: coast, quays, piers, hills and what lies over a tunnel.

    python tracks/source/land.py monaco

Writes tracks/land/<id>.json. client/src/race/land.ts draws it and says what is in the file. Heights are from the
laser survey (Mapterhorn), the coast, piers and parks from OpenStreetMap (Protomaps). The land is cut out around the
roads, where the track's own heights count. Run it again after changing the shape of the track.
"""
import gzip
import json
import math
import sys
from functools import cache
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import shapely
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, grey_closing, grey_opening
from scipy.spatial import Delaunay, cKDTree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.ops import substring, unary_union

import geo
from city import lap_of
from circuits import CIRCUITS

ROOT = Path(__file__).parents[2]
LANDS = {
    'monaco': {
        'start': (-302.89, -54.09),  # where the track file has its origin
        'altitude': 3.77,  # of that place (m)
        'edge': 3.1,  # the land starts this far beside a road: behind the barriers and tyre walls
        'tunnel': (1475, 1868),
        # Buildings and grandstands left in the survey, on flat ground beside the harbour.
        'flat': [(-330, 160), (-130, 135), (-130, -390), (-330, -390)],
        'near': 750,  # half the side of the square with the fine survey (m)
        'far': 4500,
    },
    'bern': {
        'start': (-67.1, 608.2),
        'altitude': 565.28,
        'edge': 1.8,
        'walls': True,  # the land starts behind the walls in the track file, which aren't the same distance away everywhere
        'inland': True,  # rivers instead of the sea, and gardens instead of rock and paving
        'pit': ([(-74, 490, 16), (-79, 511, 8)], 3.5),  # the bears', as circles that meet (track's x and z, radius), and its depth (m)
        'near': 850,
        'far': 4500,
    },
    'hong-kong': {
        'start': (188.5, -163.3),
        'altitude': 4.48,
        'edge': 1.8,
        'walls': True,
        # The survey ends 600 m from here. Beyond it: satellite heights with the towers taken off (see `without_towers`), and
        # reclaimed land, all this high (m above the sea).
        'reclaimed': 4,
        'woods': 70,  # hillsides are green from here up (m)
        'near': 700,
        'far': 4500,
    },
}
#: Ground made from the sea: this near the middle of the map and the coast it is level (m), and from the second distance on it is the hill's.
LEVEL_NEAR, LEVEL_COAST = (480, 820), (60, 420)
#: The survey of a city of towers counts for all up to the first of these distances from the lap (m), and not at all from the second.
SURVEYED = (90, 190)
KINDS = ('town', 'green', 'rock', 'paving', 'sand', 'wall', 'wood', 'road', 'water')
GREEN = ('park', 'garden', 'wood', 'grass', 'forest', 'scrub', 'cemetery', 'pitch', 'farmland')
TOWN, GREENS, ROCK, PAVING, SAND, WALL, WOOD, ROAD, RIVER = range(len(KINDS))
#: Inside of the tunnel, and what has to be over it at least (m above the road).
CEILING, ROOF = 5.6, 6.6
WOODS = ('wood', 'forest')
#: Buildings this close to each other, in this much of it at least, are a town and not houses in gardens (m, m2).
CLOSE, TOWNSHIP = 8, 25000
#: The pit lane and its garages need this much to the left and right (m).
PITS = 9, 21
#: Walls go down to this far under the sea (m).
SEA_BED = -3


def map_shapes(local, around, z):
    """{(layer, kind): shape} in metres, joined across the edges of the map's tiles."""
    reader = geo.pmtiles('protomaps/openstreetmap/v4.pmtiles')
    found = {}
    for x, y in geo.tiles_in(around, z):
        data = reader.get(z, x, y)
        if not data:
            continue
        for name, layer in mapbox_vector_tile.decode(gzip.decompress(data), default_options={'y_coord_down': True}).items():
            if name not in ('earth', 'landuse', 'water', 'buildings'):
                continue

            def metres(points, size=layer['extent']):
                u, v = (x + points[:, 0] / size) / 2**z, (y + points[:, 1] / size) / 2**z
                return np.c_[local.transform(u * 360 - 180, np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * v)))))]

            cell = shapely.transform(box(0, 0, layer['extent'], layer['extent']), metres)
            for feature in layer['features']:
                outline = shape(feature['geometry'])
                if 'Polygon' in outline.geom_type:
                    outline = shapely.transform(outline, metres).buffer(0).intersection(cell)
                    found.setdefault((name, feature['properties'].get('kind')), []).append(outline.buffer(0.1))
    return {key: unary_union(parts).buffer(-0.1) for key, parts in found.items()}


def heights(network, name, half, z=None):
    """(x, y) -> metres above the sea, in the square of that size."""
    name_ = name.rsplit('-1', 1)[0]
    if 'reclaimed' in LANDS.get(name_, {}):
        return without_towers(network, name_, LANDS[name_])
    return _survey(network, name, half, z)


def _survey(network, name, half, z):
    corners = network.lonlat(np.array([[-half, -half], [half, half], [-half, half], [half, -half]], float))
    around = (corners[0].min(), corners[1].min(), corners[0].max(), corners[1].max())
    at = geo.survey(name, around, z)
    return lambda x, y: np.nan_to_num(at(*network.lonlat(np.stack([np.atleast_1d(x), np.atleast_1d(y)], -1))))


@cache
def _hills(network, name, far):
    around = far + 700
    corners = np.array(network.lonlat(np.array([[-around, -around], [around, around]], float))).T.ravel()
    rough = Raster(_survey(network, name + '-12', around, 12), around, 20)
    earth = map_shapes(network.local, tuple(corners), 12)['earth', 'earth']
    # Towers and whole blocks of them go. High up there are none, only ridges that would go too.
    low, high = gaussian_filter(grey_opening(rough.h, 17), 3), gaussian_filter(grey_opening(rough.h, 3), 1)
    share = np.clip((low - 60) / 80, 0, 1)
    rough.h = low + (high - low) * share
    shore = distance_transform_edt(shapely.contains_xy(earth, rough.x, rough.y)) * rough.step
    return rough, shore


def without_towers(network, name, land):
    """Heights of a city of towers, from what satellites see: level near the coast and the circuit, hills behind."""
    rough, shore = _hills(network, name, land['far'])
    ease = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    share = ease(shore, *LEVEL_COAST) * ease(np.hypot(rough.x, rough.y), *LEVEL_NEAR)
    ground = Raster(lambda x, y: x * 0, rough.half, rough.step)
    ground.h = land['reclaimed'] + np.maximum(rough.h - land['reclaimed'], 0) * share

    # Around the lap the government's survey, without its sunken roads, podiums and flower beds.
    survey = Raster(lambda x, y: geo.hong_kong(name, None)(*network.lonlat(np.stack([x, y], -1))), land['near'], 2)
    known = ~np.isnan(survey.h)
    level = np.where(known, survey.h, land['reclaimed'])
    survey.h = gaussian_filter(grey_opening(grey_closing(level, 15), 15), 4)
    lap = LineString(CIRCUITS[name]['trace'][0][1])

    def height(x, y):
        x, y = np.asarray(x, float), np.asarray(y, float)
        away = shapely.distance(lap, shapely.points(x, y))
        near = 1 - ease(away, *SURVEYED)
        return ground(x, y) * (1 - near) + np.nan_to_num(survey(x, y), nan=land['reclaimed']) * near

    return height


class Raster:
    """Heights on a grid of 1 m, for looking up many."""

    def __init__(self, at, half, step):
        self.half, self.step = half, step
        self.x, self.y = np.meshgrid(np.arange(-half, half + step, step), np.arange(-half, half + step, step))
        self.h = at(self.x, self.y)

    def __call__(self, x, y):
        return geo._bilinear(self.h, (np.asarray(x) + self.half) / self.step, (np.asarray(y) + self.half) / self.step)


def polygons(shapes, least=0):
    return [p for p in getattr(shapes, 'geoms', [shapes]) if p.geom_type == 'Polygon' and p.area > least]


def densified(ring, step):
    """Points along a ring, at most `step` apart."""
    return np.array(shapely.segmentize(LineString(ring), step).coords)[:-1]


def triangulate(points, edges):
    """Delaunay triangles that keep to the edges, adding points on the edges where needed."""
    points, edges = [tuple(p) for p in points], list(edges)
    while True:
        mesh = Delaunay(np.array(points))
        there = {tuple(sorted((t[i], t[j]))) for t in mesh.simplices for i, j in ((0, 1), (1, 2), (0, 2))}
        kept = []
        missing = 0
        for a, b in edges:
            if tuple(sorted((a, b))) in there or math.dist(points[a], points[b]) < 0.2:
                kept.append((a, b))
                continue
            missing += 1
            points.append(((points[a][0] + points[b][0]) / 2, (points[a][1] + points[b][1]) / 2))
            kept += [(a, len(points) - 1), (len(points) - 1, b)]
        edges = kept
        if not missing:
            return np.array(points), mesh.simplices


def between_walls(track, more, place, pit, left_is=1):
    """All that the track file's own heights count for: from wall to wall, and the pit lane with its garages.

    @param place: turns the track's points into those of `pit`. `left_is` is -1 if y points down there.
    """
    points, (left, right) = lap_of(track)
    way = np.roll(points, -1, 0) - np.roll(points, 1, 0)
    way /= np.hypot(*way.T)[:, None]
    # Seen from above with z down, the right is a quarter turn clockwise.
    side = np.c_[-way[:, 1], way[:, 0]]
    edges = place(points - side * (left + more)[:, None]), place(points + side * (right + more)[:, None])
    nearby = [np.r_[[0], range(1, len(points))], np.r_[range(1, len(points)), [0]]]
    parts = [Polygon([edges[0][i], edges[0][j], edges[1][j], edges[1][i]]).convex_hull for i, j in zip(*nearby)]
    parts += [LineString([edges[k][i], edges[k][j]]).buffer(0.2) for k in (0, 1) for i, j in zip(*nearby)]
    boxes, (lane, garages) = track['data']['pitBoxes'], PITS
    row = substring(pit, boxes['from'] - boxes['spacing'], boxes['from'] + boxes['spacing'] * boxes['count'])
    # The left of a line is positive to shapely.
    return unary_union([*parts, pit.buffer(lane), row.buffer(-math.copysign(garages, boxes['side']) * left_is, single_sided=True)])


def build(name):
    land, circuit = LANDS[name], CIRCUITS[name]
    network = geo.Network(name, circuit['box'], (), [('', [(0, 0), (3, 0)])])  # only for its map
    track = json.loads((ROOT / f'tracks/{name}.json').read_text())
    sx, sy = land['start']

    def road(path):
        points = np.array(path['points'], float)[:, :2]
        points = np.c_[points[:, 0] + sx, sy - points[:, 1]]
        return np.r_[points, points[:1]] if path.get('closed') else points

    lines = {key: road(path) for key, path in track['paths'].items()}
    lap = LineString(lines['main'])
    half = track['paths']['main']['width'] / 2 + land['edge']
    ways = unary_union([LineString(line).buffer(half, quad_segs=3) for line in lines.values()])
    if land.get('walls'):
        ways = between_walls(track, land['edge'], lambda p: np.c_[p[:, 0] + sx, sy - p[:, 1]], LineString(lines['pit']))
    # No slivers of land between two roads side by side.
    ways = Polygon(ways.buffer(3).buffer(-3).simplify(0.15).exterior, [r for r in ways.buffer(3).buffer(-3).simplify(0.15).interiors if Polygon(r).area > 150])
    profile = np.array(track['elevation']['profiles']['main'], float)
    tube = Polygon()
    if 'tunnel' in land:
        first, last = land['tunnel']
        tube_line = LineString([lap.interpolate(s) for s in range(first, last + 1, 4)])
        tube = tube_line.buffer(half + 0.5, cap_style='flat').intersection(ways)

    def road_height(points):
        """Metres above the sea of the lap beside these points."""
        s = np.array([lap.project(Point(p)) for p in points])
        return np.interp(s, np.linspace(0, lap.length, len(profile)), profile) + land['altitude']

    print('map')
    lonlat = lambda half: tuple(np.array(network.lonlat(np.array([[-half, -half], [half, half]], float))).T.ravel())
    near, far = land['near'], land['far']
    close = map_shapes(network.local, lonlat(near + 700), 15)
    wide = map_shapes(network.local, lonlat(far), 12)
    square = box(-near - 600, -near - 600, near + 600, near + 600)
    whole = Point(0, 0).buffer(far, quad_segs=8)
    earth = close['earth', 'earth']
    coast = unary_union([earth.intersection(box(-near, -near, near, near)).simplify(0.7),
                         earth.intersection(square).difference(box(-near, -near, near, near)).simplify(4),
                         wide['earth', 'earth'].intersection(whole).difference(square).simplify(20)]).buffer(0.3).buffer(-0.3)
    rivers = land.get('inland', False)
    piers = close.get(('landuse', 'pier'), Polygon()).intersection(square).buffer(0.5, join_style='mitre').buffer(-0.3, join_style='mitre').simplify(0.4)
    ground = MultiPolygon(polygons(coast.difference(ways), 40))
    river = township = Polygon()
    if rivers:
        river = close['water', 'water'].buffer(0.5).buffer(-0.5).intersection(square)
        river = MultiPolygon(polygons(river.simplify(1.2), 300)).difference(ways.buffer(1))
        houses = unary_union([shape.intersection(square) for key, shape in close.items() if key[0] == 'buildings'])
        township = MultiPolygon(polygons(houses.buffer(CLOSE, quad_segs=1).buffer(-CLOSE - 2, quad_segs=1).simplify(4), TOWNSHIP)).difference(river)
        piers = Polygon()
    piers = MultiPolygon(polygons(piers.difference(ground.buffer(0.05)).difference(ways), 8))
    # A pier meets the quay: no gap of a few centimetres.
    greens = unary_union([close[key] for key in close if key[0] == 'landuse' and key[1] in GREEN])
    paved = unary_union([close[key] for key in close if key[0] == 'landuse' and key[1] in ('pedestrian', 'pier')])
    sand = close.get(('landuse', 'beach'), Polygon())
    wide_greens = unary_union([wide[key] for key in wide if key[0] == 'landuse' and key[1] in GREEN])

    print('heights')
    fine = Raster(heights(network, name, near), near, 1)
    middle = Raster(heights(network, name + '-14', near + 700, 14), near + 700, 5)
    rough = Raster(heights(network, name + '-12', far, 12), far, 20)
    if 'flat' in land:
        flat = shapely.contains_xy(Polygon(land['flat']), fine.x, fine.y)
        fine.h = np.where(flat, grey_opening(fine.h, 41), fine.h)
    fine.h, middle.h, rough.h = gaussian_filter(fine.h, 1.5), gaussian_filter(middle.h, 1), gaussian_filter(rough.h, 1)

    def height(x, y):
        x, y = np.asarray(x, float), np.asarray(y, float)
        out = np.maximum(np.abs(x), np.abs(y))
        return np.where(out < near - 2, np.nan_to_num(fine(x, y)), np.where(out < near + 680, np.nan_to_num(middle(x, y)), np.nan_to_num(rough(x, y))))

    # --- Outlines -----------------------------------------------------------------
    index, points, edges = {}, [], []

    def add(p):
        key = (round(p[0], 2), round(p[1], 2))
        if key not in index:
            index[key] = len(points)
            points.append(key)
        return index[key]

    def outline(shapes, step):
        for polygon in polygons(shapes):
            for ring in (polygon.exterior, *polygon.interiors):
                ids = []
                for p in densified(ring.coords, step(ring)):
                    i = add(p)
                    if not ids or ids[-1] != i:
                        ids.append(i)
                edges.extend((a, b) for a, b in zip(ids, ids[1:] + ids[:1]) if a != b)

    # One set of lines for everything that meets: cut where they cross.
    parks = MultiPolygon(polygons(greens.buffer(4).buffer(-4).intersection(box(-near, -near, near, near)).simplify(5), 1200)).intersection(ground.buffer(-6))
    lines_all = unary_union([ways.boundary, ground.boundary, piers.boundary, tube.boundary, parks.boundary,
                             # The bank is steep: the land is back at its own height a few steps from the water.
                             river.boundary, river.buffer(3, quad_segs=2).simplify(1).boundary.difference(ways), township.boundary.difference(ways)])
    for line in getattr(lines_all, 'geoms', [lines_all]):
        d = lap.distance(line)
        ids = [add(p) for p in np.array(shapely.segmentize(line, 8 if d < 3 else 60 if d < 1200 else 400).coords)]
        edges.extend((a, b) for a, b in zip(ids, ids[1:]) if a != b)
    main = np.array(lines['main'])
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(main, axis=0).T))]

    def elsewhere(s):
        """The lap without the part around s."""
        return [part for part in (main[along < s - 45], main[along > s + 45]) if len(part) > 1]

    circles, deep = land.get('pit', ((), 0))
    pit = unary_union([Point(x + sx, sy - z).buffer(radius, quad_segs=4) for x, z, radius in circles])
    outline(MultiPolygon([pit.buffer(0.3), pit]) if circles else pit, lambda ring: 8)
    # The middle of the roads, so that the ground under them bends as they do.
    for key, line in lines.items():
        line = LineString(line)
        for s in np.arange(0, line.length, 3):
            p, q = line.interpolate(max(0, s - 0.5)), line.interpolate(min(line.length, s + 0.5))
            nx, ny = np.array([p.y - q.y, q.x - p.x]) / p.distance(q)
            centre = line.interpolate(s)
            # Between two parts of the lap side by side, the wall has to stand between their edges.
            beside = key == 'main' and any(LineString(part).distance(centre) < 2 * half + 12 for part in elsewhere(s))
            if s % 9 and not beside:
                continue
            across = (0, 4, -4, 5.6, -5.6) if beside else (0, 4, -4)
            # Where the walls stand far back, all the way to them.
            for off in (*across, 8, -8, 12, -12, 16, -16) if land.get('walls') else across:
                c = Point(centre.x + nx * off, centre.y + ny * off)
                if ways.boundary.distance(c) > (0.4 if beside else 1.2):
                    add((c.x, c.y))
    fixed = len(points)
    rng = np.random.default_rng(1)

    # --- Points on the land where they matter most ---------------------------------------
    solid = shapely.prepared.prep(ground)
    shapely.prepare(ground)
    inner = ground.buffer(-1.2)
    shapely.prepare(inner)

    def spread(step, size, least=0):
        x, y = np.meshgrid(np.arange(-size, size, step), np.arange(-size, size, step))
        x, y = (v.ravel() + rng.uniform(-0.3, 0.3, v.size) * step for v in (x, y))
        keep = (np.maximum(np.abs(x), np.abs(y)) >= least) & shapely.contains_xy(inner, x, y)
        return np.c_[x, y][keep]

    extra = np.r_[spread(80, near), spread(180, near + 700, near), spread(450, far, near + 700)]
    tests = np.r_[spread(3, near), spread(12, near + 700, near), spread(60, far, near + 700)]
    want = height(*tests.T)
    away = cKDTree(np.array(lines['main'])).query(tests)[0]
    # From the road, a metre far away is as small as a centimetre nearby.
    allowed = 1.8 + np.maximum(0, away - 40) * 0.025
    outlines = np.array(points)
    inside = shapely.distance(ground, shapely.points(outlines)) < 0.5
    edge_heights = height(*outlines.T)
    for turn in range(14):
        known = np.r_[outlines[inside], extra]
        off = np.abs(LinearNDInterpolator(known, np.r_[edge_heights[inside], height(*extra.T)])(tests) - want) / allowed
        off = np.nan_to_num(off)
        worst = np.argsort(-off)
        worst = worst[off[worst] > 1]
        # Only the worst in each neighbourhood, or they'd all go to the same cliff.
        taken, cells = [], set()
        for i in worst:
            size = 6 + allowed[i] * 5
            cell = (round(math.log2(size)), *np.floor(tests[i] / 2 ** round(math.log2(size))))
            if cell not in cells:
                cells.add(cell)
                taken.append(i)
        if len(taken) < 12:
            break
        extra = np.r_[extra, tests[taken]]
    print('land points', len(extra), 'off by', round(float(np.mean(off * allowed)), 2))
    for p in extra:
        add(p)

    print('triangles')
    points, triangles = triangulate(points, edges)
    a, b, c = (points[triangles[:, k]] for k in range(3))
    middles = (a + b + c) / 3
    area = ((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]) / 2
    triangles = np.where((area > 0)[:, None], triangles, triangles[:, ::-1])
    keep = np.abs(area) > 0.01
    triangles, middles = triangles[keep], middles[keep]

    SEA, LAND, WAY, PIER, TUBE = range(5)
    part = np.full(len(triangles), SEA)
    part[shapely.contains_xy(piers, *middles.T)] = PIER
    part[shapely.contains_xy(ground, *middles.T)] = LAND
    part[shapely.contains_xy(ways, *middles.T)] = WAY
    part[shapely.contains_xy(tube, *middles.T)] = TUBE

    # --- Corners: one for each part that meets at a point, at its own height ------------------------
    corners, numbers = [], {}
    pier_of = polygons(piers)
    pier_height = []
    for p in pier_of:
        q = fine if max(map(abs, p.bounds)) < near else middle
        inside_pier = shapely.contains_xy(p.buffer(-0.5), q.x, q.y)
        # Low percentile: boats moor right beside them.
        pier_height.append(float(np.clip(np.percentile(q.h[inside_pier], 30), 0.7, 2.2)) if inside_pier.sum() > 5 else 0.9)
    pier_tree = shapely.STRtree(pier_of)
    sea_dist = shapely.distance(ground.boundary, shapely.points(points))
    # At the very edge the survey is halfway into the water: take the highest a little inland.
    around = np.array([(math.cos(t) * 2.5, math.sin(t) * 2.5) for t in np.linspace(0, 2 * math.pi, 9)[:-1]] + [(0, 0)])
    near_points = points[:, None] + around[None]
    ok = shapely.contains_xy(ground, near_points[..., 0], near_points[..., 1])
    all_h = height(near_points[..., 0], near_points[..., 1])
    counts = ok.sum(1)
    inland = np.where(counts > 0, np.where(ok, all_h, 0).sum(1) / np.maximum(counts, 1), height(*points.T))
    at_edge = sea_dist < 0.5
    land_height = np.where(at_edge, inland, height(*points.T))
    land_height = np.maximum(land_height, 1.0)
    if rivers:
        # Water is level from bank to bank: the middle of what the survey has around there.
        wet = np.r_[[p for step, size in ((6, near), (15, near + 590)) for p in spread(step, size) if river.contains(Point(p))]]
        level = height(*wet.T)
        in_river = shapely.distance(river, shapely.points(points)) < 0.1
        land_height[in_river] = np.median(level[cKDTree(wet).query(points[in_river], 25)[1]], axis=1)
    if circles:
        away = shapely.distance(pit, shapely.points(points))
        rim = float(np.median(height(*np.array(pit.buffer(3).exterior.coords).T)))
        land_height = np.where(away < 0.1, rim - deep, np.where(away < 1.5, rim, land_height))
    over = np.maximum(gaussian_filter(fine.h, 4), 0)
    roof_at = lambda x, y: geo._bilinear(over, np.asarray(x) + near, np.asarray(y) + near)
    is_tube_point = shapely.distance(tube, shapely.points(points)) < 0.5
    roofs = np.zeros(len(points))
    ids = np.flatnonzero(is_tube_point)
    roofs[ids] = np.maximum(roof_at(*points[ids].T), road_height(points[ids]) + ROOF)

    def corner(i, what):
        key = (int(i), what)
        if key not in numbers:
            x, y = points[i]
            place = [round(float(x) - sx, 1), round(sy - float(y), 1)]
            above = -land['altitude']
            if what == 'road':
                place += [0, 1]
            elif what == 'ceiling':
                place += [CEILING, 1]
            elif what == 'bed':
                place.append(round(land_height.min() - 5 + above if rivers else SEA_BED + above, 1))
            elif what == 'roof':
                place.append(round(float(roofs[i]) + above, 1))
            elif what == 'land':
                place.append(round(float(land_height[i]) + above, 1))
            else:
                place.append(round(pier_height[what[1]] + above, 1))
            numbers[key] = len(corners)
            corners.append(place)
        return numbers[key]

    woods = unary_union([(close if near_by else wide).get(('landuse', kind), Polygon()) for near_by in (True, False) for kind in WOODS])
    far_town = wide.get(('landuse', 'residential'), Polygon())
    far_river = wide.get(('water', 'water'), Polygon()).difference(square)
    for shaped in (woods, far_town, far_river, river, township, paved):
        shapely.prepare(shaped)

    def inland_kind(spot, steep, heights, distant):
        if river.contains(spot) or far_river.contains(spot):
            return RIVER
        if woods.contains(spot):
            return WOOD
        if distant:
            return GREENS
        if steep > 62 and heights.max() - heights.min() > 3:
            return WALL
        return TOWN if township.contains(spot) and not parks.contains(spot) else GREENS

    surface = []
    faces = {'land': [], 'roof': []}
    slope_h = land_height[triangles]
    for t, (triangle, where, m) in enumerate(zip(triangles, part, middles)):
        # Clockwise on the map is anticlockwise in the game, where south is +z.
        kind, top = None, None
        if where == LAND:
            top = 'land'
            p = points[triangle]
            normal = np.cross(np.r_[p[1] - p[0], slope_h[t][1] - slope_h[t][0]], np.r_[p[2] - p[0], slope_h[t][2] - slope_h[t][0]])
            steep = math.degrees(math.acos(min(1, abs(normal[2]) / (np.linalg.norm(normal) or 1))))
            spot = Point(m)
            distant = max(abs(m)) > near + 600
            if rivers:
                kind = inland_kind(spot, steep, slope_h[t], distant)
            elif distant:
                kind = ROCK if steep > 38 else WOOD if wide_greens.contains(spot) or slope_h[t].mean() > land.get('woods', 260) else TOWN
            elif steep > 47 and slope_h[t].max() - slope_h[t].min() > 6:
                kind = ROCK
            elif sand.contains(spot):
                kind = SAND
            elif (parks if max(abs(m)) < near - 10 else greens).contains(spot):
                kind = GREENS
            elif paved.contains(spot) or slope_h[t].max() < 3.4:
                kind = PAVING
            else:
                kind = WOOD if slope_h[t].mean() > land.get('woods', 260) else TOWN
        elif where == PIER:
            top, kind = ('pier', int(pier_tree.query(Point(m), 'intersects')[0])), PAVING
        elif where in (WAY, TUBE):
            top, kind = 'road', ROAD
        surface.append(top)
        if top:
            faces['land'].append([kind, *(corner(i, top) for i in triangle)])
        if where == TUBE:
            under = greens.contains(Point(m))
            faces['roof'].append([GREENS if under else PAVING, *(corner(i, 'roof') for i in triangle)])
            faces['roof'].append([WALL, *(corner(i, 'ceiling') for i in triangle[::-1])])

    # --- Walls, wherever two parts meet at different heights ---------------------------------------
    sides = {}
    for t, triangle in enumerate(triangles):
        for i, j in ((0, 1), (1, 2), (2, 0)):
            sides.setdefault(tuple(sorted((triangle[i], triangle[j]))), []).append(t)

    def wall(group, i, j, low, high):
        q = [corner(i, low), corner(j, low), corner(j, high), corner(i, high)]
        ys = [corners[k][2] if len(corners[k]) == 3 else None for k in q]
        if None not in ys and abs(ys[0] - ys[3]) < 0.05 and abs(ys[1] - ys[2]) < 0.05:
            return
        rocky = not rivers and low == 'bed' and high == 'land' and land_height[[i, j]].mean() > 3.2
        faces[group] += [[ROCK if rocky else WALL, q[0], q[1], q[2]], [ROCK if rocky else WALL, q[0], q[2], q[3]]]

    for (i, j), both in sides.items():
        if len(both) < 2:
            continue
        s, t = both
        tops = [surface[s] or 'bed', surface[t] or 'bed']
        covered = [part[k] == TUBE for k in both]
        if any(covered) and not all(covered):
            other = tops[covered.index(False)]
            if other == 'road':
                wall('roof', i, j, 'ceiling', 'roof')
            else:
                # The side of the tunnel, seen from inside and, where the land is lower, from outside.
                wall('land', i, j, 'road', 'ceiling')
                wall('roof', i, j, 'ceiling', 'roof')
                wall('land', i, j, other, 'road')
        elif tops[0] != tops[1]:
            low, high = sorted(tops, key=lambda k: ('bed', 'road', 'land').index(k) if isinstance(k, str) else 0.5)
            wall('land', i, j, low, high)

    out = {
        # Null where there is none.
        'sea': None if rivers else round(-land['altitude'], 2),
        'kinds': KINDS,
        # x, either the height or how far above the road (by whether it is in `onRoad`), and z.
        'corners': [round(c[k], 1) for c in corners for k in (0, 2, 1)],
        'onRoad': [i for i, c in enumerate(corners) if len(c) == 4],
        # For each kind, three corners per triangle.
        **{group: [[i for face in made if face[0] == kind for i in face[1:]] for kind in range(len(KINDS))] for group, made in faces.items()},
        'tunnel': list(land.get('tunnel', ())),
    }
    path = ROOT / f'tracks/land/{name}.json'
    path.parent.mkdir(exist_ok=True)
    text = lambda values: json.dumps(values, separators=(',', ':'))
    path.write_text('{\n' + ',\n'.join(f'"{key}": {text(value)}' for key, value in out.items()) + '\n}\n')
    print({k: int((part == v).sum()) for k, v in dict(sea=SEA, land=LAND, way=WAY, pier=PIER, tube=TUBE).items()}, 'outline points', fixed)
    print(name, len(corners), 'corners', len(faces['land']) + len(faces['roof']), 'triangles', path.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    for wanted in sys.argv[1:] or LANDS:
        build(wanted)
