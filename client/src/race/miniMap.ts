/** The whole circuit in a corner, with a dot per car. */
import { F, FRAME_STRIDE } from '../../../shared/race';
import type { Centreline } from '../../../shared/track';
import { h } from '../dom';

const WIDTH = 230;
const PAD = 10;

export class MiniMap {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly path = new Path2D();
  private readonly toMap: (x: number, z: number) => [number, number];

  constructor(
    line: Centreline,
    private readonly colours: readonly (readonly [string, string])[],
  ) {
    const [minX, maxX] = [Math.min(...line.xs), Math.max(...line.xs)];
    const [minZ, maxZ] = [Math.min(...line.zs), Math.max(...line.zs)];
    const scale = (WIDTH - 2 * PAD) / (maxX - minX);
    const height = Math.ceil((maxZ - minZ) * scale + 2 * PAD);
    this.toMap = (x, z) => [PAD + (x - minX) * scale, PAD + (z - minZ) * scale];

    const ratio = Math.min(devicePixelRatio, 2);
    this.canvas = h('canvas', { className: 'mini-map', width: WIDTH * ratio, height: height * ratio });
    this.canvas.style.width = `${WIDTH}px`;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(ratio, ratio);
    for (let i = 0; i < line.count; i += 3) this.path.lineTo(...this.toMap(line.xs[i]!, line.zs[i]!));
    this.path.closePath();
  }

  /** `order` is leader first; `marked` gets a ring. */
  draw(frame: Float32Array, order: readonly number[], marked: number): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#f1efe9';
    ctx.stroke(this.path);
    for (const car of [...order].reverse()) {
      const o = car * FRAME_STRIDE;
      const [x, y] = this.toMap(frame[o + F.x]!, frame[o + F.z]!);
      ctx.beginPath();
      ctx.arc(x, y, car === marked ? 6 : 4, 0, 7);
      ctx.fillStyle = this.colours[car]![0];
      ctx.fill();
      ctx.lineWidth = car === marked ? 2.5 : 1;
      ctx.strokeStyle = car === marked ? '#f5d13c' : '#15171a';
      ctx.stroke();
    }
  }
}
