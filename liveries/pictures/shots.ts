/** How each picture of a car is lit and framed. Each is taken for every team, with its first car. */
type Point = [x: number, y: number, z: number];

export interface Shot {
  size: [width: number, height: number];
  /** The picture is the average of this many, each with the lights and the pixels moved a little: soft shadows and smooth edges. */
  samples: number;
  car?: { turn?: number; steer?: number };
  /** Boxes of light that are only seen in the car's paint: where, how big, which colour and how bright. */
  lamps: [at: Point, size: Point, colour: string, brightness: number][];
  /** The light everywhere else, and how much the paint shows of it all. */
  around: string;
  shine: number;
  roughness: number;
  /** `soft`: how far the light moves about. */
  lights: { colour: string; brightness: number; at: Point; soft: number }[];
  /** None: a see-through picture. */
  background?: string;
  fog?: [colour: string, near: number, far: number];
  /** `mirror`: 0 is a perfect mirror, 1 shows no reflection. */
  floor?: { colour: string; roughness: number; shine: number; mirror: number };
  camera: { at: Point; lookAt: Point; fov?: number; /** Without perspective: metres from the middle to the top. */ flat?: number; up?: Point };
}

export const SHOTS: Record<string, Shot> = {
  /** From above, for a row of teams on a dark page. */
  top: {
    size: [200, 507],
    samples: 14,
    lamps: [
      [[0, 8, 0], [3, 0.2, 14], '#ffffff', 9],
      [[-9, 3, 0], [0.2, 3, 12], '#9fd4ff', 5],
      [[9, 2, 2], [0.2, 1.2, 12], '#ff8a5c', 5],
    ],
    around: '#3a444e',
    shine: 0.7,
    roughness: 0.5,
    lights: [{ colour: '#ffffff', brightness: 1.5, at: [-6, 7, 4], soft: 1.5 }],
    camera: { at: [0, 20, 0.15], lookAt: [0, 0, 0.15], flat: 2.55, up: [0, 0, 1] },
  },
  /** The hyper-modern look: strip lights in a dark studio, with room for words on the left. */
  modern: {
    size: [1920, 827],
    samples: 20,
    lamps: [
      [[0, 8, 0], [2.2, 0.2, 14], '#ffffff', 11],
      [[-9, 3, 0], [0.2, 3, 12], '#7fc4ff', 4],
      [[9, 2, 2], [0.2, 1.2, 12], '#ff7a4c', 7],
    ],
    around: '#05070a',
    shine: 1.5,
    roughness: 0.2,
    background: '#07090c',
    fog: ['#07090c', 8, 20],
    floor: { colour: '#0b0e12', roughness: 0.5, shine: 0.35, mirror: 0.82 },
    lights: [
      { colour: '#dfeeff', brightness: 1.1, at: [3, 9, 5], soft: 2 },
      { colour: '#ff9a6a', brightness: 1.4, at: [8, 2, -6], soft: 0.6 },
    ],
    camera: { at: [7.6, 1.05, 8.2], lookAt: [-1.2, 0.62, 1.18], fov: 19 },
  },
};
