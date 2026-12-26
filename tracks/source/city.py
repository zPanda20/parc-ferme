"""Builds tracks/city/<id>.json: the buildings, streets, water, beach and parks around a street circuit,
from the same OpenStreetMap tiles as the roads. Run it again after build.py has changed the track.

    python3 city.py surfers-paradise

Coordinates are the track's: metres east (x) and south (z) of the start line.
"""
import base64
import gzip
import json
import math
import sys
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import shapely
from pyproj import Transformer
from scipy.ndimage import distance_transform_edt, grey_closing, uniform_filter, zoom
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box as rectangle, shape
from shapely.ops import unary_union

import geo
import paris
from build import LAND, NOT_THE_LAP, between, smooth
from circuits import CIRCUITS

HERE = Path(__file__).parent
LANDMARKS = {
    'aquarium': [(-118.19696, 33.76216)],
    'hyatt': [(-118.19115, 33.76352), (-118.19072, 33.76320)],
    'convention centre': [(-118.19126, 33.76464), (-118.19018, 33.76446)],
    'villa riviera': [(-118.18276, 33.76591)],
}
DRAWN = [
    (12, [(-118.19176, 33.76214)]),
    (62, [(-118.18837, 33.76409)]),
    (44, [(-118.18940, 33.76525)]),
    (16, [(-118.19204, 33.75988)]),
    (6, [(-118.19411, 33.76024)]),
    (16, [(-118.19359, 33.76390)]),
    (11, [(-118.19018, 33.76160), (-118.19019, 33.76081), (-118.19110, 33.76057), (-118.19169, 33.76043), (-118.19185, 33.76007)]),
    (22, [(-118.19109, 33.75336), (-118.18828, 33.75235)]),
]
FOOTBRIDGES = [
    [(-118.19504, 33.76373), (-118.19439, 33.76471)],
    [(-118.19168, 33.76378), (-118.19168, 33.76218)],
]
FORTS = {
    'kasbah le mirage': (9.5, (-7.98487, 31.58653)),
    'menara 1': (11, (-7.98729, 31.58738)),
    'menara 2': (11, (-7.98703, 31.58702)),
    'menara 3': (13, (-7.98592, 31.58811), (-7.98666, 31.58829)),
    'menara 4': (11, (-7.98571, 31.58766)),
    'cesar': (13, (-7.98513, 31.58887)),
}
CITIES = {
    'surfers-paradise': {
        # The map area, as west, south, east, north.
        'area': (153.398, -28.030, 153.445, -27.945),
        # Beyond this from the lap (m) only towers stand, at least this high (m).
        'reach': 600,
        'towers': 40,
        # The ground is drawn this far past the lap (m).
        'margin': 900,
    },
    'long-beach': {
        'area': (-118.212, 33.750, -118.170, 33.778),
        'reach': 600,
        'towers': 40,
        'margin': 900,
        'highways': True,
        # Streets are seen to go on right behind the barriers: the game cuts them off there.
        'through': True,
        # The harbour is to the south, not a sea with a beach to the east.
        'sea': 'south',
        # Drawn by hand in client/src/race/trackside/longBeach.ts: a place inside each, as longitude and latitude.
        'landmarks': LANDMARKS,
        # Those without an outline: a line through each, and how far they reach from it (m).
        'drawn': DRAWN,
        # No palms or trees grow through these.
        'footbridges': FOOTBRIDGES,
        # Boats lie along the docks this near the lap (m), so many at most.
        'marina': (400, 420),
    },
    # Burke Lakefront Airport, with downtown behind it.
    'cleveland': {
        'area': (-81.715, 41.490, -81.655, 41.540),
        'reach': 900,
        'towers': 40,
        'margin': 900,
        'highways': True,
        'through': True,
        'sea': 'north',
        # The lake in the laser survey of 2019 (m above sea level).
        'level': 174.74,
        # Metres up for each metre from the water: a bank of stones, not a beach.
        'rise': 0.45,
        # Grass on the airport and this near to the lap (m), wherever there is no road or apron, and trees that were measured.
        'open': 330,
        # The survey that gives buildings their heights where the map has none. Downtown stands on a bluff 20 m above the airport.
        'laser': 'OH_Statewide_Phase1_1_2019',
        # Drawn by hand in client/src/race/trackside/downtown.ts.
        'landmarks': {'key tower': [(-81.69387, 41.50108)], 'stadium': [(-81.70077, 41.50607)], 'rock hall': [(-81.69544, 41.50838)]},
        # And in burke.ts: the airport itself, with the submarine. The freighter is in downtown.ts.
        'drawn': [
            (75, [(-81.6906, 41.51105), (-81.68248, 41.51488)]),
            (75, [(-81.6683, 41.52251)]),
            (12, [(-81.69182, 41.5098), (-81.69145, 41.51038)]),
            (30, [(-81.69805, 41.50927)]),
            (45, [(-81.69544, 41.50838)]),
        ],
        # Boats out on the lake, this near to and this far from the lap (m).
        'afloat': (90, 460, 26),
    },
    # The port of Red Hook, with the harbour of New York around it.
    'new-york': {
        'area': (-74.034, 40.666, -73.996, 40.697),
        'reach': 640,
        'towers': 30,
        'margin': 660,
        'through': True,
        'grid': 6,
        'sea': 'around',
        # The ground ends in a quay wall, which newYork.ts draws. Behind it the ground comes up this steeply.
        'rise': 1,
        # The port around the lap is paved this far (m), wherever there is no park.
        'yard': 130,
        # The garages stand between the pit lane and the shed of Pier 11, whose front is cut back this far from the lane (m).
        'garages': 16.5,
        # Drawn by hand in client/src/race/trackside/newYork.ts.
        'landmarks': {
            'terminal': [(-74.01337, 40.68270)],
            'shed': [(-74.01076, 40.68171)],
        },
        # Lower Manhattan, Downtown Brooklyn and Jersey City: west, south, east, north, and how high a building there has to be (m).
        'skyline': [((-74.020, 40.700, -73.985, 40.7235), 48), ((-73.998, 40.684, -73.972, 40.700), 48), ((-74.045, 40.705, -74.027, 40.723), 70)],
        # Midtown is farther away than the camera sees. It stands nearer, and is that much smaller: it looks the same from here.
        'behind': ((-74.003, 40.739, -73.963, 40.768), 170, 5000),
        # Governors Island, whose trees and houses are close enough to be seen.
        'island': (-74.0265, 40.6835, -74.0105, 40.6945),
        # The land around the harbour, as far as it can be seen.
        'harbour': (-74.11, 40.63, -73.93, 40.745),
        'one world trade center': (-74.0132, 40.7130),
        'afloat': (60, 700, 12),
    },
    # The new town south of the medina, with the groves of the Agdal behind their wall.
    'marrakesh': {
        'area': (-8.000, 31.572, -7.965, 31.606),
        'reach': 560,
        'towers': 40,
        'margin': 900,
        'through': True,
        'sea': 'none',
        # Hotels that marrakesh.ts draws with battlements: a place inside each building, and how high it is (m). Heights are by eye.
        'forts': FORTS,
        # Drawn by hand in client/src/race/trackside/marrakeshRace.ts: the pits, the hall and what stands inside turn 1.
        'drawn': [(42, [(-7.98223, 31.58211), (-7.98176, 31.57908)]), (56, [(-7.98086, 31.58288)])],
        # Trees stand this near to the lap (m), in rows this far apart, turned this much (radians). So many at most.
        'groves': (300, 14.5, -0.257, 600),
    },
    # The EUR district, on its hill, with its white palaces and the pines along Via Cristoforo Colombo.
    'rome': {
        'area': (12.450, 41.820, 12.490, 41.846),
        'reach': 600,
        'towers': 45,
        'margin': 900,
        'through': True,
        'sea': 'none',
        # The buildings and how high they are, from the region's survey: rome-buildings.csv.
        'surveyed': True,
        # The TV helicopter flies high here (`over` in looks.ts), so that the palaces beside the track keep their height.
        'low': 38,
        'garages': 21,
        # Drawn by hand in client/src/race/trackside/rome.ts.
        'landmarks': {
            'nuvola': [(12.47183, 41.83096)],
            'lama': [(12.47159, 41.83043)],
            'congressi': [(12.47514, 41.83359), (12.47508, 41.83397), (12.47538, 41.83403), (12.47423, 41.83386)],
            'hall': [(12.47454, 41.83403)],
            'civilta': [(12.46533, 41.8367)],
            'arti': [(12.47279, 41.83386), (12.47243, 41.83444)],
            'preistoria': [(12.47183, 41.83233), (12.47243, 41.83233), (12.47122, 41.83237)],
            'exedra west': [(12.47074, 41.83575), (12.47086, 41.83512)],
            'exedra east': [(12.47277, 41.83527), (12.47308, 41.83525), (12.47309, 41.83536)],
            'basilica': [(12.45931, 41.8337)],
            'palasport': [(12.46658, 41.82526)],
        },
        # The obelisk on its lawn.
        'drawn': [(33, [(12.47084, 41.83354)])],
        # The one that rises from the middle of another: the smallest outline there.
        'inside': ('hall',),
        # Those that are rectangles are drawn as such.
        'square': ('nuvola', 'lama', 'hall', 'civilta'),
        # Those that stand behind a colonnade this deep (m).
        'colonnades': (('arti', 'preistoria', 'exedra west', 'exedra east'), 4),
        # Umbrella pines on the lawns this near to Via Cristoforo Colombo (m) between these two places, about this far apart, and the way it runs.
        'pines': ([(12.4757, 41.8405), (12.469, 41.82953)], 62, 13, (0.3749, -0.927)),
    },
    # Parque O'Higgins, with the amusement park of Fantasilandia beside it and the blocks of Santiago around.
    'santiago': {
        'area': (-70.674, -33.480, -70.644, -33.450),
        'reach': 560,
        'towers': 40,
        'margin': 700,
        'through': True,
        'highways': True,
        'sea': 'none',
        # Drawn by hand in client/src/race/trackside/santiago.ts: the reviewing stand of the parade ground,
        'landmarks': {'elipse': [(-70.66077, -33.46268)]},
        # and the arena with its hall over the road.
        'drawn': [(66, [(-70.66176, -33.46275)]), (9, [(-70.66294, -33.46277), (-70.66237, -33.46274)])],
        # Beds of water in the park this near to the lap (m).
        'lakes': 460,
        'cones': 0.14,
        # What is more than 200 m from the lap keeps only corners that stand out this far (m), and the game draws what is far off with fewer faces.
        'coarse': 5,
        # Fantasilandia (track coordinates), and where its rides are: `RIDES` in santiagoPark.ts.
        'fairground': (-288, -445, -95, -92),
        'rides': [(-186, -272, 24), (-196, -252, 20), (-242, -314, 26), (-220, -211, 15), (-250, -113, 23), (-276, -350, 17), (-152, -413, 10)],
        # Every tree the map has this near to the lap (m), and in its woods so many more at most, this far apart.
        'mapped': (330, 11, 750),
        # The way through the parade ground is painted on its asphalt, and the paved forecourt of the arena has no streets either.
        'forecourt': [(-168, -176), (-12, -143), (-1, 119), (-60, 122), (-160, 138), (-260, 60), (-260, -90)],
    },
    # Les Invalides and what is around it: everything but the streets is from paris.py.
    'paris': {
        'area': (2.2985, 48.8475, 2.3265, 48.8685),
        'reach': 950,
        'towers': 999,
        'margin': 900,
        'through': True,
        'sea': 'none',
        'surroundings': paris.surroundings,
        # The TV helicopter flies high here (`over` in looks.ts), so that the houses beside the track keep their height.
        'low': 38,
        'garages': 21,
        # Zinc roofs: how far their steep sides reach in (m), and metres up for each metre. Houses this near to the lap have windows (m).
        'mansards': (3, 1.5),
        'windows': 230,
        # Farther than this the blocks are simpler and there are no streets between them (m): from the track only their roofs show.
        'plain': 450,
        # What no camera at the track sees behind the houses is only a plain block farther off than this (m), and there are no trees.
        'behind': 200,
    },
    # The Anhembi, between Campo de Marte's airfield and the Tietê.
    'sao-paulo': {
        'area': (-46.664, -23.530, -46.622, -23.500),
        'reach': 520,
        'towers': 60,
        # Streets farther from the lap than this (m) are not drawn: the race cameras hardly show them.
        'streets within': 650,
        'margin': 900,
        'highways': True,
        'through': True,
        'sea': 'none',
        # Roofs, and trees this near to the lap (m), at least this high and this far apart (m), are from the city's laser survey of 2017.
        'cloud': (geo.SAO_PAULO, 31983),
        'canopy': (220, 5, 10),
        # The rivers are drawn flat, by client/src/race/trackside/saoPaulo.ts.
        'riverbeds': True,
        # The airfield is grass.
        'airfield': True,
        'low': 38,
        # Drawn by hand in client/src/race/trackside/saoPaulo.ts: the exhibition hall,
        'landmarks': {'pavilion': [(-46.635667, -23.516554)]},
        # and the stands of the Sambadrome and the round auditorium.
        'drawn': [
            (7, [(-46.64869, -23.516175), (-46.648053, -23.516166)]),
            (7, [(-46.64771, -23.516166), (-46.647201, -23.516157)]),
            (7, [(-46.646956, -23.516148), (-46.64632, -23.516139)]),
            (7, [(-46.644362, -23.516098), (-46.643725, -23.516085)]),
            (7, [(-46.64868, -23.516527), (-46.648053, -23.516518)]),
            (7, [(-46.64771, -23.516518), (-46.647201, -23.516509)]),
            (7, [(-46.646947, -23.516509), (-46.64632, -23.5165)]),
            (7, [(-46.644352, -23.516451), (-46.643725, -23.516437)]),
            (29, [(-46.64536, -23.516645), (-46.645067, -23.516645)]),
        ],
    },
    # The end of the peninsula, with Playa Brava and the ocean on this side and the bay on the other.
    'punta-del-este': {
        'area': (-54.958, -34.976, -54.905, -34.928),
        'reach': 900,
        'margin': 900,
        'through': True,
        'sea': 'beach',
        # Copernicus heights are above the sea.
        'level': 0,
        # Lawns between the houses. No palms, trees or umbrellas yet.
        'lawns': True,
        'towers': 28,
        # The dunes, which the map has as bushes, are mostly sand.
        'dunes': True,
        # One way of the Rambla (m). Roads to the beach and its car parks are drawn this near to the lap (m).
        'streets': {'major_road': 9.5, 'minor_road': 7.5},
        'service': 130,
        # The coast is drawn as far as this from the map, and lines of surf lie this far off the beach (m).
        'coastline': (-55.06, -35.04, -54.80, -34.86),
        'surf': (7, 26, 48, 74),
    },
    # The east end of downtown, above Old Montreal and its port, with the Saint Lawrence and Mount Royal around it.
    'montreal-street': {
        'area': (-73.584, 45.494, -73.533, 45.531),
        'reach': 560,
        'towers': 45,
        'margin': 900,
        'through': True,
        'sea': 'river',
        # The river in the laser survey (m above sea level). The quays stand up to 6 m above it.
        'level': 5.7,
        'rise': 1,
        # The ground and every roof are from Canada's laser survey.
        'roofs': True,
        'garages': 21,
        'low': 24,
        # Drawn by hand in client/src/race/trackside/montreal.ts.
        'landmarks': {
            'radio-canada': [(-73.55088, 45.51814)],
            'saint-pierre': [(-73.55292, 45.51868)],
            'viger': [(-73.55319, 45.51254)],
            'bonsecours': [(-73.55153, 45.50895)],
        },
        # The clock tower on its quay and the big wheel, and a place for the low part of Radio-Canada's house, which has gone since.
        'drawn': [(16, [(-73.5458, 45.51224)]), (36, [(-73.54866, 45.50848)]), (60, [(-73.55120, 45.51790)])],
        # Not there yet in the summer of 2017: a place in each. Radio-Canada's new house was their car park, and the paddock of the race.
        'later': [(-73.54958, 45.52017)],
        # The motorway in its cutting between two tunnels, under turn 3: x, z of its middle, half its width, and its height in the
        # survey (m above sea level). East of it, it is a street like any other.
        'trench': [(-56, 530, 15.5, 9), (1, 441, 16.5, 9), (69, 345, 14, 9), (131, 267, 10.5, 10), (186, 199, 12.5, 11.5), (223, 126, 14.5, 13.5), (245, 78, 13, 15.2), (272, 26, 11, 17.3)],
        # Downtown's ground beyond that around the lap, and Mount Royal: west, south, east, north, from a grid with this many points across.
        'mountain': ((-73.606, 45.494, -73.556, 45.528), 32),
        # Car parks, as x, z of each corner: asphalt. Around Radio-Canada, and across the motorway.
        'lots': [[(196, -212), (298, -150), (176, 118), (106, 238), (-22, 196), (-62, 152)]],
        # Trees stand along the streets this near to the lap (m), this far apart, where there is room for so many of them.
        'avenues': (330, 13, 0.7),
        'coastline': (-73.66, 45.43, -73.44, 45.60),
    },
    # The Jamsil sports complex between the Han and the Tancheon, with the apartment blocks east of it.
    'seoul': {
        'area': (127.046, 37.497, 127.098, 37.530),
        'reach': 520,
        'towers': 40,
        'margin': 900,
        'through': True,
        'sea': 'none',
        # The TV helicopter flies high here (`over` in looks.ts).
        'low': 38,
        'garages': 21,
        'streets': {'major_road': 11, 'minor_road': 7.5},
        # Drawn by hand in client/src/race/trackside/jamsil.ts.
        'landmarks': {'arena': [(127.07595, 37.51618)], 'pool': [(127.0761, 37.51446)], 'gym': [(127.07532, 37.5122)]},
        # And in seoul.ts: the two stadiums.
        'drawn': [(140, [(127.07279, 37.51586)]), (104, [(127.07185, 37.51219)])],
        # Trees in a row along the walls on both sides of the lap.
        'avenue': True,
        # The rivers are drawn as far as this from the map.
        # Buildings that no camera at the track can see are left out, if they are further from the lap than this (m).
        'seen': 200,
        'rivers': (127.020, 37.480, 127.130, 37.560),
    },
    # The ExCeL on the Royal Victoria Dock, with Silvertown across the water and Canary Wharf behind.
    'london': {
        'area': (0.013, 51.497, 0.050, 51.514),
        'reach': 420,
        'towers': 30,
        'margin': 660,
        'through': True,
        'grid': 6,
        'sea': 'around',
        'rise': 1,
        # The water of the dock in the laser survey (m above sea level).
        'level': 4.1,
        'yard': 110,
        'garages': 17,
        'seen': 200,
        # Beyond that the houses have no small steps and corners.
        'plainer': True,
        # Railways are drawn this near to the lap (m).
        'rails': 330,
        # Drawn by hand in client/src/race/trackside/docklands.ts and excel.ts. As x and z of two corners (m): the ExCeL with
        # its station and the ways to it, its newest halls, and the yacht.
        'gone': [(-346, -256, 322, 84), (322, -46, 532, 60), (-425, 48, -300, 73)],
        'landmarks': {
            'warehouse w': [(0.02293, 51.50775)],
            'warehouse k': [(0.02293, 51.50891), (0.02423, 51.50891), (0.02538, 51.50891), (0.02365, 51.50891)],
            'mills': [(0.02999, 51.50528)],
        },
        # Canary Wharf, from the map: west, south, east, north, and how high a building there has to be (m).
        'skyline': [((-0.030, 51.4955, -0.006, 51.510), 75)],
        # The land around the docks, as far as it can be seen. It ends at the water.
        'harbour': (-0.045, 51.480, 0.085, 51.535),
        'wet': True,
    },
}
# How far from the shore the grid of water looks (m). It has a point every 12 m, if a city has no `grid` of its own.
SHORE = 40
# Spacing of the grid of what covers the ground (m).
COVER = 6
# Streets that are drawn, with their width (m).
STREETS = {'major_road': 13, 'minor_road': 7.5}
HIGHWAY = 11
PARKS = {'park', 'garden', 'grass', 'grassland', 'golf_course', 'scrub', 'wood', 'forest', 'recreation_ground', 'pitch', 'playground'}
# The TV helicopter flies this low (m). Nothing in its way may be higher, so towers there keep only their lowest floors.
LOW = 14


def features(area, to_track, z=15, layers=('buildings', 'water', 'landuse', 'roads')):
    """{layer: [(tags, shape)]} of everything in the area but the points."""
    reader, out = geo.pmtiles('protomaps/openstreetmap/v4.pmtiles'), {}
    for x, y in geo.tiles_in(area, z):
        data = reader.get(z, x, y)
        if not data:
            continue
        for name, layer in mapbox_vector_tile.decode(gzip.decompress(data), default_options={'y_coord_down': True}).items():
            if name not in layers:
                continue

            def placed(uv):
                a, b = (x + uv[:, 0] / layer['extent']) / 2**z, (y + uv[:, 1] / layer['extent']) / 2**z
                return to_track(a * 360 - 180, np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * b)))))

            for f in layer['features']:
                if f['geometry']['type'] != 'Point':
                    out.setdefault(name, []).append((f['properties'], shapely.make_valid(shapely.transform(shape(f['geometry']), placed))))
    return out


def polygons(shapes):
    out = []
    for g in shapes:
        if g.geom_type == 'Polygon':
            out.append(g)
        elif hasattr(g, 'geoms'):
            out += polygons(g.geoms)
    return [g for g in out if not g.is_empty]


def joined(tagged):
    """Shapes that tiles have cut in two, whole again: those with the same tag that touch."""
    by = {}
    for tag, g in tagged:
        by.setdefault(tag, []).append(g.buffer(0.15, join_style='mitre'))
    return [(tag, g) for tag, shapes in by.items() for g in polygons([unary_union(shapes)])]


def lap_of(track):
    """Points every 2 m along the lap, and how far its walls are to the left and right of each (m)."""
    main = track['paths']['main']
    corners = np.array([*main['points'], main['points'][0]], float)
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(corners, axis=0).T))]
    s = np.arange(0, along[-1], 2)
    lap = np.column_stack([np.interp(s, along, corners[:, i]) for i in (0, 1)])
    half = np.interp(s, *np.array(main['widths'], float).T) / 2 if 'widths' in main else np.full(len(lap), main['width'] / 2)
    # Without walls of its own a circuit has its barriers 15 m from the road (rules/openwheel/runoff.ts).
    beside = track['data'].get('walls', {side: [[0, 15], [1, 15]] for side in ('left', 'right')})
    walls = [half + np.interp(s, *np.array(beside[side], float).T) for side in ('left', 'right')]
    return lap, walls


def flight(lap):
    """What must stay clear for the TV helicopter: the engine's camera path (CameraRig.heli()) and its line of sight."""
    step = np.roll(lap, -1, 0) - lap
    long = np.hypot(*step.T)
    way = np.unwrap(np.arctan2(step[:, 1], step[:, 0]))
    bend = np.abs(np.gradient(way)) / long
    speed = np.clip(np.sqrt(20 / np.maximum(np.convolve(np.r_[bend[-4:], bend, bend[:4]], np.ones(9) / 9, 'valid'), 1e-4)), 15, 70)
    heading, at, clear = way[0], None, []
    for i in [*range(len(lap) - 100, len(lap)), *range(len(lap))]:
        dt = long[i] / speed[i]
        heading += math.remainder(way[i] - heading, 2 * math.pi) * min(1, dt * 0.6)
        ahead = np.array([math.cos(heading), math.sin(heading)])
        goal = lap[i] - ahead * 20 + np.array([ahead[1], -ahead[0]]) * 20
        at = goal if at is None else at + (goal - at) * min(1, dt * 1.8 * max(1, speed[i] / 40))
        clear.append(MultiPoint([at, lap[i], lap[i] + ahead * 14]).convex_hull.buffer(6))
        clear.append(Point(lap[i][0], lap[i][1] + 14).buffer(9))  # the camera right above
    return unary_union(clear)


def guess(area, x, z):
    """A height for a building that has none on the map (m)."""
    luck = math.modf(abs(math.sin(x * 12.9898 + z * 78.233)) * 43758.5453)[0]
    if area < 350:
        return 6 + 2 * luck
    return 9 + 5 * luck if area < 900 else 7 + 4 * luck


def ring_of(polygon, digits=1):
    return [round(v, digits) for p in polygon.exterior.coords[:-1] for v in p]


def runs(values):
    """[value, count, value, count, ...]"""
    values = np.asarray(values).ravel()
    ends = np.r_[np.nonzero(np.diff(values))[0] + 1, len(values)]
    return [int(v) for a, b in zip(np.r_[0, ends[:-1]], ends) for v in (values[a], b - a)]


def measured(c, to_track):
    """The height of the roof over a shape (m above the start line), from the laser points on it, and of the ground there."""
    points = geo.class_points(geo.CACHE / 'cities' / f"{c['laser']}.npy", c['area'], f"{geo.USGS_POINTS}{c['laser']}/", 3857, (1, 6), 11)
    x, z = to_track(*Transformer.from_crs(3857, 4326, always_xy=True).transform(points[:, 0], points[:, 1])).T
    tree = cKDTree(np.column_stack([x, z]))

    def roof(g):
        middle = g.centroid.coords[0]
        near = tree.query_ball_point(middle, math.sqrt(g.minimum_rotated_rectangle.area) + 5)
        on = points[near][shapely.contains_xy(g, x[near], z[near]), 2] if near else []
        # Not the masts on it.
        return float(np.percentile(on, 85)) if len(on) > 12 else None

    return roof


def surveyed_town(name, c, to_track):
    """From a city's laser survey: the height of a shape's roof over the ground (m), and the tops of the trees as x, z, height."""
    root, crs = c['cloud']

    def points(kind, classes, deepest):
        at = geo.class_points(geo.CACHE / 'cities' / f'{name}-{kind}.npy', c['area'], root, crs, classes, deepest)
        return np.column_stack([to_track(*Transformer.from_crs(crs, 4326, always_xy=True).transform(at[:, 0], at[:, 1])), at[:, 2]])

    ground, roofs, leaves = points('ground', (2,), 7), points('roofs', (6,), 8), points('leaves', (3, 4, 5), 7)
    below, above = cKDTree(ground[:, :2]), cKDTree(roofs[:, :2])
    floor = lambda at: np.median(ground[below.query(at, 9)[1], 2], axis=-1)

    def roof(g):
        middle = g.centroid.coords[0]
        near = above.query_ball_point(middle, math.sqrt(g.minimum_rotated_rectangle.area) + 5)
        on = roofs[near][shapely.contains_xy(g, *roofs[near][:, :2].T), 2] if near else []
        # Not the masts on it.
        return float(np.percentile(on, 85) - floor(middle)) if len(on) > 6 else None

    def trees(inside, least, apart):
        shapely.prepare(inside)
        at = leaves[shapely.contains_xy(inside, *leaves[:, :2].T)]
        high = at[:, 2] - floor(at[:, :2])
        order = np.argsort(-high)
        tree, gone, kept = cKDTree(at[:, :2]), np.zeros(len(at), bool), []
        for i in order[(high[order] >= least) & (high[order] < 30)]:
            if not gone[i]:
                kept.append(at[i, :2])
                gone[tree.query_ball_point(at[i, :2], apart)] = True
        return kept

    return roof, trees


def buildings_of(layer, clear, air, lap, c, height_of=None):
    whole = joined([((t.get('height'), t.get('min_height', 0)), g) for t, g in layer if t['kind'] == 'building'])
    parts = joined([((t.get('height'), t.get('min_height', 0)), g) for t, g in layer if t['kind'] == 'building_part' and t.get('height')])
    inside = STRtree([g for _, g in parts])
    blocks = []
    for (height, _), g in whole:
        mine = [parts[i] for i in inside.query(g) if parts[i][1].representative_point().within(g)]
        if height_of and (g.distance(lap) < c['reach'] or (height or 99) >= c['towers'] / 2):
            rest = g.difference(unary_union([p for _, p in mine]))
            blocks += [(low, height_of(p, high), p) for (high, low), p in mine]
            if rest.area > 0.15 * g.area:
                blocks.append((0, height_of(rest, None if mine else height), rest))
            continue
        height = height or guess(g.area, *g.centroid.coords[0])
        if mine:
            blocks += [(low, high, p) for (high, low), p in mine]
            # The rest of it is no higher than its lowest part.
            height = min(height, *(high for (high, _), _ in mine), 12)
            if unary_union([p for _, p in mine]).area > 0.85 * g.area:
                continue
        blocks.append((0, height, g))
    out = []
    for low, high, g in blocks:
        away = g.distance(lap)
        if away > c['reach'] and high < c['towers']:
            continue
        g = g.difference(clear)
        pieces = [(low, high, g)]
        lowered = c.get('low', LOW)
        if high > lowered and g.intersects(air):
            pieces = [(low, high, g.difference(air))] + ([(0, lowered, g.intersection(air))] if low < lowered else [])
        near = away < 45
        for low_, high_, piece in pieces:
            for p in polygons([piece]):
                p = polygons([shapely.simplify(p.buffer(-0.15, join_style='mitre'), 0.6 if near else 1.2 if away < 200 else c.get('coarse', 2.5) if away < c.get('plain', 9999) else 6)])
                if 'coarse' in c and away > 200:
                    # So far off, only how long, wide and high a building is can be seen.
                    p = [q.minimum_rotated_rectangle if q.area > 0.72 * q.minimum_rotated_rectangle.area else q for q in p]
                for q in p:
                    if q.area < (30 if near else 60) or (high_ > 25 and q.area < 90):
                        continue
                    # How much there is to see on it: 2 beside the track, 1 for towers behind, 0 for the rest.
                    detail = 2 if near else 1 if (high_ >= 30 and away < 350) or away < c.get('windows', 0) else 0
                    # Out where the ground is drawn coarsely, a tower goes deeper into it.
                    out.append([round(low_) or (-14 if c.get('sea') == 'river' and away > 800 else 0), round(high_, 1), detail, *ring_of(shapely.geometry.polygon.orient(q))])
    return sorted(out, key=lambda b: (b[3], b[4]))


def outlines_of(layer, places, to_track, clear, smallest=()):
    """{name: [corners]} of the buildings that are drawn by hand."""
    whole = [g for t, g in layer if t['kind'] == 'building']
    out = {}
    for name, inside in places.items():
        at = [Point(to_track(np.array([lon]), np.array([lat]))[0]) for lon, lat in inside]
        found = [g for g in whole if any(g.contains(p) for p in at)]
        if name in smallest:
            found = [min(found, key=lambda g: g.area)]
        g = unary_union([g.buffer(0.15) for g in found]).difference(clear)
        out[name] = ring_of(shapely.geometry.polygon.orient(max(polygons([shapely.simplify(g, 0.9)]), key=lambda p: p.area)))
    return out


def surveyed(track_id, origin):
    """The buildings of a survey, as the map would have them. Those that touch and are about as high are one."""
    rows = [[float(v) for v in line.split(',')] for line in (HERE / f'{track_id}-buildings.csv').read_text().splitlines() if line[0] != '#']
    shapes = [(2 * round(high / 2), Polygon((np.reshape(ring, (-1, 2)) - origin) * [1, -1]).buffer(0)) for high, *ring in rows]
    return [({'kind': 'building', 'height': high}, g) for high, g in joined(shapes)]


def roofs_of(layer, circuit, c, net, origin, lap):
    """The buildings of the map as high as the laser survey has them. Those that touch and are about as high are one.

    Heights are above the highest ground at their corners, as the game stands them. A house and the parts it is made of are cut up into the parts and the rest.
    """
    ground, roof = (geo.canada(f"{circuit['data']}-city", c['area'], roofs=k) for k in (False, True))
    whole = [g for t, g in layer if t['kind'] == 'building']
    parts = [g for t, g in layer if t['kind'] == 'building_part']
    tree = STRtree(parts)
    pieces = []
    for g in whole:
        mine = [parts[i] for i in tree.query(g) if parts[i].representative_point().within(g)]
        pieces += polygons([*mine, g.difference(unary_union(mine)) if mine else g])
    out = []
    for g in pieces:
        away = g.distance(lap)
        # Far off only towers count.
        if g.area < 12 or (away > c['reach'] and g.area < 300):
            continue
        x0, z0, x1, z1 = g.bounds
        step = max(1, math.sqrt(g.area) / 25)
        xs, zs = (a.ravel() for a in np.meshgrid(np.arange(x0 + step / 2, x1, step), np.arange(z0 + step / 2, z1, step)))
        on = shapely.contains_xy(g.buffer(-0.7), xs, zs)
        if on.sum() < 4:
            on = shapely.contains_xy(g, xs, zs)
        if not on.any():
            continue
        lonlat = lambda x, z: net.lonlat(np.column_stack([x + origin[0], origin[1] - z]))
        top = np.nanpercentile(roof(*lonlat(xs[on], zs[on])), 65)
        corners = np.array(g.simplify(1).exterior.coords)
        high = float(top - np.nanpercentile(ground(*lonlat(*corners.T)), 80))
        # A building site, or one that has been pulled down since.
        if not high > 2.6:
            continue
        step = 1.5 if high < 40 else 4
        out.append((round(round(high / step) * step, 1), g))
    return [({'kind': 'building', 'height': high}, g) for high, g in joined(out)]


def terrain(circuit, c, net, origin, base, x0, z0, columns, rows, step):
    """The real ground on a grid, in half metres above the start line, without its cuttings and building pits."""
    land = geo.canada(f"{circuit['data']}-city", c['area'])
    fine = 4
    xs, zs = (np.arange(a - step, a + step * (n + 1), step / fine) for a, n in ((x0, columns), (z0, rows)))
    at = np.meshgrid(xs, zs)
    h = land(*net.lonlat(np.column_stack([at[0].ravel() + origin[0], origin[1] - at[1].ravel()]))).reshape(at[0].shape) - base
    h = np.where(np.isnan(h), c['level'] - base, h)
    h = uniform_filter(grey_closing(h, 11), fine + 1)[fine :: fine, fine :: fine][:rows, :columns]
    return np.clip(np.round(h * 2), -127, 127).astype(np.int8)


def mountain(circuit, c, net, origin, base):
    """A hill beyond the ground that is drawn: x, z of its first corner, its steps, points in a row, and heights (m) row by row."""
    area, across = c['mountain']
    land = geo.canada(f"{circuit['data']}-mountain", area)
    west, south, east, north = area
    corners = net.local.transform(np.array([west, east]), np.array([south, north]))
    (x0, x1), (z1, z0) = corners[0] - origin[0], origin[1] - corners[1]
    step = (x1 - x0) / (across - 1)
    xs, zs = np.meshgrid(np.arange(across) * step + x0, np.arange(z0, z1, step))
    h = land(*net.lonlat(np.column_stack([xs.ravel() + origin[0], origin[1] - zs.ravel()]))) - base
    return {'x': round(float(x0)), 'z': round(float(z0)), 'step': round(float(step), 2), 'columns': across, 'heights': [round(float(v)) if v == v else 0 for v in h]}


def unseen(town, lap):
    """Which buildings and trees no race camera can see, as places in their lists: what stands nearer hides all of them. The
    cameras beside the lap are at most 7 m above it, and the helicopters look down on no more than AIR metres around the lap."""
    AIR, CELL, HIGH, TREE = 200, 4, 7, 7
    grid = town['grid']
    relief = np.frombuffer(base64.b64decode(town['relief']), np.int8).reshape(grid['rows'], grid['columns']) / 2
    ground = zoom(relief, grid['step'] / CELL, order=1, grid_mode=True, mode='nearest')
    at = lambda v, axis: np.clip(((v - grid['xz'[axis]]) / CELL).astype(int), 0, ground.shape[1 - axis] - 1)
    level = lambda x, z: ground[at(z, 1), at(x, 0)]
    tops = ground.copy()
    xs, zs = (grid[a] + (np.arange(n) + 0.5) * CELL for a, n in (('x', ground.shape[1]), ('z', ground.shape[0])))
    edges, targets = LineString([*lap, lap[0]]), []
    for k, (_, high, _, *ring) in enumerate(town['buildings']):
        ring = np.reshape(ring, (-1, 2))
        top = level(*ring.T).max() + high
        (i0, j0), (i1, j1) = ((at(v[0], 0), at(v[1], 1)) for v in (ring.min(0), ring.max(0)))
        # Only squares that are well inside, so that nothing hides what can be seen past its corner.
        inside = shapely.contains_xy(Polygon(ring).buffer(-CELL / 2), *np.meshgrid(xs[i0 : i1 + 1], zs[j0 : j1 + 1]))
        square = tops[j0 : j1 + 1, i0 : i1 + 1]
        square[inside] = np.maximum(square[inside], top)
        if Polygon(ring).distance(edges) > AIR and shapely.contains_xy(rectangle(xs[0], zs[0], xs[-1], zs[-1]), *ring.T).all():
            out = ring - ring.mean(0)
            targets += [(0, k, x, z, top) for x, z in ring + out / np.hypot(*out.T)[:, None] * 2 * CELL]
    for k, (x, z) in enumerate(np.reshape(town['trees'], (-1, 2))):
        if edges.distance(Point(x, z)) > AIR:
            targets.append((1, k, x, z, level(np.array([x]), np.array([z]))[0] + TREE))
    targets = np.array(targets)
    way = np.roll(lap, -1, 0) - np.roll(lap, 1, 0)
    way /= np.hypot(*way.T)[:, None]
    eyes = np.concatenate([lap[::5] + side * (way @ [[0, 1], [-1, 0]])[::5] for side in (-11, 0, 11)])
    seen = np.zeros(len(targets), bool)
    for eye in eyes:
        rest = np.nonzero(~seen)[0]
        x, z, top = targets[rest, 2:].T
        far = np.hypot(x - eye[0], z - eye[1])
        t = np.arange(CELL, far.max(), CELL)[None] / far[:, None]
        here = level(eye[:1], eye[1:])[0] + HIGH
        hidden = tops[at(eye[1] + (z - eye[1])[:, None] * np.minimum(t, 1), 1), at(eye[0] + (x - eye[0])[:, None] * np.minimum(t, 1), 0)] > here + (top - here)[:, None] * t
        seen[rest] = ~(hidden & (t < 1)).any(1)
    return {name: sorted({int(k) for k in targets[targets[:, 0] == kind, 1]} - {int(k) for k in targets[(targets[:, 0] == kind) & seen, 1]}) for kind, name in enumerate(('buildings', 'trees'))}


def pines_of(c, lawns, to_track, taken, lap):
    """Umbrella pines in rows along an avenue, on its lawns."""
    ends, beside, apart, (dx, dz) = c['pines']
    rng = np.random.default_rng(4)
    inside = lawns.intersection(LineString(to_track(*np.array(ends).T)).buffer(beside)).buffer(-2)
    rows = in_rows(inside, apart, math.atan2(dz, dx), 1600)
    shapely.prepare(taken)
    rows = rows + rng.uniform(-3, 3, rows.shape)
    return [p for p in rows if rng.random() < 0.85 and not taken.contains(Point(p))]


def harbour_palms(rng, points, walls, water, taken, lap):
    """Palms in rows: behind the barriers on both sides of the lap, and along the water."""
    shapely.prepare(taken)
    step = np.roll(points, -1, 0) - points
    normal = np.column_stack([-step[:, 1], step[:, 0]]) / np.hypot(*step.T)[:, None]
    rows = [points[i] + normal[i] * side * (walls[k][i] + 7) for k, side in ((0, -1), (1, 1)) for i in range(0, len(points), 9)]
    for g in polygons([water.buffer(7)]):
        for ring in (g.exterior, *g.interiors):
            rows += [np.array(ring.interpolate(s).coords[0]) for s in np.arange(0, ring.length, 17)]
    kept = []
    for at in rows:
        p = Point(at + rng.uniform(-1.2, 1.2, 2))
        if p.distance(lap) < 330 and rng.random() < 0.88 and not taken.contains(p) and all(p.distance(q) > 8 for q in kept):
            kept.append(p)
    return kept


def marina(rng, roads, water, lap, reach, most):
    """The docks as lines, and boats on both sides of them: x, z, heading, kind and size of each."""
    lines = unary_union([g for t, g in roads if t.get('kind_detail') == 'pier' and 'Line' in g.geom_type])
    lines = shapely.line_merge(lines).intersection(lap.buffer(reach)).intersection(water.buffer(3))
    docks = [g for g in getattr(lines, 'geoms', [lines]) if 'Line' in g.geom_type and g.length > 8]
    clear = water.buffer(-1).difference(unary_union(docks).buffer(1.6))
    shapely.prepare(clear)
    slips = [(line, s, side) for line in docks for s in np.arange(4, line.length - 2, 5.4) for side in (-1, 1)]
    boats, placed = [], []
    for i in rng.permutation(len(slips)):
        line, s, side = slips[i]
        if len(boats) >= most:
            break
        kind = 1 if rng.random() < 0.4 else 2
        size = round(rng.uniform(0.48, 0.62) if kind == 1 else rng.uniform(0.75, 1), 2)
        long, wide = (24 * size, 6.2 * size) if kind == 1 else (13 * size, 4.2 * size)
        p, q = (np.array(line.interpolate(v).coords[0]) for v in (s - 1, s + 1))
        d = (q - p) / (np.hypot(*(q - p)) or 1)
        n = np.array([-d[1], d[0]]) * side
        middle = (p + q) / 2 + n * (long / 2 + 2)
        hull = LineString([middle - n * long / 2, middle + n * long / 2]).buffer(wide / 2 + 0.3, cap_style='flat')
        if clear.contains(hull) and not any(hull.intersects(other) for other in placed):
            placed.append(hull)
            # The engine turns from +z towards +x.
            boats.append([round(float(middle[0]), 1), round(float(middle[1]), 1), round(math.atan2(n[0], n[1]), 2), kind, size])
    return {'docks': [[round(v, 1) for p in shapely.simplify(g, 0.5).coords for v in p] for g in docks], 'boats': boats}


def afloat(rng, water, lap, near, far, most):
    """Boats at anchor on open water, all lying to the same wind: x, z, heading, kind and size of each."""
    places = scattered(rng, water.buffer(-35).intersection(lap.buffer(far)).difference(lap.buffer(near)), 34, most)
    return [[round(float(x), 1), round(float(z), 1), round(float(rng.normal(4, 0.25)), 2), 1 if rng.random() < 0.4 else 2, round(float(rng.uniform(0.6, 1)), 2)] for x, z in places]


def forts_of(layer, places, to_track, clear, pools):
    """[height, x, z, ...] of each wing of the hotels. A building around a pool is cut in two, with a courtyard between."""
    out = []
    for height, *at in places.values():
        ring = outlines_of(layer, {0: at}, to_track, clear)[0]
        g = Polygon(np.reshape(ring, (-1, 2))).buffer(1.5, join_style='mitre').buffer(-3, join_style='mitre').buffer(1.5, join_style='mitre')
        for pool in pools:
            if g.contains(pool.centroid):
                box = pool.minimum_rotated_rectangle
                a, b, c = (np.array(p) for p in box.exterior.coords[:3])
                long = b - a if np.hypot(*(b - a)) > np.hypot(*(c - b)) else c - b
                middle, way = np.array(box.centroid.coords[0]), long / np.hypot(*long)
                g = g.difference(box.buffer(13, join_style='mitre')).difference(LineString([middle - way * 300, middle + way * 300]).buffer(3))
        for wing in polygons([shapely.simplify(g, 1.6)]):
            if wing.area > 120:
                out.append([height, *ring_of(shapely.geometry.polygon.orient(wing))])
    return out


def in_rows(inside, step, turn, reach):
    """Places in straight rows within a shape."""
    if inside.is_empty:
        return np.empty((0, 2))
    (x0, z0, x1, z1), (c, s) = inside.bounds, (math.cos(turn), math.sin(turn))
    k = np.arange(-reach, reach, step)
    u, v = (a.ravel() for a in np.meshgrid(k, k))
    at = np.column_stack([(x0 + x1) / 2 + u * c - v * s, (z0 + z1) / 2 + u * s + v * c])
    return at[shapely.contains_xy(inside, *at.T)]


def oasis(rng, c, map_, to_track, lap, clear, taken, streets):
    """Marrakesh: hotels, pools, the wall of the Agdal and what grows in the town and the groves."""
    pools = [g for g in polygons([unary_union([g for t, g in map_['water'] if 'Polygon' in g.geom_type])]) if 60 < g.area < 4000 and g.distance(lap) < 420 and not g.intersects(clear)]
    forts = forts_of(map_['buildings'], c['forts'], to_track, clear, pools)
    walls = unary_union([Polygon(np.reshape(f[1:], (-1, 2))) for f in forts])
    agdal = max(polygons([unary_union([g.buffer(1) for t, g in map_['landuse'] if t['kind'] == 'park'])]), key=lambda g: g.area)
    gardens = MultiPoint([p for f in forts if f[0] == 11 for p in np.reshape(f[1:], (-1, 2))]).convex_hull.buffer(12).difference(clear)
    # Strips of garden with rows of palms, between and beside the avenues.
    strips = [g for g in polygons([unary_union([g.buffer(0.5) for t, g in map_['landuse'] if t['kind'] == 'village_green'])]) if g.distance(lap) < 300]
    taken = unary_union([taken, clear.buffer(2.5), *(p.buffer(4) for p in pools), walls.buffer(3), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2 + 1.5) for s in streets)])
    shapely.prepare(taken)
    palms = []
    for g in strips:
        a, b, d = (np.array(p) for p in g.minimum_rotated_rectangle.exterior.coords[:3])
        way = b - a if np.hypot(*(b - a)) > np.hypot(*(d - b)) else d - b
        rows = in_rows(g.buffer(-2).intersection(lap.buffer(260)), 15, math.atan2(way[1], way[0]), 1400)
        palms += [p + rng.uniform(-1, 1, 2) for p in rows if rng.random() < 0.8]
    palms += scattered(rng, gardens.difference(taken), 13, 80)
    palms = [p for p in palms if not taken.contains(Point(p))]
    near, step, turn, most = c['groves']
    grove = agdal.buffer(-9).intersection(lap.buffer(near)).difference(taken)
    olives = in_rows(grove, step, turn, 1500)
    olives = olives[rng.random(len(olives)) < 0.86]
    olives = (olives + rng.uniform(-1.4, 1.4, olives.shape))[np.argsort([Point(p).distance(lap) for p in olives])][:most]
    frame = lap.buffer(620)
    line = shapely.line_merge(shapely.simplify(agdal, 3).exterior.intersection(frame))
    return {
        'forts': forts,
        'pools': [ring_of(shapely.simplify(g, 0.8)) for g in pools],
        'rampart': [[round(v, 1) for p in g.coords for v in p] for g in getattr(line, 'geoms', [line]) if g.length > 30],
    }, palms, olives, unary_union([gardens, *strips]), agdal, walls


def planted(rng, c, map_, to_track, lap, taken):
    """The trees that are on the map one by one, and more between them where it has woods."""
    near, apart, most = c['mapped']
    reader = geo.pmtiles('protomaps/openstreetmap/v4.pmtiles')
    at = []
    for x, y in geo.tiles_in(c['area'], 15):
        layer = mapbox_vector_tile.decode(gzip.decompress(reader.get(15, x, y)), default_options={'y_coord_down': True}).get('pois')
        for f in layer['features'] if layer else []:
            if f['properties'].get('kind') == 'tree':
                u, v = f['geometry']['coordinates']
                a, b = (x + u / layer['extent']) / 2**15, (y + v / layer['extent']) / 2**15
                at.append(to_track(a * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * b)))))[0])
    around = lap.buffer(near)
    single = []
    # Tiles overlap: some are there twice.
    for p in sorted(at, key=lambda p: (round(p[0], 1), round(p[1], 1))):
        if around.contains(Point(p)) and not taken.contains(Point(p)) and all(math.dist(p, q) > 3 for q in single[-40:]):
            single.append(p)
    woods = unary_union([g.buffer(0.2) for t, g in map_['landuse'] if t['kind'] == 'wood'])
    between = woods.buffer(-2).intersection(around).difference(unary_union([taken, MultiPoint(single).buffer(7)]))
    # And a few in the amusement park, which has them, but not on the map.
    x0, z0, x1, z1 = c['fairground']
    rides = MultiPoint([(x, z) for x, z, _ in c['rides']])
    rides = unary_union([p.buffer(r + 3) for p, (_, _, r) in zip(rides.geoms, c['rides'])])
    fair = rectangle(x0, z0, x1, z1).difference(unary_union([taken, rides, MultiPoint(single).buffer(7)]))
    return [*single, *scattered(rng, between, apart, most), *scattered(rng, fair, 13, 150)]


def roof_over(ring, deep, steep, open_=True):
    """A mansard roof: how high it is, then the outline of its top and those of the courtyards in it. 0 if there is no room for one. Those far off are not `open_`: they have no courtyards."""
    wall = Polygon(np.reshape(ring, (-1, 2)))
    top = polygons([shapely.simplify(wall.buffer(-deep, join_style='mitre', mitre_limit=2), 0.4)])
    yards = [p for p in polygons([shapely.simplify(wall.buffer(-13, join_style='mitre', mitre_limit=2), 1)]) if open_ and p.area > 60]
    tops = [[ring_of(q), *(ring_of(p) for p in yards if q.buffer(-1).contains(p))] for q in top if q.area > 4]
    return [round(deep * steep, 1), *tops] if tops else 0


def scattered(rng, inside, apart, most):
    """Places at least `apart` metres from each other in a shape."""
    if inside.is_empty:
        return []
    x0, z0, x1, z1 = inside.bounds
    shapely.prepare(inside)
    kept = []
    for p in rng.uniform((x0, z0), (x1, z1), (most * 30, 2)):
        if len(kept) < most and inside.contains(Point(p)) and all(math.dist(p, q) > apart for q in kept):
            kept.append(p)
    return kept


def skyline(c, to_track, near, lap):
    """What lies around the harbour, beyond the ground that is drawn: land, towers, and the trees and houses of an island."""
    def blocks(area, least, near=near):
        layer = features(area, to_track, layers=('buildings',)).get('buildings', [])
        parts = joined([((t['height'], t.get('min_height', 0)), g) for t, g in layer if t['kind'] == 'building_part' and t.get('height')])
        inside = STRtree([g for _, g in parts])
        for (height, _), g in joined([((t.get('height') or 0, 0), g) for t, g in layer if t['kind'] == 'building']):
            mine = [parts[i] for i in inside.query(g) if parts[i][1].representative_point().within(g)]
            # Steps that hardly show from here are left out.
            tops = [(high, p) for (high, low), p in mine if high - low > 14 and p.area > 250]
            for high, p in tops or [(height, g)]:
                p = max(polygons([shapely.simplify(p.buffer(-0.15, join_style='mitre'), 5)]), key=lambda q: q.area, default=None)
                if high >= least and p is not None and p.area > 200 and not p.intersects(near):
                    yield high, p

    def flat(high, p, scale=1):
        return [round(high * scale), *(round(v * scale) for v in ring_of(shapely.geometry.polygon.orient(p)))]

    own = Point(to_track(*np.array([c['one world trade center']]).T)[0]) if 'one world trade center' in c else Point()
    towers = [flat(high, p) for area, least in c['skyline'] for high, p in blocks(area, least) if own.is_empty or p.distance(own) > 25]
    if c.get('wet'):
        # Land that isn't an island: all that isn't water.
        west, south, east, north = c['harbour']
        frame = MultiPoint(to_track(np.array([west, east, east, west]), np.array([south, south, north, north]))).convex_hull
        water = unary_union([g.buffer(1) for t, g in features(c['harbour'], to_track, 13, ('water',))['water'] if 'Polygon' in g.geom_type and g.area > 3000])
        land = [g for g in polygons([shapely.simplify(frame.difference(water).difference(near), 20)]) if g.area > 30000]
        return {'land': [[[round(v) for p in ring.coords[:-1] for v in p] for ring in (g.exterior, *(r for r in g.interiors if Polygon(r).area > 30000))] for g in land], 'towers': towers, 'island': [], 'trees': []}
    area, least, away = c['behind']
    towers += [flat(high, p, away / math.hypot(*p.centroid.coords[0])) for high, p in blocks(area, least)]
    earth = features(c['harbour'], to_track, 13, ('earth',))['earth']
    earth = unary_union([g.buffer(1) for _, g in earth if 'Polygon' in g.geom_type])
    land = [g for g in polygons([shapely.simplify(earth.difference(near), 9)]) if g.area > 4000]
    west, south, east, north = c['island']
    frame = MultiPoint(to_track(np.array([west, east, east, west]), np.array([south, south, north, north]))).convex_hull
    places = features(c['island'], to_track)
    island = [flat(max(high, 7), p) for high, p in blocks(c['island'], 0, lap.buffer(c['reach']))]
    # Its woods and lawns, but not the houses.
    shore = max(polygons([earth.intersection(frame)]), key=lambda g: g.area)
    built = unary_union([g for _, g in places['buildings']]).buffer(5)
    rng = np.random.default_rng(5)
    trees = scattered(rng, shore.buffer(-14).difference(built), 24, 400)
    return {
        'land': [[[round(v) for p in ring.coords[:-1] for v in p] for ring in (g.exterior, *g.interiors)] for g in land],
        'towers': towers,
        'island': island,
        'trees': [round(float(v)) for p in trees for v in p],
    }


def build(track_id):
    c, circuit = CITIES[track_id], CIRCUITS[track_id]
    spacing = c.get('grid', 12)
    track = json.loads((HERE.parent / f'{track_id}.json').read_text())
    # The start line on the map, as build.py finds it.
    net = geo.Network(circuit['data'], circuit['box'], (), circuit['trace'])
    if 'edges' in circuit:
        line = between(*circuit['edges'])[0]
    else:
        route = net.route([circuit['start'], *circuit['via']], lambda road: road not in NOT_THE_LAP)
        line = smooth(net.points[route], net.vertex[route], True, circuit['stiff'])
    origin = line[np.hypot(*(line - circuit['start']).T).argmin()]
    if c.get('sea') == 'none':
        level = 999
    elif 'level' in c and 'altitude' in circuit:
        level = circuit['altitude'] - c['level']
    else:
        level = float(LAND.get(circuit['data'], geo.survey)(circuit['data'], circuit['box'])(*net.lonlat(origin[None]))[0]) - c.get('level', 0)

    def to_track(lon, lat):
        x, y = net.local.transform(lon, lat)
        return np.column_stack([x - origin[0], origin[1] - y])

    map_ = features(c['area'], to_track)
    if c.get('surveyed'):
        map_['buildings'] = surveyed(track_id, origin)
    scene, sizes = {}, []
    points, (left, right) = lap_of(track)
    lap = LineString([*points, points[0]])
    x0, z0, x1, z1 = lap.bounds
    x0, z0, x1, z1 = (math.floor((x0 - c['margin']) / spacing) * spacing, math.floor((z0 - c['margin']) / spacing) * spacing, x1 + c['margin'], z1 + c['margin'])
    frame = rectangle(x0, z0, x1, z1)

    # Nothing stands on the track, its run-off or the pits.
    boxes = track['data']['pitBoxes']
    pit = np.array(track['paths']['pit']['points'], float)
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(pit, axis=0).T))]
    garages = pit[(along > boxes['from'] - 20) & (along < boxes['from'] + boxes['spacing'] * boxes['count'] + 10)]
    clear = unary_union([*(Point(p).buffer(max(a, b) + 3.5) for p, a, b in zip(points, left, right)), LineString(pit).buffer(9), LineString(garages).buffer(c.get('garages', 26))])

    if 'surroundings' in c:
        map_['buildings'], scene, real = c['surroundings'](to_track, lap, map_, clear)

    water = unary_union([g.buffer(0.2) for t, g in map_['water'] if t['kind'] in ('ocean', 'water', 'river', *(('dock',) if c.get('wet') else ())) and 'Polygon' in g.geom_type])
    water = unary_union([g for g in polygons([water]) if g.area > 1500])
    piers = unary_union([g for t, g in map_['landuse'] if t['kind'] == 'pier' and 'Polygon' in g.geom_type])
    if c.get('sea') == 'around':
        water = water.difference(piers.buffer(0.3))
        # No slits between a pier and the land.
        water = unary_union([g for g in polygons([water.buffer(-3, join_style='mitre').buffer(3, join_style='mitre')]) if g.area > 1500])
    ocean = unary_union([g.buffer(0.2) for t, g in map_['water'] if t['kind'] == 'ocean' and 'Polygon' in g.geom_type])
    sand = unary_union([g.buffer(0.5) for t, g in map_['landuse'] if t['kind'] in ('beach', 'sand')])
    if c.get('dunes'):
        sand = unary_union([sand, *(g.buffer(0.5) for t, g in map_['landuse'] if t['kind'] == 'scrub')])
        # Down to the water: the two don't quite meet on the map.
        sand = sand.union(sand.buffer(14).intersection(ocean.buffer(18)))
    green = unary_union([g.buffer(0.2) for t, g in map_['landuse'] if t['kind'] in PARKS or (('open' in c or 'airfield' in c) and t['kind'] == 'aerodrome')])

    base = level + c.get('level', 0)
    # Metres to the shore, more than 0 on land, and what covers the ground: 0 city, 1 park, 2 sand.
    xs, zs = np.arange(x0, x1 + spacing, spacing / 3), np.arange(z0, z1 + spacing, spacing / 3)
    fine = np.meshgrid(xs, zs)
    wet = shapely.contains_xy(water, *fine)
    shore = (distance_transform_edt(~wet) - distance_transform_edt(wet)) * spacing / 3
    shore = np.clip(np.round(shore[::3, ::3] / SHORE * 127), -127, 127).astype(np.int8)
    fine = np.meshgrid(np.arange(x0, x1, COVER), np.arange(z0, z1, COVER))
    cover = np.where(shapely.contains_xy(sand, *fine), 2, np.where(shapely.contains_xy(lap.buffer(c.get('open', 0)), *fine) | shapely.contains_xy(green, *fine), 1, 0))

    if c.get('lawns'):
        cover = np.where(cover == 0, 1, cover)

    if 'mapped' in c:
        esplanade = unary_union([g.buffer(0.3) for t, g in map_['landuse'] if t['kind'] == 'pedestrian'])
        woods = unary_union([g for t, g in map_['landuse'] if t['kind'] == 'wood'])
        cover = np.where(shapely.contains_xy(esplanade, *fine), 3, np.where(shapely.contains_xy(woods, *fine), 2, cover))

    if 'yard' in c:
        yard = shapely.contains_xy(unary_union([lap.buffer(c['yard']), piers.buffer(1), *(g for t, g in map_['landuse'] if t['kind'] == 'industrial')]), *fine)
        cover = np.where(yard & (cover == 0), 3, cover)

    if 'lots' in c:
        cover = np.where(shapely.contains_xy(unary_union([Polygon(p) for p in c['lots']]), *fine) & (cover == 0), 3, cover)

    streets = []
    trench = Polygon()
    if 'trench' in c:
        trench = unary_union([MultiPoint([(x, z), (x1_, z1_)]).buffer(1).union(LineString([(x, z), (x1_, z1_)]).buffer(max(half, half_))) for (x, z, half, _), (x1_, z1_, half_, _) in zip(c['trench'], c['trench'][1:])])
        # The motorway is drawn by hand there, and its tunnels not at all.
        map_['roads'] = [(t, g.difference(trench.buffer(2)) if t.get('kind_detail') in ('trunk', 'trunk_link') else g) for t, g in map_['roads'] if not t.get('is_tunnel')]
        # Nor what is on a high bridge.
        map_['roads'] = [(t, g) for t, g in map_['roads'] if not (t.get('is_bridge') and 'Jacques-Cartier' in t.get('name', ''))]
    paved = unary_union([lap.buffer(14), LineString(pit).buffer(10)]).union(clear)
    for kind, width in {**c.get('streets', STREETS), **({'highway': HIGHWAY} if c.get('highways') else {})}.items():
        lines = [g for t, g in map_['roads'] if t['kind'] == kind and t.get('kind_detail') != 'service' and 'Line' in g.geom_type]
        gone = lap.buffer(6) if c.get('through') else paved
        if 'mapped' in c:
            gone = unary_union([gone, esplanade.buffer(4), Polygon(c['forecourt'])])
        merged = shapely.line_merge(unary_union(lines)).intersection(lap.buffer(c['plain']) if 'plain' in c else frame).difference(gone)
        if 'streets within' in c:
            merged = merged.intersection(lap.buffer(c['streets within']))
        if 'cloud' in c:
            # The other half of the avenue that the track runs on: its walls would leave only slivers of it.
            along = merged.intersection(lap.buffer(24))
            merged = shapely.line_merge(merged.difference(unary_union([g.buffer(0.5) for g in getattr(along, 'geoms', [along]) if g.length > 60])))
        for g in getattr(merged, 'geoms', [merged]):
            if 'Line' in g.geom_type and g.length > 25 and (kind != 'minor_road' or g.distance(lap) < c['reach']):
                streets.append([width, *[round(v, 1) for p in shapely.simplify(g, 1.5).coords for v in p]])

    if 'airfield' in c:
        lines = [g for t, g in map_['roads'] if t['kind'] == 'aeroway' and 'Line' in g.geom_type]
        merged = shapely.line_merge(unary_union(lines)).intersection(frame).difference(lap.buffer(6))
        streets += [[14, *[round(v, 1) for p in shapely.simplify(g, 1.5).coords for v in p]] for g in getattr(merged, 'geoms', [merged]) if 'Line' in g.geom_type and g.length > 60]

    if 'service' in c:
        lines = [g for t, g in map_['roads'] if t.get('kind_detail') == 'service' and 'Line' in g.geom_type and g.distance(lap) < c['service']]
        merged = shapely.line_merge(unary_union(lines)).intersection(frame).difference(lap.buffer(6))
        streets += [[6, *[round(v, 1) for p in shapely.simplify(g, 0.8).coords for v in p]] for g in getattr(merged, 'geoms', [merged]) if 'Line' in g.geom_type and g.length > 25]

    if 'forts' in c:
        # In race week the paddock covers the kart track inside turns 1 to 5.
        kart = Polygon(points).buffer(-6).intersection(rectangle(40, -185, 360, 230))
        streets = [s for s in streets if not LineString(np.reshape(s[1:], (-1, 2))).intersects(kart)]

    # What longBeach.ts draws by hand is not drawn twice.
    drawn = {'landmarks': outlines_of(map_['buildings'], c['landmarks'], to_track, clear, c.get('inside', ()))} if 'landmarks' in c else {}
    for name in c.get('square', ()):
        box = Polygon(np.reshape(drawn['landmarks'][name], (-1, 2))).minimum_rotated_rectangle
        drawn['landmarks'][name] = ring_of(shapely.geometry.polygon.orient(box))
    names, deep = c.get('colonnades', ((), 0))
    for name in names:
        # The wall behind the columns.
        wall = Polygon(np.reshape(drawn['landmarks'][name], (-1, 2))).buffer(-deep, join_style='mitre')
        drawn['landmarks'][f'{name} wall'] = ring_of(shapely.geometry.polygon.orient(max(polygons([shapely.simplify(wall, 0.5)]), key=lambda g: g.area)))
    by_hand = [Polygon(np.reshape(ring, (-1, 2))).buffer(0) for ring in drawn.get('landmarks', {}).values()]
    for reach, line in c.get('drawn', []):
        at = to_track(*np.array(line).T)
        by_hand.append((LineString(at) if len(at) > 1 else Point(at[0])).buffer(reach))
    by_hand += [rectangle(*corners) for corners in c.get('gone', ())]
    if 'rivers' in c:
        # Today's map has roads and building sites where the stadiums were in the race of 2022.
        streets = outside(streets, unary_union(by_hand).buffer(4))
    if 'gone' in c:
        streets = outside(streets, unary_union([rectangle(*corners) for corners in c['gone']]))
    if 'forts' in c:
        grown, dates, olives, gardens, groves, walls = oasis(np.random.default_rng(3), c, map_, to_track, lap, clear, unary_union([g for _, g in map_['buildings']]).buffer(3), streets)
        by_hand.append(walls.buffer(2))
        cover = np.where(shapely.contains_xy(groves, *fine), 2, np.where(shapely.contains_xy(unary_union([gardens, green.difference(groves)]), *fine), 1, 0))
    if 'later' in c:
        by_hand += [g.buffer(1) for t, g in map_['buildings'] if any(g.contains(Point(p)) for p in to_track(*np.array(c['later']).T))]
    by_hand.append(trench)
    by_hand = unary_union(by_hand)
    if c.get('lawns'):
        green = Polygon()
    layer = map_['buildings'] if by_hand.is_empty else [(t, g.difference(by_hand.buffer(1))) for t, g in map_['buildings'] if g.area == 0 or g.intersection(by_hand).area < 0.25 * g.area]

    if c.get('roofs'):
        layer = roofs_of(layer, circuit, c, net, origin, lap)

    if c.get('sea') == 'around':
        # Ships that are always there are buildings on the map.
        layer = [(t, g) for t, g in layer if g.intersection(water).area < 0.6 * g.area]

    # Palms along the top of the beach, and a few trees in the parks.
    southern = c.get('sea') == 'south'
    beach = 'sea' not in c
    rng = np.random.default_rng(3)
    solid = unary_union([g for _, g in map_['buildings']]).buffer(3)
    palms = []
    for z in np.arange(z0 + 20, z1 - 20, 13) if beach else []:
        cut = sand.intersection(LineString([(x0, z), (x1, z)]))
        # The ocean beach is the last sand to the east.
        edges = [g.bounds[0] for g in getattr(cut, 'geoms', [cut]) if not g.is_empty and g.length > 20]
        if edges:
            p = Point(max(edges) - 6 + rng.uniform(-4, 4), z + rng.uniform(-4, 4))
            if rng.random() < 0.8 and not clear.buffer(2).contains(p) and not solid.contains(p):
                palms.append(p)
    on_streets = unary_union([*(LineString(to_track(*np.array(line).T)).buffer(7) for line in c.get('footbridges', [])), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2 + 2) for s in streets), trench.buffer(8)])
    if southern:
        palms = harbour_palms(rng, points, (left, right), water, unary_union([clear.buffer(1.5), solid, by_hand.buffer(3), on_streets, water.buffer(2)]), lap)
    lawns = green.intersection(lap.buffer(260)).difference(unary_union([clear.buffer(5), solid, water.buffer(5), sand, by_hand.buffer(4), on_streets, *(p.buffer(4) for p in palms)]))
    if c.get('open'):
        # Real ones, where they aren't on a road.
        trees = (np.loadtxt(HERE / f'{track_id}-trees.csv', delimiter=',') - origin) * [1, -1]
        trees = trees[~shapely.contains_xy(unary_union([clear.buffer(3), on_streets, water.buffer(4)]), *trees.T)]
    elif 'mapped' in c:
        trees = planted(rng, c, map_, to_track, lap, unary_union([clear.buffer(3), solid, by_hand.buffer(4), water.buffer(3), esplanade, on_streets]))
    elif scene:
        inside = unary_union([clear.buffer(3), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2) for s in streets)])
        real = [p for p in real if not inside.contains(Point(p[:2]))]
        trees, sizes = [p[:2] for p in real], [round(float(p[2])) for p in real]
    else:
        trees = scattered(rng, lawns, 13, 420)
    if 'avenues' in c:
        near, apart, share = c['avenues']
        rows = []
        free = unary_union([clear.buffer(2.5), solid, by_hand.buffer(2), water.buffer(5), trench.buffer(8), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2 + 1.5) for s in streets)])
        shapely.prepare(free)
        for width, *line in streets:
            line = LineString(np.reshape(line, (-1, 2)))
            for side in (-1, 1):
                beside = line.offset_curve(side * (width / 2 + 2.6))
                rows += [beside.interpolate(s).coords[0] for s in np.arange(5, beside.length, apart)]
        rows = [p for p in rows if rng.random() < share and Point(p).distance(lap) < near and not free.contains(Point(p))]
        trees = [*trees, *rows]
    if c.get('avenue'):
        rows = harbour_palms(rng, points, (left, right), Polygon(), unary_union([clear.buffer(2), solid, by_hand.buffer(3), on_streets]), lap)
        trees = [*trees, *(p.coords[0] for p in rows)]
    pines = []
    if 'pines' in c:
        pines = pines_of(c, green, to_track, unary_union([clear.buffer(3), solid, by_hand.buffer(4), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(4) for s in streets)]), lap)
        near = MultiPoint(pines).buffer(9)
        trees = [p for p in trees if not near.contains(Point(p))]
    if 'cloud' in c:
        roof, tops = surveyed_town(track_id, c, to_track)
        reach, least, apart = c['canopy']
        trees = tops(lap.buffer(reach).difference(unary_union([clear.buffer(3), solid.buffer(-2), water, by_hand.buffer(2), *(LineString(np.reshape(s[1:], (-1, 2))).buffer(s[0] / 2) for s in streets)])), least, apart)
    if 'forts' in c:
        palms, trees = [Point(p) for p in dates], [*olives, *trees]
    umbrellas = [] if c.get('lawns') or 'rivers' in c else scattered(rng, sand.intersection(lap.buffer(230)).difference(ocean.buffer(16)).buffer(-14), 11, 110)

    height_of = None
    if 'laser' in c:
        roof = measured(c, to_track)
        ground = geo.survey(circuit['data'], c['area'])

        def above(g, height):
            """Metres above the airport, which is flat in the game: the bluff and the building on it."""
            x, z = g.centroid.coords[0]
            floor = float(ground(*net.lonlat(np.array([[x + origin[0], origin[1] - z]])))[0]) - circuit['altitude']
            top = roof(g)
            return max(3.5, floor + height if height else top - circuit['altitude'] if top else floor + guess(g.area, x, z))

        height_of = above
    if 'cloud' in c:
        def height_of(g, height):
            return max(3, roof(g) or height or guess(g.area, *g.centroid.coords[0]))

        # Those that touch are one only if they are about as high.
        near = lap.buffer(c['reach'])
        layer = [({**t, 'height': 2 * round(height_of(g, t.get('height')) / 2)} if t['kind'] == 'building' and g.intersects(near) else t, g) for t, g in layer if not g.is_empty]
    buildings = buildings_of(layer, clear, flight(points[::3]), lap, c, height_of)
    if 'seen' in c:
        buildings = seen(buildings, points[::10], c['seen'])
        if c.get('plainer'):
            buildings = [b if Polygon(np.reshape(b[3:], (-1, 2))).distance(lap) < c['seen'] else plainer(b) for b in buildings]
    if 'behind' in c:
        # Where the game has no room for a tree: beside a house, a landmark or water.
        rings = [*(b[3:] for b in buildings), *scene['moat'], scene['river'], *(p['walls'][0] for p in scene['palaces']), *scene['landmarks'].values()]
        houses = shapely.union_all([Polygon(np.reshape(r, (-1, 2))).buffer(0) for r in rings])
        room = [houses.distance(Point(p)) > 3.45 for p in trees]
        trees, sizes = [t for t, k in zip(trees, room) if k], [v for v, k in zip(sizes, room) if k]
        buildings, seen_trees = behind(buildings, scene['palaces'], trees, sizes, points[::10], c['behind'], c['mansards'])
        # An empty place keeps the turn and the colour of the other trees.
        sizes = [v if k else 0 for v, k in zip(sizes, seen_trees)]
    out = {
        'notes': 'Built by tracks/source/city.py from OpenStreetMap. (c) OpenStreetMap contributors, ODbL.' + (' Buildings: Regione Lazio, Database Geotopografico, CC BY 4.0.' if c.get('surveyed') else '') + (' Buildings, trees and the moat: IGN, BD TOPO and LiDAR HD, Licence Ouverte 2.0.' if scene else '') + (' Heights and trees: Prefeitura de São Paulo, laser survey of 2017.' if 'cloud' in c else '') + (' Heights: Natural Resources Canada, HRDEM mosaic, Open Government Licence - Canada.' if c.get('roofs') else ''),
        'sea': round(-level, 2),
        **({'side': 'north', 'rise': c['rise']} if c.get('sea') == 'north' else {}),
        **({'side': 'none', **(grown if 'forts' in c else {})} if c.get('sea') == 'none' else {}),
        **({'rivers': rivers(c['rivers'], to_track, lap)} if 'rivers' in c else {}),
        'grid': {'x': x0, 'z': z0, 'step': spacing, 'columns': shore.shape[1], 'rows': shore.shape[0], 'reach': SHORE},
        # Far from any water there is no shore.
        'shore': '' if c.get('sea') == 'none' else base64.b64encode(shore.tobytes()).decode(),
        **({'riverbeds': [ring_of(g) for g in polygons([shapely.simplify(water.buffer(2).intersection(frame), 1.5)]) if g.area > 1500]} if 'riverbeds' in c else {}),
        'cover': {'step': COVER, 'columns': cover.shape[1], 'rows': cover.shape[0], 'runs': runs(cover)},
        **({'side': 'around', 'rise': c['rise'], 'quays': quays_of(water, frame, lap), 'far': skyline(c, to_track, frame.buffer(-1), lap)} if c.get('sea') == 'around' else {}),
        **({'side': 'beach', 'surf': surf_of(ocean, lap, c['surf']), 'mainland': coastline(c['coastline'], to_track, frame.buffer(-1))} if c.get('sea') == 'beach' else {}),
        **({'side': 'river', 'rise': c['rise'], 'mainland': coastline(c['coastline'], to_track, frame.buffer(-1), True), 'trench': [[x, z, half, round(y - base, 1)] for x, z, half, y in c['trench']], 'mountain': mountain(circuit, c, net, origin, base),
            'relief': base64.b64encode(terrain(circuit, c, net, origin, base, x0, z0, shore.shape[1], shore.shape[0], spacing).tobytes()).decode()} if c.get('sea') == 'river' else {}),
        'coast': [] if not beach else [[round(v) for v in p] for p in coast_of(ocean, z0, z1)],
        'buildings': buildings,
        # The yards of the houses farther off don't show from the track.
        **({'roofs': [roof_over(b[3:], *c['mansards'], b[2] > 0 and Polygon(np.reshape(b[3:], (-1, 2))).distance(lap) < c['behind']) if b[2] >= 0 else 0 for b in buildings]} if 'mansards' in c else {}),
        **drawn,
        **({'rails': rails(map_['roads'], frame, lap, c['rails'])} if 'rails' in c else {}),
        **({'pools': [ring_of(shapely.simplify(g, 0.8)) for g in polygons([unary_union([g.buffer(0.2) for t, g in map_['water'] if t['kind'] == 'water' and 'Polygon' in g.geom_type])]) if g.area > 300 and g.distance(lap) < c['lakes']], 'cones': c['cones'], 'light': True} if 'lakes' in c else {}),
        **scene,
        'streets': streets,
        'palms': [round(v, 1) for p in palms for v in p.coords[0]],
        'trees': [round(float(v), 1) for p in trees for v in p],
        # How high each of them is (m), 0 for one that no camera sees.
        **({'sizes': sizes} if sizes else {}),
        **({'pines': [round(float(v), 1) for p in pines for v in p]} if 'pines' in c else {}),
        'umbrellas': [round(float(v), 1) for p in umbrellas for v in p],
        **(marina(rng, map_['roads'], water, lap, *c['marina']) if 'marina' in c else {}),
        **({'boats': afloat(rng, water, lap, *c['afloat'])} if 'afloat' in c else {}),
    }
    if 'relief' in out:
        out['hidden'] = unseen(out, points)
    folder = HERE.parent / 'city'
    folder.mkdir(exist_ok=True)
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    for key in list(out)[1:]:
        text = text.replace(f',"{key}":', f',\n"{key}":', 1)
    (folder / f'{track_id}.json').write_text(text.replace('],[', '],\n[') + '\n')
    buildings = [b for b in buildings if b]
    corners = [len(b[3:]) // 2 for b in buildings]
    print(
        f'{track_id}: {len(out.get("boats", []))} boats, {len(out.get("docks", []))} docks, sea at {-level:.2f} m, {len(buildings)} blocks ({sum(b[2] == 2 for b in buildings)} beside the track, {sum(b[1] >= 40 for b in buildings)} of 40 m or more),'
        f' about {sum(3 * n - 2 for n in corners)} triangles, {len(streets)} streets, {len(palms)} palms, {len(pines)} pines, {len(trees)} trees, {len(umbrellas)} umbrellas, {len(text) / 1000:.0f} kB'
    )


def surf_of(ocean, lap, offs):
    """Where waves break: a line this far (m) off the beach for each of `offs`, as x, z of each point about 12 m apart."""
    out = []
    # The tiles' seams are not a shore.
    sea = max(polygons([ocean.buffer(1).buffer(-1).simplify(1.5)]), key=lambda g: g.area)
    near = lap.buffer(950)
    for off in offs:
        for g in polygons([sea.buffer(-off)]):
            line = shapely.line_merge(g.boundary.intersection(near))
            for part in getattr(line, 'geoms', [line]):
                if 'Line' in part.geom_type and part.length > 60:
                    n = round(part.length / 12)
                    out.append([off, *[round(v, 1) for i in range(n + 1) for v in part.interpolate(i / n, normalized=True).coords[0]]])
    return out


def coastline(area, to_track, near, river=False):
    """The land beyond the ground that is drawn: each piece as rings of x, z. The map counts rivers as land."""
    map_ = features(area, to_track, 12, ('earth', 'water'))
    earth = unary_union([g.buffer(1) for _, g in map_['earth'] if 'Polygon' in g.geom_type])
    if river:
        earth = earth.difference(unary_union([g.buffer(1) for t, g in map_['water'] if 'Polygon' in g.geom_type and g.area > 20000]))
    west, south, east, north = area
    earth = earth.intersection(MultiPoint(to_track(np.array([west, east, east, west]), np.array([south, south, north, north]))).envelope)
    land = [g for g in polygons([shapely.simplify(earth.difference(near), 9)]) if g.area > 4000]
    return [[[round(v) for p in ring.coords[:-1] for v in p] for ring in (g.exterior, *g.interiors)] for g in land]


# Further from the lap than this (m), a building that is seen has only its main corners.
PLAIN = 500


def plainer(building):
    """A building far away without its small steps and corners."""
    shape_ = Polygon(np.reshape(building[3:], (-1, 2)))
    plain = max(polygons([shapely.simplify(shape_.buffer(3, join_style='mitre').buffer(-3, join_style='mitre'), 3)]), key=lambda g: g.area, default=shape_)
    return [*building[:3], *ring_of(shapely.geometry.polygon.orient(plain), 1)] if len(plain.exterior.coords) < len(shape_.exterior.coords) else building


def seen(buildings, points, least):
    """Those that show from the track over the ones in front of them, and all that are near to it.

    The TV helicopter doesn't count: it looks down at the cars, and never sees further than the nearest buildings.
    """
    # Steps all round, how much has to show (degrees), and metres that the ground may be higher or lower there.
    STEPS, SHOWS, GROUND = 3600, 0.05, 1.5
    corners = [np.reshape(b[3:], (-1, 2)) for b in buildings]
    keep = np.array([min(np.hypot(*(points - p).T).min() for p in ring) < least for ring in corners])
    for x, z in points:
        # Where each is from here: from which direction to which, and how near and far.
        places = []
        for ring in corners:
            d = ring - (x, z)
            way = np.degrees(np.arctan2(d[:, 1], d[:, 0]))
            way = way[0] + (way - way[0] + 180) % 360 - 180
            far = np.hypot(*d.T)
            places.append((far.min(), far.max(), way.min(), way.max()))
        order = np.argsort([p[0] for p in places])
        # From a car, and from a camera on a stand.
        for eye in (2, 9):
            skyline = np.full(STEPS, -90.0)
            for i in order:
                near, far, a, b = places[i]
                if near < 1:
                    continue
                at = np.arange(math.floor(a / 360 * STEPS), math.ceil(b / 360 * STEPS) + 1) % STEPS
                top = buildings[i][1]
                if not keep[i] and (np.degrees(math.atan2(top + GROUND - eye, near)) > skyline[at] + SHOWS).any():
                    keep[i] = True
                # Its ends may not fill their steps.
                if buildings[i][0] == 0:
                    skyline[at[1:-1]] = np.maximum(skyline[at[1:-1]], np.degrees(math.atan2(top - GROUND - eye, far)))
    # The others leave an empty place, because a building's place in the list decides its colour.
    out = []
    for b, ring, k in zip(buildings, corners, keep):
        # Small steps in a wall don't show from afar.
        if k and min(np.hypot(*(points - p).T).min() for p in ring) > PLAIN:
            simple = shapely.simplify(Polygon(ring), 5)
            b = [*b[:3], *ring_of(shapely.geometry.polygon.orient(simple))]
        out.append(b if k else [])
    return out


def rails(roads, frame, lap, reach):
    """Railway lines on the ground, as x, z of each point."""
    lines = [g for t, g in roads if t['kind'] == 'rail' and t.get('kind_detail') in ('rail', 'light_rail') and 'Line' in g.geom_type]
    merged = shapely.line_merge(unary_union(lines)).intersection(frame).intersection(lap.buffer(reach))
    return [[round(v, 1) for p in shapely.simplify(g, 0.4).coords for v in p] for g in getattr(merged, 'geoms', [merged]) if 'Line' in g.geom_type and g.length > 60]


def behind(buildings, palaces, trees, sizes, points, least, roof):
    """The buildings, those that no camera at the track sees as plain blocks with detail -1, and for each tree whether one sees it."""
    # With their roofs on, although only the walls hide what is behind them: seen() takes the ground to be uneven by as much.
    high = [[b[0], b[1] + roof[0] * roof[1], *b[2:]] for b in buildings]
    walls = [[0, p['gutter'], 0, *p['walls'][0]] for p in palaces]
    # Off the ground, so that they hide nothing.
    crowns = [[1, h + 2, 0, x - 3, z - 3, x + 3, z - 3, x + 3, z + 3, x - 3, z + 3] for (x, z), h in zip(trees, sizes)]
    shown = seen(high + walls + crowns, points, least)
    lap = LineString(points)
    woods = MultiPoint(trees)
    out = []
    for b, k in zip(buildings, shown):
        shape_ = Polygon(np.reshape(b[3:], (-1, 2)))
        if not k or shape_.distance(lap) > least:
            # Without the small steps and gaps between houses, which don't show from there either.
            plain = shapely.simplify(shape_.buffer(4, join_style='mitre').buffer(-4, join_style='mitre'), 4.5 if k else 9)
            plain = max(polygons([plain]), key=lambda g: g.area)
            # Not over a tree that had room.
            ring = b[3:] if plain.distance(woods) < 4 else ring_of(shapely.geometry.polygon.orient(plain), 0)
            b = [*b[:3], *ring] if k else [0, round(b[1] + roof[0] * roof[1]), -1, *ring]
        out.append(b)
    return out, [bool(k) for k in shown[len(high) + len(walls):]]


def outside(streets, taken):
    """Streets without what runs through a shape."""
    out = []
    for width, *line in streets:
        left = LineString(np.reshape(line, (-1, 2))).difference(taken)
        out += [[width, *[round(v, 1) for p in g.coords for v in p]] for g in getattr(left, 'geoms', [left]) if g.length > 25]
    return out


def rivers(area, to_track, lap):
    """Wide water as far as it can be seen: each piece as rings of x, z."""
    water = unary_union([g.buffer(1) for t, g in features(area, to_track, 13, ('water',))['water'] if 'Polygon' in g.geom_type])
    pieces = [g for g in polygons([shapely.simplify(water, 4)]) if g.area > 12_000 and g.distance(lap) > 40]
    return [[[round(v) for p in ring.coords[:-1] for v in p] for ring in (g.exterior, *(r for r in g.interiors if Polygon(r).area > 4000))] for g in pieces]


def quays_of(water, frame, lap):
    """The edge of the water as lines, x, z of each corner. The land is always on the same side: see newYork.ts."""
    out = []
    for g in polygons([shapely.simplify(water.intersection(frame.buffer(30)), 0.8)]):
        g = shapely.geometry.polygon.orient(g)
        for ring in (g.exterior, *g.interiors):
            corners = np.array(ring.coords)
            line = []
            for a, b in zip(corners, corners[1:]):
                edge = LineString([a, b])
                if frame.buffer(-1).contains(edge) and edge.distance(lap) < 620:
                    line = line or [a]
                    line.append(b)
                elif line:
                    out.append(line)
                    line = []
            if line:
                out.append(line)
    return [[round(float(v), 1) for p in line for v in p] for line in out]


def coast_of(ocean, z0, z1):
    """[x, z] along the open sea's western edge, north to south."""
    out = []
    for z in np.arange(z0, z1 + 60, 60):
        cut = ocean.intersection(LineString([(-5000, z), (5000, z)]))
        parts = [g for g in getattr(cut, 'geoms', [cut]) if not g.is_empty]
        if parts:
            out.append((max(parts, key=lambda g: g.bounds[2]).bounds[0], z))
    return out


if __name__ == '__main__':
    for track in sys.argv[1:] or CITIES:
        build(track)
