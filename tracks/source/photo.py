"""Measures a circuit's road and what lies beside it on an aerial photo, into <id>-measured.csv, for build.py. Usage: python3 photo.py dijon

The white lines at the road's edges are found by the script. How far the tarmac and the barriers reach was read by eye off
the strip it saves in cache/: the photo unrolled along the lap, 4 pixels to a metre, right of the road on top.
Columns: middle of the road (metres east and north, as in circuits.py), width between the lines, then for left and right
metres from the line to the end of the tarmac, metres to the barrier, and whether gravel lies in between.
"""
import io
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter1d, map_coordinates, uniform_filter1d

import build
import geo
from circuits import CIRCUITS, NOT_THE_LAP

IGN_PHOTO = (
    'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLES='
    '&CRS=EPSG:2154&FORMAT=image/jpeg&BBOX={},{},{},{}&WIDTH={}&HEIGHT={}'
)
PIXEL = 0.2  # metres
SPACING = 5  # metres between the rows of the file

# Read off the strip: [metres along the mapped lap from `photo_from`, metres from its middle].
BESIDE = {
    'dijon': {
        'from': (150, 482),  # where the strip starts
        # Where a line is hidden by a kerb's paint, or runs together with the pit lane's: straight across from one end to the other.
        'hidden': {'left': [(1250, 1322), (1522, 1602)], 'right': [(650, 668), (1395, 1425), (2775, 2885), (3628, 3692)]},
        'tarmac': {
            'left': [(0, 8.3), (170, 8.5), (176, 16), (195, 25), (215, 19), (240, 12), (262, 8.5), (300, 7.3), (450, 7.5), (550, 8), (600, 7.3), (930, 7.3), (936, 13), (960, 14), (985, 15), (1005, 15), (1015, 13), (1030, 11.5), (1050, 9), (1200, 8.5), (1260, 7), (1330, 7.5), (1360, 9.5), (1367, 12), (1380, 19), (1404, 19), (1415, 13.5), (1470, 12), (1520, 10.5), (1600, 9), (1606, 5.5), (1700, 6), (1880, 7), (2050, 7), (2150, 6), (2250, 7.5), (2380, 7.5), (2384, 14), (2850, 14), (2870, 12), (2930, 12), (2975, 9), (3120, 8.3), (3514, 8), (3517, 10.5), (3720, 8), (3729, 8.3)],
            'right': [(0, 10), (165, 11), (180, 12), (250, 11.5), (324, 11), (330, 17), (350, 15), (450, 13.5), (500, 12.5), (506, 9), (568, 8), (572, 17), (590, 20), (640, 22), (720, 22), (760, 17), (790, 12), (800, 9), (850, 7.5), (905, 7.5), (912, 11.5), (945, 11.5), (965, 13), (985, 17), (1035, 17), (1040, 20), (1080, 20), (1100, 16), (1135, 20), (1185, 19), (1240, 14), (1290, 13), (1350, 14.5), (1500, 15), (1560, 12), (1605, 11), (1610, 5.5), (1722, 5.5), (1728, 12), (1770, 12.5), (1790, 25), (1810, 22), (1830, 12), (1850, 9), (1880, 8), (2005, 7.5), (2258, 7.5), (2264, 13.5), (2400, 11), (2700, 9.5), (2810, 9.5), (2870, 12), (2950, 14), (3515, 14), (3520, 12), (3720, 11), (3729, 10)],
        },
        'barrier': {
            'left': [(0, 15), (170, 15), (176, 45), (270, 45), (280, 30), (300, 24), (350, 26), (450, 27.5), (500, 25.5), (560, 27), (605, 24), (615, 28), (640, 26), (670, 27), (700, 32), (730, 42), (740, 45), (940, 45), (950, 43), (975, 38), (1000, 25), (1005, 21), (1015, 21), (1030, 17), (1045, 12), (1100, 11), (1150, 14.5), (1200, 10), (1220, 9), (1280, 11), (1300, 16), (1340, 26), (1365, 35), (1400, 45), (1410, 45), (1430, 27), (1480, 26), (1500, 24), (1560, 19), (1620, 15), (1680, 14), (1750, 15), (1780, 19), (1815, 19), (1825, 28), (1870, 36), (2180, 36), (2230, 32), (2400, 32), (2450, 38), (2490, 41), (2550, 43), (2700, 43), (2780, 42), (2810, 36), (2820, 32), (2870, 21), (2920, 12.5), (2980, 10), (3120, 8.5), (3514, 8.2), (3517, 10.7), (3720, 8.2), (3723, 15), (3729, 15)],
            'right': [(0, 10), (150, 10), (170, 13), (175, 15), (210, 21), (270, 22), (300, 20), (350, 15), (450, 13.5), (520, 12.5), (568, 13), (572, 17), (590, 20), (640, 22), (720, 22), (760, 17), (790, 13), (810, 11.5), (945, 11.5), (960, 14), (980, 22), (990, 33), (1000, 42), (1015, 44), (1035, 40), (1100, 38), (1110, 30), (1130, 22), (1185, 20), (1240, 15), (1290, 13), (1350, 14.5), (1500, 15), (1560, 12), (1600, 11), (1700, 12.5), (1770, 12.5), (1780, 17), (1785, 45), (1825, 40), (1850, 30), (1935, 29), (1960, 22), (1990, 14), (2005, 11), (2060, 12.5), (2100, 13), (2258, 13.5), (2270, 17), (2280, 13), (2400, 11), (2470, 10), (2700, 9.5), (2810, 9.5), (2870, 14), (2950, 17), (3165, 17), (3180, 25), (3500, 25), (3515, 12.5), (3620, 12.5), (3720, 11), (3729, 10)],
        },
        # Gravel from the end of the tarmac to the barrier.
        'gravel': {'left': [(195, 1003), (1362, 1414), (2384, 2925)], 'right': [(995, 1036), (1795, 2006)]},
    }
}


def photo(track_id, line, to, reach=60):
    """The aerial photo around the lap, and the places of its left and top edges."""
    x, y = to(line)
    west, south = (int(v.min() - reach) // 250 * 250 for v in (x, y))
    columns, rows = (int(np.ceil((v.max() + reach - low) / 250)) for v, low in ((x, west), (y, south)))
    size, north = round(250 / PIXEL), south + rows * 250
    picture = Image.new('RGB', (columns * size, rows * size))

    def load(cell):
        a, b = west + cell[0] * 250, south + cell[1] * 250
        path = geo.CACHE / track_id / f'photo_{a}_{b}.jpg'
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(geo.fetch(IGN_PHOTO.format(a, b, a + 250, b + 250, size, size)))
        return path.read_bytes()

    cells = [(i, j) for i in range(columns) for j in range(rows)]
    with ThreadPoolExecutor(4) as pool:
        for (i, j), data in zip(cells, pool.map(load, cells)):
            picture.paste(Image.open(io.BytesIO(data)), (i * size, (rows - 1 - j) * size))
    return np.asarray(picture), west, north


def white_line(shine, across, low, high):
    """The smoothest bright line along the lap between two distances from the middle, as a distance for each row."""
    inside = np.nonzero((across >= low) & (across <= high))[0]
    n, m, lead = len(shine), len(inside), 400
    price = -np.r_[shine[:, inside], shine[:lead, inside]]  # round past the start, so that it joins up
    steps = np.arange(-2, 3)
    cost, back = price[0].copy(), []
    for row in price[1:]:
        before = np.full((len(steps), m), 1e9)
        for q, j in enumerate(steps):
            a, b = max(0, -j), min(m, m - j)
            before[q, a:b] = cost[a + j : b + j] + 4 * abs(j)
        best = before.argmin(0)
        cost = before[best, np.arange(m)] + row
        back.append(best + steps[0])
    at = [int(cost.argmin())]
    for step in back[::-1]:
        at.append(at[-1] + step[at[-1]])
    at = np.array(at[::-1])
    return across[inside][np.r_[at[n : n + lead], at[lead:n]]]


def measure(track_id):
    c, read = CIRCUITS[track_id], BESIDE[track_id]
    net = geo.Network(c['data'], c['box'], ('raceway',))
    route = net.route([read['from'], *c['via']], lambda road: road not in NOT_THE_LAP)
    line = build.smooth(net.points[route], net.vertex[route], True)
    line, length = build.resample(line, round(2 * np.hypot(*np.diff(np.r_[line, line[:1]], axis=0).T).sum()), True)
    s = np.arange(len(line)) * length / len(line)
    t = build.tangents(line, True)
    right = np.column_stack([t[:, 1], -t[:, 0]])
    national = Transformer.from_crs(4326, 2154, always_xy=True)
    to = lambda p: national.transform(*net.lonlat(p))
    picture, west, north = photo(track_id, line, to)

    def unrolled(across, band):
        x, y = to(line[:, None] + right[:, None] * across[None, :, None])
        return map_coordinates(band, [(north - y) / PIXEL - 0.5, (x - west) / PIXEL - 0.5], order=1)

    wide = np.arange(-45, 45, 0.25)
    strip = np.stack([unrolled(wide, picture[..., k]) for k in range(3)], -1)
    Image.fromarray(np.rot90(strip)).save(geo.CACHE / f'{track_id}-strip.png')

    across = np.arange(-12, 12.01, 0.1)
    bright = uniform_filter1d(unrolled(across, picture.min(2).astype(np.float32)), 5, axis=0, mode='wrap')
    bright = uniform_filter1d(bright, 3, axis=1)
    shine = np.clip(np.minimum(bright - np.roll(bright, 5, 1), bright - np.roll(bright, -5, 1)), 0, 45)
    edges = {'left': white_line(shine, across, -9, -3.2), 'right': white_line(shine, across, 3.2, 9)}
    for side, edge in edges.items():
        seen = np.ones(len(s), bool)
        for a, b in read['hidden'][side]:
            seen &= (s < a) | (s > b)
        edges[side] = gaussian_filter1d(np.interp(s, s[seen], edge[seen]), 8, mode='wrap')
    left, right_edge = edges['left'], edges['right']
    middle, width = (left + right_edge) / 2, right_edge - left
    columns = [line + right * middle[:, None], width]
    for side, edge in (('left', -left), ('right', right_edge)):
        tarmac, barrier = (np.interp(s, *np.array(read[what][side]).T) - edge for what in ('tarmac', 'barrier'))
        gravel = np.any([(s >= a) & (s <= b) for a, b in read['gravel'][side]], axis=0)
        barrier = np.maximum(barrier, 1)
        columns += [np.clip(tarmac, 0, barrier), barrier, gravel]
    table = np.column_stack(columns)[:: 2 * SPACING]
    np.savetxt(build.HERE / f'{track_id}-measured.csv', table, delimiter=',', fmt=['%.2f'] * 3 + ['%.1f', '%.1f', '%d'] * 2)
    print(f'{track_id}: width {np.percentile(width, [0, 10, 50, 90, 100]).round(1)} m')


if __name__ == '__main__':
    for track in sys.argv[1:] or BESIDE:
        measure(track)
