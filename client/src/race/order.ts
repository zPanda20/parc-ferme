import { F, FRAME_STRIDE } from '../../../shared/race';

/** Car indices, leader first: those who have finished in that order, then by distance covered. */
export function runningOrder(frame: Float32Array, finishers: readonly number[]): number[] {
  const progress = (car: number) => frame[car * FRAME_STRIDE + F.progress]!;
  const racing: number[] = [];
  for (let car = 0; car < frame.length / FRAME_STRIDE; car++) if (!finishers.includes(car)) racing.push(car);
  return [...finishers, ...racing.sort((a, b) => progress(b) - progress(a))];
}
