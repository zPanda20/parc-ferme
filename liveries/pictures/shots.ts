/** How each picture is lit and framed. Each is taken for every team, with its first car, unless it has a `grid`. */
type Point = [x: number, y: number, z: number];

export interface Shot {
  size: [width: number, height: number];
  /** The picture is the average of this many, each with the lights and the pixels moved a little: soft shadows and smooth edges. */
  samples: number;
  /** Every car of the default teams, lined up for the start. */
  grid?: true;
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
  floor?: { colour: string; roughness: number; shine: number; mirror: number } | { /** Only the car's shadow, this dark. */ shadow: number };
  wall?: { colour: string; at: Point; shine: number; turn?: number };
  /** `angle`: half the width of the beam. */
  spots?: { colour: string; brightness: number; angle: number; at: Point; lookAt: Point }[];
  /** Boxes that nobody sees but that throw shadows, such as the bars of a window. */
  blinds?: [at: Point, size: Point][];
  /** How far from the middle there are shadows, in metres. */
  shadowsTo?: number;
  exposure?: number;
  camera: { at: Point; lookAt: Point; fov?: number; /** Without perspective: metres from the middle to the top. */ flat?: number; up?: Point };
}

/** A tall window: uprights, crossbars, and wall above and below. */
const WINDOW: Shot['blinds'] = [
  ...[-4, -3, -2, -1, 0, 1, 2, 3, 4, 5].flatMap((i): [Point, Point][] => [
    [[-9.5 + i * 4.4, 7, 9], [1.15, 16, 0.05]],
    [[-7.3 + i * 4.4, 7, 9], [0.12, 16, 0.05]],
  ]),
  ...[4.6, 6.7, 8.8].map((y): [Point, Point] => [[-4, y, 9], [40, 0.1, 0.05]]),
  [[-4, 0.6, 9], [40, 1.2, 0.05]],
  [[-4, 13, 9], [40, 3, 0.05]],
];

/** The full glam look: a flash on copper and champagne. */
const GLAM: Shot = {
  size: [1920, 1000],
  samples: 20,
  car: { steer: 0.25 },
  lamps: [
    [[0, 9, 0], [9, 0.2, 5], '#fff4ec', 7],
    [[-9, 3, 3], [0.2, 5, 8], '#ffb99a', 5],
    [[9, 3, 3], [0.2, 5, 6], '#ffffff', 8],
  ],
  around: '#4a2a22',
  shine: 1.2,
  roughness: 0.14,
  background: '#2b1512',
  floor: { colour: '#8a5140', roughness: 0.28, shine: 0.25, mirror: 0.6 },
  wall: { colour: '#e3b08c', at: [1.2, 0, -4.4], turn: 0.42, shine: 0.05 },
  spots: [{ colour: '#ffdcc0', brightness: 260, angle: 0.62, at: [2, 9, 7], lookAt: [1.5, 1.6, -4.4] }],
  lights: [{ colour: '#fff6ee', brightness: 3.4, at: [-9, 5, 15], soft: 0.12 }],
  camera: { at: [-3.3, 0.95, 7], lookAt: [0.35, 0.98, 0], fov: 27 },
};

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
  /** From the side, for a list of teams on paper. */
  side: {
    size: [520, 135],
    samples: 14,
    car: { turn: Math.PI / 2 },
    lamps: [
      [[0, 9, 0], [16, 0.2, 8], '#ffffff', 3],
      [[0, 3, 12], [14, 3, 0.2], '#ffffff', 1.6],
    ],
    around: '#777468',
    shine: 1,
    roughness: 0.4,
    lights: [{ colour: '#fff1d6', brightness: 2.4, at: [-5, 8, 8], soft: 1.5 }],
    floor: { shadow: 0.45 },
    camera: { at: [0, 0.62, 20], lookAt: [0, 0.52, 0], flat: 0.72 },
  },
  /** The old money look: late sun through tall windows on a green wall. */
  club: {
    size: [1920, 1000],
    samples: 48,
    car: { turn: Math.PI / 2 },
    lamps: [
      [[-6, 9, 4], [8, 0.2, 8], '#ffe2b0', 2.4],
      [[-12, 2, 4], [0.2, 6, 10], '#ffd08a', 3],
    ],
    around: '#20251f',
    shine: 0.9,
    roughness: 0.32,
    background: '#26332d',
    floor: { colour: '#8f8778', roughness: 0.7, shine: 0.5, mirror: 1 },
    wall: { colour: '#4f6f66', at: [0, 0, -2.6], shine: 0.25 },
    blinds: WINDOW,
    lights: [{ colour: '#ffe3c4', brightness: 4.6, at: [-9.5, 8.2, 16], soft: 0.32 }],
    shadowsTo: 14,
    exposure: 0.95,
    camera: { at: [0, 1.5, 19], lookAt: [0, 1.95, 0], fov: 18 },
  },
  glam: GLAM,
  /** The same car on its own, to lay over words that lie over the picture. */
  'glam-car': { ...GLAM, background: undefined, floor: undefined, wall: undefined, spots: undefined },
  /** The retro broadcast look: the whole field from the helicopter. */
  grid: {
    size: [1920, 1280],
    samples: 10,
    grid: true,
    lamps: [[[0, 30, 0], [60, 0.2, 60], '#dfeaf6', 1.6]],
    around: '#8d9aa3',
    shine: 0.8,
    roughness: 0.45,
    background: '#5a5d60',
    floor: { colour: '#3d4043', roughness: 0.95, shine: 0.4, mirror: 1 },
    lights: [{ colour: '#fff3dc', brightness: 3, at: [14, 18, 10], soft: 0.5 }],
    shadowsTo: 60,
    camera: { at: [15, 13, 27], lookAt: [-1.2, 0, -12.5], fov: 25 },
  },
};
