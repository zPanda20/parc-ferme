/** Flat-shaded solids, sorted by node and material, and a writer that turns them into a .glb file. */

/** Metres: +X the car's left, +Y up, +Z the front. */
export type Vec3 = readonly [number, number, number];

export interface MaterialDef {
  /** sRGB hex colour. */
  colour: string;
  roughness: number;
  metalness?: number;
  /** Wears the livery. */
  livery?: true;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const middle = (points: readonly Vec3[]): Vec3 => {
  const sum = (i: 0 | 1 | 2) => points.reduce((s, p) => s + p[i], 0) / points.length;
  return [sum(0), sum(1), sum(2)];
};

/** One node's triangles, by material. Each triangle has its own corners, for flat shading. */
export class Part {
  readonly faces = new Map<string, { positions: number[]; normals: number[]; paint: number[] }>();
  /** Where on the car the paint for a point comes from. The livery is projected by place. */
  paintFrom: (p: Vec3) => Vec3 = (p) => p;

  /** `out` is any direction on the visible side: it decides which way round the triangle goes. */
  triangle(material: string, a: Vec3, b: Vec3, c: Vec3, out: Vec3): void {
    let n = cross(sub(b, a), sub(c, a));
    if (Math.hypot(...n) < 1e-7) return; // Two corners in one place.
    if (dot(n, out) < 0) {
      [b, c] = [c, b];
      n = cross(sub(b, a), sub(c, a));
    }
    n = unit(n);
    let face = this.faces.get(material);
    if (!face) this.faces.set(material, (face = { positions: [], normals: [], paint: [] }));
    face.positions.push(...a, ...b, ...c);
    face.normals.push(...n, ...n, ...n);
    face.paint.push(...this.paintFrom(a), ...this.paintFrom(b), ...this.paintFrom(c));
  }

  quad(material: string, a: Vec3, b: Vec3, c: Vec3, d: Vec3, out: Vec3): void {
    this.triangle(material, a, b, c, out);
    this.triangle(material, a, c, d, out);
  }

  /** A flat, convex outline. */
  cap(material: string, ring: readonly Vec3[], out: Vec3): void {
    for (let i = 1; i < ring.length - 1; i++) this.triangle(material, ring[0]!, ring[i]!, ring[i + 1]!, out);
  }

  /**
   * Skin between two rings with the same number of points. `material` may depend on the side
   * (side i runs from point i to i + 1); null leaves that side open.
   */
  band(material: string | ((side: number) => string | null), a: readonly Vec3[], b: readonly Vec3[], inwards = false): void {
    const centre = middle([...a, ...b]);
    a.forEach((p, i) => {
      const j = (i + 1) % a.length;
      const m = typeof material === 'string' ? material : material(i);
      if (!m) return;
      const corners = [p, a[j]!, b[j]!, b[i]!] as const;
      const out = sub(middle(corners), centre);
      this.quad(m, ...corners, inwards ? [-out[0], -out[1], -out[2]] : out);
    });
  }

  /** Two outlines and the skin between them: wings, plates, boxes. */
  slab(material: string, a: readonly Vec3[], b: readonly Vec3[]): void {
    const across = sub(middle(b), middle(a));
    this.band(material, a, b);
    this.cap(material, a, [-across[0], -across[1], -across[2]]);
    this.cap(material, b, across);
  }

  /** A thin bar, taller or wider than it is thick. `flat` is its size along Z, `thick` its size up and down. */
  bar(material: string, from: Vec3, to: Vec3, flat: number, thick: number): void {
    const ring = ([x, y, z]: Vec3): Vec3[] => [
      [x, y, z + flat / 2],
      [x, y + thick / 2, z],
      [x, y, z - flat / 2],
      [x, y - thick / 2, z],
    ];
    this.band(material, ring(from), ring(to));
  }

  get triangles(): number {
    return [...this.faces.values()].reduce((n, f) => n + f.positions.length / 9, 0);
  }
}

export interface CarNode {
  name: string;
  part: Part;
  at?: Vec3;
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearColour = (hex: string) =>
  [1, 3, 5].map((i) => Number(linear(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)));

/** Rounded to a tenth of a millimetre, so that every machine writes the same file. */
const rounded = (values: readonly number[]) => Float32Array.from(values, (v) => Math.round(v * 1e4) / 1e4 + 0);

/**
 * The nodes inside one parent called `name`, as a binary glTF file. If any paint comes from somewhere
 * else, all that wears the livery has the attribute `_PAINT`, which `wearLivery()` looks for.
 */
export function writeGlb(name: string, nodes: readonly CarNode[], materials: Record<string, MaterialDef>): Uint8Array {
  const used = Object.keys(materials).filter((m) => nodes.some((n) => n.part.faces.has(m)));
  const moved = nodes.some(({ part }) => [...part.faces].some(([m, f]) => materials[m]!.livery && f.paint.some((v, i) => v !== f.positions[i])));
  const chunks: Float32Array[] = [];
  let bytes = 0;
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const accessor = (values: readonly number[], withBounds: boolean) => {
    const data = rounded(values);
    const axis = (i: number) => data.filter((_, k) => k % 3 === i);
    const bound = (pick: (a: number, b: number) => number) => [0, 1, 2].map((i) => axis(i).reduce((a, b) => pick(a, b)));
    bufferViews.push({ buffer: 0, byteOffset: bytes, byteLength: data.byteLength, target: 34962 });
    accessors.push({
      bufferView: bufferViews.length - 1,
      componentType: 5126,
      count: data.length / 3,
      type: 'VEC3',
      ...(withBounds && { min: bound(Math.min), max: bound(Math.max) }),
    });
    chunks.push(data);
    bytes += data.byteLength;
    return accessors.length - 1;
  };
  const meshes = nodes.map(({ name: node, part }) => ({
    name: node,
    primitives: used
      .filter((m) => part.faces.has(m))
      .map((m) => {
        const { positions, normals, paint } = part.faces.get(m)!;
        const attributes = {
          POSITION: accessor(positions, true),
          NORMAL: accessor(normals, false),
          ...(moved && materials[m]!.livery && { _PAINT: accessor(paint, false) }),
        };
        return { attributes, material: used.indexOf(m) };
      }),
  }));
  const gltf = {
    asset: { version: '2.0', generator: 'parc-ferme assets/cars/build' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name, children: nodes.map((_, i) => i + 1) },
      ...nodes.map((n, i) => ({ name: n.name, mesh: i, ...(n.at && { translation: n.at }) })),
    ],
    meshes,
    materials: used.map((m) => ({
      name: m,
      pbrMetallicRoughness: {
        baseColorFactor: [...linearColour(materials[m]!.colour), 1],
        metallicFactor: materials[m]!.metalness ?? 0,
        roughnessFactor: materials[m]!.roughness,
      },
    })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: bytes }],
  };

  const text = JSON.stringify(gltf);
  const json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const out = Buffer.alloc(28 + json.length + bytes);
  out.write('glTF', 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12);
  out.write('JSON', 16);
  json.copy(out, 20);
  let at = 20 + json.length;
  out.writeUInt32LE(bytes, at);
  out.write('BIN\0', at + 4);
  at += 8;
  for (const chunk of chunks) for (const value of chunk) at = out.writeFloatLE(value, at);
  return new Uint8Array(out);
}
