"""Builds tracks/grounds/<id>.json: the real buildings, roads, camping lanes, woods and ponds around a speedway,
from the same OpenStreetMap tiles as its roads. Run it again after build.py has changed the track.

    python3 grounds.py michigan-oval milwaukee-oval auto-club-oval chicagoland-oval kansas-oval dover-oval las-vegas-oval bristol-oval charlotte-oval talladega-oval homestead-oval pocono-oval

Where there is a <id>-seen.json beside this script, roads and trees that no racing camera shows are left out.
`--all` keeps them: do that before scripts/seen.mjs measures it again.

Auto Club Speedway is gone from the map, and there are warehouses on its land. Its buildings are found in the
laser survey of 2013 instead, and its roads are drawn by hand over that survey.

Coordinates are the track's: metres east (x) and south (z) of the start line. The stands aren't in it:
they were measured, and are in client/src/race/trackside/speedways.ts.
"""
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer
from scipy import ndimage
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
    # laser: the survey that gives the buildings their heights. stand: from, to and how far from the lap the main stand reaches (m).
    'chicagoland-oval': {'reach': 330, 'edge': 0.005, 'trees': 13, 'laser': 'USGS_LPC_IL_5County_WillCo_2014_LAS_2016', 'stand': (-262, 252, 90)},
    # above: a survey that doesn't tell roofs from trees. It gives heights to the buildings on the map, and single trees where nothing is built, no nearer
    # to each other than `trees`. halls: buildings the map doesn't have, as corners: from the aerial photo of 2021 (NAIP).
    # without: boxes (x, z, x, z) where the map's buildings and the survey's trees are left out. roads: the runways of the old airfield, and the road course.
    'talladega-oval': {
        'reach': 430,
        'edge': 0.004,
        'trees': 11,
        'above': 'AL_17Co_2_2020',
        'stand': (-960, 230, 62),
        'halls': [
            [(-77, -712), (-57, -712), (-57, -542), (-77, -542)],  # the long garage
            [(-65, -533), (-49, -533), (-49, -503), (-65, -503)],
            [(-22, -350), (45, -365), (62, -290), (-5, -274)],  # the Cup garage
            [(66, -374), (76, -375), (86, -330), (75, -327)],
            [(-65, -338), (-49, -342), (-45, -307), (-58, -305)],
            [(-18, -250), (-5, -254), (2, -220), (-10, -217)],
            [(-29, -204), (-12, -205), (12, -114), (-9, -110)],
            [(16, -186), (76, -201), (80, -185), (19, -172)],
            [(28, -150), (61, -157), (64, -144), (31, -137)],
        ],
        'without': [
            (-70, -385, 110, -100),  # the paddock, which has changed since the map was drawn
            (700, -450, 860, -70),  # suites where the back straight's stand was
            (780, -1380, 960, -980),  # parked buses, which look like trees from above
        ],
        'roads': [
            (32, 1, [(455, -770), (440, -400), (432, -60), (426, 330)]),
            (32, 1, [(285, 175), (410, 62)]),
            (32, 1, [(445, 32), (660, -160)]),
            (11, 0, [  # the road course in the infield
                (202, 98), (248, 92), (300, 77), (352, 42), (376, -48), (387, -295), (375, -355), (327, -422), (322, -610), (322, -700), (333, -772), (312, -817), (278, -840), (232, -841), (195, -817), (172, -738), (135, -700), (126, -625), (142, -460), (172, -408), (255, -385), (285, -332), (272, -235), (267, -55), (218, 12), (188, 35), (202, 98),
            ]),
            (32, 1, [(735, -225), (1070, -520), (800, -830), (560, -980)]),
        ],
    },
    'charlotte-oval': {'reach': 330, 'edge': 0.005, 'trees': 13, 'stand': (-420, 700, 75)},
    'kansas-oval': {'reach': 330, 'edge': 0.004, 'trees': 13, 'laser': 'KS_Statewide_B16_2018', 'roofs': (1,), 'stand': (-310, 370, 90)},
    # The bowl goes all the way round. own: cut out of the buildings here, because the game's code has them (the infield's).
    # The trees along the creek and those on the hill aren't on the map: they follow the aerial photo of 2025.
    'bristol-oval': {
        'reach': 330, 'edge': 0.0045, 'trees': 12, 'stand': (0, 844, 95),
        'own': [[(-190, -110), (0, -110), (50, 200), (-140, 200)]],
        'rows': [
            (15, [(-399, -283), (-275, -264), (-195, -240), (-97, -258), (-11, -277), (100, -277), (205, -264), (285, -228), (315, -136), (352, -87), (359, 48), (395, 109), (309, 158), (322, 244), (340, 324)]),
            (14, [(-269, -252), (-183, -231), (-97, -240), (-11, -264)]),
            (15, [(75, 269), (162, 281), (254, 330), (420, 361)]),
            (14, [(100, 281), (174, 299), (254, 345)]),
            (15, [(38, 287), (-35, 373), (-171, 465), (-300, 483), (-515, 416)]),
            (14, [(-399, -99), (-411, 11)]),
            (15, [(175, -447), (218, -367), (267, -282), (311, -239), (354, -153), (391, -85)]),
            (15, [(202, -457), (245, -377), (295, -291), (338, -248), (381, -163), (418, -95)]),
            (15, [(229, -467), (272, -387), (322, -301), (365, -258), (408, -172), (445, -105)]),
            (15, [(256, -476), (299, -397), (349, -311), (392, -268), (435, -182), (472, -115)]),
        ],
    },
    # The survey is from before most of the stands round the turns were taken down. It doesn't tell roofs from trees.
    # own: cut out of the buildings here, because the game's code has it (the casino's hotel).
    'dover-oval': {
        'reach': 420, 'edge': 0.006, 'trees': 13, 'laser': 'USGS_LPC_DE_Snds_2013_LAS_2015', 'roofs': (1,), 'stand': (-601, 660, 85),
        'own': [[(-354, 130), (-334, 127), (-324, 175), (-324, 185), (-337, 190), (-323, 272), (-328, 282), (-348, 283), (-358, 212), (-366, 175)]],
    },
    # infield: width of the other tracks on the map that are drawn too, and which they are.
    'las-vegas-oval': {
        'reach': 480,
        'edge': 0.004,
        'trees': 13,
        'laser': 'NV_ClarkCo_2_B22',
        'roofs': (1,),  # it doesn't tell buildings from other things above the ground
        'deepest': 10,  # the levels of the survey to read: about 2 points per m2, of 30
        'stand': (-448, 395, 108),
        'infield': (11, ('LVMS Road Course', 'Las Vegas half mile track')),
    },
    # laser: a whole address for a survey the USGS doesn't have, and crs: the coordinates it is in.
    # own: the garages, the media centre and the tall building at turn 1, which are in the game's code (homestead.ts).
    'homestead-oval': {
        'reach': 170,
        'edge': 0.004,
        'trees': 15,
        'laser': geo.NOAA_POINTS + 'geoid18/10338',  # Miami-Dade County, 2021
        'crs': 6346,
        'roofs': (1,),
        'deepest': 9,
        'stand': (-290, 330, 78),
        'infield': (7, ('Access Road',)),
        'roads': [  # the road course, from the aerial photo of 2025
            (13, 0, [
                (-242, 170), (-262, 200), (-283, 240), (-294, 275), (-286, 305), (-262, 334), (-230, 358), (-200, 373), (-172, 380), (-150, 372), (-141, 355), (-145, 328), (-158, 295), (-161, 275),
                (-153, 258), (-135, 250), (-95, 248), (-50, 241), (0, 221), (90, 176), (180, 131), (290, 74), (335, 57), (358, 60), (372, 78), (376, 110), (370, 168), (353, 206), (322, 230), (200, 281),
                (0, 362), (-160, 421), (-180, 432), (-187, 451), (-176, 468), (-150, 474), (-40, 474),
            ]),
            (12, 0, [(320, -100), (318, -62), (330, -45), (372, -22), (430, 0), (448, 16), (455, 42), (450, 130), (444, 165), (428, 200)]),
        ],
        'own': [
            [(-170, 130), (215, -62), (240, -65), (245, -38), (-145, 158)],
            [(15, 82), (55, 58), (72, 60), (88, 105), (62, 118), (30, 128), (12, 118)],
            [(-398, 145), (-370, 165), (-405, 255), (-450, 245)],
        ],
    },
    # infield: None are the roads of the three road courses that have no name on the map. open: no trees inside the lap.
    # own: the garages and the pit suites in the infield, and the long building behind the stand, which are in the game's code (pocono.ts).
    'pocono-oval': {
        'reach': 330,
        'edge': 0.005,
        'trees': 14,
        'above': 'PA_Northcentral_B5_2019',
        'stand': (-400, 355, 80),
        'infield': (10, (None, 'Pocono Raceway')),
        'open': True,
        'own': [
            [(-166, -214), (221, -57), (210, -30), (-177, -187)],
            [(-155, -140), (-60, -102), (-68, -83), (-162, -121)],
            [(11, -83), (43, -69), (31, -41), (-1, -54)],
            [(-283, -6), (66, 135), (60, 149), (-288, 8)],
        ],
    },
    # gone: nothing is taken from the map. roads: width, 1 for a service road, places. trees: rows of them, one every so many metres.
    'auto-club-oval': {
        'reach': 230,
        'edge': 0.004,
        'laser': 'USGS_LPC_CA_SanBernardinoCo_AreaA_2013_LAS_2018',
        'stand': (-520, 625, 70),
        'gone': True,
        'roads': [
            # The road course in the infield, then its other ways round.
            (14, 0, [
                (-560, -430), (-540, -448), (-510, -456), (-380, -456), (-362, -466), (-353, -488), (-345, -505), (-325, -514), (-300, -514), (-275, -508), (-250, -490), (-225, -465),
                (-205, -455), (200, -454), (240, -463), (275, -478), (320, -484), (400, -484), (440, -474), (470, -455), (486, -430), (482, -413), (462, -402), (330, -368), (290, -364),
                (268, -368), (250, -376), (0, -367), (-150, -360), (-260, -354), (-275, -370), (-285, -395), (-300, -405), (-340, -405), (-370, -390), (-410, -370), (-470, -363),
                (-490, -350), (-510, -332), (-535, -325), (-560, -334), (-575, -360), (-578, -385), (-572, -410), (-560, -430),
            ]),
            (13, 0, [
                (-548, -448), (-520, -480), (-470, -520), (-400, -538), (-340, -543), (380, -540), (440, -528), (500, -495), (535, -460), (555, -420), (565, -395), (568, -360),
                (562, -300), (545, -255), (510, -210), (485, -196), (474, -210), (482, -232), (525, -280), (530, -310),
            ]),
            (13, 0, [(488, -432), (515, -400), (530, -360), (530, -325), (515, -306), (390, -306)]),
            (11, 0, [(100, -485), (-215, -485)]),
            (11, 0, [(130, -485), (312, -485)]),
            (8, 0, [(-215, -510), (85, -512)]),
            (7, 0, [(132, -507), (360, -507), (378, -497), (382, -488)]),
            (14, 0, [(-215, -540), (-228, -528), (-234, -500), (-228, -472)]),
            (22, 0, [(120, -538), (113, -500), (123, -460)]),
            (12, 0, [(-131, -460), (-131, -562)]),
            (8, 0, [(-480, -458), (-420, -495), (-352, -512)]),
            (12, 0, [(-332, -410), (-318, -450)]),
            (12, 0, [(60, -330), (95, -345), (120, -364)]),
            (14, 0, [(170, -365), (215, -325), (240, -308)]),
            (12, 0, [(-495, -168), (-400, -326)]),
            # The kart track outside turn 4.
            (8, 0, [
                (-760, 60), (-766, 45), (-764, -55), (-765, -110), (-755, -125), (-737, -137), (-731, -160), (-765, -203), (-745, -217), (-727, -215), (-696, -190), (-696, -147), (-679, -107),
                (-690, -97), (-722, -86), (-718, -78), (-696, -72), (-672, -76), (-655, -79), (-646, -66), (-649, -24), (-675, 20), (-698, 62), (-687, 85), (-706, 102), (-727, 86),
                (-719, 60), (-672, -20), (-679, -42), (-700, -50), (-724, -42), (-738, -16), (-739, 60), (-748, 72), (-760, 60),
            ]),
            # The way in from the west, and the roads around it all.
            (13, 0, [(-550, -98), (-690, 150)]),
            (13, 0, [(-850, 148), (-700, 155), (-672, 170), (-650, 205), (-620, 222), (-590, 228), (530, 228), (590, 222), (650, 165), (670, 142), (850, 142)]),
            (9, 0, [(560, -40), (655, 115)]),
            (10, 0, [(752, -690), (752, -250)]),
            (9, 0, [(-520, -700), (850, -700)]),
        ],
        'rows': [
            (13, [(-564, -88), (-590, -18)]), (11, [(-625, 40), (-682, 134)]), (9, [(-636, 100), (-658, 130), (-662, 165), (-636, 205), (-600, 217), (-520, 218)]),
            (14, [(-500, 217), (580, 217)]), (14, [(-500, 240), (580, 240)]), (12, [(575, -35), (668, 112)]), (13, [(680, 132), (850, 132)]), (13, [(680, 152), (850, 152)]),
            (15, [(742, -650), (742, -270)]), (15, [(765, -650), (765, -270)]),
        ],
    },
}
SPARSE = 11  # the level of the point cloud to stop at: about two points per m2
WIDTHS = {'major_road': 11, 'minor_road': 7.5}
SERVICE = 4.5
WOODS = {'wood', 'forest', 'scrub'}


def lines_of(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'LineString' and p.length > 1]


def surveyed(track_id, c, circuit, to_track):
    """Outlines of the buildings in the laser survey, each with its height, and a function that gives the height of any outline (m)."""
    west, south, east, north = circuit['box']
    e = c['edge']
    survey, crs = c['laser'], c.get('crs', 3857)
    root = f"{survey if survey.startswith('https:') else geo.USGS_POINTS + survey}/"
    points = geo.class_points(
        geo.CACHE / circuit['data'] / 'roofs.npy', (west - e, south - e * 0.7, east + e, north + e * 0.7), root, crs, c.get('roofs', (6,)), c.get('deepest', 99)
    )
    ground = geo.class_points(
        geo.CACHE / circuit['data'] / 'floor.npy', (west - e, south - e * 0.7, east + e, north + e * 0.7), root, crs, (2, 8), c.get('deepest', 99)
    )
    placed = [np.column_stack([to_track(*Transformer.from_crs(crs, 4326, always_xy=True).transform(p[:, 0], p[:, 1])), p[:, 2]]) for p in (points, ground)]
    roofs, floor = placed
    near, floor_near = cKDTree(roofs[:, :2]), cKDTree(floor[:, :2])

    def height(p):
        x, z = p.representative_point().coords[0]
        reach = np.sqrt(p.area / np.pi)
        on = roofs[near.query_ball_point((x, z), reach), 2]
        beside = floor[floor_near.query([[a, b] for a, b in p.buffer(3).exterior.coords])[1], 2]
        return float(np.percentile(on, 75) - np.median(beside)) if len(on) > 20 else None

    if not c.get('gone'):  # the map has their outlines
        return [], height

    # Roofs as a picture of 1 m squares, without specks and masts.
    low = roofs[:, :2].min(0) - 5
    size = np.ceil(roofs[:, :2].max(0) - low).astype(int) + 5
    cells = np.zeros(size, bool)
    cells[tuple(np.floor(roofs[:, :2] - low).astype(int).T)] = True
    cells = ndimage.binary_opening(ndimage.binary_closing(cells, iterations=2), np.ones((5, 5)))
    labels, _ = ndimage.label(cells)
    shapes = []
    for i, where in enumerate(ndimage.find_objects(labels), 1):
        squares = np.argwhere(labels[where] == i) + [w.start for w in where] + low
        g = unary_union([shapely.box(x, z, x + 1, z + 1) for x, z in squares])
        box = g.minimum_rotated_rectangle
        # Nearly all of them are plain boxes.
        shapes += [box if g.area > 0.72 * box.area else p for p in polygons([shapely.simplify(g.buffer(1.5).buffer(-1.5), 2)])]
    return [(height(g), g) for g in shapes], height


def above_ground(track_id, c, circuit, to_track, cell=2):
    """How high things stand above the ground, in squares of `cell` metres: gives the height of any outline (m), and places of trees outside `built`."""
    west, south, east, north = circuit['box']
    e = c['edge']
    to = Transformer.from_crs(3857, 4326, always_xy=True)
    load = lambda file, kinds: geo.class_points(
        geo.CACHE / circuit['data'] / file, (west - e, south - e * 0.7, east + e, north + e * 0.7), f"{geo.USGS_POINTS}{c['above']}/", 3857, kinds, SPARSE
    )
    things, floor = ([np.column_stack([to_track(*to.transform(p[:, 0], p[:, 1])), p[:, 2]]) for p in (load('above.npy', (1,)), load('floor.npy', (2,)))])
    low = floor[:, :2].min(0)
    size = np.ceil((floor[:, :2].max(0) - low) / cell).astype(int) + 1
    square = lambda p: tuple(np.clip(np.floor((p - low) / cell).astype(int), 0, size - 1).T)
    base = np.full(size, np.inf)
    np.minimum.at(base, square(floor[:, :2]), floor[:, 2])
    base[np.isinf(base)] = np.nan
    i = ndimage.distance_transform_edt(np.isnan(base), return_distances=False, return_indices=True)
    base = base[tuple(i)]
    top = np.zeros(size)
    np.maximum.at(top, square(things[:, :2]), things[:, 2] - base[square(things[:, :2])])
    top[top > 45] = 0  # birds and masts

    def height(p):
        x0, z0, x1, z1 = p.bounds
        x, z = np.meshgrid(np.arange(x0 + 1, x1, cell), np.arange(z0 + 1, z1, cell))
        on = shapely.contains_xy(p, x, z)
        high = top[square(np.column_stack([x[on], z[on]]))]
        high = high[high > 2]
        return float(np.percentile(high, 60)) if len(high) > 3 else None

    def trees(built):
        apart = c['trees']
        x, z = (low + (np.argwhere(top > 4) + 0.5) * cell).T
        free = ~shapely.contains_xy(built, x, z)
        at = np.column_stack([x, z])[free]
        # The middle of what stands in each square of `apart` metres, if that is a good part of it.
        _, group, count = np.unique(np.floor(at / apart).astype(int), axis=0, return_inverse=True, return_counts=True)
        group = group.ravel()
        middle = np.column_stack([np.bincount(group, at[:, k]) / count for k in (0, 1)])
        middle += np.random.default_rng(3).uniform(-0.3 * apart, 0.3 * apart, middle.shape)  # woods don't stand in rows
        return middle[count > 0.3 * (apart / cell) ** 2]

    return height, trees


def in_view(seen, lap, roads, trees):
    """Only what a racing camera shows outside the lap: the roads with 20 m to spare, and the trees."""
    squares = lambda key, size: [shapely.box(x * size, z * size, (x + 1) * size, (z + 1) * size) for x, z in np.reshape(seen[key], (-1, 2))]
    low = unary_union([Polygon(lap.exterior), *squares('low', 20)]).buffer(20)
    kept = []
    for width, service, *line in roads:
        for piece in shapely.get_parts(LineString(np.reshape(line, (-1, 2))).intersection(low)):
            if piece.length > 15:
                kept.append([width, service, *(round(v, 1) for p in piece.coords for v in p)])
    high = unary_union([Polygon(lap.exterior), *squares('high', 10)])
    return kept, [p for p in trees if shapely.contains_xy(high, *p)]


def build(track_id):
    c, circuit = GROUNDS[track_id], CIRCUITS[track_id]
    track = json.loads((HERE.parent / f'{track_id}.json').read_text())
    net = geo.Network(circuit['data'], circuit['box'], circuit.get('kinds', () if 'trace' in circuit else ('raceway',)), circuit.get('trace', ()))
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
    gone = c.get('gone', False)
    map_ = {} if gone else features((west - e, south - e * 0.7, east + e, north + e * 0.7), to_track)
    mapped = [((t.get('height'),), g) for t, g in map_.get('buildings', []) if t['kind'] == 'building']
    found, height_of = surveyed(track_id, c, circuit, to_track) if 'laser' in c else ([], lambda p: None)
    trees_at = None
    without = unary_union([shapely.box(*b) for b in c.get('without', [])])
    if 'above' in c:
        height_of, trees_at = above_ground(track_id, c, circuit, to_track)
        mapped = [(t, g) for t, g in mapped if not g.centroid.intersects(without)]
        mapped += [((None,), Polygon(ring)) for ring in c.get('halls', [])]
    near = lap.buffer(c['reach'])
    strip = lap.exterior.buffer(16)

    # The stand itself, and what is under it.
    stand = shapely.Polygon()
    if 'stand' in c:
        first, last, deep = c['stand']
        along = points[np.arange(int(first // 2), int(last // 2)) % len(points)]
        stand = LineString(along).buffer(deep, cap_style='flat').difference(lap)

    own = unary_union([Polygon(ring).buffer(0.5) for ring in c.get('own', [])])
    buildings = []
    for (height,), g in [((h,), g) for h, g in found] if gone else joined(mapped):
        if g.area < 40 or not g.intersects(near) or g.intersects(lap.exterior.buffer(9)) or g.intersection(stand).area > g.area / 4:
            continue
        height = height or height_of(g)
        if height is not None and height < (2.4 if gone else 1):  # torn down since it was mapped, or before the survey
            continue
        g = g.difference(own)
        for p in polygons([shapely.simplify(g.buffer(-0.15, join_style='mitre'), 0.8)]):
            if p.area < 40:
                continue
            # A house gets a pitched roof, which needs four corners.
            house = p.area < 260 and not gone
            if house:
                p = p.minimum_rotated_rectangle
            high = height or (guess(p.area, *p.centroid.coords[0]) if house or p.area < 900 else 9)
            buildings.append([round(high, 1), int(house), *ring_of(shapely.geometry.polygon.orient(p))])

    # On a speedway the roads run under or up to the track. They stop short of its walls.
    roads = []
    kinds = [('major_road', None), ('minor_road', False), ('minor_road', True)]
    drawn = unary_union([strip, *(LineString(line).buffer(width / 2 + 1) for width, _, line in c.get('roads', []))])
    if 'infield' in c:
        width, names = c['infield']
        found = [p for t, g in map_['roads'] if t.get('name') in names and (t.get('name') or t.get('kind_detail') == 'raceway') for p in lines_of(g)]
        # The map may have the lap itself under the same name.
        kept = [g for g in lines_of(shapely.line_merge(unary_union(found).difference(lap.exterior.buffer(12)))) if g.length > 20]
        drawn = unary_union([drawn, *(g.buffer(width / 2 + 1, cap_style='flat') for g in kept)])
        roads += [[width, 0, *[round(v, 1) for p in shapely.simplify(g, 0.3).coords for v in p]] for g in kept]
    for kind, service in kinds:
        width = SERVICE if service else WIDTHS[kind]
        found = [
            g for t, g in map_.get('roads', [])
            if t['kind'] == kind and t.get('kind_detail') != 'raceway'
            and (service is None or (t.get('kind_detail') == 'service') == service) and 'Line' in g.geom_type
        ]
        merged = shapely.line_merge(unary_union([p for g in found for p in lines_of(g)]))
        merged = merged.intersection(near).difference(drawn)
        kept = [g for g in lines_of(merged) if g.length > 20]
        drawn = unary_union([drawn, *(g.buffer(width / 2 + 1, cap_style='flat') for g in kept)])
        roads += [[width, int(bool(service)), *[round(v, 1) for p in shapely.simplify(g, 0.8).coords for v in p]] for g in kept]

    roads += [[width, service, *[v for p in line for v in p]] for width, service, line in c.get('roads', [])]

    woods = unary_union([g.buffer(0.2) for t, g in map_.get('landuse', []) if t['kind'] in WOODS])
    water = [g for g in polygons([unary_union([g.buffer(0.2) for t, g in map_.get('water', []) if t['kind'] == 'water' and 'Polygon' in g.geom_type])]) if g.area > 1500 and g.intersects(near)]
    woods = woods.intersection(near).difference(unary_union([drawn, strip, *water]))
    trees = scattered(np.random.default_rng(3), woods, c['trees'], int(woods.area / c['trees'] ** 2)) if not woods.is_empty else []
    if trees_at:
        built = unary_union([drawn, strip, without, stand.buffer(25), *water, *(g.buffer(4) for _, g in mapped)])
        trees = [p for p in trees_at(built) if shapely.contains_xy(near, *p)]
    if c.get('open'):
        trees = [p for p in trees if not shapely.contains_xy(lap, *p)]
    for apart, row in c.get('rows', []):
        row = LineString(row)
        trees = [*trees, *(row.interpolate(d).coords[0] for d in np.arange(0, row.length, apart))]
    seen = HERE / f'{track_id}-seen.json'
    if seen.exists() and '--all' not in sys.argv:
        roads, trees = in_view(json.loads(seen.read_text()), lap, roads, trees)
    out = {
        'notes': 'Built by tracks/source/grounds.py from ' + ('the laser survey of the USGS, in the public domain.' if gone else 'OpenStreetMap. (c) OpenStreetMap contributors, ODbL.'),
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
    for track in [a for a in sys.argv[1:] if a != '--all'] or GROUNDS:
        build(track)
