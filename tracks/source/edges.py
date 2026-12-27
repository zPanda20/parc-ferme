"""Finds an oval's outside wall and the width of its road in the laser survey's own points: writes <id>-edges.csv.

    python3 edges.py michigan-oval milwaukee-oval

The wall stands up out of the points beside the road. How far the inside edge is from it was read by eye off the picture
this script saves in cache/, where the laser's brightness shows painted lines, tarmac (dark) and grass (light).

Charlotte's laser points aren't open to us, so its wall and the painted line inside the road come from an aerial photo.
"""
import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor

import laspy
import numpy as np
from PIL import Image
from pyproj import Transformer
from rasterio.io import MemoryFile
from scipy.ndimage import gaussian_filter1d, map_coordinates, median_filter
from scipy.spatial import cKDTree
from scipy.stats import binned_statistic_2d

import geo
from build import HERE, LAND, STEP, WALL_GAP, oval, resample, smooth, tangents
from circuits import CIRCUITS

EVERY = 10  # metres along the lap between two places where the edges are measured
REACH = 45  # metres either side of the lap

# survey: the points. inside: [metres from the start line, metres from the wall in to the inside edge of the road].
OVALS = {
    # To the white line, with the apron beyond it.
    'michigan-oval': {
        'survey': 'USGS_LPC_MI_31Co_Lenawee_2017_LAS_2019',
        'inside': [(0, 14.3), (380, 14.6), (440, 16), (500, 17), (560, 18.2), (620, 18.9), (1130, 18.9), (1230, 18.2), (1270, 16.8), (1320, 15), (1900, 14.8), (1950, 16.5), (2000, 18.6), (2050, 19), (2500, 19), (2640, 18.6), (2740, 17), (2800, 16.5), (2890, 15.5), (2930, 14.3)],
    },
    # To the end of the tarmac, or the pit wall, less an apron of 4 m: there is no line to go by.
    'milwaukee-oval': {
        'survey': 'USGS_LPC_WI_SEWRPC_2017_LAS_2019',
        'apron': 4,
        'inside': [(0, 22), (120, 22), (170, 21), (210, 22), (250, 25), (300, 25.3), (360, 25.8), (400, 22.8), (450, 21.8), (500, 20.5), (550, 18.3), (600, 17.5), (640, 18), (900, 18.2), (950, 19), (1000, 18.5), (1050, 19.5), (1100, 21), (1150, 22), (1200, 23), (1250, 24.3), (1300, 24.8), (1340, 24.5), (1400, 21.5), (1480, 18.3), (1530, 21), (1560, 22)],
    },
    # To the white line, with the apron beyond it. The survey is from before the oval was torn down.
    'auto-club-oval': {
        'survey': 'USGS_LPC_CA_SanBernardinoCo_AreaA_2013_LAS_2018',
        'inside': [(0, 16), (390, 16), (428, 16.5), (485, 17.6), (600, 19.3), (646, 20), (727, 20.4), (1115, 20.2), (1196, 17.8), (1293, 16.4), (1890, 16.4), (1940, 16.8), (2036, 18.5), (2117, 20.1), (2165, 20.3), (2601, 20.3), (2666, 18.9), (2747, 17.2), (2812, 16.2), (2868, 16)],
    },
    'bristol-oval': {
        'survey': 'USGS_LPC_TN_Eastern_2_16_B16_Del4_2016_LAS_2017',
        'again': 2,
        'inside': [(0, 13), (60, 13.1), (110, 11.6), (150, 11.4), (300, 11.3), (330, 12.4), (350, 13), (380, 12.8), (410, 12.4), (480, 13.3), (520, 12), (550, 11.6), (650, 11.3), (745, 11.2), (770, 11.7), (800, 12.6), (830, 13)],
    },
    'chicagoland-oval': {
        'survey': 'USGS_LPC_IL_5County_WillCo_2014_LAS_2016',
        'again': 2,  # times to look again from the wall found: the map runs along the apron out of turn 3
        'inside': [(0, 14.6), (240, 14.7), (290, 15), (370, 15), (410, 14.6), (980, 14.7), (1040, 15.4), (1470, 15.4), (1550, 14.7), (2060, 14.7), (2180, 15.2), (2330, 15.3), (2420, 14.7)],
    },
    # To the yellow line, with the apron beyond it.
    'talladega-oval': {
        'survey': 'AL_17Co_2_2020',
        'again': 2,
        'inside': [(0, 16), (100, 14.6), (200, 13.7), (300, 13), (400, 12.3), (490, 11.1), (590, 10.8), (890, 10.8), (990, 10.4), (1050, 10.7), (1090, 11.2), (1140, 11.8), (1230, 12.4), (1280, 13), (1350, 13.8), (2140, 13.8), (2220, 13.2), (2270, 12.9), (2370, 11.9), (2470, 11.4), (2570, 11), (2870, 11), (3010, 11.1), (3110, 11.9), (3210, 12.8), (3290, 13.5), (3360, 14.1), (3460, 16.8), (3660, 17), (3750, 16.4), (3830, 16), (4000, 15.9), (4060, 15.5), (4150, 16.6), (4240, 16.9)],
    },
    # As it is since 2012, when the turns were rebuilt steeper towards the wall.
    'kansas-oval': {
        'survey': 'KS_Statewide_B16_2018',
        'again': 2,
        'inside': [(0, 14.1), (360, 13.9), (400, 13.1), (440, 12.8), (500, 12.4), (550, 11.9), (640, 12.3), (690, 11.5), (740, 12.5), (870, 12.7), (950, 13.3), (1040, 14), (1090, 14.4), (1370, 14.4), (1430, 14), (1490, 13.6), (1600, 13.4), (1970, 13.4), (2030, 13.7), (2130, 14), (2300, 13.9)],
    },
    # To the yellow line, with the apron beyond it. On the front straight there is no line: there it is to the pit wall.
    'pocono-oval': {
        'survey': 'PA_Northcentral_B5_2019',
        'again': 2,
        'inside': [(0, 21.3), (484, 21.3), (704, 20.9), (744, 20.2), (784, 19.9), (844, 19.9), (884, 19.6), (934, 19.1), (1034, 18.9), (1154, 18.4), (1264, 18.5), (1294, 18), (1334, 17.2), (1384, 16.8), (2184, 16.8), (2234, 16.4), (2314, 15.9), (2364, 15.9), (2424, 15.5), (2454, 16.2), (2484, 16.7), (2984, 16.9), (3064, 17.3), (3114, 18.4), (3144, 18.5), (3184, 18.2), (3234, 17.9), (3284, 17.8), (3374, 17.2), (3424, 17.4), (3484, 18.1), (3514, 18.3), (3584, 19.2), (3634, 20.2), (3684, 21), (3734, 21.3)],
    },
    # To the end of the concrete, where the banking stops too and the asphalt apron begins.
    'dover-oval': {
        'survey': 'DE_Statewide_1_B23',
        'again': 2,  # the map runs less than 5.5 m from the wall in places
        'inside': [(0, 13.8), (170, 13.8), (190, 13.2), (210, 13.6), (270, 14.1), (430, 14.1), (590, 13.8), (630, 13.1), (690, 13.1), (750, 13.4), (970, 13.6), (1010, 13.2), (1050, 13.8), (1110, 14), (1370, 14), (1430, 13.5), (1460, 12.8), (1490, 13.2), (1570, 13.4), (1630, 13.7)],
    },
    'las-vegas-oval': {
        'survey': 'USGS_LPC_NV_LasVegas_QL1_2016_LAS_2018',
        'inside': [(0, 15.3), (340, 15.3), (370, 14.6), (420, 14.2), (900, 14.2), (950, 13.4), (980, 12.9), (1010, 14), (1040, 15), (1080, 15.4), (1400, 15.3), (1440, 14.3), (1470, 13), (1490, 12.8), (1520, 13.3), (1560, 14.1), (2060, 14.3), (2085, 15), (2110, 15.3)],
    },
    # To the white line, which is as far from the wall all the way round, with the apron beyond it.
    'homestead-oval': {
        'survey': geo.NOAA_POINTS + 'geoid18/10338',  # Miami-Dade County, 2021
        'crs': 6346,
        'again': 2,
        'inside': [(0, 15.6)],
    },
}

NAIP = 'https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/{},{},{},{}/{}x{}.tif?collection=naip&item={}&assets=image&asset_bidx=image%7C1,2,3'

# item: the photo. box: the part of it. wall, line: about where they are, [metres from the start line, metres right of the mapped lap].
# hidden: where the line stops at the ways in and out of the pits; it goes straight across there.
PHOTOS = {
    'charlotte-oval': {
        'item': 'nc_m_3508043_ne_17_030_20250622',
        'box': (-80.6880, 35.3462, -80.6785, 35.3567),
        'wall': [(0, 6.8), (60, 6.3), (90, 6.9), (110, 8.2), (140, 8.6), (170, 7.3), (200, 6.9), (240, 7.2), (300, 6.2), (340, 5.6), (380, 5), (470, 5), (520, 3.6), (580, 2.3), (640, 4), (700, 4.9), (880, 5.4), (950, 7), (1000, 7.3), (1430, 7.2), (1470, 5.3), (1520, 4), (1560, 4.3), (1620, 5.2), (1750, 5), (1880, 4.7), (2000, 5.3), (2050, 6.8), (2100, 7.6), (2170, 7.5), (2200, 8.2), (2230, 8.8), (2260, 8), (2290, 6.5), (2320, 6.4)],
        'line': [(0, -8.4), (60, -9), (90, -8), (120, -6.7), (150, -6.8), (170, -8), (200, -8.4), (250, -8.1), (320, -5.6), (360, -6.3), (480, -6.5), (570, -8.9), (650, -7), (720, -6.5), (800, -6.3), (880, -7.3), (940, -6), (1100, -5.2), (1440, -4.7), (1470, -5.8), (1520, -7), (1600, -6.7), (1800, -6), (1870, -6.5), (2000, -6.6), (2060, -9), (2110, -7.8), (2170, -8), (2220, -6.5), (2260, -7.3), (2290, -9)],
        'hidden': [(255, 325), (2005, 2062)],
    },
}


def laser_points(survey, net, lap, crs=3857):
    """x, y, z, brightness and class of the points near `lap`, from an Entwine point cloud: a name of the USGS's, or an address and its `crs`."""
    root = f'{survey if survey.startswith("https:") else geo.USGS_POINTS + survey}/'
    low = json.loads(geo.fetch(root + 'ept.json'))['bounds']
    size = low[3] - low[0]
    near = cKDTree(np.column_stack(Transformer.from_crs(4326, crs, always_xy=True).transform(*net.lonlat(lap))))
    counts, todo, blocks = {}, ['0-0-0-0'], []
    more = lambda key: counts.update(json.loads(geo.fetch(f'{root}ept-hierarchy/{key}.json')))
    more('0-0-0-0')
    while todo:
        key = todo.pop()
        d, x, y, z = map(int, key.split('-'))
        s = size / 2**d
        if key not in counts or near.query([low[0] + (x + 0.5) * s, low[1] + (y + 0.5) * s])[0] > s * 0.71 + REACH * 1.4:
            continue
        if counts[key] == -1:
            more(key)
        blocks.append(key)
        todo += [f'{d + 1}-{2 * x + i}-{2 * y + j}-{2 * z + k}' for i in (0, 1) for j in (0, 1) for k in (0, 1)]

    def load(key):
        p = laspy.read(io.BytesIO(geo.fetch(f'{root}ept-data/{key}.laz')))
        out = np.column_stack([p.x, p.y, p.z, p.intensity, p.classification]).astype(float)
        return out[near.query(out[:, :2], distance_upper_bound=REACH * 1.4)[0] < np.inf]

    with ThreadPoolExecutor(12) as pool:
        points = np.concatenate(list(pool.map(load, blocks)))
    lon, lat = Transformer.from_crs(crs, 4326, always_xy=True).transform(*points[:, :2].T)
    points[:, 0], points[:, 1] = net.local.transform(lon, lat)
    points[points[:, 4] == 8, 4] = 2  # ground points picked out as the key ones
    return points[points[:, 4] <= 2]  # without noise


def wall_beside(lap, points):
    """Metres from `lap` out to the wall, every EVERY metres; and for each point, how far out it is and the nearest place on the lap."""
    t = tangents(lap, True)
    right = np.column_stack([t[:, 1], -t[:, 0]])
    j = cKDTree(lap).query(points[:, :2])[1]
    off = ((points[:, :2] - lap[j]) * right[j]).sum(1)
    count = round(len(lap) * STEP / EVERY)
    place = j * count // len(lap)
    wall = np.full(count, np.nan)
    for i in range(count):
        here = place == i
        o, z, ground = off[here], points[here, 2], points[here, 4] == 2
        road = ground & (o > 0) & (o < 6)
        if road.sum() < 20:
            continue
        up = z - np.polyval(np.polyfit(o[road], z[road], 1), o)
        tall = np.sort(o[(o > 5.5) & (o < 17) & (up > 0.45) & (up < 1.6)])
        close = np.nonzero(tall[4:] - tall[:-4] < 0.4)[0]  # five points close together: not a bird or a post
        if len(close):
            wall[i] = tall[close[0]]
    seen = ~np.isnan(wall)
    print(f'wall seen at {seen.sum()} of {count} places')
    wall = np.interp(np.arange(count), np.nonzero(seen)[0], wall[seen], period=count)
    wall = gaussian_filter1d(median_filter(wall, 7, mode='wrap'), 1.5, mode='wrap')
    return wall, off, j


def as_mapped(track_id):
    """The map's roads and the lap as the map and the terrain have it, from the start line."""
    c = {**CIRCUITS[track_id], 'id': ''}
    net = geo.Network(c['data'], c['box'], c.get('kinds', () if 'trace' in c else ('raceway',)), c.get('trace', ()))
    land = LAND.get(c['data'], geo.survey)(c['data'], c['box'])
    lap = oval(c, net, lambda p: land(*net.lonlat(p)))
    return net, np.roll(lap, -cKDTree(lap).query(c['start'])[1], 0)


def find_on_photo(track_id):
    known = PHOTOS[track_id]
    net, lap = as_mapped(track_id)
    path = geo.CACHE / CIRCUITS[track_id]['data'] / 'photo.tif'
    if not path.exists():
        west, south, east, north = known['box']
        size = round((east - west) * 111320 * np.cos(np.radians(south)) / 0.3), round((north - south) * 111320 / 0.3)
        path.write_bytes(geo.fetch(NAIP.format(west, south, east, north, *size, known['item'])))
    with MemoryFile(path.read_bytes()) as file, file.open() as f:
        light, place, to = f.read().astype(float).mean(0), ~f.transform, Transformer.from_crs(4326, f.crs, always_xy=True)
    length = len(lap) * STEP
    s = np.arange(0, length, 0.5)
    lap, _ = resample(lap, len(s), True)
    t = tangents(lap, True)
    right = np.column_stack([t[:, 1], -t[:, 0]])

    def beside(name, reach, score):
        """Where `score` of the brightness across the road is best, near the place read by eye."""
        guess = np.interp(s, *np.array(known[name], float).T, period=length)
        across = np.arange(-reach - 1, reach + 1.01, 0.1)
        p = lap[:, None] + right[:, None] * (guess[:, None] + across)[..., None]
        column, row = place * to.transform(*net.lonlat(p))
        seen = gaussian_filter1d(map_coordinates(light, [row - 0.5, column - 0.5], order=1), 6, axis=0, mode='wrap')
        good = np.abs(across) <= reach
        return guess + across[good][score(seen)[:, good].argmax(1)]

    wall = beside('wall', 1.2, lambda seen: gaussian_filter1d(seen, 3, axis=1, order=1))  # from dark tarmac to the white wall
    line = beside('line', 1.2, lambda seen: gaussian_filter1d(seen, 3, axis=1) - gaussian_filter1d(seen, 10, axis=1))
    shown = ~np.any([(s > a) & (s < b) for a, b in known['hidden']], axis=0)
    even = lambda v: gaussian_filter1d(median_filter(v, 81, mode='wrap'), 20, mode='wrap')
    wall = even(wall)
    line = even(np.interp(s, s[shown], line[shown], period=length))
    rows = np.arange(EVERY, len(s), 2 * EVERY)
    width = wall - line - WALL_GAP
    np.savetxt(HERE / f'{track_id}-edges.csv', np.column_stack([lap + right * wall[:, None], width])[rows], fmt='%.2f', delimiter=',')
    print(f'{track_id}: road {width.min():.1f} to {width.max():.1f} m wide')


def find(track_id):
    known = OVALS[track_id]
    c = CIRCUITS[track_id]
    net, lap = as_mapped(track_id)
    points = laser_points(known['survey'], net, lap, known.get('crs', 3857))
    wall, off, j = wall_beside(lap, points)
    for _ in range(known.get('again', 0)):
        t = tangents(lap, True)
        middle = lap + np.column_stack([t[:, 1], -t[:, 0]]) * (np.interp(np.arange(len(lap)) * STEP, (np.arange(len(wall)) + 0.5) * EVERY, wall, period=len(lap) * STEP) - 9)[:, None]
        middle = smooth(middle, np.ones(len(middle), bool), True, 1e5)
        lap, _ = resample(middle, round(np.hypot(*(middle - np.roll(middle, 1, 0)).T).sum() / STEP), True)
        wall, off, j = wall_beside(lap, points)
    t = tangents(lap, True)
    right = np.column_stack([t[:, 1], -t[:, 0]])
    count = len(wall)
    s = (np.arange(count) + 0.5) * EVERY
    at = np.round(s / STEP).astype(int) % len(lap)
    inside = np.interp(s, *np.array(known['inside'], float).T, period=len(lap) * STEP)
    width = inside - known.get('apron', 0) - WALL_GAP
    np.savetxt(HERE / f'{track_id}-edges.csv', np.column_stack([lap[at] + right[at] * wall[:, None], width]), fmt='%.2f', delimiter=',')
    ground = points[:, 4] == 2
    inward = np.interp(j * STEP, s, wall, period=len(lap) * STEP) - off
    light = binned_statistic_2d(inward[ground], (j * STEP)[ground], points[ground, 3], 'median', [np.arange(-2, 34, 0.25), np.arange(0, len(lap) * STEP + 1, 4)])[0]
    dark, bright = np.nanpercentile(light, (2, 90))
    picture = np.nan_to_num(np.clip((light - dark) / (bright - dark), 0, 1) * 255, nan=255).astype(np.uint8)
    Image.fromarray(picture).resize((picture.shape[1] * 4, picture.shape[0] * 5), Image.NEAREST).save(geo.CACHE / f'{track_id}-across.png')
    print(f'{track_id}: road {width.min():.1f} to {width.max():.1f} m wide')


if __name__ == '__main__':
    for track in sys.argv[1:] or [*OVALS, *PHOTOS]:
        (find_on_photo if track in PHOTOS else find)(track)
