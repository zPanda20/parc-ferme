/** `npm run template`: draws template/livery-template.png, the car's outline in all five panels. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { carToTemplate, type Panel, panelPixelSize, PLATE_ASPECT, type PlateSpot } from 'race-manager-3d-engine/render';
import type { Vec3 } from '../../assets/cars/build/mesh';
import { openWheelCar } from '../../assets/cars/build/openWheel';
import { CARS } from '../../assets/cars/openWheel';
import { LAYOUT } from '../layout';
import { dot, type Face, facesOf, type PanelView, reached, share, viewPanel } from './view';

/** Drawn this much bigger, then shrunk, for smooth lines. */
const ZOOM = 3;
const FONT = '"Inter", "Arial", sans-serif';
type Rgb = [number, number, number];
const BACKGROUND: Rgb = [220, 226, 232];
const OWN: Rgb = [255, 255, 255];
const BLEND: Rgb = [203, 213, 223];
const OTHER: Rgb = [166, 177, 189];
const UNPAINTED: Rgb = [84, 90, 98];
const LINE: Rgb = [30, 34, 40];
const css = (c: Rgb) => `rgb(${c.join(' ')})`;
const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => Math.round(v + (b[i]! - v) * t)) as Rgb;

// The template shows the high downforce car. The other one is the same but for smaller wings and sidepods.
const CAR = CARS['high-downforce'];
const faces = facesOf(openWheelCar('high-downforce', 'near'));
const paintable = faces.filter((f) => f.material in CAR.livery);
const rest = faces.filter((f) => !(f.material in CAR.livery));

const canvas = createCanvas(LAYOUT.width, LAYOUT.height);
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#f4f5f7';
ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);

/** Is there an edge between two neighbouring pixels: another surface, or a step in depth? */
function edge(view: PanelView, list: readonly Face[], a: number, b: number): boolean {
  const [i, j] = [view.face[a]!, view.face[b]!];
  if (i === j) return false;
  if (i < 0 || j < 0) return true;
  const [f, g] = [list[i]!, list[j]!];
  return f.material !== g.material || dot(f.normal, g.normal) < 0.995 || Math.abs(view.depth[a]! - view.depth[b]!) > 0.03;
}

function drawPanel(panel: Panel): void {
  const paint = viewPanel(LAYOUT, panel, paintable, ZOOM);
  const cover = viewPanel(LAYOUT, panel, rest, ZOOM);
  const { width, height } = paint;
  const picture = createCanvas(width, height);
  const pixels = picture.getContext('2d').createImageData(width, height);
  for (let at = 0; at < width * height; at++) {
    const face = paint.face[at]!;
    const covered = cover.face[at]! >= 0 && cover.depth[at]! > paint.depth[at]!;
    let colour = BACKGROUND;
    if (face >= 0) {
      const { normal } = paintable[face]!;
      const part = share(LAYOUT, panel, normal);
      colour = !reached(LAYOUT, normal) ? UNPAINTED : part >= 0.5 ? OWN : part > 0.02 ? BLEND : OTHER;
      // Behind a wheel or a suspension arm, but still painted: seen from another angle it shows.
      if (covered) colour = mix(colour, UNPAINTED, 0.3);
    } else if (covered) colour = UNPAINTED;
    const near = (step: number) => {
      const next = at + step;
      if (next < 0 || next >= width * height) return 0;
      if (edge(paint, paintable, at, next)) return covered ? 0.45 : 1;
      return covered && cover.face[next]! !== cover.face[at]! && edge(cover, rest, at, next) ? 0.35 : 0;
    };
    const line = Math.max(at % width < width - 1 ? near(1) : 0, at % width > 0 ? near(-1) : 0, near(width), near(-width));
    pixels.data.set([...mix(colour, LINE, line), 255], at * 4);
  }
  picture.getContext('2d').putImageData(pixels, 0, 0);

  const { w, h } = panelPixelSize(LAYOUT, panel);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(picture, panel.x, panel.y, w, h);
  ctx.strokeStyle = '#9aa3ad';
  ctx.lineWidth = 1;
  ctx.strokeRect(panel.x - 0.5, panel.y - 0.5, w + 1, h + 1);

  if (panel.uAxis[0] !== 0 || panel.vAxis[0] !== 0) {
    // The middle of the car.
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgb(30 110 220 / 0.55)';
    ctx.beginPath();
    const [x, y] = carToTemplate(LAYOUT, panel, [0, 0, 0]);
    if (panel.vAxis[0] !== 0) ctx.rect(panel.x, y, w, 0);
    else ctx.rect(x, panel.y, 0, h);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const plate of CAR.plates) if (dot(plate.normal, panel.normal) > 0.7) drawPlate(panel, plate);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = css(LINE);
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(panel.label, panel.x, panel.y - 10);
  const after = panel.x + ctx.measureText(panel.label).width + 16;
  ctx.fillStyle = '#5d6670';
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(panel.hint, after, panel.y - 10);
}

/** Where the race number goes: the game draws it over the livery. */
function drawPlate(panel: Panel, { center, normal, up, width }: PlateSpot): void {
  const right: Vec3 = [up[1] * normal[2] - up[2] * normal[1], up[2] * normal[0] - up[0] * normal[2], up[0] * normal[1] - up[1] * normal[0]];
  const corner = (r: number, u: number) =>
    carToTemplate(LAYOUT, panel, [0, 1, 2].map((i) => center[i]! + right[i]! * r * width + (up[i]! * u * width) / PLATE_ASPECT) as [number, number, number]);
  ctx.beginPath();
  for (const [r, u] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) ctx.lineTo(...corner(r, u));
  ctx.closePath();
  ctx.fillStyle = 'rgb(224 54 44 / 0.12)';
  ctx.strokeStyle = '#e0362c';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 4]);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  const [x, y] = corner(0, 0);
  ctx.fillStyle = '#e0362c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText('No.', x, y);
}

function drawLegend(): void {
  const x = LAYOUT.panels[0]!.x;
  let y = 772;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = css(LINE);
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText(`Open-wheel car: livery template, ${LAYOUT.width} × ${LAYOUT.height}`, x, y);
  const key: [Rgb, string][] = [
    [OWN, 'Painted from this panel'],
    [BLEND, 'Blends with the next panel'],
    [OTHER, 'Painted from another panel'],
    [mix(OWN, UNPAINTED, 0.3), 'Painted, behind a wheel or an arm'],
    [UNPAINTED, 'Out of the livery\'s reach'],
  ];
  y += 44;
  let left = x;
  ctx.font = `17px ${FONT}`;
  for (const [colour, text] of key) {
    ctx.fillStyle = css(colour);
    ctx.fillRect(left, y - 11, 22, 22);
    ctx.strokeStyle = css(LINE);
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 0.5, y - 10.5, 21, 21);
    ctx.fillStyle = css(LINE);
    ctx.fillText(text, left + 30, y);
    left += 30 + ctx.measureText(text).width + 28;
  }
  const notes = [
    `Paint over this on a new layer and keep the size. ${LAYOUT.pxPerM} pixels are 1 metre on every panel. Text the right way round here is the right way round on the car.`,
    "Hide this template before you export. Transparent parts show the team's two colours, so a livery can be just stickers and stripes.",
    'The red dashed boxes are where the game puts the race number.',
  ];
  for (const note of notes) ctx.fillText(note, x, (y += y < 830 ? 46 : 30));
}

for (const panel of LAYOUT.panels) drawPanel(panel);
drawLegend();
mkdirSync(new URL('../template/', import.meta.url), { recursive: true });
writeFileSync(new URL('../template/livery-template.png', import.meta.url), canvas.toBuffer('image/png'));
console.log('wrote liveries/template/livery-template.png');
