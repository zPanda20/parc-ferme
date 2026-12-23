/** The whole circuit in a corner, with a dot per car. */
import type { CarSample, Track } from 'race-manager-3d-engine';
import { h } from '../dom';

const WIDTH = 230;
/** Long, narrow circuits are drawn smaller to stay under this. */
const MAX_HEIGHT = 260;
const PAD = 10;

export class MiniMap {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly path = new Path2D();
  /** The road, the ring round the marked car and the edge of the others: the look's, once the map is on the page. */
  private ink: { road: string; mark: string; edge: string } | null = null;
  private readonly toMap: (x: number, z: number) => [number, number];

  constructor(
    track: Track,
    private readonly colours: readonly (readonly [string, string])[],
  ) {
    const { main } = track.paths;
    const [minX, minZ, maxX, maxZ] = track.bounds();
    const scale = Math.min((WIDTH - 2 * PAD) / (maxX - minX), (MAX_HEIGHT - 2 * PAD) / (maxZ - minZ));
    const left = (WIDTH - (maxX - minX) * scale) / 2;
    const height = Math.ceil((maxZ - minZ) * scale + 2 * PAD);
    this.toMap = (x, z) => [left + (x - minX) * scale, PAD + (z - minZ) * scale];

    const ratio = Math.min(devicePixelRatio, 2);
    this.canvas = h('canvas', { className: 'mini-map', width: WIDTH * ratio, height: height * ratio });
    this.canvas.style.width = `${WIDTH}px`;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(ratio, ratio);
    for (let i = 0; i < main.count; i += 6) this.path.lineTo(...this.toMap(main.xs[i]!, main.zs[i]!));
    this.path.closePath();
  }

  /** `order` is leader first; `marked` gets a ring. */
  draw(cars: readonly CarSample[], order: readonly number[], marked: number): void {
    const { ctx } = this;
    const { road, mark, edge } = (this.ink ??= this.readInk());
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = road;
    ctx.stroke(this.path);
    for (const car of [...order].reverse()) {
      const [x, y] = this.toMap(cars[car]!.x, cars[car]!.z);
      ctx.beginPath();
      ctx.arc(x, y, car === marked ? 6 : 4, 0, 7);
      ctx.fillStyle = this.colours[car]![0];
      ctx.fill();
      ctx.lineWidth = car === marked ? 2.5 : 1;
      ctx.strokeStyle = car === marked ? mark : edge;
      ctx.stroke();
    }
  }

  private readInk() {
    const look = getComputedStyle(this.canvas);
    return { road: look.getPropertyValue('--map-road'), mark: look.getPropertyValue('--map-mark'), edge: look.getPropertyValue('--map-edge') };
  }
}
