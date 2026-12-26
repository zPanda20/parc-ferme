"""Measures a road course on an oval, off an aerial photo, into <id>-measured.csv, for build.py,
and what is painted beside it into tracks/grounds/<id>.json. Usage: python3 roval.py charlotte-roval

The painted lines, walls and tarmac off the oval were read by eye off the photo that edges.py downloads, good to about half a
metre. On the oval the road is the oval's own. Saves the photo with all of it drawn on in cache/, to check.
Places are metres east and north of the middle of the box, as in circuits.py. The columns are photo.py's.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from rasterio.io import MemoryFile
from scipy.ndimage import gaussian_filter1d, map_coordinates, minimum_filter1d
from scipy.spatial import cKDTree

import geo
from build import HERE, WALL_GAP, between, edges_of, inside, oval, resample, tangents
from circuits import CIRCUITS

SPACING = 3  # metres between the rows of the file
MOST = 30  # metres from the road's edge to a barrier at most
GRASS = 15  # where no wall is near

ROADS = {
    'charlotte-roval': {
        # Where the lap leaves the oval, in lap order: its left and right edges until it is back on the oval.
        'off': [
            {  # turns 1 to 7, through the infield
                'left': [
                    (-301.3, -158), (-300.3, -172), (-297, -176), (-290, -180), (-281, -183.5), (-265, -190), (-250, -194), (-235, -198), (-215, -200.3), (-180, -200.7), (-160, -200.3), (-150, -198.8),
                    (-140, -196), (-128, -190), (-115, -181), (-107, -172), (-100, -160), (-95, -151), (-88, -139), (-81, -126), (-75, -110), (-70, -97), (-65, -87), (-57, -66), (-47, -48), (-40, -35.5),
                    (-32, -25), (-22, -16), (-10, -9.5), (0, -6), (10, -4.6), (28, -4), (48, -6), (64, -10), (82, -15), (100, -21.6), (112, -27), (120, -33), (126, -42), (128.4, -50), (128.6, -60), (127, -72), (125, -86),
                    (119, -118), (113.6, -140), (105, -170), (98, -195), (92.8, -219), (85, -247), (77.5, -272), (68.5, -298), (62.5, -315), (57, -332), (50, -346), (40, -357), (27.5, -365), (10, -372.5), (-10, -380),
                    (-30, -385.5), (-50, -391), (-70, -396.5), (-90, -402.5), (-110, -409), (-130, -415), (-145, -419.3), (-160, -421), (-177, -420), (-192, -415), (-207, -406), (-220, -396), (-230, -385),
                    (-240, -371), (-247.5, -355), (-252.5, -340), (-256.5, -322), (-259, -302), (-260.5, -282), (-261.5, -272), (-264, -264), (-268, -254), (-272, -246), (-275, -242), (-278.5, -241.7),
                    (-283, -244), (-288, -249.5), (-292, -257), (-294.5, -265), (-295, -275), (-294.5, -290),
                ],
                'right': [
                    (-315.5, -160), (-313, -175), (-308, -187), (-298, -196.5), (-286, -202), (-270, -208.5), (-255, -212), (-235, -213), (-200, -213), (-170, -213), (-150, -212.5), (-140, -210), (-130, -206.5),
                    (-120, -201), (-110, -194.5), (-102, -186.5), (-95, -177), (-90, -168), (-85, -157), (-80, -147), (-74, -136), (-65, -120), (-55, -107), (-45.5, -95), (-41, -84), (-30, -56), (-25, -43),
                    (-20, -35), (-13, -27), (-5, -22), (6, -18.4), (18, -16.6), (34, -17), (50, -21), (66, -25), (84, -31), (102, -37), (110, -43), (115, -50), (117, -58), (116.2, -68), (112, -84), (103.8, -118), (94, -152),
                    (85.6, -181.6), (76, -219), (71, -242.5), (64, -270), (57.5, -291), (52, -310), (45, -328), (36, -343), (20, -354), (-5, -363), (-25, -369), (-42.5, -374), (-62, -379), (-87, -386), (-110, -393), (-130, -399),
                    (-145, -404), (-160, -407.5), (-170, -407.5), (-185, -404.5), (-195, -400), (-207.5, -390), (-220, -376), (-230, -360), (-239, -340), (-244, -320), (-247.5, -297.5), (-248.8, -275), (-248.8, -255),
                    (-249, -240), (-250.5, -230), (-253.5, -224), (-258, -220.8), (-264, -219.5), (-272, -220.3), (-280, -223.5), (-288, -228), (-296, -234.5), (-302.5, -243), (-306.5, -254), (-307, -267),
                ],
            },
            {  # turns 10 to 12, the chicane on the back straight
                'left': [
                    (173, -47), (174, -40), (174, -32.5), (171, -26), (165, -22.5), (157.5, -19), (151, -14), (147.5, -6), (146, 2.5), (148, 15), (152.5, 30), (162.5, 44), (175, 55), (185, 66), (192.5, 77.5), (202.5, 90),
                    (210, 105), (216, 122.5),
                ],
                'right': [
                    (187.5, -45), (188, -34), (185.5, -23), (180, -15), (171, -11), (165, -6), (162, 0), (164, 10), (167.5, 22.5), (174, 34), (182.5, 42), (196, 55), (205, 67), (212.5, 80), (220, 94), (226, 108),
                ],
            },
            {  # turns 15 to 17, the chicane on the front straight
                'left': [
                    (-150, 277.5), (-162.5, 257), (-172.5, 237.5), (-180, 217.5), (-187.5, 190), (-191, 165), (-194, 145), (-199, 132.5), (-207.5, 124), (-217.5, 120.5), (-227.5, 122.5), (-236, 124), (-242.5, 121), (-247.5, 114),
                ],
                'right': [(-183, 251), (-194, 230), (-201, 212), (-204, 202.5), (-207, 180), (-207.5, 160), (-208, 143), (-210, 140), (-220, 140), (-240, 139.5), (-249, 138), (-257, 130), (-262.5, 117)],
            },
        ],
        # Walls beside the lap. The oval's own outside wall is worked out.
        'walls': [
            [(-275, -215), (-245, -215), (-160, -214.5), (-140, -211.5), (-130, -208), (-120, -202.5), (-110, -196)],  # between turn 1 and the hairpin
            [(-69, -156), (-60, -133), (-50, -111), (-43, -94), (-28, -56)],
            [(-90, -130), (-80, -111), (-70, -92.5), (-60, -70), (-49, -48), (-41, -34), (-25, -14.5), (-12, -5), (0, 0), (15, 2.5), (49, 0.5)],
            [(60, 9), (76, -4), (100, -19), (126, -34)],
            [(143, -47), (130.4, -97.6), (117.8, -145), (108, -181.6), (101, -218), (95, -247.5), (84, -270), (75, -297.5), (66, -330), (59, -352.5), (45, -370), (20, -380), (-7.5, -391), (-42, -402.5), (-85, -408), (-130, -420), (-157, -426), (-171, -427)],
            [(110.5, -86), (102.3, -120), (92.5, -153.6), (84, -182), (74.5, -219), (69.5, -242.5), (62.5, -270), (55, -295)],
            [(-184, -440), (-215, -413), (-232.5, -389), (-245, -376), (-252.5, -360), (-259, -332), (-265, -302), (-271, -275), (-277, -246), (-281.5, -260), (-280, -280), (-277, -295), (-267, -330), (-260, -360), (-250, -382), (-215, -422)],  # round the tip inside the hairpin
            [(-25, -43), (-15, -40), (-5, -40.5), (10, -43), (30, -49), (55, -49.5), (75, -54), (95, -65), (105, -75), (110.5, -86)],  # behind the paint inside turns 3 and 4
            [(-262, -188), (-246, -192), (-225, -197), (-205, -198.8)],  # round the tower between turn 1 and the pit exit
            [(145, -115), (161, -35)],
            [(136, -15), (135, 5), (140, 20), (150, 40), (162.5, 50), (180, 62.5), (190, 77.5), (197, 100), (212.5, 142)],
            [(-212.5, 187.5), (-235, 144)],
        ],
        # Tarmac that isn't the lap: paint, car parks, and the oval where the lap has left it.
        'tarmac': [
            [(-45, -95), (-25, -43), (-13, -27), (6, -18.4), (34, -17), (66, -25), (102, -37), (115, -50), (117, -58), (112, -85), (104, -110), (32, -98), (15, -160), (-68, -158)],
            [(-75, -110), (-57, -66), (-40, -35.5), (-22, -16), (0, -6), (28, -4), (64, -10), (100, -21.6), (120, -33), (128.4, -50), (127, -72), (125, -86), (128, -86), (131, -72), (131.5, -50), (124, -31), (101, -18.5), (64, -6), (28, -0.5), (0, -2.5), (-24, -13), (-43, -34), (-60, -66), (-78, -110)],
            [(-320, -150), (-302, -150), (-300, -172), (-281, -183), (-262, -190), (-246, -196), (-246, -214), (-160, -213.5), (-160, -222), (-245, -228), (-258, -245), (-275, -242), (-281, -250), (-281, -300), (-310, -300)],
            [(-280, -180), (-300, -172), (-302, -150), (-260, -150), (-260, -183)],
            [(-261.5, -272), (-268, -254), (-275, -242), (-276, -246), (-273, -262)],
            [(145, -115), (161, -35), (150, -20), (136, -15), (135, 5), (140, 20), (150, 40), (180, 62.5), (190, 77.5), (197, 100), (212.5, 142), (238, 142), (222, 80), (193, -30), (172, -115)],
            [(-140, 300), (-163, 256), (-204, 200), (-208, 141), (-240, 140), (-248, 112), (-268, 112), (-268, 140), (-200, 250)],
        ],
        # What is painted beside the lap: colours from one edge to the other, waves (m), and the two edges, both the same way.
        # After the photo and, between turn 1 and the hairpin, Luke's pictures of the race.
        'paint': [
            (['asphalt'], 0, [(-68, -156), (-60, -134), (-50, -112), (-43, -94), (-26, -47), (-13, -29), (6, -20), (34, -19), (66, -27), (102, -39), (114, -52), (115, -68), (110, -85)],
             [(15, -162), (17, -150), (20, -130), (31, -101), (40, -102), (50, -104), (60, -106), (75, -109), (85, -111), (95, -113), (102, -114), (105, -103), (109, -88)]),
            (['blue', 'blue', 'white', 'red', 'red', 'blue', 'white'], 1.6,
             [(-25, -43), (-20, -35), (-13, -27), (-5, -22), (6, -18.4), (18, -16.6), (34, -17), (50, -21), (66, -25), (84, -31), (102, -37), (110, -43), (115, -50), (117, -58), (116.2, -68), (112.5, -82)],
             [(-24, -43.5), (-15, -40.8), (-5, -41.3), (4, -42.5), (14, -45), (26, -49), (38, -50.3), (50, -50.3), (62, -51.5), (74, -54.6), (85, -60), (95, -66), (101, -71), (106, -77), (109.5, -82), (111.5, -85)]),
            (['red', 'white', 'blue', 'blue', 'white', 'red'], 0,
             [(-245, -214.4), (-262, -211.5), (-270, -208.5), (-286, -202), (-298, -196.5), (-306, -189), (-311, -180)],
             [(-250, -223), (-258, -220.8), (-264, -219.5), (-280, -223.5), (-296, -234.5), (-302.5, -243), (-308, -256)]),
            (['red', 'white', 'blue'], 0,
             [(154, -112), (157.5, -102.5), (167.5, -65), (174, -40), (174, -32.5), (171, -26), (165, -22.5), (157.5, -19), (151, -14), (147.5, -6), (146, 2.5), (148, 15), (152.5, 30), (162.5, 44), (175, 55), (185, 66), (192.5, 77.5), (202.5, 90), (210, 105), (216, 122.5), (218, 136)],
             [(146, -114.5), (149, -101), (156, -66), (162, -38), (161, -33.5), (157, -29.5), (151, -25), (144, -20), (138.5, -14), (136.5, -6), (136, 5), (140.5, 19), (151, 39.2), (162.8, 49), (171.5, 55), (180.5, 61.5), (190.5, 77), (197.5, 100), (202, 113), (207, 126), (212, 140)]),
            (['red'], 0, [(-204.5, 201.5), (-207.5, 180), (-208, 160), (-208.8, 143.4)], [(-205.5, 200.5), (-213, 187), (-224, 166), (-235, 145)]),
            (['white', 'blue'], 0, [(-207.8, 158), (-208.6, 143.5), (-212, 140.6), (-222, 140.5), (-238, 140.2)], [(-210.4, 158), (-211.4, 146.5), (-214, 144), (-223, 143), (-237, 141.8)]),
            (['red'], 0, [(-261.6, -273), (-264.2, -264), (-268.2, -254), (-272.2, -246), (-275, -242.6)], [(-262.5, -273), (-270, -262.5), (-272.5, -257), (-274.5, -249), (-275.8, -244)]),
            (['blue'], 0, [(-303, -146), (-301.5, -158), (-300.6, -172), (-297, -176.3), (-290, -180.3), (-281.5, -183.6)], [(-300, -146), (-284, -150), (-268, -152), (-269, -160), (-273, -171), (-280.5, -183)]),
        ],
        # The older roads in the infield: name on the map, width.
        'loops': {'Charlotte Motor Speedway Roval': 11, 'Charlotte Motor Speedway Roval 2024': 11, 'Charlotte Motor Speedway Karting Track': 9, 'CMS karting track': 8},
    },
}


def points(line):
    return [(x, y, 0) for x, y in line]


def filled(line, step):
    line = np.array(line, float)
    return resample(line, round(np.hypot(*np.diff(line, axis=0).T).sum() / step) + 1, False)[0]


def measure(track_id):
    c, read = CIRCUITS[track_id], ROADS[track_id]
    of = {**CIRCUITS[c['oval_of']], 'id': c['oval_of']}
    net = geo.Network(c['data'], c['box'], ('raceway',))
    ring = oval(of, net, None)
    _, wide = edges_of(of['id'])
    wide = wide[cKDTree(edges_of(of['id'])[0]).query(ring)[1]]
    t = tangents(ring, True)
    out = np.column_stack([t[:, 1], -t[:, 0]])  # ovals turn left
    tree = cKDTree(ring)
    left, right, at = [], [], 0
    for part in [*read['off'], None]:
        for side, edge, way in (('left', left, -1), ('right', right, 1)):
            stop = tree.query(part[side][0])[1] - 4 if part else len(ring) - 3
            along = np.arange(at if side == 'left' else at_right, stop, 4) if at else np.arange(0, stop, 4)
            edge += points(ring[along] + way * out[along] * wide[along, None] / 2)
            if part:
                edge += points(part[side])
        if part:
            at, at_right = (tree.query(part[side][-1])[1] + 4 for side in ('left', 'right'))
    line, sides = between(left, right)
    line, _ = resample(line, round(np.hypot(*(line - np.roll(line, 1, 0)).T).sum() / SPACING), True)
    width = 2 * np.minimum(*(tree.query(line)[0] for tree in sides))

    t = tangents(line, True)
    right_of = np.column_stack([t[:, 1], -t[:, 0]])
    walls = [filled(wall, 0.25) for wall in read['walls']]
    walls.append(resample(ring + out * (wide / 2 + WALL_GAP)[:, None], len(ring) * 8, True)[0])
    walls = cKDTree(np.concatenate(walls))
    columns = [line, width]
    turned = np.arctan2(*(np.roll(t, -2, 0) * np.roll(right_of, 2, 0)).sum(1, keepdims=True).T, (np.roll(t, -2, 0) * np.roll(t, 2, 0)).sum(1))
    bend = gaussian_filter1d(turned.ravel() / (4 * SPACING), 2, mode='wrap')  # 1 / radius, positive to the right
    for way in (-1, 1):
        off = np.arange(0.25, MOST + 0.1, 0.25)
        p = line[:, None] + way * right_of[:, None] * (width[:, None] / 2 + off)[..., None]
        hit = walls.query(p)[0] < 0.3
        paved = np.any([inside(p, np.array(area, float)) for area in read['tarmac']], axis=0)
        paved[:, off < 2] = paved[:, off == 2]  # the areas were read off a little beside the lines
        paved = np.where(paved.all(1), MOST, off[(~paved).argmax(1)])
        paved[paved < 2] = 0
        wall = np.where(hit.any(1), off[hit.argmax(1)], np.maximum(GRASS, paved))
        # Inside a bend, never as far as its middle.
        limit = np.where(bend * way > 1e-3, 0.9 / np.maximum(bend * way, 1e-3) - width / 2, MOST)
        wall = np.maximum(np.minimum(wall, minimum_filter1d(limit, 5, mode='wrap')), 1)
        columns += [np.minimum(paved, wall), wall, np.zeros(len(line))]
    table = np.column_stack(columns)
    np.savetxt(HERE / f'{track_id}-measured.csv', table, delimiter=',', fmt=['%.2f'] * 3 + ['%.1f', '%.1f', '%d'] * 2)
    print(f'{track_id}: {len(line) * SPACING} m, width {np.percentile(width, [0, 10, 50, 90, 100]).round(1)} m')
    grounds(track_id, net, ring, line)
    picture(track_id, net, table, read)


def grounds(track_id, net, ring, line):
    """The paint and the infield's other roads, in the track's coordinates, for client/src/race/trackside/roval.ts."""
    read = ROADS[track_id]
    to_track = lambda p: (np.array(p, float) - ring[0]) * [1, -1]
    flat = lambda p: [round(float(v), 1) for q in to_track(p) for v in q]
    lap = cKDTree(resample(line, len(line) * 3, True)[0])
    loops = []
    for tags, places in geo.roads(CIRCUITS[track_id]['data'], CIRCUITS[track_id]['box']):
        width = read['loops'].get(tags.get('name'))
        if tags.get('kind_detail') != 'raceway' or not width:
            continue
        p = np.array(net.local.transform(*np.array(places).T)).T
        # Only where it is a road of its own. The map draws it with corners.
        p = filled(p, 1)
        p = np.column_stack([gaussian_filter1d(p[:, k], 3, mode='nearest') for k in (0, 1)])[::3]
        own = lap.query(p)[0] > 6
        for part in np.split(np.arange(len(p)), np.nonzero(np.diff(own.astype(int)))[0] + 1):
            if own[part[0]] and len(part) > 3:
                loops.append([width, *flat(p[max(0, part[0] - 1) : part[-1] + 2])])
    out = {
        'notes': 'Built by tracks/source/roval.py. The roads are from OpenStreetMap. (c) OpenStreetMap contributors, ODbL.',
        'loops': loops,
        'paint': [{'colours': colours, 'waves': waves, 'edges': [flat(a), flat(b)], 'between': len(colours) == 6} for colours, waves, a, b in read['paint']],
    }
    text = json.dumps(out, separators=(',', ':')).replace('],[', '],\n[').replace('{"colours"', '\n{"colours"')
    (HERE.parent / 'grounds' / f'{track_id}.json').write_text(text + '\n')


def picture(track_id, net, table, read, pixel=0.3):
    line = table[:, :2]
    (x0, y0), (x1, y1) = line.min(0) - 40, line.max(0) + 40
    p = np.stack(np.meshgrid(np.arange(x0, x1, pixel), np.arange(y1, y0, -pixel)), -1)
    with MemoryFile((geo.CACHE / CIRCUITS[track_id]['data'] / 'photo.tif').read_bytes()) as file, file.open() as f:
        place, to = ~f.transform, Transformer.from_crs(4326, f.crs, always_xy=True)
        column, row = place * to.transform(*net.lonlat(p))
        seen = np.stack([map_coordinates(f.read(band), [row - 0.5, column - 0.5], order=1) for band in (1, 2, 3)], -1)
    image = Image.fromarray(seen.astype(np.uint8))
    draw = ImageDraw.Draw(image)
    t = tangents(line, True)
    right = np.column_stack([t[:, 1], -t[:, 0]])
    half = table[:, 2] / 2
    for colour, off in (
        ('yellow', 0 * half), ('cyan', -half), ('cyan', half), ('lime', -half - table[:, 3]), ('lime', half + table[:, 6]), ('red', -half - table[:, 4]), ('red', half + table[:, 7]),
    ):
        q = line + right * off[:, None]
        draw.line([((x - x0) / pixel, (y1 - y) / pixel) for x, y in np.r_[q, q[:1]]], fill=colour, width=2)
    image.save(geo.CACHE / f'{track_id}-roads.png')


if __name__ == '__main__':
    for track in sys.argv[1:] or ROADS:
        measure(track)
