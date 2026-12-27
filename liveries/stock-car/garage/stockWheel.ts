// @ts-nocheck Copied from the livery garage (src/stockWheel.ts) by scripts/fromGarage.ts. Change it there, not here.
import { type LiveryBox, liveryLayout } from 'race-manager-3d-engine/render';

/** The box every Stock Car's livery covers: as long and wide as those of the other classes, and higher. */
export const STOCK_BOX: LiveryBox = { length: 5.2, width: 2, height: 1.4 };
export const STOCK_LAYOUT = liveryLayout(STOCK_BOX);

/** The attributes of the wheels' paint in the car files, as three.js names them. */
export const PAINT_FROM = { position: '_livery', normal: '_liverynormal' };

/**
 * The picture of the wheel on a livery, below the five panels: its middle (px), and how many pixels a metre is there. All four
 * wheels wear it, seen from outside. Only the steel wheel takes it: tyre, holes and nuts have materials of their own.
 */
export const WHEEL_AT: [number, number] = [140, 902];
export const WHEEL_PX = 460;

/**
 * Where a point of a wheel takes its paint from: the place in the car's space that the left panel puts at the wheel's picture.
 * It lies below the ground, so it is nobody else's paint.
 */
export function wheelPaint([, y, z]: [number, number, number]): [number, number, number] {
  const { pxPerM, panels } = STOCK_LAYOUT;
  const left = panels.find((p) => p.id === 'left')!;
  const [px, py] = [WHEEL_AT[0] - z * WHEEL_PX, WHEEL_AT[1] - y * WHEEL_PX];
  return [0, -((py - left.y) / pxPerM + left.v0), -((px - left.x) / pxPerM + left.u0)];
}
