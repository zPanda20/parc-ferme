"""Builds tracks/<id>.json in the engine's format. Usage: python3 build.py [id ...]"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, maximum_filter1d, median_filter, minimum_filter1d
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree

import chongqing
import geo
import pedras
import lava
from circuits import CIRCUITS, NOT_THE_LAP, PIT_ROADS

HERE = Path(__file__).parent
STEP = 2  # metres between samples of a road while building
CARS = 24
EASE = 20  # metres over which banking changes from one value to the next
WALL_GAP = 1  # metres between an oval's road and its outside wall (OVAL_WALL in rules/openwheel/runoff.ts)
ESCAPE = 14  # metres of run-off at most where a street carries straight on at a corner
PAVED_EASE = 20  # metres over which tarmac run-off opens and closes
STEEPEST_GUESS = 2.0  # degrees of banking given to corners where no survey shows it


def smooth(line, vertex, closed, stiff=60):
    """The smoothest curve that stays with the mapped points. The map's chords cut corners, so only its own points count there."""
    keep = np.r_[True, np.hypot(*np.diff(line, axis=0).T) > 0.05]
    line, vertex = line[keep], vertex[keep]
    loop = np.r_[line, line[:1]] if closed else line
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(loop, axis=0).T))]
    total = along[-1]
    spans = round(total / STEP)
    h, m = total / spans, spans if closed else spans + 1
    marks = along[: len(line)][vertex]
    weight = vertex.astype(float)
    for i in np.nonzero(~vertex)[0]:
        k = np.searchsorted(marks, along[i])
        before = marks[k - 1] if k else marks[-1] - total
        after = marks[k] if k < len(marks) else marks[0] + total
        if after - before > 45 and min(along[i] - before, after - along[i]) > 12:
            weight[i] = 0.35  # a long straight really is straight
    used = np.nonzero(weight)[0]
    cell = np.floor(along[used] / h).astype(int)
    if not closed:
        cell = np.minimum(cell, m - 2)
    f = along[used] / h - cell
    n = np.arange(len(used))
    at = coo_matrix((np.r_[1 - f, f], (np.r_[n, n], np.r_[cell % m, (cell + 1) % m])), (len(used), m)).tocsr()
    k = np.arange(m if closed else m - 3)
    rows = np.repeat(k, 4)
    jerk = coo_matrix((np.tile([-1.0, 3, -3, 1], len(k)), (rows, (rows + np.tile([0, 1, 2, 3], len(k))) % m)), (len(k), m)).tocsr()
    pull = diags(weight[used])
    ends = np.zeros(m)
    if not closed:
        ends[[0, -1]] = 1e4
    lhs = (at.T @ pull @ at + stiff * jerk.T @ jerk + diags(ends)).tocsc()
    rhs = at.T @ (weight[used, None] * line[used])
    if not closed:
        rhs[0] += 1e4 * line[0]
        rhs[-1] += 1e4 * line[-1]
    return np.column_stack([spsolve(lhs, rhs[:, c]) for c in (0, 1)])


def resample(line, count, closed):
    loop = np.r_[line, line[:1]] if closed else line
    along = np.r_[0, np.cumsum(np.hypot(*np.diff(loop, axis=0).T))]
    s = np.arange(count) * along[-1] / (count if closed else count - 1)
    return np.column_stack([np.interp(s, along, loop[:, c]) for c in (0, 1)]), along[-1]


def tangents(line, closed):
    d = np.roll(line, -1, 0) - np.roll(line, 1, 0) if closed else np.gradient(line, axis=0)
    return d / np.hypot(*d.T)[:, None]


def curvature(line, closed):
    """1 / radius, positive to the right. `line` is in track coordinates (x east, z south)."""
    t = tangents(line, closed)
    heading = np.unwrap(np.arctan2(t[:, 1], t[:, 0]))
    if closed:
        turn = np.roll(heading, -1) - np.roll(heading, 1)
        turn = (turn + np.pi) % (2 * np.pi) - np.pi
    else:
        turn = np.gradient(heading) * 2
    return turn / (2 * STEP)


def bridged(values, bad):
    """`values` with the marked stretches filled in from either side (closed)."""
    if not bad.any():
        return values
    n, i = len(values), np.arange(len(values))
    good = i[~bad]
    return np.interp(i, np.r_[good - n, good, good + n], np.tile(values[~bad], 3))


def measured(line, height, closed, mend=()):
    """Height and cross slope (m per m, up to the right) of a road, from the terrain under it.

    `mend` lists stretches (from, to in metres) where the survey shows something else, such as the foot of a bridge.
    """
    t = tangents(line, closed)
    right = np.column_stack([-t[:, 1], t[:, 0]])
    across = np.arange(-4, 4.1, 0.5)
    h = height(line[:, None] + right[:, None] * across[None, :, None])
    middle = h[:, len(across) // 2]
    # A survey of the bare ground leaves out bridges: where the road crosses a tunnel, go straight over it.
    pad = 'wrap' if closed else 'nearest'
    usual = median_filter(middle, 41, mode=pad)
    hole = middle < usual - np.maximum(0.8, 12 * np.abs(np.gradient(usual)))
    hole = np.convolve(np.r_[hole[-6:], hole, hole[:6]].astype(float), np.ones(13), 'valid') > 0
    for a, b in mend:
        hole[a // STEP : b // STEP + 1] = True
    slope = (h - h.mean(1)[:, None]) @ across / (across @ across)
    mean = h.mean(1)
    if closed:
        slope, mean = bridged(slope, hole), bridged(mean, hole)
    return gaussian_filter1d(mean, 3, mode=pad), gaussian_filter1d(slope, 4, mode=pad), int(hole.sum()) * STEP


DECK = {'up': 12, 'flat': 44, 'down': 4}  # metres along a bridge: long enough for the bank beside the road below to end under it


def level_bridge(line, road, slope, place, DECK=DECK):
    """The engine's bridge where the lap goes over itself, near `place`. The upper road is made level on it (changes `road` and `slope`)."""
    n = len(line)
    near = np.hypot(*(line - place).T)
    a = int(near.argmin())
    apart = np.abs((np.arange(n) - a + n // 2) % n - n // 2) * STEP
    b = int(np.where(apart > 200, near, np.inf).argmin())
    over, under = (a, b) if road[a] > road[b] else (b, a)
    # Where the middle lines really cross.
    t, u = tangents(line, True)[[over, under]]
    along = np.linalg.solve(np.column_stack([t, -u]), line[under] - line[over])[0]
    x, z = line[over] + along * t
    d = ((np.arange(n) - over + n // 2) % n - n // 2) * STEP - along
    before, after = DECK['flat'] / 2 + DECK['up'], DECK['flat'] / 2 + DECK['down']
    on = (d >= -before) & (d <= after)
    top = float(np.mean(road[on]))
    off = np.maximum(np.maximum(-before - d, d - after) - 6, 0)  # level a little past both ends, then easing off
    share = np.clip(1 - off / 40, 0, 1)
    share = share * share * (3 - 2 * share)
    road += share * (top - road)
    # An arc of banking reaches half of EASE past its end.
    slope *= 1 - np.clip(1 - np.maximum(off - EASE / 2, 0) / 10, 0, 1)
    return {'x': x, 'z': z, 'dirX': t[0], 'dirZ': t[1], **DECK, 'base': top, 'top': top}, top - float(road[under])


def edges_of(track_id):
    """An oval's outside wall (map coordinates, the way it is raced) and the road's width beside each point, from edges.py."""
    file = HERE / f'{track_id}-edges.csv'
    if not file.exists():
        return None
    known = np.loadtxt(file, delimiter=',')
    wall, _ = resample(known[:, :2], len(known) * 5, True)
    return wall, gaussian_filter1d(np.interp(np.arange(len(wall)) / 5, np.arange(len(known) + 1), np.r_[known[:, 2], known[0, 2]]), 5, mode='wrap')


def oval(c, net, height):
    """The middle of an oval's racing surface, in map coordinates and the way it is raced.

    The map gives the way round to a metre or two, which is enough to make cars weave at 300 km/h. The survey shows both
    edges of the surface, where the tilt changes, so the middle comes from there wherever they are clear.
    Where edges.py has found the wall and the road's width in the laser points, they give the middle.
    """
    if edges := edges_of(c['id']):
        wall, width = edges
        t = tangents(wall, True)
        inward = np.column_stack([-t[:, 1], t[:, 0]])  # ovals turn left
        line = smooth(wall + inward * (WALL_GAP + width / 2)[:, None], np.ones(len(wall), bool), True, 1e5)
        return np.roll(line, -cKDTree(line).query(c['start'])[1], 0)  # so that metres along it are the same on a road course there
    named = c.get('roads')
    route = net.route([c['start'], *c['via']], (lambda road: str(road).startswith(named)) if named else lambda road: True)
    line = smooth(net.points[route], net.vertex[route], True, 1e6)
    across = np.arange(-13, 13.1, 0.5)
    inner, outer = (across >= -12) & (across <= -3), (across >= 2) & (across <= 11)
    for _ in range(3):
        t = tangents(line, True)
        right = np.column_stack([t[:, 1], -t[:, 0]])  # outside: ovals turn left
        h = gaussian_filter1d(height(line[:, None] + right[:, None] * across[None, :, None]), 5, axis=0, mode='wrap')
        bend = np.gradient(np.gradient(h, 0.5, axis=1), 0.5, axis=1)
        middle = (across[inner][bend[:, inner].argmax(1)] + across[outer][bend[:, outer].argmin(1)]) / 2
        clear = np.minimum(np.minimum(bend[:, inner].max(1), -bend[:, outer].min(1)) / 0.03, 1) ** 2
        middle = median_filter(middle, 51, mode='wrap')
        wide = lambda v: gaussian_filter1d(v, 15, mode='wrap')
        off = wide(middle * clear) / (wide(clear) + 0.1)
        line = smooth(line + right * off[:, None], np.ones(len(line), bool), True, 3e6)
    return line


def oval_widths(c, k):
    """Road width along an oval: the turns' where it bends, the straights' elsewhere, changing over about 60 m."""
    turning = (np.abs(gaussian_filter1d(k, 10, mode='wrap')) > 1 / 500).astype(float)
    return c['width'] + (c['oval']['turns'] - c['width']) * gaussian_filter1d(turning, 10, mode='wrap')


def onto(line, vertex, target):
    """`line` moved onto `target` where the two are the same road, easing over to it where they part."""
    new = np.hypot(*(line - np.roll(line, 1, 0)).T) > 0.05
    line, vertex = line[new], vertex[new]
    d, j = cKDTree(target).query(line)
    ahead = np.roll(line, -3, 0) - np.roll(line, 3, 0)
    along = np.abs((ahead * tangents(target, True)[j]).sum(1)) / np.maximum(np.hypot(*ahead.T), 1e-6)
    same = (d < 7) & (along > 0.985)
    # The map has a kink where two pieces of road meet: still the same road.
    near = np.convolve(np.r_[d[-12:], d, d[:12]] < 4, np.ones(25), 'valid') == 25
    same |= near
    # Only long stretches: crossing it isn't running on it.
    edges = np.nonzero(same != np.roll(same, 1))[0]
    for a, b in zip(edges, np.r_[edges[1:], edges[:1] + len(same)]):
        if same[a] and b - a < 25:
            same[np.arange(a, b) % len(same)] = False
    share = np.convolve(np.r_[same[-30:], same, same[:30]].astype(float), np.ones(61) / 61, 'valid')
    share = np.where(same, np.clip(share * 2 - 1, 0, 1), 0)[:, None]
    share = share * share * (3 - 2 * share)
    return share * target[j] + (1 - share) * line, vertex | (share[:, 0] > 0.5)


def rounded(corners, step=1):
    """A closed line through the corners (x, y, radius), each rounded off by an arc of that radius."""
    p, r = np.array([c[:2] for c in corners], float), [c[2] for c in corners]
    out = []
    for before, corner, after, radius in zip(np.roll(p, 1, 0), p, np.roll(p, -1, 0), r):
        u, v = ((q - corner) / np.hypot(*(q - corner)) for q in (before, after))
        half = np.arccos(np.clip(u @ v, -1, 1)) / 2
        if radius == 0 or half > 1.56:
            out.append(corner[None])
            continue
        middle = corner + (u + v) / np.hypot(*(u + v)) * radius / np.sin(half)
        a, b = (corner + w * radius / np.tan(half) - middle for w in (u, v))
        t = np.linspace(0, 1, max(4, round(radius * (np.pi - 2 * half) / step)))[:, None]
        spread = np.pi - 2 * half
        out.append(middle + (a * np.sin((1 - t) * spread) + b * np.sin(t * spread)) / np.sin(spread))
    line = np.concatenate(out)
    return resample(line, round(np.hypot(*(line - np.roll(line, 1, 0)).T).sum() / step), True)[0]


def between(left, right):
    """The middle of a road, from its two edges."""
    left, right = rounded(left), rounded(right)
    sides = cKDTree(left), cKDTree(right)
    line = (right + left[sides[0].query(right)[1]]) / 2
    for _ in range(200):
        line, _ = resample(line, round(np.hypot(*(line - np.roll(line, 1, 0)).T).sum() / STEP), True)
        line = np.column_stack([gaussian_filter1d(line[:, c], 2, mode='wrap') for c in (0, 1)])
        t = tangents(line, True)
        l, r = (tree.query(line)[0] for tree in sides)
        line += np.column_stack([-t[:, 1], t[:, 0]]) * ((l - r) / 2)[:, None]  # to the left, on a map with y up
    return np.column_stack([gaussian_filter1d(line[:, c], 2, mode='wrap') for c in (0, 1)]), sides


def road_of(name, inset=0.5):
    """The two edges of a road from a file, for between(): painted lines as they are, and `inset` metres of room before a wall."""
    rows = [line.split(',') for line in (HERE / name).read_text().split()]
    out = []
    for side in ('left', 'right'):
        p = np.array([(float(x), float(y)) for s, x, y, _ in rows if s == side])
        wall = np.array([kind == 'wall' for s, *_, kind in rows if s == side])
        t = tangents(p, True)
        inward = np.column_stack([t[:, 1], -t[:, 0]]) * (1 if side == 'left' else -1)
        out.append([(x, y, 0) for x, y in p + inward * wall[:, None] * inset])
    return out


def tarmac_beside(lap, widths, roads, reach=30.5):
    """Metres of tarmac past the road's edges, as (left, right) for each point of the lap: `roads` are the other roads there, as (middle, width at each point)."""
    t = tangents(lap, True)
    right = np.column_stack([-t[:, 1], t[:, 0]])
    trees = [(cKDTree(line), wide / 2) for line, wide in roads]
    out = []
    for side in (-1, 1):
        room, going = np.zeros(len(lap)), np.ones(len(lap), bool)
        for d in np.arange(0.5, reach, 0.5):
            p = lap + side * right * (widths / 2 + d)[:, None]
            on = np.zeros(len(lap), bool)
            for tree, half in trees:
                far, j = tree.query(p)
                on |= far <= half[j]
            going &= on
            room[going] = d
        room = np.where(room < 2, 0, room)  # the edges are only known to a metre or so
        out.append(gaussian_filter1d(room, 2, mode='wrap'))
    return out


def width_pairs(widths, length, within=0.05):
    """[distance, width] pairs that follow `widths` to `within` metres, or None for a road of one width."""
    if np.ptp(widths) < within:
        return None
    keep, n = [0], len(widths)
    while keep[-1] < n - 1:
        a = keep[-1]
        b = a + 1
        while b + 1 < n and np.abs(np.interp(np.arange(a, b + 2), [a, b + 1], widths[[a, b + 1]]) - widths[a : b + 2]).max() < within:
            b += 1
        keep.append(b)
    return [[round(i * length / n, 1), round(float(widths[i]), 2)] for i in keep]


def wall_to_wall(lap, widths, tarmac, chicanes, to_track, reach=26):
    """Metres from the road's edges to where the tarmac of the streets ends, as (left, right) for each point of the lap."""
    along, streets = tarmac
    streets = [(half, to_track(resample(np.array(line, float), 60, False)[0])) for half, line in streets]
    t = tangents(lap, True)
    right = np.column_stack([-t[:, 1], t[:, 0]])
    trees = [(half, cKDTree(resample(line, max(2, round(np.hypot(*np.diff(line, axis=0).T).sum())), False)[0])) for half, line in streets]
    # In a chicane the walls follow the street, not the way through the kerbs.
    own = np.full(len(lap), float(along))
    for a, b in chicanes:
        own[a // STEP : b // STEP + 1] = 0
    k = curvature(lap, True)
    out = []
    for side in (-1, 1):
        room = np.zeros(len(lap))
        going = np.ones(len(lap), bool)
        for d in np.arange(0.25, reach, 0.25):
            p = lap + side * right * (widths / 2 + d)[:, None]
            on = widths / 2 + d <= own
            for half, tree in trees:
                on |= tree.query(p)[0] <= half
            going &= on
            room[going] = d
        # Inside a bend, never as far as its middle.
        bend = gaussian_filter1d(k, 2, mode='wrap') * side
        limit = np.where(bend > 1e-3, 0.7 / np.maximum(bend, 1e-3) - widths / 2, reach)
        room = np.minimum(room, minimum_filter1d(limit, 13, mode='wrap'))
        # Barriers can only open out by a metre in four (the engine's rule, so that there is no wall to hit head on), so
        # the way on at a corner is a wide bay that starts before it: up to ESCAPE metres deep.
        bay = np.where(own > 0, np.minimum(room, ESCAPE), 0)
        for shift in range(1, round(ESCAPE / 0.25 / STEP) + 1):
            for by in (-shift, shift):
                room = np.where(own > 0, np.maximum(room, np.roll(bay, by) - 0.25 * STEP * shift), room)
        room = np.minimum(room, minimum_filter1d(limit, 13, mode='wrap'))
        # Walls don't jump: rounded off over a few metres.
        out.append(np.maximum(gaussian_filter1d(room, 1.5, mode='wrap'), 0.5))
    return out


def round_corners(lap, k, room, to_track):
    """Metres from the road's edges to walls that stand along it and open out on the outside of some corners, as (left, right) for each point."""
    along, corners = room
    out = np.full((2, len(lap)), float(along))
    for place, most in corners:
        at = cKDTree(lap).query(to_track(np.array(place, float)))[1]
        far = np.abs((np.arange(len(lap)) - at + len(lap) // 2) % len(lap) - len(lap) // 2) * STEP
        outside = 0 if k[at] > 0 else 1  # the bend is to the right: outside is left
        # Barriers can only open out by a metre in four (see wall_to_wall).
        out[outside] = np.maximum(out[outside], np.minimum(most, most - (far - 5) * 0.25))
    return [gaussian_filter1d(side, 1.5, mode='wrap') for side in out]


def inside(p, ring):
    """Which of the points p are inside a closed ring?"""
    a, b = ring, np.roll(ring, -1, 0)
    x, y = p[..., 0, None], p[..., 1, None]
    crosses = (a[:, 1] > y) != (b[:, 1] > y)
    with np.errstate(divide='ignore', invalid='ignore'):
        at = a[:, 0] + (y - a[:, 1]) * (b[:, 0] - a[:, 0]) / (b[:, 1] - a[:, 1])
    return ((crosses & (x < at)).sum(-1) % 2).astype(bool)


def gravel_beside(lap, widths, rings, reach=16, step=0.5, shortest=16):
    """The gravel traps on each side: stretches of [distance along the lap, from, to], the last two in metres from the road's edge.

    `reach` is just past the barriers. Where there is more than one trap abreast, the nearest counts.
    """
    t = tangents(lap, True)
    right = np.column_stack([-t[:, 1], t[:, 0]])
    out = np.arange(1.5, reach, step)  # behind the kerb
    tree, n, sides = cKDTree(lap), len(lap), {}
    for name, side in (('left', -1), ('right', 1)):
        p = lap[:, None] + side * right[:, None] * (widths[:, None] / 2 + out)[..., None]
        on = np.zeros(p.shape[:2], bool)
        for ring in rings:
            on |= inside(p, ring)
        # On the inside of a bend, or where two parts of the lap are close, it may belong to another part.
        off = np.abs((tree.query(p)[1] - np.arange(n)[:, None] + n // 2) % n - n // 2)
        on &= off * STEP < 12
        first = on.argmax(1)
        after = np.array([row[i:].argmin() if not row[i:].all() else len(row) - i for row, i in zip(on, first)])
        there = on.any(1) & (after * step >= 1.5)
        rows = []
        for a, b in runs_of(there, n * STEP) if there.any() else []:
            i = np.arange(a // STEP, b // STEP + (n if b < a else 0) + 1)
            if len(i) * STEP < shortest:
                continue
            near, far = (gaussian_filter1d(v[i % n].astype(float), 1.5, mode='nearest') for v in (out[first], out[first] + after * step))
            keep = sorted({*range(0, len(i), 3), len(i) - 1})
            rows.append([[int(i[k] % n) * STEP, round(float(near[k]), 1), round(float(far[k]), 1)] for k in keep])
        sides[name] = rows
    return sides


def beside_as_measured(rows, widths, length):
    """The tarmac, barriers and gravel of photo.py's file (its row for each point of the lap) as they go into the track file."""
    at = {'left': rows[:, 3:6], 'right': rows[:, 6:9]}
    even = lambda v: gaussian_filter1d(v, 1.5, mode='wrap')
    pairs = lambda column: {side: width_pairs(even(v[:, column]), length, 0.2) for side, v in at.items()}
    traps = {}
    for side, v in at.items():
        near, far = np.maximum(even(v[:, 0]), 1.5), even(v[:, 1])
        there = (v[:, 2] > 0) & (far - near > 1.5)
        traps[side] = []
        for a, b in runs_of(there, length) if there.any() else []:
            i = np.arange(a // STEP, b // STEP + 1)
            keep = sorted({*range(0, len(i), 3), len(i) - 1})
            traps[side].append([[int(i[k]) * STEP, round(float(near[i[k]]), 1), round(float(far[i[k]]), 1)] for k in keep])
    return {'tarmac': pairs(0), 'barriers': pairs(1), 'gravel': traps}


def paved_beside(lap, stretches, to_track):
    """Metres of tarmac beside the road where a corner has tarmac run-off, as (left, right) for each point of the lap.

    A stretch is a side and the [place, metres] it runs through, in lap order. It opens and closes over PAVED_EASE metres.
    """
    n, tree = len(lap), cKDTree(lap)
    out = {'left': np.zeros(n), 'right': np.zeros(n)}
    for side, places in stretches:
        at = tree.query(to_track(np.array([p for p, _ in places], float)))[1]
        at = at[0] + (at - at[0]) % n
        if (np.diff(at) <= 0).any():
            raise ValueError(f'tarmac on the {side} is not in lap order: {at * STEP}')
        ease = round(PAVED_EASE / STEP)
        i = np.arange(at[0] - ease, at[-1] + ease + 1)
        metres = np.interp(i, np.r_[at[0] - ease, at, at[-1] + ease], np.r_[0, [m for _, m in places], 0])
        out[side][i % n] = np.maximum(out[side][i % n], metres)
    return out['left'], out['right']


def through_spots(line, spots, closed):
    """The height of a road at each of its points, from heights known at places (x, y, metres) on it: smooth, and never past a known height."""
    known = {}
    for i, h in zip(cKDTree(line).query([p[:2] for p in spots])[1], [p[2] for p in spots]):
        known.setdefault(int(i), []).append(h)
    at = np.array(sorted(known))
    h = np.array([np.mean(known[i]) for i in at])
    n, i = len(line), np.arange(len(line))
    if closed:
        at, h = np.r_[at[-3:] - n, at, at[:3] + n], np.r_[h[-3:], h, h[:3]]
    return gaussian_filter1d(PchipInterpolator(at, h)(np.clip(i, at[0], at[-1])), 4, mode='wrap' if closed else 'nearest')


def tilted(lap, k, tilts, to_track, reach=8):
    """Cross slope (m per m, up to the right) from degrees of tilt into the corner at some places, easing off over about `reach` metres."""
    slope, n = np.zeros(len(lap)), len(lap)
    for place, degrees, *shape in tilts:  # shape: the metres either side that it holds, and the metres it fades over
        holds, fades = shape or (reach, reach)
        at = cKDTree(lap).query(to_track(np.array(place, float)))[1]
        far = np.abs((np.arange(n) - at + n // 2) % n - n // 2) * STEP
        slope -= np.sign(k[at]) * np.radians(degrees) * np.exp(-np.maximum(far - holds, 0) ** 2 / (2 * fades**2))
    return slope


def runs_of(on, length):
    """[from, to] in metres for each stretch of the lap that is `on`; `to` is before `from` where it runs over the start line."""
    if on.all():
        return [[0, round(length)]]
    starts, ends = (np.nonzero(on & ~np.roll(on, by))[0] for by in (1, -1))
    if starts[0] > ends[0]:
        ends = np.roll(ends, -1)
    return [[int(a) * STEP, int(b) * STEP] for a, b in zip(starts, ends)]


def guessed(k, most=STEEPEST_GUESS):
    """Banking where no survey shows it: into every corner, up to `most` degrees."""
    return gaussian_filter1d(np.radians(most) * np.clip(-k * 150, -1, 1), 10, mode='wrap')


EVEN = 0.75  # up to this share of the turns' slope, an oval's road is as steep in every lane


def bank_rows(line, slope, half_width, edge, outward=0, lanes=None):
    """The engine's banked corners: arcs of constant slope that ease into each other over EASE metres.

    `half_width` may differ for each point. `lanes` is an oval's progressive banking: the slope in the middle of its turns, and how much steeper it is at some
    places across the road, as (metres to the right, m per m) pairs. The engine blends evenly from one to the next.
    The straights are even across, so it comes in as the road tilts into the turns.
    The arcs' middle can be moved `outward` (to the right, on an oval), so that the tilt reaches the wall but not the pit lane.
    """
    n, ease = len(line), round(EASE / STEP)

    def arc(a, b):
        p = line[np.arange(a, b + 1) % n]
        middle, t = p[len(p) // 2], p[-1] - p[0]
        lhs = np.column_stack([2 * (p - middle), np.ones(len(p))])
        c = np.linalg.lstsq(lhs, ((p - middle) ** 2).sum(1), rcond=None)[0]
        r = np.sqrt(max(c[2] + c[0] ** 2 + c[1] ** 2, 0))
        if not 0 < r < 4000:
            side = np.array([-t[1], t[0]]) / np.hypot(*t)
            c, r = side * 4000, 4000.0
        centre = middle + c[:2]
        return centre, r, np.abs(np.hypot(*(p - centre).T) - r).max()

    cuts, a = [0], 0
    while a < n:
        b = a + ease
        while b + ease < n:
            part = slope[a : b + ease]
            if np.ptp(part) > np.radians(0.5) or arc(a - ease // 2, b + ease + ease // 2)[2] > 0.5:
                break
            b += 1
        if n - b < ease:
            b = n
        cuts.append(b)
        a = b
    rows = []
    for a, b in zip(cuts, cuts[1:]):
        k = slope[np.arange(a, b) % n].mean()
        if abs(k) < np.radians(0.1):
            continue
        first, last = a - ease // 2, b + ease // 2
        centre, r, _ = arc(first, last)
        d = line[np.arange(first, last + 1) % n] - centre
        angle = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
        clockwise = angle[-1] > angle[0]  # on a map with z down, that is a right turn
        a0, a1 = (angle[0], angle[-1]) if clockwise else (angle[-1], angle[0])
        half = min(np.broadcast_to(half_width, n)[np.arange(a, b) % n].mean(), r * 0.6)
        out = -1 if clockwise else 1  # which way is outwards: + to the right
        across = {}
        if lanes:
            middle, steeper = lanes
            share = np.clip((abs(k) / middle - EVEN) / (1 - EVEN), 0, 1)
            if share > 0:
                across = {'across': sorted([round(out * d, 2), round(float(out * np.sign(k) * share * more), 4)] for d, more in steeper)}
        rows.append(
            {
                'x': round(float(centre[0]), 2),
                'z': round(float(centre[1]), 2),
                'r': round(float(r + out * outward), 2),
                'slope': round(float(out * k), 4),
                **across,
                'halfWidth': round(float(half), 1),
                'edge': round(float(min(edge, r * 0.35)), 1),
                'a0': round(float(a0), 5),
                'a1': round(float(a1), 5),
                'fade': round(float(EASE / r), 5),
            }
        )
    return rows


def lanes_of(c):
    """bank_rows's `lanes`, from the measured degrees in 'lanes' (from the inside to the wall)."""
    degrees = c.get('oval', {}).get('lanes') if isinstance(c.get('oval'), dict) else None
    if not degrees:
        return None
    n, width = len(degrees), c['oval']['turns']
    middle = np.interp((n - 1) / 2, range(n), np.tan(np.radians(degrees)))
    return middle, [((i - (n - 1) / 2) * width / n, float(np.tan(np.radians(a)) - middle)) for i, a in enumerate(degrees)]


def bank_height(rows, p):
    """What the engine adds at each point p for these banked corners (its bankHeight)."""
    ease = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    out = np.zeros(len(p))
    for b in rows:
        dx, dz = p[:, 0] - b['x'], p[:, 1] - b['z']
        d = np.hypot(dx, dz) - b['r']
        near = np.abs(d) < b['halfWidth'] + b['edge']
        span = (b['a1'] - b['a0']) % (2 * np.pi)
        u = (np.arctan2(dz, dx) - b['a0']) % (2 * np.pi)
        on = near & (u <= span)
        rise = b['slope'] * d
        if 'across' in b:
            at, more = np.array(b['across']).T
            fine = np.linspace(at[0] - 60, at[-1] + 60, 6001)
            added = np.r_[0, np.cumsum((lambda s: (s[1:] + s[:-1]) / 2 * np.diff(fine))(np.interp(fine, at, more)))]
            rise = rise + np.interp(d, fine, added) - np.interp(0, fine, added)
        out[on] += (rise * (1 - ease((np.abs(d) - b['halfWidth']) / b['edge'])) * ease(u / b['fade']) * ease((span - u) / b['fade']))[on]
    return out


def hills(height, lines, base):
    """The land around the track as a plane and smooth bumps, fitted to the real terrain."""
    low, high = np.min([l.min(0) for l in lines], 0) - 300, np.max([l.max(0) for l in lines], 0) + 300
    gap = max(120.0, np.sqrt(np.prod(high - low) / 260))
    xs, zs = (np.arange(low[i], high[i] + gap, gap) for i in (0, 1))
    middles = np.array([(x, z) for x in xs for z in zs])
    fine = np.array([(x, z) for x in np.arange(low[0], high[0], gap / 4) for z in np.arange(low[1], high[1], gap / 4)])
    h = height(fine) - base
    fine, h = fine[~np.isnan(h)], h[~np.isnan(h)]
    middles = middles[cKDTree(fine).query(middles)[0] < gap]
    r = gap * 1.3
    plane, *_ = np.linalg.lstsq(np.column_stack([np.ones(len(fine)), fine]), h, rcond=None)
    left = h - plane[0] - fine @ plane[1:]
    d2 = ((fine[:, None] - middles[None]) ** 2).sum(2) / r**2
    shape = np.where(d2 < 9, np.exp(-d2), 0)
    size = np.linalg.solve(shape.T @ shape + 0.05 * np.eye(len(middles)), shape.T @ left)
    off = np.sqrt(np.mean((left - shape @ size) ** 2))
    bumps = [{'x': round(float(x)), 'z': round(float(z)), 'r': round(float(r)), 'h': round(float(s), 1)} for (x, z), s in zip(middles, size) if abs(s) >= 0.1]
    return {'h0': round(float(plane[0]), 2), 'dhdx': round(float(plane[1]), 5), 'dhdz': round(float(plane[2]), 5)}, bumps, off


def terraces(height, lines, base, plane, bumps, gap=45.0, reach=70.0):
    """Small bumps on top of those of `hills`, for land that is level beside a road with a steep fall behind it:
    a city on terraces. Only near the roads, and only where the big bumps are off by more than a metre."""
    road = np.vstack(lines)
    low, high = road.min(0) - reach, road.max(0) + reach
    tree = cKDTree(road)
    grid = lambda step: np.array([(x, z) for x in np.arange(low[0], high[0], step) for z in np.arange(low[1], high[1], step)])
    fine = grid(gap / 3)
    fine = fine[tree.query(fine)[0] < reach]
    at = np.array([(b['x'], b['z']) for b in bumps]).reshape(-1, 2)
    d2 = ((fine[:, None] - at[None]) ** 2).sum(2) / np.array([b['r'] for b in bumps]) ** 2
    have = plane['h0'] + fine @ np.array([plane['dhdx'], plane['dhdz']]) + (np.where(d2 < 9, np.exp(-d2), 0) * np.array([b['h'] for b in bumps])).sum(1)
    left = height(fine) - base - have
    middles = grid(gap)
    near = cKDTree(fine).query_ball_point(middles, gap)
    middles = middles[[len(i) > 0 and np.abs(left[i]).max() > 1 for i in near]]
    r = gap * 1.1
    d2 = ((fine[:, None] - middles[None]) ** 2).sum(2) / r**2
    shape = np.where(d2 < 9, np.exp(-d2), 0)
    size = np.linalg.solve(shape.T @ shape + 0.05 * np.eye(len(middles)), shape.T @ left)
    off = np.sqrt(np.mean((left - shape @ size) ** 2))
    return [{'x': round(float(x)), 'z': round(float(z)), 'r': round(float(r)), 'h': round(float(s), 1)} for (x, z), s in zip(middles, size) if abs(s) >= 0.1], off


def points_of(line, closed, digits=2):
    """Control points: every 8 m, every 4 m in tight corners. The first is the start line. An oval is so fast that rounding to whole centimetres shows."""
    k = np.abs(curvature(line, closed))
    out, last = [0], 0
    for i in range(1, len(line)):
        tight = k[max(0, i - 6) : i + 7].max() > 1 / 60
        if (i - last) * STEP >= (4 if tight else 8):
            out.append(i)
            last = i
    if closed and (len(line) - out[-1]) * STEP < 4:
        out.pop()
    if not closed:
        if (len(line) - 1 - out[-1]) * STEP < 6:  # a short last gap bends the end
            out.pop()
        out.append(len(line) - 1)
    return [[round(float(x), digits), round(float(z), digits)] for x, z in line[out]]


PIT_WIDTH = 9
BESIDE = 80  # metres over which a pit lane along the inside of an oval moves on and off the road


def along_inside(pit, lap, c, first, last):
    """An oval's pit lane made longer at both ends, along the inside of the turns, so that cars slow down and get up to speed off the road.

    It leaves the lap at index `first` and joins it at `last`; in between it is the mapped lane where that is clear of the turns.
    Without `first` it starts as mapped. With 'pit_beside' the whole lane is that far from the middle of the lap, instead of where the map has it:
    [metres, metres over which it moves on and off the road].
    """
    n, t = len(lap), tangents(lap, True)
    inside = np.column_stack([t[:, 1], -t[:, 0]])  # ovals turn left
    if 'pit_beside' in c:
        far, over = c['pit_beside']
        i = np.arange(first, first + (last - first) % n + 1)
        near_end = np.minimum(i - first, i[-1] - i) * STEP
        offset = far * np.interp(near_end, [0, over], [0, 1])
        offset = gaussian_filter1d(offset, 8, mode='nearest')
        offset[[0, -1]] = 0
        return lap[i % n] + inside[i % n] * offset[:, None]
    clear = c['oval']['turns'] / 2 + PIT_WIDTH / 2 + c.get('pit_gap', 0.5)  # the turns' width, or more, to leave some of the apron in between
    _, j = cKDTree(lap).query(pit)
    away = ((pit - lap[j]) * inside[j]).sum(1)
    as_mapped = first is None
    if as_mapped:
        first = int(j[0])
    i = np.arange(first, first + (last - first) % n + 1)
    at = (j - first) % n
    mapped = (away > clear) | (as_mapped & (at < at[away.argmax()]))
    order = np.argsort(at[mapped])
    known, off = at[mapped][order], away[mapped][order]
    m = round(BESIDE / STEP)
    ahead = i - first
    start, far = ([], []) if as_mapped else ([0, m, known[0] - m / 2], [0, clear, clear])
    offset = np.interp(ahead, np.r_[start, known, known[-1] + m / 2, ahead[-1] - m, ahead[-1]], np.r_[far, off, clear, clear, 0])
    offset = gaussian_filter1d(offset, 8, mode='nearest')
    offset[[0, -1]] = 0
    return lap[i % n] + inside[i % n] * offset[:, None]


def merged(pit, lap, into=None, out=None):
    """The pit lane with ends that ease off and onto the lap, where the map has kinks.

    From where the lane is `apart` metres from the middle of the lap's road, it runs beside the lap and
    closes in over `over` metres. Takes the gentlest change to the map that is smooth enough, unless given for the
    way `into` the lane or `out` of it.
    """
    lap_k = np.abs(gaussian_filter1d(curvature(lap, True), 4, mode='wrap'))
    t = tangents(lap, True)
    right = np.column_stack([-t[:, 1], t[:, 0]])
    n = len(lap)
    tree = cKDTree(lap)

    def leaving(line, direction, apart, over):
        """`line` from its start on the lap. `direction` is 1 if it runs the way of the lap from there, else -1."""
        d, j = tree.query(line)
        a = int(np.argmax(d > apart))
        side = ((line - lap[j]) * right[j]).sum(1)
        ahead = a + 5
        run = max(1.0, ((j[ahead] - j[a]) * direction % n) * STEP)
        slope = np.clip((side[ahead] - side[a]) / run, -0.35, 0.35)
        m = round(over / STEP)
        u = np.linspace(0, 1, m + 1)[:-1]
        lateral = side[a] * (3 * u**2 - 2 * u**3) + slope * over * (u**3 - u**2)
        i = (j[a] + direction * np.arange(-m, 0)) % n
        whole = np.r_[lap[i] + right[i] * lateral[:, None], line[a:]]
        whole, _ = resample(whole, round(np.hypot(*np.diff(whole, axis=0).T).sum() / STEP) + 1, False)
        # Round off what is left of the corner where the two meet, but keep the start on the lap.
        soft = np.column_stack([gaussian_filter1d(whole[:, c], 5, mode='nearest') for c in (0, 1)])
        w = np.interp(np.arange(len(whole)), [0, 10, m + 20, m + 40], [0, 1, 1, 0])[:, None]
        whole = w * soft + (1 - w) * whole
        k = np.abs(gaussian_filter1d(curvature(whole, False), 2))[2 : m + 12]
        beside = maximum_filter1d(lap_k, 21, mode='wrap')[tree.query(whole[2 : m + 12])[1]]
        return whole, float(np.max(k / np.maximum(1 / 250, 1.25 * beside)))

    def best(line, direction, wish):
        if wish:
            return leaving(line, direction, *wish)[0]
        tries = []
        for apart in (4, 5, 6, 8, 10, 12):
            for over in range(40, 170, 10):
                whole, sharp = leaving(line, direction, apart, over)
                tries.append((max(sharp, 1), apart * 5 + over, whole))
        return min(tries, key=lambda x: x[:2])[2]

    pit = best(pit, 1, into)
    return best(pit[::-1], -1, out)[::-1]


# Heights from somewhere else than the usual two sources.
LAND = {
    'lava-coast': lambda name, box: lava.land_at(box),  # an invented volcano
    'glen': lambda name, box: geo.geotiff(name, [geo.USGS + 'NY_FingerLakes_2020_A20/TIFF/USGS_1M_18_x34y469_NY_FingerLakes_2020_A20.tif'], box),
    'chicagoland': lambda name, box: geo.usgs_points(name, box, 'USGS_LPC_IL_5County_WillCo_2014_LAS_2016'),
    'kansas': lambda name, box: geo.usgs_points(name, box, 'KS_Statewide_B16_2018'),
    'interlagos': geo.sao_paulo,
    'mugello': geo.tuscany,
    'imola': geo.emilia_romagna,
    'brno': geo.czechia,
    'dijon': geo.ign_lidar,
    'paris': geo.ign_lidar,
    'mount-panorama': geo.both_satellites,
    'long-beach': geo.long_beach,
    'hong-kong': geo.hong_kong,
    'marrakesh': geo.marrakesh_slope,
    'santiago': geo.santiago_slope,
    'rome': geo.lazio,
    'london': geo.excel_london,
    'montreal-street': geo.canada,
    'punta-del-este': geo.copernicus,
    'sao-paulo': geo.sao_paulo,
    'seoul': geo.seoul,
    'chongqing': chongqing.land,
    # An invented circuit, so an invented valley: a smooth surface through the heights its lap was given.
    'pedras-negras': pedras.land,
}


def build(track_id):
    c = {**CIRCUITS[track_id], 'id': track_id}
    # 'trace': streets that aren't mapped as a race track, drawn by hand over the map and the survey. 'kinds' adds mapped roads to them.
    # 'edges': the two edges of the road instead, where it has been marked out on something wider: as corners, or the name of a file with them.
    if isinstance(c.get('edges'), str):
        c['edges'] = road_of(c['edges'])
    kinds = c.get('kinds', () if 'trace' in c else ('raceway',))
    net = geo.Network(c['data'], c['box'], kinds, c.get('trace', ()))
    # The road and what lies beside it as photo.py or roval.py measured them on an aerial photo.
    photo = HERE / f'{track_id}-measured.csv'
    seen = np.loadtxt(photo, delimiter=',') if photo.exists() else None
    route = [] if 'edges' in c or 'via' not in c else net.route([c['start'], *c['via']], lambda road: road not in NOT_THE_LAP)
    mapped = net.vertex[route]
    for x, y, r in c.get('loosen', ()):  # a corner the map draws with a kink: leave out its points there
        mapped = mapped & (np.hypot(*(net.points[route] - [x, y]).T) > r)
    land = None if c['heights'] == 'flat' else LAND.get(c['data'], geo.copernicus if c['heights'] == 'satellite' else geo.survey)(c['data'], c['box'])
    if 'oval' in c or 'oval_of' in c:
        around = {**CIRCUITS[c.get('oval_of', track_id)], 'id': c.get('oval_of', track_id)}
        ring = oval(around, net, lambda p: land(*net.lonlat(p)))
    if 'edges' in c:
        lap, sides = between(*c['edges'])
    elif 'oval' in c:
        lap = ring
    elif 'oval_of' in c and seen is not None:
        lap = smooth(*onto(seen[:, :2], np.ones(len(seen), bool), ring), True, c.get('stiff', 60))
    elif 'oval_of' in c:
        lap = smooth(*onto(net.points[route], mapped, ring), True, c.get('stiff', 60))
    elif seen is not None:
        lap = smooth(seen[:, :2], np.ones(len(seen), bool), True, c.get('stiff', 60))
    else:
        lap = smooth(net.points[route], mapped, True, c.get('stiff', 60))
    if c.get('backwards'):
        lap = lap[::-1]
    first = cKDTree(lap).query(c['start'])[1]
    lap = np.roll(lap, -first, 0)
    legs = [net.route(leg, lambda road: road in PIT_ROADS or c.get('pit_unnamed', False), closed=False) for leg in (c['pit'], c.get('pit_after_gap')) if leg]
    pit, mapped = net.points[legs[0]], net.vertex[legs[0]]
    for leg in legs[1:]:  # straight over the gap
        to = net.points[leg]
        gap = np.linspace(pit[-1], to[0], round(np.hypot(*(to[0] - pit[-1])) / 3) + 1)[1:-1]
        pit, mapped = np.r_[pit, gap, to], np.r_[mapped, np.zeros(len(gap), bool), net.vertex[leg]]
    pit = smooth(pit, mapped, False)
    if c.get('backwards'):
        pit = pit[::-1]

    # Track coordinates: x east, z south, from the start line.
    origin = lap[0].copy()
    to_track = lambda p: (p - origin) * [1, -1]
    to_map = lambda p: p * [1, -1] + origin
    length = np.hypot(*np.diff(np.r_[lap, lap[:1]], axis=0).T).sum()
    lap, length = resample(to_track(lap), round(length / STEP), True)
    ends = cKDTree(lap)
    pit = to_track(pit)
    if 'pit_inside' in c:
        pit = along_inside(pit, lap, c, *(p and int(ends.query(to_track(np.array(p, float)))[1]) for p in c['pit_inside']))
    pit[0], pit[-1] = lap[ends.query(pit[0])[1]], lap[ends.query(pit[-1])[1]]
    pit_length = np.hypot(*np.diff(pit, axis=0).T).sum()
    pit, _ = resample(pit, round(pit_length / STEP) + 1, False)
    pit = merged(pit, lap, c.get('pit_in'), c.get('pit_out'))
    pit_length = np.hypot(*np.diff(pit, axis=0).T).sum()
    pit, pit_length = resample(pit, round(pit_length / STEP) + 1, False)

    height = lambda p: land(*net.lonlat(to_map(p)))

    k = gaussian_filter1d(curvature(lap, True), 4, mode='wrap')
    widths = np.full(len(lap), float(c['width']))
    for a, b, width in c.get('narrow', ()):  # from, to, metres wide
        widths[a // STEP : b // STEP + 1] = width
        widths = gaussian_filter1d(widths, 5, mode='wrap')
    if 'widths' in c:  # [distance along the lap, metres wide] all the way round
        places, wide = np.array(c['widths'], float).T
        widths = gaussian_filter1d(np.interp(np.arange(len(lap)) * STEP, places, wide, period=length), 3, mode='wrap')
    if 'edges' in c:
        widths = gaussian_filter1d(2 * np.minimum(*(tree.query(to_map(lap))[0] for tree in sides)), 2, mode='wrap')
    if 'oval' in c:
        widths = oval_widths(c, k)
        if edges := edges_of(track_id):
            wall, width = edges
            widths = gaussian_filter1d(width[cKDTree(to_track(wall)).query(lap)[1]], 3, mode='wrap')
    if seen is not None:
        row = cKDTree(to_track(seen[:, :2])).query(lap)[1]
        widths = gaussian_filter1d(seen[row, 2], 2, mode='wrap')
    chicanes = [[int(ends.query(to_track(np.array(p, float)))[1]) * STEP for p in (a, b)] for a, b, _ in c.get('chicanes', ())]
    for (a, b), (*_, wide) in zip(chicanes, c.get('chicanes', ())):
        widths[a // STEP : b // STEP + 1] = wide
    if chicanes:
        widths = gaussian_filter1d(widths, 5, mode='wrap')
    if 'oval_of' in c:
        ring = to_track(ring)
        ring, ring_length = resample(ring, round(np.hypot(*np.diff(np.r_[ring, ring[:1]], axis=0).T).sum() / STEP), True)
        ring_widths = oval_widths(around, curvature(ring, True))
        if edges := edges_of(around['id']):
            wall, width = edges
            ring_widths = gaussian_filter1d(width[cKDTree(to_track(wall)).query(ring)[1]], 3, mode='wrap')
        d, j = cKDTree(ring).query(lap)
        d_ring, j_ring = d, j
        on_ring = gaussian_filter1d((d < 0.7).astype(float), 8, mode='wrap')
        widths = gaussian_filter1d(widths + (ring_widths[j] - widths) * on_ring, 10, mode='wrap')
    if c['heights'] == 'flat':
        road, slope, pit_road, tunnels = np.zeros(len(lap)), np.zeros(len(lap)), np.zeros(len(pit)), 0
    elif c['heights'] == 'spots':
        track_spots = lambda key: [(*to_track(np.array(p[:2], float)), p[2]) for p in c[key]]
        road, slope, tunnels = through_spots(lap, track_spots('spots'), True), tilted(lap, k, c['tilts'], to_track), 0
        pit_road = through_spots(pit, track_spots('pit_spots'), False)
    elif c['heights'] in ('survey', 'slope'):
        road, slope, tunnels = measured(lap, height, True, c.get('mend', ()))
        if c['banking'] == 'estimate':  # a survey too coarse to see across the road
            slope = guessed(k, c.get('guess', STEEPEST_GUESS))
        pit_road = measured(pit, height, False)[0]
        newer = HERE / f'{track_id}-f1-heights.csv'
        if newer.exists():  # a stretch rebuilt since the survey, or under a roof: heights from the cars, banking guessed
            known = np.loadtxt(newer, delimiter=',')
            d, j = cKDTree(to_track(known[:, :2])).query(lap)
            new = gaussian_filter1d((d < 6).astype(float), 8, mode='wrap')
            road = new * gaussian_filter1d(known[j, 2], 3, mode='wrap') + (1 - new) * road
            slope = new * guessed(k, c.get('guess', STEEPEST_GUESS)) + (1 - new) * slope
    else:
        tunnels = 0
        if c['heights'] == 'f1':
            known = np.loadtxt(HERE / f'{track_id}-f1-heights.csv', delimiter=',')
            d, j = cKDTree(to_track(known[:, :2])).query(lap, 2)
            road = (known[j, 2] / (d + 0.1)).sum(1) / (1 / (d + 0.1)).sum(1)
            road = gaussian_filter1d(road, 4, mode='wrap')
        else:
            # 30 m satellite cells, trees and buildings included: only the shape of the land is real.
            road = gaussian_filter1d(height(lap), c.get('soften', 25), mode='wrap')
        slope = guessed(k, c.get('guess', STEEPEST_GUESS))
        for place, reach, share in c.get('camber', ()):  # corners known not to be banked the usual way
            at = np.exp(-(((lap - to_track(np.array(place, float))) / reach) ** 2).sum(1))
            slope = slope * (1 + (share - 1) * at)
        pit_road = road[ends.query(pit)[1]]
        pit_road = gaussian_filter1d(pit_road, 6, mode='nearest')
    bridge = None
    if 'bridge' in c:
        bridge, room = level_bridge(lap, road, slope, to_track(np.array(c['bridge'], float)), c.get('deck', DECK))
        print(f'{track_id}: the bridge is {room:.1f} m above the road below')
    if 'oval_of' in c:
        # The oval's own banking first; the lap adds only what is left where it has turned off.
        ring_road, ring_slope, _ = measured(ring, height, True)
        ring_banks = bank_rows(ring, ring_slope, *around['bank_width'])
        t = tangents(lap, True) * 3
        aside = np.column_stack([-t[:, 1], t[:, 0]])
        there = (bank_height(ring_banks, lap + aside) - bank_height(ring_banks, lap - aside)) / 6
        own = gaussian_filter1d((d_ring > 1.2).astype(float), 5, mode='wrap')
        banks = ring_banks + bank_rows(lap, (slope - there) * own, 6.5, 4)
    else:
        half, edge, *out = c.get('bank_width', (6.5, 4))  # half the road, the metres over which the tilt ends, and how far it is moved outward
        banks = bank_rows(lap, slope, widths / 2 + 0.5 if half == 'road' else half, edge, *out, lanes=lanes_of(c))
    base = float(road[0])
    road, pit_road = road - base, pit_road - base
    # The pit lane starts and ends as part of the lap's road, so there it takes that road's height.
    d, j = ends.query(pit)
    t = tangents(lap, True)[j]
    lateral = ((pit - lap[j]) * np.column_stack([-t[:, 1], t[:, 0]])).sum(1)
    joined = np.clip((widths[j] / 2 + 5 - np.abs(lateral)) / 5, 0, 1)
    pit_road = joined * (road[j] + slope[j] * lateral) + (1 - joined) * pit_road
    plane, bumps, off = ({'h0': 0, 'dhdx': 0, 'dhdz': 0}, [], 0) if land is None else hills(height, [lap, pit, *([ring] if 'oval_of' in c else [])], base)
    if c.get('terraces'):
        more, off = terraces(height, [lap, pit], base, plane, bumps)
        bumps = bumps + more

    def heights(line, h, closed, total):
        h = h - bank_height(banks, line)
        n = round(total / 6)
        s = np.arange(n) * total / n if closed else np.linspace(0, total, n)
        own = np.arange(len(h)) * (total / len(h) if closed else total / (len(h) - 1))
        return [round(float(v), 2) for v in np.interp(s, np.r_[own, total] if closed else own, np.r_[h, h[0]] if closed else h)]

    turns = []
    for number, name, place in c['turns']:
        at = int(ends.query(to_track(np.array(place, float)))[1])
        turns.append({**({'number': number} if number else {}), **({'name': name} if name else {}), 's': at * STEP})
    boxes = CARS // 2
    along_pit = lambda p: round(float(cKDTree(pit).query(to_track(np.array(p, float)))[1]) * pit_length / (len(pit) - 1))
    first, last = (along_pit(p) for p in c['boxes'])
    spacing = max(15, round((last - first) / (boxes - 1), 1))
    box_from = round((first + last - spacing * (boxes - 1)) / 2)
    limit_from, limit_to = (along_pit(p) for p in c['limit'])
    out_s, in_s = (int(ends.query(p)[1]) * STEP for p in (pit[0], pit[-1]))
    middle = len(pit) // 2
    side = (1 if lateral[middle] > 0 else -1) * (-1 if c.get('garages') == 'lap' else 1)  # normally the far side of the lane from the lap
    # Pole is on the inside of the first corner. The grid may stand well before the finish line.
    ahead = np.roll(k, c.get('grid_gap', 0) // STEP)
    big = np.nonzero(np.abs(ahead[: len(k) // 3]) > (1 / 500 if 'oval' in c else 1 / 120))[0][0]
    clear = track_id not in SHORT_GRID
    track = {
        'id': track_id,
        'name': c['name'],
        'notes': 'Built by tracks/source/build.py. See docs/tracks.md for where the shape, heights and banking come from.',
        'paths': {
            'main': {'closed': True, 'width': c['width'], 'points': points_of(lap, True, 3 if 'oval' in c or 'oval_of' in c else 2)},
            'pit': {'closed': False, 'width': PIT_WIDTH, 'points': points_of(pit, False), 'from': {'path': 'main'}, 'to': {'path': 'main'}},
        },
        'surfaces': {},
        'elevation': {
            'plane': plane,
            'bumps': bumps,
            'profiles': {'main': heights(lap, road, True, length), 'pit': heights(pit, pit_road, False, pit_length)},
            'banks': banks,
        },
        'grid': {
            'path': 'main',
            'frontRowGap': c.get('grid_gap', 6),
            'rowSpacing': 16 if clear else 10,
            'perRow': 2,
            'lateralSpacing': 5,
            'stagger': 8 if clear else 5,
            'poleSide': 'right' if ahead[big] > 0 else 'left',
            'slots': CARS,
        },
        'data': {
            'country': c['country'],
            'altitude': c.get('altitude', round(base)),
            'officialLength': c['length'],
            'heights': c['heights'],
            'banking': c['banking'],
            'turns': turns,
            'pitBoxes': {'from': box_from, 'spacing': spacing, 'side': 2.4 * side, 'count': boxes},
            'pitLimit': {'from': limit_from, 'to': limit_to},
            'pitStops': c['stops'],
            'safetyCarLines': [out_s, in_s],
        },
    }
    if bridge:
        for end in ('base', 'top'):
            bridge[end] -= base
        track['elevation']['bridge'] = {key: round(float(v), 4 if key.startswith('dir') else 2) for key, v in bridge.items()}
    if pairs := width_pairs(widths, length):
        track['paths']['main'] = {'closed': True, 'width': c['width'], 'widths': pairs, 'points': track['paths']['main']['points']}
    if chicanes:
        track['data']['chicanes'] = chicanes
    if 'tunnels' in c:  # where the road is under a roof: the scenery builds it
        track['data']['tunnels'] = [{'from': int(ends.query(to_track(np.array(a, float)))[1]) * STEP, 'to': int(ends.query(to_track(np.array(b, float)))[1]) * STEP, 'name': name} for a, b, name in c['tunnels']]
    if 'tarmac' in c:
        # A street circuit: tarmac up to the walls, and how far those are from the road's edges.
        left, right = wall_to_wall(lap, widths, c['tarmac'], chicanes, to_track)
        track['data']['walls'] = {'left': width_pairs(left, length), 'right': width_pairs(right, length)}
    if seen is not None:
        track['data'].update(beside_as_measured(seen[row], widths, length))
    if 'tarmac_roads' in c:
        # An airport: its other tarmac is drawn, and cars can run off onto it.
        track['roads'], roads = {}, []
        for name, (wide, places, *changes) in c['tarmac_roads'].items():
            places = to_track(np.array(places, float))
            total = np.hypot(*np.diff(places, axis=0).T).sum()
            line, _ = resample(places, round(total) + 1, False)
            pairs = changes[0] if changes else [(0, wide), (total, wide)]
            roads.append((line, np.interp(np.linspace(0, total, len(line)), *np.array(pairs, float).T)))
            points = resample(places, round(total / 10) + 1, False)[0]
            track['roads'][name] = {'closed': False, 'width': wide, 'points': [[round(float(v), 2) for v in p] for p in points]}
            if changes:
                track['roads'][name]['widths'] = [list(p) for p in pairs]
            track['elevation']['profiles'][name] = [0, 0]
        paved = tarmac_beside(lap, widths, roads)
        track['data']['paved'] = {side: width_pairs(v, length) for side, v in zip(('left', 'right'), paved)}
    if 'paved' in c:
        left, right = paved_beside(lap, c['paved'], to_track)
        track['data']['tarmac'] = {'left': width_pairs(left, length) or [], 'right': width_pairs(right, length) or []}
    if 'room' in c:
        left, right = round_corners(lap, k, c['room'], to_track)
        track['data']['walls'] = {'left': width_pairs(left, length), 'right': width_pairs(right, length)}
    if 'apron' in c:
        track['data']['apron'] = [[round(float(v), 1) for v in p] for p in to_track(np.array(c['apron'], float))]
    if 'gravel' in c:
        # The traps on the map, and any newer than it.
        rings = [to_track(np.array(net.local.transform(*ring.T)).T) for ring in geo.gravel(c['data'], c['box'])]
        rings += [to_track(np.array(ring, float)) for ring in c['gravel']]
        track['data']['gravel'] = gravel_beside(lap, widths, rings, c.get('gravel_reach', 16))
    if 'oval' in c or 'oval_of' in c:
        # Where the lap is on the oval, which side its wall is on, and how wide the flat apron along its other side is.
        on = np.ones(len(lap), bool) if 'oval' in c else d_ring < 1.2
        way = 1 if 'oval' in c else np.sign((tangents(lap, True) * tangents(ring, True)[j_ring]).sum(1)[on].mean())
        track['data']['oval'] = {'outside': 'right' if way > 0 else 'left', 'apron': around['oval']['apron'], 'runs': runs_of(on, length)}
    if 'oval_of' in c:
        track['roads'] = {'oval': {'closed': True, 'width': around['width'], 'points': points_of(ring, True, 3)}}
        if pairs := width_pairs(ring_widths, ring_length):
            track['roads']['oval']['widths'] = pairs
        track['elevation']['profiles']['oval'] = heights(ring, ring_road - base, True, ring_length)
    lines = json.dumps(track, ensure_ascii=False, separators=(', ', ': '))
    lines = re.sub(r'-0\.0(?=[,\]}])', '0.0', lines)
    for key in ('"paths"', '"pit": {"closed"', '"surfaces"', '"elevation"', '"bumps"', '"profiles"', '"banks"', '"grid"', '"data"'):
        lines = lines.replace(key, '\n' + key, 1)
    (HERE.parent / f'{track_id}.json').write_text(lines + '\n')
    # What the finished track should measure, for check.ts.
    np.savetxt(geo.CACHE / f'{track_id}-target.csv', np.column_stack([np.arange(len(lap)) * length / len(lap), lap, road, np.degrees(np.arctan(slope)), k])[::3], fmt='%.4f', delimiter=',')
    corner = np.abs(k) > 1 / 300
    helps = np.degrees(np.arctan(-slope * np.sign(k)))[corner]
    print(
        f'{track_id}: {length:.0f} m (official {c["length"]}), climbs {np.ptp(road):.1f} m, corner banking {np.median(helps):.1f} deg (most {helps.max():.1f}, least {helps.min():.1f}),'
        f' {len(banks)} banks, {len(bumps)} bumps (land off by {off:.1f} m), tunnels {tunnels} m, pit {pit_length:.0f} m from {out_s} to {in_s}, boxes from {box_from} every {spacing}'
    )


# Too little straight behind the start line for a normal grid.
SHORT_GRID = {'le-mans', 'silverstone', 'chang', 'cleveland', 'bern', 'berlin', 'berlin-clockwise', 'marrakesh', 'new-york', 'hong-kong', 'rome', 'punta-del-este', 'montreal-street', 'santiago', 'seoul', 'paris', 'bristol-oval', 'london'}

if __name__ == '__main__':
    for track in sys.argv[1:] or CIRCUITS:
        build(track)
