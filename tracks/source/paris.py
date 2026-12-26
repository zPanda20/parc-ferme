"""What stands around the Paris circuit, from the maps and the laser survey of the French mapping agency (IGN: BD TOPO and LiDAR HD, Licence
Ouverte 2.0) and from OpenStreetMap. city.py calls surroundings(), and writes what it gives to tracks/city/paris.json.

Places in this file are metres east and south of CORNER on the French national grid (EPSG:2154). What it gives is in the track's coordinates.
"""
import json
import urllib.parse

import numpy as np
import shapely
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, maximum_filter
from shapely.geometry import LineString, Point, Polygon, box as rectangle, shape
from shapely.ops import unary_union

import geo

CORNER = (649037, 6862997)
AREA = (2.2985, 48.8475, 2.3265, 48.8685)
# Les Invalides: a place on each of its buildings, and how high the gutters and the ridges of their roofs are (m above the ground, in the
# survey). The church and the dome are drawn by hand in client/src/race/trackside/paris.ts.
WINGS = {'royal': ((580, 895), 13, 24), 'infirmary west': ((470, 1068), 8, 11), 'infirmary east': ((640, 1068), 8, 11), 'south': ((640, 1180), 7, 10.5)}
CHURCH = [(525, 1050), (520, 1095), (520, 1110)]
# Its dry moat, as middle lines, read off the survey of the ground: [width, points...]. 3 m deep in the north, 2 m in the south.
MOAT = [
    [9, (417, 873), (425, 860), (438, 851), (445, 760), (505, 755), (505, 748), (546, 751)],
    [9, (558, 753), (597, 756), (597, 762), (655, 777), (648, 870), (659, 880), (663, 895)],
    [6, (362, 1216), (476, 1224)],
    [6, (478, 1213), (546, 1219)],
    [6, (547, 1231), (647, 1238), (659, 1226), (663, 1195), (660, 1163)],
]
# Also drawn by hand.
PALAIS = (470, -125)
# Houses this near to the lap keep their own height. Farther off, a block has one.
REACH = 950
STOREYS = (11, 27)


def wfs(kind, area):
    """Features of BD TOPO: [(properties, shape in lon, lat)]."""
    out, start = [], 0
    while True:
        name = geo.CACHE / 'paris' / f'bdtopo_{kind}_{start}.json'
        if not name.exists():
            name.parent.mkdir(parents=True, exist_ok=True)
            name.write_bytes(geo.fetch('https://data.geopf.fr/wfs/ows?' + urllib.parse.urlencode({
                'SERVICE': 'WFS', 'VERSION': '2.0.0', 'REQUEST': 'GetFeature', 'TYPENAMES': f'BDTOPO_V3:{kind}', 'OUTPUTFORMAT': 'application/json',
                'SRSNAME': 'EPSG:4326', 'BBOX': ','.join(map(str, area)) + ',CRS:84', 'COUNT': 5000, 'STARTINDEX': start,
            })))
        found = json.loads(name.read_text())['features']
        out += [(f['properties'], shapely.force_2d(shape(f['geometry']))) for f in found]
        start += len(found)
        if len(found) < 5000:
            return out


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]


def flat(coords):
    return [round(float(v), 1) for p in list(coords)[:-1] for v in p]


def rings(p):
    p = shapely.geometry.polygon.orient(p)
    return [flat(p.exterior.coords), *(flat(r.coords) for r in p.interiors)]


def palace(g, gutter, ridge):
    """A building with wings around courtyards under steep roofs: its walls (the outline, then the yards), its ridges, and how far those are from the walls (m)."""
    g = max(polygons(shapely.simplify(g.buffer(0.8, join_style='mitre').buffer(-0.8, join_style='mitre'), 0.9)), key=lambda p: p.area)
    # The ridges run all the way round every yard.
    deep = 6.2
    while len(polygons(top := g.buffer(-deep, join_style='mitre', mitre_limit=2))) != 1 or len(top.interiors) != len(g.interiors):
        deep -= 0.2
    return {'gutter': gutter, 'ridge': ridge, 'deep': round(deep, 1), 'walls': rings(g), 'top': rings(shapely.simplify(top, 0.4))}


def crowns(above, to_grid, near, built):
    """Trees: x, y, height of the highest points of the survey that aren't on a building, a crown's width apart."""
    x0, y0, x1, y1 = (int(v) for v in near.bounds)
    xs, ys = np.meshgrid(np.arange(x0, x1, 1.0), np.arange(y0, y1, 1.0))
    high = np.nan_to_num(above(*to_grid(xs, ys)))
    high[shapely.contains_xy(built, xs, ys) | ~shapely.contains_xy(near, xs, ys)] = 0
    soft = gaussian_filter(high, 1.4)
    peak = (soft == maximum_filter(soft, 7)) & (soft > 3.5)
    return np.column_stack([xs[peak], ys[peak], maximum_filter(high, 3)[peak]])


def surroundings(to_track, lap, osm, clear):
    """@param osm features of the same area in the track's coordinates, @param clear where nothing may stand"""
    inverse, forward = Transformer.from_crs(2154, 4326, always_xy=True), Transformer.from_crs(4326, 2154, always_xy=True)
    to_grid = lambda x, y: inverse.transform(CORNER[0] + np.asarray(x, float), CORNER[1] - np.asarray(y, float))
    place = lambda points: to_track(*to_grid(*np.array(points, float).T))
    placed = lambda g: shapely.transform(g, lambda c: to_track(*to_grid(*c.T)))

    def here(g):
        def move(c):
            x, y = forward.transform(*c.T)
            return np.column_stack([x - CORNER[0], CORNER[1] - y])
        return shapely.transform(g, move).buffer(0)

    above = geo.ign_lidar('paris', AREA, above=True)
    houses = [(p, here(g)) for p, g in wfs('batiment', AREA)]
    at = lambda place_: max((g for _, g in houses if g.contains(Point(place_))), key=lambda g: g.area)
    # The map has the two halves of a wing as buildings of their own in places.
    wings = {name: at(p) for name, (p, _, _) in WINGS.items()}
    own = [*wings.values(), *(at(p) for p in CHURCH), at(PALAIS)]
    hands = unary_union(own).buffer(1)
    built = unary_union([g for _, g in houses])

    blocks = {0: [], 1: [], 2: []}
    for p, g in houses:
        if p['construction_legere'] or g.area < 40 or g.intersection(hands).area > 0.5 * g.area:
            continue
        height = p['hauteur']
        if not height:
            q = g.representative_point()
            height = float(np.nanmax([np.nan_to_num(above(*to_grid([q.x], [q.y]))[0]), 6]))
        blocks[int(np.searchsorted(STOREYS, height))].append((height, g))
    buildings, whole = [], []
    for kind, found in blocks.items():
        tree = shapely.STRtree([g for _, g in found])
        for block in polygons(unary_union([g.buffer(0.4, join_style='mitre') for _, g in found])):
            mine = [found[i] for i in tree.query(block) if found[i][1].intersects(block)]
            area = sum(g.area for _, g in mine)
            # Low ones in the courtyards of others are left out, and so are those far away.
            whole.append(block)
            shape_ = placed(block.buffer(-0.4, join_style='mitre'))
            if shape_.is_empty or shape_.distance(lap) > REACH or (kind == 0 and (area < 160 or shape_.distance(lap) > 260)):
                continue
            buildings.append(({'kind': 'building', 'height': round(sum(h * g.area for h, g in mine) / area, 1)}, shape_))

    palaces = [palace(placed(wings[name]), gutter, ridge) for name, (_, gutter, ridge) in WINGS.items()]
    moat = unary_union([placed(LineString(line).buffer(width / 2, cap_style='flat', join_style='mitre')) for width, *line in MOAT]).difference(clear)

    frame = lap.buffer(330)
    streets = clear.buffer(1)
    trees = crowns(above, to_grid, unary_union([rectangle(150, 250, 960, 1560)]), unary_union([built.buffer(1.5), hands.buffer(4), *(q.buffer(-1) for q in whole)]))
    spots = place(trees[:, :2])
    fits = shapely.contains_xy(frame, *spots.T) & ~shapely.contains_xy(unary_union([streets, moat.buffer(1)]), *spots.T)
    lawn = unary_union([g.buffer(0.1) for t, g in osm['landuse'] if t['kind'] in ('grass', 'garden')]).intersection(frame)
    solid = unary_union([clear.buffer(1.5), moat.buffer(0.5), placed(built.buffer(0.5))])
    lawn = shapely.simplify(lawn.difference(solid).buffer(-0.6).buffer(0.6), 0.7)
    x0, z0, x1, z1 = lap.bounds
    seine = max((here(g) for p, g in wfs('surface_hydrographique', AREA)), key=lambda g: g.area)
    seine = shapely.simplify(placed(seine), 2).intersection(rectangle(x0 - 1100, z0 - 1100, x1 + 1100, z1))
    return buildings, {
        'palaces': palaces,
        'landmarks': {name: rings(max(polygons(shapely.simplify(placed(at(p)), 0.8)), key=lambda q: q.area))[0] for name, p in zip(('nave', 'church', 'dome', 'grand palais'), (*CHURCH, PALAIS))},
        'moat': [rings(p)[0] for p in polygons(shapely.simplify(moat, 0.3))],
        'river': rings(max(polygons(seine), key=lambda p: p.area))[0],
        'lawns': [rings(p) for p in polygons(lawn) if p.area > 12],
    }, [(*p, h) for p, h in zip(spots[fits], trees[fits, 2])]
