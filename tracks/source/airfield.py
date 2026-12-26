"""Builds tracks/airfield/berlin.json: what lies around the old airport of Berlin Tempelhof. The city's buildings with
their real heights and the colour of their roofs, its streets, parks and cemeteries, the runways and paths, and trees.

    python3 airfield.py

- Streets, parks and paths: OpenStreetMap, from the same tiles as the roads of the other circuits.
- Buildings: Berlin's "Gebäudehöhen" of 2022 (outlines from the land register, heights from its laser survey), and
  OpenStreetMap's where that has none. Roofs: the city's aerial photo of April 2023.
- Runways, taxiway and yards: traced on that photo. Where single trees stand in woods and streets is our own.

Coordinates are metres east and south of the start line, for both ways round: they share it.
"""
import io
import json
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from pyproj import CRS, Transformer
from scipy.cluster.vq import kmeans2
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union

import geo
from city import features, polygons
from circuits import CIRCUITS

HERE = Path(__file__).parent
CITY = 'https://gdi.berlin.de/services/'
#: West, south, east, north, in metres around the airfield (the frame that circuits.py traces Berlin in).
AREA = (-1180, -930, 1050, 1230)
LOCAL = CRS.from_proj4('+proj=tmerc +lat_0=52.478 +lon_0=13.397 +k=1 +ellps=WGS84')
#: The terminal and its head building, which tempelhof.ts builds by hand: no city there. They lie on an arc: its middle,
#: then inner and outer radius, and from which angle to which.
MIDDLE, TERMINAL, HEAD = (-30.6, -59.7), (585, 668, 73.4, 184.5), (660, 778, 123.4, 140.8)
#: Traced on the photo: lines with a width, then areas.
CONCRETE = [
    (33, [(-356, -72), (-410, -180), (-452, -276), (-476, -360), (-482, -480), (-470, -576), (-440, -660), (-386, -744), (-350, -792)]),
    (27, [(-356, -72), (-308, 24), (-248, 120), (-176, 180), (-80, 218), (4, 228), (160, 214), (340, 186), (496, 162), (616, 138), (724, 96), (820, 30), (892, -42), (976, -114), (1084, -174), (1204, -204)]),
]
ASPHALT = [
    (42, [(-638, -422), (1300, -324)]),
    (44, [(-542, -822), (1300, -802)]),
    (0, [(-560, -108), (-386, -102), (-464, -276), (-482, -384), (-596, -384), (-620, -276), (-572, -228), (-554, -132)]),
    (0, [(-536, -504), (-488, -480), (-464, -600), (-392, -744), (-356, -792), (-512, -792), (-500, -672), (-536, -576)]),
]
#: The yard with the container homes. Its fence is the apron's edge.
YARD = [(-104, 338), (28, 338), (40, 332), (132, 440), (388, 432), (352, 240), (328, 204), (4, 240), (-98, 252)]
GREEN = {'park', 'garden', 'grass', 'grassland', 'scrub', 'wood', 'forest', 'recreation_ground', 'pitch', 'playground', 'cemetery', 'allotments', 'meadow', 'dog_park'}
#: Trees for each hectare.
THICK = {'cemetery': 22, 'wood': 48, 'forest': 48, 'scrub': 16, 'allotments': 14, 'park': 7, 'garden': 7}
STREETS = {'major_road': 15, 'minor_road': 7.5, 'path': 3, 'highway': 20}
PALETTE = 14
#: Painted run-off on the apron, traced on the photo: colour, then corners. The road is cut out of it.
PAINT = [
    ('#eceeed', [(-552, 17), (-547, 17), (-525, -5), (-520, -2), (-513, -6), (-508, -14), (-506, -21), (-508, -29), (-514, -35), (-522, -39.5), (-532, -39.5), (-542, -35), (-549, -28), (-552, -19), (-553, -8)]),
    ('#eceeed', [(-317, 384), (-309, 390), (-300, 395), (-288, 398), (-276, 398), (-267, 393), (-262, 385), (-263, 378), (-270, 371), (-284, 367.5), (-300, 369), (-307, 373)]),
    ('#eceeed', [(-24, 446), (-12, 440), (-3, 432), (0, 427.5), (-32, 400)]),
    ('#1c5fc0', [(-402, 170), (-425, 141), (-395.5, 115.5), (-370, 142), (-385, 160)]),
    ('#1c5fc0', [(8, 457.5), (16, 457), (24, 452.5), (30, 444), (32.5, 434), (30.5, 424), (24, 414), (16, 409), (12, 405), (20, 408), (28, 415), (34, 424), (36, 434), (33.5, 445.5), (27, 455), (17, 460), (8, 460)]),
]
#: Buildings nearer than this to the lap keep more of their corners (m).
NEAR = 420


def download(name, url):
    saved = geo.CACHE / name
    if not saved.exists():
        geo.CACHE.mkdir(exist_ok=True)
        saved.write_bytes(geo.fetch(url))
    return saved.read_bytes()


def city_buildings(to_local, west, south):
    """[(outline, height)] from the city. Its grid is metres too, turned a little."""
    corners = np.array(to_local.transform([AREA[0], AREA[2], AREA[0], AREA[2]], [AREA[1], AREA[1], AREA[3], AREA[3]], direction='INVERSE'))
    x0, y0, x1, y1 = corners[0].min(), corners[1].min(), corners[0].max(), corners[1].max()
    url = f'{CITY}wfs/ua_gebaeudehoehen?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ua_gebaeudehoehen:gebaeudehoehen&SRSNAME=EPSG:25833&BBOX={x0},{y0},{x1},{y1},EPSG:25833&OUTPUTFORMAT=application/json'
    placed = lambda xy: np.column_stack(to_local.transform(xy[:, 0], xy[:, 1]))
    found = json.loads(download('berlin-building-heights.json', url))['features']
    return [(shapely.make_valid(shapely.transform(shapely.force_2d(shape(f['geometry'])), placed)), f['properties']['hoehe'] or 4) for f in found]


def photo(to_local, res=1.2):
    """The aerial photo, and the pixel of a place."""
    (x0, x1), (y0, y1) = to_local.transform([AREA[0], AREA[2]], [AREA[1], AREA[3]], direction='INVERSE')
    x0, y0, x1, y1 = x0 - 60, y0 - 60, x1 + 60, y1 + 60
    wide, high = round((x1 - x0) / res), round((y1 - y0) / res)
    url = f'{CITY}wms/truedop_2023?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=truedop_2023&STYLES=&CRS=EPSG:25833&BBOX={x0},{y0},{x1},{y1}&WIDTH={wide}&HEIGHT={high}&FORMAT=image/jpeg'
    picture = np.asarray(Image.open(io.BytesIO(download('berlin-photo.jpg', url))).convert('RGB'))

    def colour_at(x, y):
        a, b = to_local.transform(x, y, direction='INVERSE')
        rows = np.clip(((y1 - np.asarray(b)) / res).astype(int), 0, high - 1)
        return picture[rows, np.clip(((np.asarray(a) - x0) / res).astype(int), 0, wide - 1)]

    return colour_at


def arc(inner, outer, start, end):
    turn = np.radians(np.linspace(start, end, 60))
    ring = lambda r: np.column_stack([MIDDLE[0] + r * np.cos(turn), MIDDLE[1] + r * np.sin(turn)])
    return Polygon([*ring(inner), *ring(outer)[::-1]])


def drawn(places):
    return unary_union([LineString(p).buffer(wide / 2, cap_style='flat') if wide else Polygon(p) for wide, p in places])


def build():
    circuit = CIRCUITS['berlin']
    area = box(*AREA)
    apron = Polygon(circuit['apron']).buffer(0)
    track = json.loads((HERE.parent / 'berlin.json').read_text())
    start = np.array([min(p[0] for p in circuit['apron']) - min(p[0] for p in track['data']['apron']),
                      max(p[1] for p in circuit['apron']) + min(p[1] for p in track['data']['apron'])])

    from_map, from_city = Transformer.from_crs(4326, LOCAL, always_xy=True), Transformer.from_crs(25833, LOCAL, always_xy=True)
    lon, lat = from_map.transform([AREA[0], AREA[2]], [AREA[1], AREA[3]], direction='INVERSE')
    layers = features((lon[0] - .002, lat[0] - .002, lon[1] + .002, lat[1] + .002), lambda a, b: np.column_stack(from_map.transform(a, b)))

    # The ground, painted from the top down: each kind gets what the ones before it left over.
    terminal = arc(*TERMINAL)
    by_kind = {}
    for tags, g in layers['landuse']:
        by_kind.setdefault(tags['kind'], []).append(g)
    lines = {}
    for tags, g in layers['roads']:
        if tags.get('kind') in STREETS and tags.get('kind_detail') not in ('sidewalk', 'crossing', 'steps', 'corridor'):
            lines.setdefault(tags['kind'], []).append(g)
    roads = {kind: unary_union([g.buffer(STREETS[kind] / 2, cap_style='flat') for g in shapes]) for kind, shapes in lines.items()}
    pitches = unary_union(by_kind.get('pitch', []))
    # The old airfield is the meadow inside its fence: south of the apron, nothing is built.
    green = unary_union([unary_union(shapes) for kind, shapes in by_kind.items() if kind in GREEN])
    field = Polygon([(-640, -900), (1300, -900), (1300, -150), (620, 160), (390, 440), (130, 440), (0, 200), (-300, -70), (-560, -110)])
    woods = unary_union([unary_union(by_kind.get(kind, [])) for kind in ('cemetery', 'wood', 'forest')])
    kinds = {
        # The taxiway runs along the apron. No grass grows in between.
        'concrete': unary_union([drawn(CONCRETE), unary_union([drawn(CONCRETE), apron]).buffer(40).buffer(-40).intersection(box(-372, -90, 30, 260))]),
        'asphalt': unary_union([drawn(ASPHALT), Polygon(YARD)]),
        'street': unary_union([roads[k] for k in ('major_road', 'minor_road', 'highway') if k in roads]).difference(field.buffer(-5)),
        'path': roads['path'].intersection(unary_union([field, green])),
        'pitch': pitches.difference(field),
        'wood': woods.difference(field),
        'city': area.difference(unary_union([green, field])),
    }
    left, ground = area.difference(apron), {}
    for kind, shapes in kinds.items():
        mine = polygons([shapely.make_valid(shapes.intersection(left).buffer(0)).simplify(.5 if kind == 'concrete' else 1.2)])
        ground[kind] = [g for g in mine if g.area > (12 if kind == 'path' else 60)]
        left = left.difference(shapes.buffer(0.05))

    # Buildings. Those that touch and are about as high become one.
    clear = unary_union([apron.buffer(1), terminal, arc(*HEAD), Point(157, 516).buffer(24)])
    known = city_buildings(from_city, AREA[0], AREA[1])
    covered = unary_union([g for g, _ in known]).buffer(1)
    known += [(g, t.get('height', 4)) for t, g in layers['buildings'] if t.get('kind') == 'building' and not g.is_empty and g.intersection(covered).area < g.area / 5]
    yard, lap = Polygon(YARD), shapely.LineString([(x + start[0], start[1] - z) for x, z in track['paths']['main']['points']])
    levels = {}
    for g, high in known:
        for part in polygons([g]):
            if part.area > 12 and area.contains(part) and not part.intersects(clear):
                levels.setdefault((round(high / 4), part.within(yard)), []).append((part, high))
    colour_at = photo(from_city)
    buildings = []
    for (_, home), parts in levels.items():
        tree = shapely.STRtree([p for p, _ in parts])
        for g in polygons([unary_union([p.buffer(.4, join_style='mitre') for p, _ in parts])]):
            away = g.distance(lap)
            shapes = polygons([Polygon(g.exterior, [r for r in g.interiors if Polygon(r).area > 150]).buffer(-.4, join_style='mitre').simplify(1 if away < NEAR else 2.2)])
            for p in shapes:
                if p.area < (40 if home else 70 if away < NEAR else 130):
                    continue
                inside = [parts[i] for i in tree.query(p, 'intersects')]
                high = 3 if home else np.average([h for _, h in inside], weights=[q.area for q, _ in inside])
                spots = p.buffer(-1.5) if not p.buffer(-1.5).is_empty else p
                x0, y0, x1, y1 = spots.bounds
                x, y = (v.ravel() for v in np.meshgrid(np.arange(x0, x1 + 1, 2), np.arange(y0, y1 + 1, 2)))
                hit = shapely.contains_xy(spots, x, y)
                seen = np.median(colour_at(x[hit], y[hit]), axis=0) if hit.any() else np.array([140, 140, 138])
                buildings.append((p, high, seen, away))
    np.random.seed(3)
    paints, which = kmeans2(np.array([b[2] for b in buildings], float), PALETTE, minit='++', seed=3)

    # Trees: along the big streets, and as many in each park as such a place has.
    rng = np.random.default_rng(4)
    closed = unary_union([b[0].buffer(2.5) for b in buildings] + [clear, kinds['concrete'].buffer(8), kinds['asphalt'].buffer(8), kinds['street'].buffer(1), pitches.buffer(1)])
    shapely.prepare(closed)
    trees = []

    def plant(x, y):
        fine = ~shapely.contains_xy(closed, x, y) & shapely.contains_xy(area, x, y)
        trees.extend(zip(x[fine], y[fine]))

    done = Polygon()
    for kind, many in sorted(THICK.items(), key=lambda kv: -kv[1]):
        for g in polygons([unary_union(by_kind.get(kind, [])).intersection(area).difference(done)]):
            x0, y0, x1, y1 = g.bounds
            count = rng.poisson((x1 - x0) * (y1 - y0) / 1e4 * many * (.3 if g.representative_point().within(field) else 1))
            x, y = rng.uniform(x0, x1, count), rng.uniform(y0, y1, count)
            hit = shapely.contains_xy(g, x, y)
            plant(x[hit], y[hit])
        done = done.union(unary_union(by_kind.get(kind, [])))
    for g in lines['major_road']:
        for line in getattr(g, 'geoms', [g]):
            for s in np.arange(6, line.length, 17):
                (x, y), (a, b) = line.interpolate(s).coords[0], line.interpolate(s + .5).coords[0]
                way = np.array([a - x, b - y]) / (np.hypot(a - x, b - y) or 1)
                side = rng.choice([-1, 1]) * 10.5
                plant(np.array([x - way[1] * side]), np.array([y + way[0] * side]))

    # The painted run-off, without the road and the pit lane.
    def road(path, more):
        points, wide = np.array(path['points'], float), path['width']
        if path['closed']:
            points = np.vstack([points, points[:1]])
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(points, axis=0).T))]
        half = np.interp(along, *np.array(path['widths'], float).T) / 2 if 'widths' in path else np.full(len(along), wide / 2)
        points = np.column_stack([points[:, 0] + start[0], start[1] - points[:, 1]])
        return unary_union([unary_union([Point(p).buffer(a + more), Point(q).buffer(b + more)]).convex_hull for p, q, a, b in zip(points, points[1:], half, half[1:])])

    driven = unary_union([road(path, .05) for path in track['paths'].values()])
    paint = [(colour, g) for colour, ring in PAINT for g in polygons([shapely.make_valid(Polygon(ring)).difference(driven).simplify(.1)]) if g.area > 3]

    place = lambda xy: [round(float(v), 1) for x, y in xy for v in (x - start[0], start[1] - y)]
    ring = lambda r: place(list(r.coords)[:-1])
    out = {
        # Kind of ground: polygons, each its outline and then its holes, as x, z of each corner.
        'ground': {kind: [[ring(g.exterior), *(ring(r) for r in g.interiors if Polygon(r).area > 25)] for g in shapes] for kind, shapes in ground.items()},
        'paint': [[colour, ring(g.exterior), *(ring(r) for r in g.interiors)] for colour, g in paint],
        'roofs': ['#%02x%02x%02x' % tuple(int(v) for v in np.clip(p, 0, 255)) for p in paints],
        # Height (m), number of its roof's colour, windows (0 to 2), then its outline and its courtyards.
        'buildings': [[round(float(high), 1), int(c), 2 if away < NEAR else 1, ring(p.exterior), *(ring(r) for r in p.interiors)] for (p, high, _, away), c in zip(buildings, which)],
        'trees': [v for x, y in trees for v in (round(float(x - start[0])), round(float(start[1] - y)))],
    }
    path = HERE.parent / 'airfield' / 'berlin.json'
    path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    corners = sum(len(r) // 2 for b in out['buildings'] for r in b[3:])
    print([(c, round(g.area)) for c, g in paint])
    print(f"{path.name}: {len(out['buildings'])} buildings ({corners * 3} triangles), {len(trees)} trees, {path.stat().st_size // 1024} KB,", {k: len(v) for k, v in ground.items()}, out['roofs'])


if __name__ == '__main__':
    build()
