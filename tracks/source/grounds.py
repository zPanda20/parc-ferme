"""Builds tracks/grounds/<id>.json: the real buildings, roads, camping lanes, woods and ponds around a speedway,
from the same OpenStreetMap tiles as its roads. Run it again after build.py has changed the track.

    python3 grounds.py michigan-oval milwaukee-oval

Coordinates are the track's: metres east (x) and south (z) of the start line. The stands aren't in it:
they were measured, and are in client/src/race/trackside/speedways.ts.
"""
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

import build as builder
import geo
from circuits import CIRCUITS
from city import features, guess, joined, lap_of, polygons, ring_of, scattered

HERE = Path(__file__).parent
# How far from the lap things are kept (m), and how much of the map that takes (degrees).
GROUNDS = {
    'michigan-oval': {'reach': 430, 'edge': 0.007, 'trees': 13},
    'milwaukee-oval': {'reach': 330, 'edge': 0.005, 'trees': 11},
}
WIDTHS = {'major_road': 11, 'minor_road': 7.5}
SERVICE = 4.5
WOODS = {'wood', 'forest', 'scrub'}


def lines_of(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'LineString' and p.length > 1]


def build(track_id):
    c, circuit = GROUNDS[track_id], CIRCUITS[track_id]
    track = json.loads((HERE.parent / f'{track_id}.json').read_text())
    net = geo.Network(circuit['data'], circuit['box'], ('raceway',))
    oval = builder.oval({**circuit, 'id': track_id}, None, None)
    origin = oval[np.hypot(*(oval - circuit['start']).T).argmin()]

    def to_track(lon, lat):
        x, y = net.local.transform(lon, lat)
        return np.column_stack([x - origin[0], origin[1] - y])

    points, (left, right) = lap_of({**track, 'data': {'walls': {side: [[0, 1], [1, 1]] for side in ('left', 'right')}}})
    off = cKDTree(points).query((oval - origin) * [1, -1])[0].max()
    assert off < 3, f'the lap has moved {off:.1f} m on the map'
    lap = Polygon(points)
    west, south, east, north = circuit['box']
    e = c['edge']
    map_ = features((west - e, south - e * 0.7, east + e, north + e * 0.7), to_track)
    near = lap.buffer(c['reach'])
    strip = lap.exterior.buffer(16)

    buildings = []
    for (height,), g in joined([((t.get('height'),), g) for t, g in map_['buildings'] if t['kind'] == 'building']):
        if g.area < 40 or not g.intersects(near) or g.intersects(lap.exterior.buffer(9)):
            continue
        for p in polygons([shapely.simplify(g.buffer(-0.15, join_style='mitre'), 0.8)]):
            # A house gets a pitched roof, which needs four corners.
            house = p.area < 260
            if house:
                p = p.minimum_rotated_rectangle
            high = height or (guess(p.area, *p.centroid.coords[0]) if house or p.area < 900 else 9)
            buildings.append([round(high, 1), int(house), *ring_of(shapely.geometry.polygon.orient(p))])

    # On a speedway the roads run under or up to the track. They stop short of its walls.
    roads = []
    kinds = [('major_road', None), ('minor_road', False), ('minor_road', True)]
    drawn = strip
    for kind, service in kinds:
        width = SERVICE if service else WIDTHS[kind]
        found = [
            g for t, g in map_['roads']
            if t['kind'] == kind and t.get('kind_detail') != 'raceway'
            and (service is None or (t.get('kind_detail') == 'service') == service) and 'Line' in g.geom_type
        ]
        merged = shapely.line_merge(unary_union([p for g in found for p in lines_of(g)]))
        merged = merged.intersection(near).difference(drawn)
        kept = [g for g in lines_of(merged) if g.length > 20]
        drawn = unary_union([drawn, *(g.buffer(width / 2 + 1, cap_style='flat') for g in kept)])
        roads += [[width, int(bool(service)), *[round(v, 1) for p in shapely.simplify(g, 0.8).coords for v in p]] for g in kept]

    woods = unary_union([g.buffer(0.2) for t, g in map_['landuse'] if t['kind'] in WOODS])
    water = [g for g in polygons([unary_union([g.buffer(0.2) for t, g in map_['water'] if t['kind'] == 'water' and 'Polygon' in g.geom_type])]) if g.area > 1500 and g.intersects(near)]
    woods = woods.intersection(near).difference(unary_union([drawn, strip, *water]))
    trees = scattered(np.random.default_rng(3), woods, c['trees'], int(woods.area / c['trees'] ** 2)) if not woods.is_empty else []
    out = {
        'notes': 'Built by tracks/source/grounds.py from OpenStreetMap. (c) OpenStreetMap contributors, ODbL.',
        'buildings': sorted(buildings, key=lambda b: (b[2], b[3])),
        'roads': roads,
        'ponds': [ring_of(shapely.simplify(g, 3)) for g in water],
        'trees': [round(float(v), 1) for p in trees for v in p],
    }
    folder = HERE.parent / 'grounds'
    folder.mkdir(exist_ok=True)
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    for key in list(out)[1:]:
        text = text.replace(f',"{key}":', f',\n"{key}":', 1)
    (folder / f'{track_id}.json').write_text(text.replace('],[', '],\n[') + '\n')
    print(f"{track_id}: {len(buildings)} buildings ({sum(b[1] for b in buildings)} houses), {len(roads)} roads, {sum(LineString(np.reshape(r[2:], (-1, 2))).length for r in roads if r[1]) / 1000:.1f} km of service roads, {len(water)} ponds, {len(trees)} trees, {len(text) / 1000:.0f} kB")


if __name__ == '__main__':
    for track in sys.argv[1:] or GROUNDS:
        build(track)
