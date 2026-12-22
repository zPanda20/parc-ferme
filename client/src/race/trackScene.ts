/** The circuit and its surroundings, flat-shaded. The engine's track scene replaces this. */
import * as THREE from 'three';
import { createRng } from '../../../shared/rng';
import type { Centreline } from '../../../shared/track';

const KERB_WIDTH = 1.4;
const KERB_LENGTH = 3;
/** Corners tighter than this radius get kerbs. */
const KERB_RADIUS = 110;

export function trackScene(line: Centreline, width: number): THREE.Group {
  const group = new THREE.Group();
  const half = width / 2;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: '#66794f' }),
  );
  ground.position.y = -0.3;
  group.add(
    ground,
    strip(line, -half - 9, half + 9, -0.2, () => '#7f8c62'),
    strip(line, -half, half, 0, () => '#45474d'),
    strip(line, half - 0.35, half - 0.1, 0.06, () => '#e8e6df'),
    strip(line, -half + 0.1, -half + 0.35, 0.06, () => '#e8e6df'),
  );

  const kerb = (i: number) => {
    const near = [-12, 0, 12].map((d) => Math.abs(line.curvature[(i + d + line.count) % line.count]!));
    if (Math.max(...near) < 1 / KERB_RADIUS) return null;
    return Math.floor((i * line.spacing) / KERB_LENGTH) % 2 ? '#c93434' : '#efeee9';
  };
  group.add(strip(line, half, half + KERB_WIDTH, 0.05, kerb), strip(line, -half - KERB_WIDTH, -half, 0.05, kerb));

  group.add(startLine(line, width), trees(line, half + 26));
  return group;
}

/** A band along the lap between two offsets (metres left of centre). `colour` null leaves a gap. */
function strip(line: Centreline, from: number, to: number, y: number, colour: (i: number) => string | null): THREE.Mesh {
  const positions: number[] = [];
  const colours: number[] = [];
  const c = new THREE.Color();
  const point = (i: number, offset: number) => {
    const k = i % line.count;
    return [line.xs[k]! + line.dzs[k]! * offset, y, line.zs[k]! - line.dxs[k]! * offset];
  };
  for (let i = 0; i < line.count; i++) {
    const hex = colour(i);
    if (!hex) continue;
    c.set(hex);
    const [a, b, d, e] = [point(i, from), point(i, to), point(i + 1, from), point(i + 1, to)] as const;
    positions.push(...a, ...d, ...b, ...b, ...d, ...e);
    for (let v = 0; v < 6; v++) colours.push(c.r, c.g, c.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

function startLine(line: Centreline, width: number): THREE.Group {
  const group = new THREE.Group();
  const squares = Math.round(width);
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const paint = ['#f4f3ee', '#17181a'].map((color) => new THREE.MeshLambertMaterial({ color }));
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < squares; i++) {
      const square = new THREE.Mesh(geometry, paint[(i + row) % 2]);
      square.position.set(i - squares / 2 + 0.5, 0.08, row);
      group.add(square);
    }
  group.position.set(line.xs[0]!, 0, line.zs[0]!);
  group.rotation.y = Math.atan2(line.dxs[0]!, line.dzs[0]!);
  return group;
}

function trees(line: Centreline, clear: number): THREE.InstancedMesh {
  const rng = createRng(5);
  const spots: THREE.Matrix4[] = [];
  const centre = { x: mean(line.xs), z: mean(line.zs) };
  for (let tries = 0; tries < 1600; tries++) {
    const x = centre.x + (rng() - 0.5) * 1900;
    const z = centre.z + (rng() - 0.5) * 1500;
    let nearest = Infinity;
    for (let i = 0; i < line.count; i += 4)
      nearest = Math.min(nearest, Math.hypot(line.xs[i]! - x, line.zs[i]! - z));
    if (nearest < clear) continue;
    const size = 0.7 + rng() * 0.9;
    spots.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, 5 * size, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6),
        new THREE.Vector3(size, size, size),
      ),
    );
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(4, 11, 6),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    spots.length,
  );
  const tint = new THREE.Color();
  spots.forEach((m, i) => {
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, tint.setHSL(0.29 + rng() * 0.05, 0.28, 0.24 + rng() * 0.08));
  });
  return mesh;
}

const mean = (values: Float64Array) => values.reduce((sum, v) => sum + v, 0) / values.length;
