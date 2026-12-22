/**
 * `npm run test-livery`: paints test-arrows.png, a different colour on each panel with its name,
 * arrows to the front and L / R marks. On the car it shows that every panel lands where it should
 * and that nothing is mirrored.
 */
import { writeFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { carToTemplate, panelById, type PanelId, panelPixelSize } from 'race-manager-3d-engine/render';
import { LAYOUT } from '../layout';

type Point = [number, number, number];
const COLOURS: Record<PanelId, string> = { left: '#e3262c', right: '#1f63e6', top: '#18a548', front: '#f2c200', rear: '#8a2be2' };

const canvas = createCanvas(LAYOUT.width, LAYOUT.height);
const ctx = canvas.getContext('2d');
for (const panel of LAYOUT.panels) {
  const { w, h } = panelPixelSize(LAYOUT, panel);
  ctx.fillStyle = COLOURS[panel.id];
  ctx.fillRect(panel.x, panel.y, w, h);
}
// The car's lines, as if painted over the template.
ctx.globalCompositeOperation = 'source-atop';
ctx.globalAlpha = 0.25;
ctx.drawImage(await loadImage(new URL('../template/livery-template.png', import.meta.url)), 0, 0);
ctx.globalAlpha = 1;

const at = (id: PanelId, point: Point) => carToTemplate(LAYOUT, panelById(LAYOUT, id), point);

/** `size` is in metres. */
function word(id: PanelId, text: string, point: Point, size: number): void {
  const [x, y] = at(id, point);
  const px = size * LAYOUT.pxPerM;
  ctx.font = `900 ${px}px "Inter", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.16;
  ctx.strokeStyle = '#111111';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
}

function arrow(id: PanelId, from: Point, to: Point, size: number): void {
  const [[x0, y0], [x1, y1]] = [at(id, from), at(id, to)];
  const width = size * LAYOUT.pxPerM;
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  const length = Math.hypot(x1 - x0, y1 - y0);
  const neck = length - width * 1.5;
  ctx.beginPath();
  for (const [x, y] of [[0, -0.5], [neck, -0.5], [neck, -1.2], [length, 0], [neck, 1.2], [neck, 0.5], [0, 0.5]] as const) ctx.lineTo(x, y * width);
  ctx.closePath();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#111111';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

for (const id of ['left', 'right'] as const) {
  word(id, id.toUpperCase(), [0, 0.32, -0.35], 0.26);
  word(id, id[0]!.toUpperCase(), [0, 0.17, 2.2], 0.17);
  arrow(id, [0, 0.37, 0.65], [0, 0.37, 1.15], 0.07);
}
word('top', 'L', [0.52, 0, -0.35], 0.26);
word('top', 'R', [-0.52, 0, -0.35], 0.26);
word('top', 'L', [0.62, 0, 2.3], 0.22);
word('top', 'R', [-0.62, 0, 2.3], 0.22);
arrow('top', [0, 0, 1.35], [0, 0, 2.15], 0.07);
word('top', 'TOP', [0, 0, -2.17], 0.1);
word('front', 'F', [0, 0.28, 0], 0.09);

writeFileSync(new URL('../test-arrows.png', import.meta.url), canvas.toBuffer('image/png'));
console.log('wrote liveries/test-arrows.png');
