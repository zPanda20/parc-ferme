"""Open map and height data for a circuit, downloaded once into cache/.

- Roads: OpenStreetMap, as Protomaps vector tiles.
- Heights: Mapterhorn terrain tiles (national laser surveys), USGS 1 m for Watkins Glen and Long Beach, the city of
  São Paulo's laser points for Interlagos, the region of Tuscany's 1 m survey for Mugello,
  the region of Emilia-Romagna's 0.5 m survey for Imola, IGN's LiDAR HD (0.5 m) for Dijon and Paris, the Czech survey office's
  2 m grid for Brno, Hong Kong's 0.5 m survey, the region of Lazio's 5 m grid for Rome,
  Canada's 1 m mosaic for Montreal's streets, the city's spot heights for Seoul, Copernicus 30 m
  where nothing better is open.
"""
import gzip
import heapq
import io
import json
import math
import pickle
import re
import time
import urllib.request
import zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from pathlib import Path

import laspy
import mapbox_vector_tile
import numpy as np
import rasterio
import rasterio.merge
from PIL import Image
from pmtiles.reader import Reader
from pyproj import CRS, Transformer
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

CACHE = Path(__file__).parent / 'cache'
TILES = 'https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/'
USGS = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/'
TERRAIN = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'
COPERNICUS = 'https://copernicus-dem-30m.s3.amazonaws.com/'
USGS_POINTS = 'https://usgs-lidar-public.s3.us-west-2.amazonaws.com/'
NOAA_POINTS = 'https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/entwine/'
SAO_PAULO = 'https://ept-m3dc-pmsp.s3.sa-east-1.amazonaws.com/'
TUSCANY = 'https://www502.regione.toscana.it/geoscopio/download/altimetria/lidar/dtm/'
EMILIA_ROMAGNA = (
    'https://servizigis.regione.emilia-romagna.it/wcs/dtmrer2022?service=WCS&version=1.0.0&request=GetCoverage'
    '&coverage=1&CRS=EPSG:7791&format=GeoTIFF&interpolation=nearest%20neighbor'
)
IGN = (
    'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'
    '&STYLES=normal&CRS=EPSG:2154&FORMAT=image/geotiff'
)
CZECHIA = 'https://ags.cuzk.gov.cz/arcgis2/rest/services/{}/ImageServer/exportImage?f=image&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation'
HONG_KONG = 'https://bulkdata.csdi.gov.hk/cedd/lidar/2020dtm/'
CANADA = 'https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-mosaic-1m/'
LAZIO = 'https://geoportale.regione.lazio.it/cartografia/'
# The southern halls of the ExCeL: metres east and north of the middle of London's box, and their floor above the sea.
EXCEL_HALLS = (-336, -78, 248, 9)
EXCEL_FLOOR = 10.4
LAZIO_SHEETS = ('374141', '374142', '374143', '374144')
HONG_KONG_SHEETS = ('11SW8B(e833n816,e834n816)', '11SW8D(e833n815,e834n816)', '11SW9A(e834n816,e835n816)', '11SW9C(e834n815,e835n816)')
TUSCANY_SHEETS = (
    '21l10_1x1_dtm_001_2006_3003_e595721e9a8b5eca4910078348943635.zip',
    '21l11_1x1_dtm_001_2006_3003_a4589bdc015045b6cf65bb45cd8fa4d7.zip',
    '21l18_1x1_dtm_001_2006_3003_22ef3c1e58f50f018503e9955d207e82.zip',
    '21l19_1x1_dtm_001_2006_3003_463e2fd0fd31785e945debd8b9e62131.zip',
)


def fetch(url, first=None, size=None):
    headers = {} if first is None else {'Range': f'bytes={first}-{first + size - 1}'}
    for attempt in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=90).read()
        except (OSError, HTTPException):  # HTTPException: cut off halfway
            if attempt == 4:
                raise
            time.sleep(1 + attempt)


def pmtiles(key):
    seen = {}

    def read(first, size):
        if (first, size) not in seen:
            seen[first, size] = fetch(TILES + key, first, size)
        return seen[first, size]

    return Reader(read)


def tile_of(lon, lat, z):
    n = 2**z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def tiles_in(box, z):
    west, south, east, north = box
    (x0, y0), (x1, y1) = tile_of(west, north, z), tile_of(east, south, z)
    return [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]


def roads(name, box):
    """[(tags, [(lon, lat), ...])] for every road in the box."""
    saved = CACHE / name / 'roads.pkl'
    if saved.exists():
        return pickle.loads(saved.read_bytes())
    reader, z, out = pmtiles('protomaps/openstreetmap/v4.pmtiles'), 15, []
    for x, y in tiles_in(box, z):
        data = reader.get(z, x, y)
        if not data:
            continue
        layer = mapbox_vector_tile.decode(gzip.decompress(data), default_options={'y_coord_down': True}).get('roads')
        for f in layer['features'] if layer else []:
            g = f['geometry']
            for line in [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']:
                ll = []
                for u, v in line:
                    a, b = (x + u / layer['extent']) / 2**z, (y + v / layer['extent']) / 2**z
                    ll.append((a * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * b))))))
                out.append((f['properties'], ll))
    saved.parent.mkdir(parents=True, exist_ok=True)
    saved.write_bytes(pickle.dumps(out))
    return out


def gravel(name, box):
    """Rings of (lon, lat) around every gravel trap in the box. The map calls them sand, and cuts them at the edges of its tiles."""
    saved = CACHE / name / 'gravel.pkl'
    if saved.exists():
        return pickle.loads(saved.read_bytes())
    reader, z, out = pmtiles('protomaps/openstreetmap/v4.pmtiles'), 15, []
    for x, y in tiles_in(box, z):
        data = reader.get(z, x, y)
        layer = mapbox_vector_tile.decode(gzip.decompress(data), default_options={'y_coord_down': True}).get('landuse') if data else None
        for f in layer['features'] if layer else []:
            if f['properties'].get('kind') != 'sand':
                continue
            g = f['geometry']
            for polygon in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']:
                ring = np.array(polygon[0], float) / layer['extent']
                a, b = (x + ring[:, 0]) / 2**z, (y + ring[:, 1]) / 2**z
                out.append(np.column_stack([a * 360 - 180, np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * b))))]))
    saved.parent.mkdir(parents=True, exist_ok=True)
    saved.write_bytes(pickle.dumps(out))
    return out


class Network:
    """The roads as a graph, in metres east and north of the middle of the box."""

    def __init__(self, name, box, kinds, trace=()):
        lon, lat = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        self.local = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={lat} +lon_0={lon} +k=1 +ellps=WGS84'), always_xy=True)
        points, vertex, edges = [], [], []
        lines = [(tags, np.array(self.local.transform(*np.array(ll).T)).T) for tags, ll in roads(name, box)] if kinds else []
        lines += [({'kind_detail': 'trace', 'name': road}, np.array(line, float)) for road, line in trace]
        for tags, line in lines:
            if tags.get('kind_detail') not in (*kinds, 'trace'):
                continue
            start = len(points)
            points.append(line[0])
            vertex.append(True)
            for a, b in zip(line, line[1:]):
                steps = max(1, math.ceil(np.hypot(*(b - a)) / 3))
                points += [a + (b - a) * i / steps for i in range(1, steps + 1)]
                vertex += [False] * (steps - 1) + [True]
            edges += [(i, i + 1, tags.get('name'), 1 if tags['kind_detail'] in ('raceway', 'trace') else 1.5) for i in range(start, len(points) - 1)]
        self.points, self.vertex = np.array(points), np.array(vertex)
        self.tree = cKDTree(self.points)
        self.links = defaultdict(list)
        self.names = defaultdict(set)
        for i, j, road, cost in edges:
            d = np.hypot(*(self.points[i] - self.points[j])) * cost
            self.links[i].append((j, d, road))
            self.links[j].append((i, d, road))
            self.names[i].add(road)
            self.names[j].add(road)
        # Tiles cut the roads: join ends that meet.
        for i, j in self.tree.query_pairs(1.6):
            d = np.hypot(*(self.points[i] - self.points[j])) * 2 + 0.3
            self.links[i].append((j, d, True))
            self.links[j].append((i, d, True))

    def route(self, via, use=lambda road: True, closed=True):
        """Indices of the points along the shortest way through `via`, on roads that `use` accepts."""
        stops = [next(j for j in self.tree.query(p, 400)[1] if any(use(r) for r in self.names[j])) for p in via]
        out = []
        for a, b in zip(stops, stops[1:] + stops[:1] if closed else stops[1:]):
            out += self._shortest(a, b, use)[:-1]
        return np.array(out if closed else out + [stops[-1]])

    def _shortest(self, a, b, use):
        best, back, queue = {a: 0}, {}, [(0, a)]
        while queue:
            d, i = heapq.heappop(queue)
            if i == b:
                way = [b]
                while way[-1] != a:
                    way.append(back[way[-1]])
                return way[::-1]
            if d > best[i]:
                continue
            for j, w, road in self.links[i]:
                if road is not True and not use(road):
                    continue
                if d + w < best.get(j, math.inf):
                    best[j], back[j] = d + w, i
                    heapq.heappush(queue, (d + w, j))
        raise ValueError(f'no way from {self.points[a]} to {self.points[b]}')

    def lonlat(self, p):
        return self.local.transform(p[..., 0], p[..., 1], direction='INVERSE')


def _bilinear(grid, u, v):
    """Grid at column u, row v; NaN outside. The outer half cell counts as inside, so neighbouring files meet."""
    rows, columns = grid.shape
    inside = (u > -0.6) & (u < columns - 0.4) & (v > -0.6) & (v < rows - 0.4)
    return np.where(inside, map_coordinates(grid, [v, u], order=1, mode='nearest'), np.nan)


def survey(name, box, z=None):
    """(lon, lat) -> metres, from Mapterhorn: level `z`, or the finest that covers the box."""
    middle = ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
    reader = pmtiles('mapterhorn/mapterhorn/6-{}-{}.pmtiles'.format(*tile_of(*middle, 6)))
    folder = CACHE / name / 'heights'
    folder.mkdir(parents=True, exist_ok=True)
    level = folder / 'level'
    if z and z < 13:  # the coarse levels are in a file of their own
        reader = pmtiles('mapterhorn/mapterhorn/planet.pmtiles')
    elif not z and not level.exists():
        level.write_text(str(next(z for z in range(reader.header()['max_zoom'], 11, -1) if reader.get(z, *tile_of(*middle, z)))))
    z = z or int(level.read_text())
    tiles = tiles_in(box, z)

    def load(t):
        path = folder / f'{z}_{t[0]}_{t[1]}.webp'
        if not path.exists():
            path.write_bytes(reader.get(z, *t))
        rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
        return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768

    x0, y0 = tiles[0]
    grid = np.full(((tiles[-1][1] - y0 + 1) * 512, (tiles[-1][0] - x0 + 1) * 512), np.nan, np.float32)
    with ThreadPoolExecutor(8) as pool:
        for (x, y), h in zip(tiles, pool.map(load, tiles)):
            grid[(y - y0) * 512 : (y - y0 + 1) * 512, (x - x0) * 512 : (x - x0 + 1) * 512] = h

    def at(lon, lat):
        n = 2.0**z * 512
        u = (np.asarray(lon) + 180) / 360 * n - x0 * 512 - 0.5
        v = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n - y0 * 512 - 0.5
        return _bilinear(grid, u, v)

    return at


def geotiff(name, urls, box):
    """(lon, lat) -> metres, from GeoTIFFs. Later files fill what earlier ones don't cover."""
    grids = []
    for url in urls:
        path = CACHE / name / url.split('/')[-1]
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(fetch(url))
        with rasterio.open(path) as src:
            to = Transformer.from_crs(4326, src.crs, always_xy=True)
            xs, ys = to.transform([box[0], box[2], box[0], box[2]], [box[1], box[1], box[3], box[3]])
            window = rasterio.windows.from_bounds(min(xs), min(ys), max(xs), max(ys), src.transform)
            window = window.round_offsets().round_lengths(op='ceil').intersection(rasterio.windows.Window(0, 0, src.width, src.height))
            grids.append((to, src.window_transform(window), src.read(1, window=window).astype(float)))

    def at(lon, lat):
        out = np.full(np.shape(lon), np.nan)
        for to, tr, grid in grids:
            x, y = to.transform(lon, lat)
            h = _bilinear(grid, (x - tr.c) / tr.a - 0.5, (y - tr.f) / tr.e - 0.5)
            out = np.where(np.isnan(out), h, out)
        return out

    return at


def long_beach(name, box):
    """(lon, lat) -> metres, from USGS's 1 m survey of 2023. Mapterhorn has the one of 2016, which misses the road under the
    convention centre by 3 m; it only fills in the harbour, which the newer one leaves out."""
    files = [f'{USGS}CA_LosAngeles_B23/TIFF/USGS_1M_11_{tile}_CA_LosAngeles_B23.tif' for tile in ('x38y374', 'x39y374')]
    new, old = geotiff(name, files, box), survey(name, box)

    def at(lon, lat):
        h = new(lon, lat)
        return np.where(h > -50, h, old(lon, lat))

    return at


def tuscany(name, box):
    """(lon, lat) -> metres, from the region of Tuscany's 1 m laser survey of 2006-07 (zipped text grids, EPSG:3003)."""
    grids = []
    for sheet in TUSCANY_SHEETS:
        path = CACHE / name / sheet
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(fetch(TUSCANY + sheet))
        with zipfile.ZipFile(path) as files, files.open(next(f for f in files.namelist() if f.endswith('.asc'))) as text:
            head = {k.decode().lower(): float(v) for k, v in (text.readline().split() for _ in range(6))}
            grid = np.array(text.read().split(), np.float32).reshape(int(head['nrows']), int(head['ncols']))
        grids.append((head['xllcenter'], head['yllcenter'], np.where(grid == head['nodata_value'], np.nan, grid)))
    to = Transformer.from_crs(4326, 3003, always_xy=True)

    def at(lon, lat):
        x, y = to.transform(lon, lat)
        out = np.full(np.shape(lon), np.nan)
        for x0, y0, grid in grids:
            out = np.where(np.isnan(out), _bilinear(grid, x - x0, len(grid) - 1 - (y - y0)), out)
        return out

    return at


def emilia_romagna(name, box):
    """(lon, lat) -> metres, from the region of Emilia-Romagna's 0.5 m laser survey of 2022 (a map service that hands out GeoTIFFs, EPSG:7791)."""
    to, size = Transformer.from_crs(4326, 7791, always_xy=True), 450
    xs, ys = to.transform([box[0], box[2], box[0], box[2]], [box[1], box[1], box[3], box[3]])
    x0, y0 = math.floor(min(xs)), math.floor(min(ys))
    columns, rows = math.ceil((max(xs) - x0) / size), math.ceil((max(ys) - y0) / size)
    grid = np.full((rows * size * 2, columns * size * 2), np.nan, np.float32)  # row 0 is the southernmost

    def load(cell):
        west, south = x0 + cell[0] * size, y0 + cell[1] * size
        path = CACHE / name / f'dtm_{west}_{south}.tif'
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(fetch(f'{EMILIA_ROMAGNA}&BBOX={west},{south},{west + size},{south + size}&RESX=0.5&RESY=0.5'))
        with rasterio.open(path) as src:
            return src.read(1)[::-1]

    cells = [(i, j) for i in range(columns) for j in range(rows)]
    with ThreadPoolExecutor(4) as pool:
        for (i, j), part in zip(cells, pool.map(load, cells)):
            grid[j * size * 2 : (j + 1) * size * 2, i * size * 2 : (i + 1) * size * 2] = np.where(part == 0, np.nan, part)  # 0 is not surveyed

    def at(lon, lat):
        x, y = to.transform(lon, lat)
        return _bilinear(grid, (x - x0) * 2 - 0.5, (y - y0) * 2 - 0.5)

    return at


def ign_lidar(name, box, size=500, above=False):
    """
    (lon, lat) -> metres, from LiDAR HD, the French mapping agency's 0.5 m laser survey (a map service that hands out GeoTIFFs, EPSG:2154).
    With `above`, how high trees and buildings are above the ground, instead of the ground itself.
    """
    url, prefix = (IGN.replace('MNT', 'MNH'), 'lidar_hd_above_') if above else (IGN, 'lidar_hd_')
    to = Transformer.from_crs(4326, 2154, always_xy=True)
    xs, ys = to.transform([box[0], box[2], box[0], box[2]], [box[1], box[1], box[3], box[3]])
    x0, y0 = math.floor(min(xs)), math.floor(min(ys))
    columns, rows = math.ceil((max(xs) - x0) / size), math.ceil((max(ys) - y0) / size)
    grid = np.full((rows * size * 2, columns * size * 2), np.nan, np.float32)  # row 0 is the southernmost

    def load(cell):
        west, south = x0 + cell[0] * size, y0 + cell[1] * size
        path = CACHE / name / f'{prefix}{west}_{south}.tif'
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(fetch(f'{url}&BBOX={west},{south},{west + size},{south + size}&WIDTH={size * 2}&HEIGHT={size * 2}'))
        with rasterio.open(path) as src:
            return src.read(1)[::-1]

    cells = [(i, j) for i in range(columns) for j in range(rows)]
    with ThreadPoolExecutor(4) as pool:
        for (i, j), part in zip(cells, pool.map(load, cells)):
            grid[j * size * 2 : (j + 1) * size * 2, i * size * 2 : (i + 1) * size * 2] = np.where(part < -90, np.nan, part)

    def at(lon, lat):
        x, y = to.transform(lon, lat)
        return _bilinear(grid, (x - x0) * 2 - 0.5, (y - y0) * 2 - 0.5)

    return at


def ign_power_lines(area):
    """The high-voltage lines of the French national map (BD TOPO): for each the longitudes, latitudes and heights (m) of its pylons."""
    pad = 0.015  # so that the pylons just outside have their height too
    around = ','.join(map(str, (area[0] - pad, area[1] - pad, area[2] + pad, area[3] + pad)))
    ask = lambda kind: json.loads(fetch(
        'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326'
        f'&TYPENAMES=BDTOPO_V3:{kind}&BBOX={around},EPSG:4326'))['features']
    high = {tuple(np.round(p['geometry']['coordinates'][:2], 5)): p['properties']['hauteur'] for p in ask('pylone')}
    return [tuple(np.array([[*q[:2], high.get(tuple(np.round(q[:2], 5))) or 33] for q in line['geometry']['coordinates']]).T) for line in ask('ligne_electrique')]


def czechia(name, box, layer='dmr5g'):
    """(lon, lat) -> metres, from the Czech survey office's laser survey of 2009-13, "DMR 5G" (a map service with a 2 m grid; asked for at 1 m in EPSG:32633).
    Layer "dmp1g" is the same survey with trees and buildings."""
    to, path = Transformer.from_crs(4326, 32633, always_xy=True), CACHE / name / f'{layer}.tif'
    if not path.exists():
        xs, ys = to.transform([box[0], box[2], box[0], box[2]], [box[1], box[1], box[3], box[3]])
        west, south, east, north = math.floor(min(xs)), math.floor(min(ys)), math.ceil(max(xs)), math.ceil(max(ys))
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(fetch(f'{CZECHIA.format(layer)}&bbox={west},{south},{east},{north}&bboxSR=32633&imageSR=32633&size={east - west},{north - south}'))
    with rasterio.open(path) as src:
        grid, tr = src.read(1), src.transform

    def at(lon, lat):
        x, y = to.transform(lon, lat)
        return _bilinear(grid, (x - tr.c) / tr.a - 0.5, (y - tr.f) / tr.e - 0.5)

    return at


def hong_kong(name, _box):
    """(lon, lat) -> metres, from the Hong Kong government's 0.5 m laser survey of the bare ground of 2020 (zipped GeoTIFFs, EPSG:2326), for Central's harbour."""
    sheets = []
    for sheet in HONG_KONG_SHEETS:
        path = CACHE / name / f'{sheet}.zip'
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(fetch(HONG_KONG + path.name))
        sheets.append(rasterio.open(f'/vsizip/{path}/{sheet}.tif'))
    grid, tr = rasterio.merge.merge(sheets)
    grid = np.where(grid[0] == sheets[0].nodata, np.nan, grid[0])
    to = Transformer.from_crs(4326, 2326, always_xy=True)

    def at(lon, lat):
        x, y = to.transform(lon, lat)
        return _bilinear(grid, (x - tr.c) / tr.a - 0.5, (y - tr.f) / tr.e - 0.5)

    return at


def excel_london(name, box):
    """(lon, lat) -> metres, at the ExCeL in London: the ground from the Environment Agency's laser survey, and above it the
    exhibition halls' floor and the raised lorry road around them, which the survey of the bare ground leaves out (london-decks.csv)."""
    ground = survey(name, box)
    local = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={(box[1] + box[3]) / 2} +lon_0={(box[0] + box[2]) / 2} +k=1 +ellps=WGS84'), always_xy=True)
    x, y, reach, height = np.loadtxt(Path(__file__).parent / 'london-decks.csv', delimiter=',').T
    tree = cKDTree(np.column_stack([x, y]))
    west, south, east, north = EXCEL_HALLS

    def at(lon, lat):
        p = np.stack(local.transform(lon, lat), -1)
        far, i = tree.query(p)
        inside = (p[..., 0] > west) & (p[..., 0] < east) & (p[..., 1] > south) & (p[..., 1] < north)
        return np.where(inside, EXCEL_FLOOR, np.where(far < reach[i], height[i], ground(lon, lat)))

    return at


def canada(name, box, tile='9_2', roofs=False):
    """(lon, lat) -> metres, from Canada's 1 m mosaic of laser surveys, "HRDEM" (EPSG:3979): the part of one of its big tiles that the box needs. 9_2 has Montreal.

    With `roofs` it is the height of whatever stands there: buildings, trees and bridges too.
    """
    path = CACHE / name / f'hrdem_{tile}{"_roofs" if roofs else ""}.tif'
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open(f'/vsicurl/{CANADA}{tile}-mosaic-1m-{"dsm" if roofs else "dtm"}.tif') as src:
            xs, ys = Transformer.from_crs(4326, src.crs, always_xy=True).transform([box[0], box[2], box[0], box[2]], [box[1], box[1], box[3], box[3]])
            window = rasterio.windows.from_bounds(min(xs), min(ys), max(xs), max(ys), src.transform).round_offsets().round_lengths(op='ceil')
            part = src.read(1, window=window)
            shape = {'driver': 'GTiff', 'height': part.shape[0], 'width': part.shape[1], 'count': 1, 'dtype': part.dtype, 'crs': src.crs, 'transform': src.window_transform(window)}
        with rasterio.open(path, 'w', **shape) as out:
            out.write(part, 1)
    return geotiff(name, [path.name], box)


def copernicus(name, box):
    """(lon, lat) -> metres, from the 30 m satellite tiles that cover the box."""
    urls = []
    for lat in range(math.floor(box[3]), math.floor(box[1]) - 1, -1):
        for lon in range(math.floor(box[0]), math.floor(box[2]) + 1):
            tile = f'Copernicus_DSM_COG_10_{"S" if lat < 0 else "N"}{abs(lat):02}_00_{"W" if lon < 0 else "E"}{abs(lon):03}_00_DEM'
            urls.append(f'{COPERNICUS}{tile}/{tile}.tif')
    return geotiff(name, urls, box)


def srtm(name, box, z=13):
    """(lon, lat) -> metres, from the AWS terrain tiles, which outside the better surveyed countries hold NASA's 30 m radar survey."""
    tiles = tiles_in(box, z)
    x0, y0 = tiles[0]
    grid = np.zeros(((tiles[-1][1] - y0 + 1) * 256, (tiles[-1][0] - x0 + 1) * 256))
    for x, y in tiles:
        path = CACHE / name / f'srtm_{z}_{x}_{y}.png'
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(fetch(f'{TERRAIN}{z}/{x}/{y}.png'))
        rgb = np.asarray(Image.open(path).convert('RGB')).astype(float)
        grid[(y - y0) * 256 : (y - y0 + 1) * 256, (x - x0) * 256 : (x - x0 + 1) * 256] = rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768

    def at(lon, lat):
        n = 2.0**z * 256
        u = (np.asarray(lon) + 180) / 360 * n - x0 * 256 - 0.5
        v = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n - y0 * 256 - 0.5
        return _bilinear(grid, u, v)

    return at


def lazio(name, box):
    """(lon, lat) -> metres, from the 5 m grid of heights that belongs to the region of Lazio's 1:5,000 map of 2002-03 (points in zipped DXF files, EPSG:3004)."""
    folder, sheets = CACHE / name, []
    for sheet in LAZIO_SHEETS:
        path = folder / f'{sheet}_dtm.npy'
        if not path.exists():
            folder.mkdir(parents=True, exist_ok=True)
            guest = urllib.request.urlopen(urllib.request.Request(LAZIO + 'api/login', method='POST'), timeout=60).read().decode()
            ask = urllib.request.Request(f'{LAZIO}api/raw/2002_2003_DTM_5MT_DXF/Roma/{sheet}_dtm.zip', headers={'X-Auth': guest})
            with zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(ask, timeout=300).read())) as files:
                text = files.read(files.namelist()[0]).decode('latin1')
            np.save(path, np.array(re.findall(r'AcDbPoint\s+10\s+([\d.]+)\s+20\s+([\d.]+)\s+30\s+(-?[\d.]+)', text), float))
        sheets.append(np.load(path))
    points, to = np.concatenate(sheets), Transformer.from_crs(4326, 3004, always_xy=True)
    x0, y0 = points[:, :2].min(0)
    grid = np.full((round((points[:, 1].max() - y0) / 5) + 1, round((points[:, 0].max() - x0) / 5) + 1), np.nan)
    grid[np.round((points[:, 1] - y0) / 5).astype(int), np.round((points[:, 0] - x0) / 5).astype(int)] = points[:, 2]

    def at(lon, lat):
        x, y = to.transform(lon, lat)
        return _bilinear(grid, (x - x0) / 5, (y - y0) / 5)

    return at


def seoul(_name, box):
    """(lon, lat) -> metres, between the spot heights of the city of Seoul's 1:5,000 map around Jamsil.

    seoul-heights.csv holds those below 18.3 m (dataset OA-22241 of data.seoul.go.kr): the higher ones are on expressways and bridges.
    """
    lon, lat, h = np.loadtxt(Path(__file__).parent / 'seoul-heights.csv', delimiter=',').T
    scale = math.cos(math.radians((box[1] + box[3]) / 2))
    known = np.column_stack([lon * scale, lat])
    middle = known.mean(0)
    between, nearest = LinearNDInterpolator(known - middle, h), cKDTree(known - middle)

    def at(lon, lat):
        p = np.stack([np.asarray(lon) * scale, np.asarray(lat)], -1) - middle
        inside = between(p)
        return np.where(np.isnan(inside), h[nearest.query(p)[1]], inside)

    return at


def marrakesh_slope(name, box):
    """(lon, lat) -> metres above the middle of the box, for the one even slope Marrakesh lies on, down to the north.

    Fitted to both satellite surveys, which agree on it (1.0 and 1.1%) but show houses and trees as bumps of a metre or two.
    Made 1.275 times as steep, so that the lap has the 13 m between its highest and lowest points that BMW's team published.
    """
    lon, lat = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    local = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={lat} +lon_0={lon} +k=1 +ellps=WGS84'), always_xy=True)

    def at(lon, lat):
        x, y = local.transform(lon, lat)
        return 1.275 * (0.00266 * x - 0.01001 * y)

    return at


def santiago_slope(name, box):
    """(lon, lat) -> metres above the middle of the box, for the one even slope Parque O'Higgins lies on, down to the south-west.

    Fitted to the streets within 700 and 1,100 m in three satellite surveys (Copernicus, SRTM and ALOS), which agree on it to about 0.1%.
    Cell by cell they show the park's trees and arena instead.
    """
    lon, lat = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    local = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={lat} +lon_0={lon} +k=1 +ellps=WGS84'), always_xy=True)

    def at(lon, lat):
        x, y = local.transform(lon, lat)
        return 0.0075 * x + 0.0062 * y

    return at


def both_satellites(name, box):
    """(lon, lat) -> metres: the average of the two satellite surveys, whose errors are separate."""
    a, b = copernicus(name, box), srtm(name, box)
    return lambda lon, lat: (a(lon, lat) + b(lon, lat)) / 2


def class_points(saved, box, root, crs, kinds, deepest=99):
    """x, y and height of the points of these classes in a laser survey (an Entwine point cloud at `root`, in `crs`). Kept in the file `saved`.

    Every level of the cloud has points four times as close together. `deepest` stops at one, for a wide area.
    """
    if saved.exists():
        return np.load(saved)
    (x0, x1), (y0, y1) = Transformer.from_crs(4326, crs, always_xy=True).transform([box[0], box[2]], [box[1], box[3]])
    low = json.loads(fetch(root + 'ept.json'))['bounds']
    size = low[3] - low[0]
    counts, todo, blocks = {}, ['0-0-0-0'], []
    more = lambda key: counts.update(json.loads(fetch(f'{root}ept-hierarchy/{key}.json')))
    more('0-0-0-0')
    while todo:
        key = todo.pop()
        d, x, y, z = map(int, key.split('-'))
        s = size / 2**d
        if key not in counts or low[0] + x * s > x1 or low[0] + (x + 1) * s < x0 or low[1] + y * s > y1 or low[1] + (y + 1) * s < y0:
            continue
        if counts[key] == -1:
            more(key)
        blocks.append(key)
        if d < deepest:
            todo += [f'{d + 1}-{2 * x + i}-{2 * y + j}-{2 * z + k}' for i in (0, 1) for j in (0, 1) for k in (0, 1)]

    def load(key):
        points = laspy.read(io.BytesIO(fetch(f'{root}ept-data/{key}.laz')))
        x, y = np.array(points.x), np.array(points.y)
        on = np.isin(points.classification, kinds) & (x > x0) & (x < x1) & (y > y0) & (y < y1)
        return np.column_stack([x, y, np.array(points.z)])[on]

    with ThreadPoolExecutor(12) as pool:
        points = np.concatenate(list(pool.map(load, blocks)))
    saved.parent.mkdir(parents=True, exist_ok=True)
    np.save(saved, points)
    return points


def laser_ground(name, box, root, crs, kinds=(2,)):
    """(lon, lat) -> metres, between the ground points of a laser survey (see class_points).

    `kinds` are the classes of points that are ground.
    """
    to = Transformer.from_crs(4326, crs, always_xy=True)
    points = class_points(CACHE / name / 'ground.npy', box, root, crs, kinds)
    middle = points[:, :2].mean(0)
    between = LinearNDInterpolator(points[:, :2] - middle, points[:, 2])
    return lambda lon, lat: between(np.stack(to.transform(lon, lat), -1) - middle)


def sao_paulo(name, box):
    """(lon, lat) -> metres, from the city's 2017 laser survey."""
    return laser_ground(name, box, SAO_PAULO, 31983)


def usgs_points(name, box, survey):
    """(lon, lat) -> metres, from the points of one of the USGS's laser surveys, where no fine grid of it is open. Kept as a grid."""
    to = Transformer.from_crs(4326, 3857, always_xy=True)
    (x0, x1), (y0, y1) = to.transform([box[0], box[2]], [box[1], box[3]])
    saved = CACHE / name / 'grid.npy'
    if not saved.exists():
        ground = laser_ground(name, box, f'{USGS_POINTS}{survey}/', 3857, (2, 8))  # 8: ground points picked out as the key ones
        x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        np.save(saved, ground(*to.transform(x, y, direction='INVERSE')).astype(np.float32))
    grid = np.load(saved)

    def at(lon, lat):
        x, y = to.transform(lon, lat)
        return _bilinear(grid, x - x0, y - y0)

    return at
