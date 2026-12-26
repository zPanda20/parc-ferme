/** What the engine's `loadCar()` needs to know about the stand-in stock car (build/stockCar.ts). It has no livery template yet: it wears its team's two colours. */
type Vec3 = [number, number, number];

export const STOCK_MODEL = 'stock-car';

export const STOCK_SPEC = {
  livery: { Paint: 1, Paint2: 2 } as Record<string, 1 | 2>,
  lamps: { Taillight: { color: '#ff2a2a', strength: 1.5 } },
  engine: [0, 0.95, 1.6] as Vec3,
  /** Big ones on the doors and the roof. */
  plates: [
    { name: 'left', center: [0.957, 0.53, -0.1] as Vec3, normal: [1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, width: 0.75 },
    { name: 'right', center: [-0.957, 0.53, -0.1] as Vec3, normal: [-1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, width: 0.75 },
    { name: 'roof', center: [0, 1.31, -0.5] as Vec3, normal: [0, 1, 0] as Vec3, up: [1, 0, 0] as Vec3, width: 0.72 },
  ],
};
