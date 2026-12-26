"""Builds tracks/country/<id>.json for a circuit in a forest: every tree near the lap and the roof of the woods around it,
as a laser survey measured them, the fields and roads of OpenStreetMap, and the power lines of the French national map. Run it again after build.py.

    python3 woods.py dijon

Coordinates are the track's: metres east (x) and south (z) of the start line.
"""
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from scipy.ndimage import binary_erosion, distance_transform_edt, gaussian_filter, maximum_filter, uniform_filter
from shapely.geometry import LineString, Polygon, box

import geo
from circuits import CIRCUITS
from city import features

HERE = Path(__file__).parent
FORESTS = {
    'dijon': {
        'power': geo.ign_power_lines,
        'above': lambda area: geo.ign_lidar('dijon', area, above=True),
        'land': lambda area: geo.ign_lidar('dijon', area),
        'start': (-15.686, 313.85),  # where build.py puts the start line, in the metres of circuits.py
        # The rest is in metres along the start straight from the line, and right of it, read off the aerial photo.
        # Buildings, pylons and hedges that the survey sees too: trackside/dijonPits.ts draws what matters of them.
        'built': [
            (-262, 26, -5, 62), (2, 12, 31, 44), (97, 18, 112, 36), (76, 30, 90, 46), (-154, 76, -132, 88), (-86, 104, -60, 126), (74, 84, 86, 98),
            (-78, -40, 20, -22), (-150, -78, -104, -68), (-122, -122, -100, -104), (-94, -80, 106, -72), (60, -74, 76, -62), (110, -58, 142, -26),
            (226, -62, 276, -40), (400, -62, 450, -40), (-352, 60, -330, 74), (-346, 30, -324, 46), (-326, 155, -310, 200), (-374, -14, -366, 18), (222, -20, 232, 14)],
        # Bare gravel: car parks, and the quarry above La Bretelle.
        'gravel': [
            [(-118, -47), (26, -48), (30, -30), (30, -12), (-118, -12)],
            [(70, -57), (215, -52), (228, -32), (222, -27), (68, -27)],
            [(90, 57), (208, 58), (214, 82), (268, 78), (262, 104), (222, 124), (196, 135), (110, 122), (92, 98)],
            [(-10, 76), (60, 74), (56, 98), (12, 142), (-18, 154), (-52, 146), (-78, 128), (-58, 102)],
            [(236, 322), (268, 340), (268, 316), (304, 304), (302, 324), (286, 340), (286, 360), (258, 356)],
        ],
    }
}
MARGIN = 720  # how far the ground reaches past the lap (m)
STEP = 12  # between the points of the roof of the woods
LAND = 4  # of those between the points where the height of the land is given
NEAR = 200  # trees this near the lap count one by one, at the edge of a wood or on their own
INSIDE = 75  # and some of those inside a wood
MOST = 32  # taller than any tree there; pylons are higher
WIDTHS = {'raceway': 8, 'service': 4.5, 'unclassified': 6, 'residential': 5.5, 'secondary': 7, 'tertiary': 6.5, 'track': 3.5}


def build(track_id):
    c, circuit = FORESTS[track_id], CIRCUITS[track_id]
    track = json.loads((HERE.parent / f'{track_id}.json').read_text())
    net = geo.Network(circuit['data'], circuit['box'], (), [('', [(0, 0), (3, 0)])])
    sx, sy = c['start']
    points = np.array(track['paths']['main']['points'])
    lap = LineString([*points, points[0]])
    way = points[5] / np.hypot(*points[5])
    along = lambda pairs: [(u * way[0] - v * way[1], u * way[1] + v * way[0]) for u, v in pairs]
    x0, z0 = np.floor((points.min(0) - MARGIN) / STEP) * STEP
    x1, z1 = np.ceil((points.max(0) + MARGIN) / STEP) * STEP
    corners = np.array([net.lonlat(np.array([x + sx, sy - z])) for x in (x0, x1) for z in (z0, z1)])
    area = (*corners.min(0), *corners.max(0))

    # How high it is above the ground, every metre, without what people built.
    xs, zs = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(z0, z1) + 0.5)
    survey = c['above'](area)
    high = np.nan_to_num(np.concatenate([survey(*net.lonlat(np.stack([x + sx, sy - z], -1).reshape(-1, 2))) for x, z in zip(xs, zs)])).reshape(xs.shape)
    u, v = xs * way[0] + zs * way[1], zs * way[0] - xs * way[1]
    for a, b, d, e in c['built']:
        high[(u > a) & (u < d) & (v > b) & (v < e)] = 0
    high[maximum_filter(high > MOST, 25)] = 0

    # The roof of the woods, where they are closed: mean height of the crowns around each point.
    leaves = high > 4
    share = uniform_filter(leaves.astype(np.float32), STEP)
    mean = uniform_filter(np.where(leaves, high, 0), STEP) / np.maximum(share, 0.01)
    at = lambda grid: grid[STEP // 2 :: STEP, STEP // 2 :: STEP]
    middles = np.stack([at(xs), at(zs)], -1)
    away = shapely.distance(lap, shapely.points(middles))
    roof = np.where((at(share) > 0.42) & (away > 26), np.clip(at(mean), 5, 30), 0)

    # A tree for each crown that stands out from those around it.
    smooth = gaussian_filter(high, 1.1)
    tops = np.argwhere((smooth == maximum_filter(smooth, 7)) & (smooth > 3.2))
    places = np.stack([xs[tops[:, 0], tops[:, 1]], zs[tops[:, 0], tops[:, 1]]], -1)
    far = shapely.distance(lap, shapely.points(places))
    # Metres into the woods, as the game draws them: between points that all have a roof.
    closed = np.repeat(np.repeat(roof > 0, STEP, 0), STEP, 1)[: high.shape[0], : high.shape[1]]
    deep = distance_transform_edt(binary_erosion(closed, iterations=STEP // 2))[tops[:, 0], tops[:, 1]]
    luck = np.random.default_rng(7).random(len(tops))
    kept = np.where(deep < 4, far < NEAR, (far < INSIDE) & (luck < 0.35)) | ((deep < 4) & (far < 2 * NEAR) & (luck < 0.3))
    trees = np.column_stack([places, high[tops[:, 0], tops[:, 1]]])[kept]

    # The land, in metres above the start line, as in the track file.
    land = c['land'](area)
    height = lambda x, z: land(*net.lonlat(np.stack([x + sx, sy - z], -1)))
    grid = height(*np.moveaxis(middles[::LAND, ::LAND], -1, 0)) - height(*points[:1].T)

    map_ = features(area, lambda lon, lat: np.column_stack(net.local.transform(lon, lat)) * (1, -1) + (-sx, sy))
    ground = box(x0, z0, x1, z1)
    fields = np.zeros(roof.shape, int)
    flat = middles.reshape(-1, 2)
    kinds = [(t.get('kind'), g) for t, g in map_['landuse']]
    for i, (kind, g) in enumerate(kinds):
        if kind in ('farmland', 'meadow'):
            shapely.prepare(g)
            fields[shapely.contains_xy(g, *flat.T).reshape(fields.shape)] = 1 + i % 4 if kind == 'farmland' else 5
    roads = []
    for t, g in map_['roads']:
        kind = t.get('kind_detail')
        # The lap and the pit lane are drawn already.
        if kind not in WIDTHS or t.get('name') in ('Stand', 'Sortie des Stand'):
            continue
        for line in getattr(shapely.intersection(g, ground), 'geoms', [shapely.intersection(g, ground)]):
            if line.geom_type != 'LineString' or line.length < 8 or (kind == 'raceway' and line.within(lap.buffer(9))):
                continue
            roads.append({'kind': 'gravel' if kind == 'track' or 'Secours' in t.get('name', '') else 'tarmac', 'width': WIDTHS[kind],
                          'line': [[round(p, 1) for p in q] for q in line.simplify(0.4).coords]})
    power = []
    for lon, lat, tall in c['power'](area):
        x, y = net.local.transform(lon, lat)
        places = np.column_stack([x - sx, sy - y, tall])
        inside = np.flatnonzero((places[:, 0] > x0) & (places[:, 0] < x1) & (places[:, 1] > z0) & (places[:, 1] < z1))
        if len(inside):
            power.append(places[max(0, inside[0] - 1) : inside[-1] + 2])
    out = {
        'start': [int(x0 + STEP / 2), int(z0 + STEP / 2)],
        'step': STEP,
        # A letter for each point, row by row from the north: a is 1 m, and a dot is no wood.
        'roof': [''.join('.' if h == 0 else chr(96 + min(26, round(h))) for h in row) for row in roof],
        'land': [[round(float(h), 1) for h in row] for row in np.nan_to_num(grid, nan=np.nanmedian(grid))],
        'fields': [''.join('.' if f == 0 else str(f) for f in row) for row in fields],
        'gravel': [[[round(p, 1) for p in q] for q in along(ring)] for ring in c['gravel']],
        'roads': roads,
        # x, z and height of each pylon, for each line as far as the ground reaches, and one more.
        'power': [[[round(float(n), 1) for n in p] for p in line] for line in power],
        # x, z and height of each.
        'trees': [round(n) for tree in trees for n in tree],
    }
    path = HERE.parent / 'country' / f'{track_id}.json'
    path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    print(f'{track_id}: {len(trees)} trees of {len(tops)}, {(roof > 0).sum()} points of roof, {len(roads)} roads, {path.stat().st_size // 1000} kB')


if __name__ == '__main__':
    for name in sys.argv[1:]:
        build(name)
