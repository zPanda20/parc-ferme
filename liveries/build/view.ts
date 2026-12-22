/** The car as each template panel sees it: which triangle is in front at every pixel. */
import { carToTemplate, type LiveryLayout, type Panel, panelPixelSize } from 'race-manager-3d-engine/render';
import type { CarNode, Vec3 } from '../../assets/cars/build/mesh';

export interface Face {
  points: [Vec3, Vec3, Vec3];
  normal: Vec3;
  material: string;
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function facesOf(nodes: readonly CarNode[]): Face[] {
  return nodes.flatMap(({ part, at = [0, 0, 0] }) =>
    [...part.faces].flatMap(([material, { positions, normals }]) => {
      const faces: Face[] = [];
      for (let i = 0; i < positions.length; i += 9) {
        const point = (k: number): Vec3 => [positions[i + k]! + at[0], positions[i + k + 1]! + at[1], positions[i + k + 2]! + at[2]];
        faces.push({ points: [point(0), point(3), point(6)], normal: [normals[i]!, normals[i + 1]!, normals[i + 2]!], material });
      }
      return faces;
    }),
  );
}

export interface PanelView {
  width: number;
  height: number;
  /** Index into the faces for each pixel, row by row; -1 where there is no car. */
  face: Int32Array;
  /** How far towards the viewer (m). */
  depth: Float32Array;
}

/** `zoom` pixels for each pixel of the template. */
export function viewPanel(layout: LiveryLayout, panel: Panel, faces: readonly Face[], zoom: number): PanelView {
  const size = panelPixelSize(layout, panel);
  const [width, height] = [Math.round(size.w * zoom), Math.round(size.h * zoom)];
  const face = new Int32Array(width * height).fill(-1);
  const depth = new Float32Array(width * height).fill(-Infinity);
  faces.forEach(({ points, normal }, index) => {
    if (dot(normal, panel.normal) < 1e-3) return;
    const [a, b, c] = points.map((p) => {
      const [x, y] = carToTemplate(layout, panel, p);
      return { x: (x - panel.x) * zoom, y: (y - panel.y) * zoom, d: dot(p, panel.normal) };
    }) as [Corner, Corner, Corner];
    const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(area) < 1e-9) return;
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const bottom = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const right = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const [x, y] = [col + 0.5, row + 0.5];
        const wb = ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / area;
        const wc = ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / area;
        if (wb < 0 || wc < 0 || wb + wc > 1) continue;
        const d = a.d + wb * (b.d - a.d) + wc * (c.d - a.d);
        const at = row * width + col;
        if (d > depth[at]!) {
          depth[at] = d;
          face[at] = index;
        }
      }
    }
  });
  return { width, height, face, depth };
}

interface Corner {
  x: number;
  y: number;
  d: number;
}

const weight = (panel: Panel, normal: Vec3) => Math.max(0, dot(normal, panel.normal)) ** 6;
const total = (layout: LiveryLayout, normal: Vec3) => layout.panels.reduce((sum, p) => sum + weight(p, normal), 0);

/** How much of a face's paint comes from a panel, 0 to 1. The same sum as the engine's livery shader. */
export function share(layout: LiveryLayout, panel: Panel, normal: Vec3): number {
  return weight(panel, normal) / Math.max(total(layout, normal), 1e-9);
}

/** No panel looks up at the car, so faces that point down keep the team's colour. The shader fades between 0.02 and 0.15. */
export function reached(layout: LiveryLayout, normal: Vec3): boolean {
  return total(layout, normal) > 0.085;
}
