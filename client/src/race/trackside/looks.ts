/**
 * What the country around each circuit looks like, and what stands there. The palettes are RallyX
 * Manager's (src/track/scenery.ts). Where the stands, screens and trees go is our estimate, not measured.
 */

export interface Palette {
  sky: string;
  /** Light from below. */
  bounce: string;
  /** Four shades of grass, the driest first. */
  grass: readonly [string, string, string, string];
  /** Between the road and the barrier. */
  verge: string;
  trees: readonly string[];
  /** Share of trees with a round crown instead of a cone. */
  round: number;
  /** How thick the woods are; 1 is a normal amount. */
  woods: number;
  tall: number;
  hills: readonly string[];
  /** Height of the hills on the horizon; 1 is up to 460 m. */
  relief: number;
  /** Gum trees instead: pale trunks that fork, under a loose crown. */
  gums?: boolean;
  /** Round trees have crowns that come down low, as at the edge of a wood. */
  full?: boolean;
}

const PALETTES = {
  /** Damp and green, with conifers among pale broadleaf trees. */
  ardennes: {
    sky: '#bccbd8',
    bounce: '#7d8a62',
    grass: ['#5f744c', '#74865a', '#687f52', '#71875a'],
    verge: '#7f9164',
    trees: ['#2b4630', '#72854c', '#35522f', '#808f58', '#3f6035', '#28402c'],
    round: 0.42,
    woods: 1.8,
    tall: 1.3,
    hills: ['#4f6a50', '#5b7556', '#46604a'],
    relief: 0.65,
  },
  /** Flat farmland: hedges and round trees, low hills. */
  lowland: {
    sky: '#b7cde0',
    bounce: '#7f8c62',
    grass: ['#66794a', '#7b8b55', '#6c8350', '#758d58'],
    verge: '#82945f',
    trees: ['#3d5733', '#46613a', '#34502f', '#516b3d', '#5d7a42'],
    round: 0.85,
    woods: 0.9,
    tall: 1.05,
    hills: ['#71866f', '#7a8f76', '#6a7e68'],
    relief: 0.16,
  },
  /** Hot and dry: straw grass, pines and olives, hazy blue mountains. */
  mediterranean: {
    sky: '#c9dbe8',
    bounce: '#8f8460',
    grass: ['#8a8450', '#a39a62', '#8e8f53', '#9d9b5b'],
    verge: '#a7a069',
    trees: ['#4b6436', '#3f5a31', '#5b7040', '#6a7a46'],
    round: 0.7,
    woods: 0.8,
    tall: 1,
    hills: ['#8d9cab', '#8394a5', '#97a5b2'],
    relief: 0.75,
  },
  /** Oak woods on sun-bleached hills. */
  golden: {
    sky: '#8fbdeb',
    bounce: '#a59a7c',
    grass: ['#8d8a4c', '#b3a466', '#a39a58', '#ab9f60'],
    verge: '#b0a26a',
    trees: ['#44602f', '#52703a', '#3a5429', '#5f7a3f', '#4b6533'],
    round: 0.95,
    woods: 0.6,
    tall: 0.95,
    hills: ['#a39c74', '#989470', '#aea67e'],
    relief: 0.6,
  },
  /** Green meadows and dark spruce under high mountains. */
  alpine: {
    sky: '#94c0ea',
    bounce: '#77805f',
    grass: ['#648548', '#86a05c', '#6f904c', '#7b9b55'],
    verge: '#8aa264',
    trees: ['#24402c', '#2b4a32', '#315437', '#20382a'],
    round: 0.08,
    woods: 1.5,
    tall: 1.35,
    hills: ['#4d6b52', '#587659', '#44614b'],
    relief: 1,
  },
  /** Thick forest: spruce with maples and birches in front. */
  forest: {
    sky: '#b7c8d8',
    bounce: '#66734d',
    grass: ['#4f6d38', '#5d7a42', '#5f7f3f', '#6a8a45'],
    verge: '#7c8f59',
    trees: ['#27402b', '#2f4c32', '#355638', '#446b34', '#578040'],
    round: 0.35,
    woods: 2.4,
    tall: 1.35,
    hills: ['#3d5a45', '#456350', '#374f3e'],
    relief: 0.42,
  },
  /** Level ground, green grass burnt yellow in places, a few low trees and a deep blue sky. */
  highveld: {
    sky: '#8fbce4',
    bounce: '#94805a',
    grass: ['#7b8f48', '#a09c58', '#82954b', '#8b9a50'],
    verge: '#a39c62',
    trees: ['#4a6a35', '#56763b', '#3f5d30', '#647f43'],
    round: 1,
    woods: 0.55,
    tall: 0.9,
    hills: ['#8f9f8c', '#96a592', '#869684'],
    relief: 0.22,
  },
  /** Angola's high savanna late in the dry season: tall straw-coloured grass, flat thorn trees far apart, red earth. */
  malanje: {
    sky: '#9cc4e6',
    bounce: '#a37b55',
    grass: ['#b39a52', '#c2a85c', '#9a9550', '#a8a058'],
    verge: '#b9a565',
    trees: ['#55703a', '#627a3f', '#4a6535', '#70843f'],
    round: 1,
    woods: 0.4,
    tall: 0.85,
    hills: ['#5d5a5e', '#68646a', '#535156'],
    relief: 0.5,
  },
  /** Australian farmland in the evening: dry grass and grey-green gum trees under an orange sky. */
  bathurst: {
    sky: '#e9a878',
    bounce: '#80736c',
    grass: ['#a08a4c', '#b59d5a', '#8f8a4b', '#a99654'],
    verge: '#b39c60',
    trees: ['#6d7d4e', '#5f7147', '#7a8858', '#566a45', '#87905f'],
    round: 1,
    woods: 1.05,
    tall: 1.15,
    hills: ['#6f6288', '#7a6a8c', '#655b80'],
    relief: 0.75,
    gums: true,
  },
  /** Hot, wet and very green. */
  tropical: {
    sky: '#a9d2ea',
    bounce: '#7f8c58',
    grass: ['#5f8038', '#84964c', '#6c8c42', '#769646'],
    verge: '#8a9a56',
    trees: ['#3f6236', '#4a6f3d', '#37572f', '#557a45'],
    round: 1,
    woods: 1,
    tall: 1.1,
    hills: ['#7f9b8c', '#88a394', '#769183'],
    relief: 0.3,
  },
} satisfies Record<string, Palette>;

/** Something that stands at one place beside the lap. */
export interface Extra {
  what:
    | 'timbered-house' | 'old-pits' | 'farmhouse' | 'church' | 'ferris-wheel' | 'hill-sign' | 'windmill' | 'vip-hall' | 'elipse' | 'sambadrome'
    | 'cows' | 'floodlights' | 'palms' | 'camps' | 'kangaroos'
    | 'grandstand' | 'covered-stand' | 'bleachers' | 'tents' | 'flags' | 'crowd';
  /** Metres from the start line, or for those on the last two lines a stretch of the lap. */
  at: number | [from: number, to: number];
  side: 'left' | 'right';
  /** Metres between the barrier and the front of it, at least. */
  gap: number;
  /** Metres. How long it is (each one, if there are more), how high floodlights and windmills are, how far apart palms, camps and kangaroos are, or how deep a crowd on the grass is. */
  size: number;
}

/** What stands on the horizon besides hills. Bearings are in degrees, clockwise from north. */
export interface Horizon {
  /** The hills are only between these bearings. */
  hills?: { from: number; to: number };
  /** Snowy peaks up to this high (m). */
  peaks?: { height: number; from: number; to: number; /** Degrees from one to the next. */ apart?: number };
  volcano?: number;
  /** Berlin's television tower. */
  tvTower?: number;
  /** Bearing of the minaret of the Koutoubia. */
  minaret?: number;
  /** The towers of a city. */
  city?: { bearing: number; spread: number; towers: number; height: number };
}

/** A race at sunset. */
export interface Evening {
  /** Where the sun is, in degrees clockwise from north, and how far above the horizon. */
  bearing: number;
  height: number;
  /** Its light. */
  sun: string;
  /** The sky around it, and overhead. At the horizon it is the palette's. */
  glow: string;
  high: string;
}

/** A race at night, under street lamps. The palette's sky is the night's. */
export interface Night {
  /** The lamps' light from above, and how strong. */
  lamps: string;
  strength: number;
  /** What the city throws back at whatever the lamps don't reach, and how strong. */
  fill: string;
  fillStrength: number;
  /** The sky when it rains. */
  clouds: string;
}

export interface Stretch {
  /** Metres from the start line. */
  from: number;
  to: number;
  colours: readonly [string, string];
  names: readonly [number, number];
}

export interface Look {
  palette: Palette;
  /** Kerbs and tyre walls. */
  kerbs: readonly [string, string];
  /** The tyre walls, if they aren't like the kerbs. The walls in the corners aren't then either. */
  tyres?: readonly [string, string];
  /** The inside wall, if it isn't bare concrete. */
  wall?: readonly [string, string];
  /** The outside one has the same colours. */
  bothWalls?: boolean;
  /** Parts of the lap where both walls have their own colours, and boards of only these sponsors (their numbers in boardNames.ts). With these the boards stand almost without gaps. */
  stretches?: readonly Stretch[];
  /** Flags and the cloths on the stands. */
  colours: readonly string[];
  /** How many corners have a stand, and how many of those a big one. */
  stands: readonly [all: number, big: number];
  /** Where the footbridge is, as metres from the start line. Without it there is none. */
  bridge?: number | readonly number[];
  horizon?: Horizon;
  evening?: Evening;
  night?: Night;
  /** Walls all round: debris fences where people sit, sponsor boards, and a pit building with suites and stands on the pit wall. */
  street?: boolean;
  /** Those sponsor boards and fences without the rest of a street circuit. */
  boards?: boolean;
  /** What the sponsor boards call the place, on a circuit that has them. */
  towns?: readonly [string, string];
  /** All those boards are in these two colours in turn, with white letters. */
  banners?: readonly [string, string];
  /** Only the track itself, the pits and the barriers: no stands, crowds, paddock, flags or trees. */
  plain?: boolean;
  /** The colour of the lap's road, if it isn't asphalt. The pit lane and an oval's apron stay as they are. */
  road?: string;
  /** False where the pit lane has only its wall, with the teams' stands on it. */
  garages?: boolean;
  /** Floors on top of the garages. */
  pitFloors?: number;
  /** Its real woods, houses and river (country.ts). Its stands have their real places too, in `extras`. */
  country?: boolean;
  /** The real woods, fields and roads around it (woodland.ts). Its stands and crowds have their real places too. */
  woodland?: boolean;
  /** Stretches of the lap with a debris fence on the barrier, on a circuit without walls all round. It gets sponsor boards too. */
  fences?: readonly { from: number; to: number; side: 'left' | 'right' }[];
  /** The TV helicopter flies high, to look down between buildings that stand right beside the track. */
  over?: boolean;
  /** People standing behind the wall keep this far from the TV cameras there (m), which are among them. */
  clearCameras?: number;
  /** Where the haze starts and ends (m), for a circuit with real mountains around it. */
  haze?: [near: number, far: number];
  extras?: readonly Extra[];
}

const RED = '#c93434';
const WHITE = '#efeee9';
const YELLOW = '#f0bd1c';
const BLUE = '#1f56a8';
const GREEN = '#2f7d46';
const NAVY = '#1b2b4a';
const TEAL = '#3f9c9a';

const { ardennes, lowland, mediterranean, golden, alpine, forest, highveld, tropical, bathurst, malanje } = PALETTES;

const DEFAULT: Look = { palette: lowland, kerbs: [RED, WHITE], colours: [NAVY, RED, WHITE], stands: [6, 3] };

const german = { ...DEFAULT, palette: ardennes, colours: ['#26272a', RED, YELLOW] };
const spanish = { ...DEFAULT, palette: mediterranean, kerbs: [RED, YELLOW] as const, colours: [RED, YELLOW, RED, NAVY] };
const american = { ...DEFAULT, colours: [RED, WHITE, BLUE] };
const canadian = { ...DEFAULT, palette: forest, colours: [RED, WHITE] };
const flat = { ...lowland, relief: 0.05 };

const daytona: Look = { ...american, palette: { ...tropical, relief: 0, woods: 0.7 }, stands: [2, 0] };
const indianapolis: Look = {
  ...american,
  palette: { ...flat, woods: 0.7 },
  stands: [4, 2],
  horizon: { city: { bearing: 115, spread: 14, towers: 22, height: 170 } },
};
const watkinsGlen: Look = { ...american, palette: { ...forest, relief: 0.5 }, stands: [5, 2] };

/** Everything stands where the aerial photo of race week shows it: see tempelhofRace.ts. */
const BERLIN: Look = {
  ...DEFAULT,
  palette: { ...flat, relief: 0, woods: 0, trees: ['#4d6a3a', '#5a7540', '#6b7f47', '#465f36', '#7a8a52'], full: true },
  kerbs: [RED, WHITE],
  wall: ['#4d8fd6', WHITE],
  bothWalls: true,
  colours: [BLUE, WHITE, RED],
  stands: [0, 0],
  street: true,
  towns: ['BERLIN', 'TEMPELHOF'],
  haze: [600, 2500],
  // The television tower at Alexanderplatz, 368 m high and 4.8 km away.
  horizon: { tvTower: 10, city: { bearing: 5, spread: 60, towers: 26, height: 60 } },
};

const charlotte: Look = {
  ...american,
  palette: { ...flat, woods: 0.7 },
  towns: ['CHARLOTTE', 'CONCORD'],
  extras: [{ what: 'floodlights', at: [1220, 1700], side: 'right', gap: 14, size: 32 }],
};

const LOOKS: Record<string, Look> = {
  barcelona: { ...spanish, bridge: 4400 },
  // Everything stands where the aerial photo shows it.
  dijon: {
    ...DEFAULT,
    // Every tree is a real one. Oaks and hornbeams, with a few pines.
    palette: { ...lowland, trees: ['#3a5531', '#446038', '#4d6a3c', '#57733f', '#35502e', '#627a45'], round: 0.94, full: true, relief: 0.3 },
    colours: [BLUE, WHITE, RED],
    stands: [0, 0],
    woodland: true,
    towns: ['DIJON-PRENOIS', 'BOURGOGNE'],
    fences: [
      { from: 3360, to: 4110, side: 'left' },
      { from: 860, to: 1210, side: 'left' },
    ],
    extras: [
      { what: 'covered-stand', at: [3648, 3741], side: 'left', gap: 15, size: 91 },
      { what: 'flags', at: [3560, 3640], side: 'left', gap: 5, size: 35 },
      { what: 'flags', at: [90, 200], side: 'left', gap: 5, size: 49 },
    ],
  },
  valencia: { ...spanish, palette: { ...mediterranean, woods: 0.4 }, stands: [9, 8] },
  spa: {
    ...DEFAULT,
    palette: ardennes,
    kerbs: [RED, YELLOW],
    colours: ['#26272a', YELLOW, RED],
    bridge: 2050,
    extras: [
      { what: 'old-pits', at: 560, side: 'right', gap: 3, size: 153 },
      { what: 'timbered-house', at: 860, side: 'left', gap: 12, size: 15 },
    ],
  },
  monza: {
    ...DEFAULT,
    palette: { ...lowland, woods: 2.2, tall: 1.35 },
    colours: [GREEN, WHITE, RED],
    bridge: 2950,
    horizon: { peaks: { height: 420, from: -70, to: 60 } },
  },
  // The stands are where they are on the map and the aerial photo of 2023, at most a few metres off.
  imola: {
    ...DEFAULT,
    palette: { ...lowland, relief: 0.35, woods: 0.25, tall: 1.25 },
    colours: [GREEN, WHITE, RED],
    stands: [0, 0],
    bridge: [481, 4137],
    country: true,
    extras: [
      // Along the start straight.
      { what: 'grandstand', at: [298, 472], side: 'left', gap: 3, size: 55 },
      { what: 'bleachers', at: [482, 545], side: 'left', gap: 1, size: 60 },
      { what: 'grandstand', at: [190, 274], side: 'left', gap: 10, size: 40 },
      { what: 'grandstand', at: [4834, 4991], side: 'left', gap: 8, size: 50 },
      { what: 'bleachers', at: [582, 650], side: 'right', gap: 9, size: 32 },
      // Variante Villeneuve and Tosa.
      { what: 'grandstand', at: [1560, 1690], side: 'left', gap: 36, size: 60 },
      { what: 'bleachers', at: [1880, 1990], side: 'right', gap: 3, size: 34 },
      { what: 'bleachers', at: [2250, 2325], side: 'right', gap: 20, size: 34 },
      // Acque Minerali.
      { what: 'bleachers', at: [3008, 3046], side: 'left', gap: 36, size: 34 },
      { what: 'bleachers', at: [3061, 3180], side: 'left', gap: 20, size: 36 },
      { what: 'grandstand', at: [3123, 3196], side: 'right', gap: 3, size: 70 },
      // Variante Alta.
      { what: 'bleachers', at: [3500, 3556], side: 'left', gap: 20, size: 50 },
      { what: 'bleachers', at: [3585, 3730], side: 'right', gap: 3, size: 44 },
      // Rivazza, and the seats in rows up the hill inside it.
      { what: 'grandstand', at: [4150, 4234], side: 'right', gap: 2, size: 38 },
      { what: 'bleachers', at: [4640, 4775], side: 'left', gap: 5, size: 64 },
      { what: 'bleachers', at: [4640, 4775], side: 'left', gap: 17, size: 64 },
      { what: 'bleachers', at: [4640, 4775], side: 'left', gap: 29, size: 64 },
    ],
  },
  // Its hills are the real ones (basin.ts), so there are none on the horizon.
  'enna-pergusa': {
    ...DEFAULT,
    palette: { ...mediterranean, relief: 0, woods: 0, tall: 1.35, round: 0.82 },
    colours: [GREEN, WHITE, RED],
    stands: [0, 0],
    country: true,
    haze: [900, 9500],
    // Stands at the chicanes are our own idea: the real ones are set up for big races only.
    extras: [
      { what: 'bleachers', at: [330, 400], side: 'left', gap: 14, size: 34 },
      { what: 'bleachers', at: [900, 940], side: 'left', gap: 8, size: 36 },
      { what: 'bleachers', at: [2060, 2135], side: 'left', gap: 8, size: 36 },
      { what: 'bleachers', at: [4440, 4480], side: 'left', gap: 10, size: 36 },
      { what: 'flags', at: [4760, 4900], side: 'left', gap: 2, size: 28 },
    ],
  },
  brno: {
    ...DEFAULT,
    palette: { ...forest, relief: 0.5, round: 0.6, woods: 0 },
    colours: [RED, WHITE, BLUE],
    stands: [0, 0],
    country: true,
    boards: true,
    towns: ['BRNO', 'MORAVIA'],
    extras: [
      // The stands by the start: one with a roof, one without.
      { what: 'grandstand', at: [5355, 5393], side: 'left', gap: 4, size: 37 },
      { what: 'bleachers', at: [-1, 27], side: 'left', gap: 5, size: 28 },
      // On the banks inside turns 7 and 11.
      { what: 'bleachers', at: [2572, 2650], side: 'right', gap: 40, size: 36 },
      { what: 'bleachers', at: [4128, 4182], side: 'right', gap: 44, size: 25 },
      { what: 'bleachers', at: [4128, 4182], side: 'right', gap: 62, size: 25 },
      // The open grass where people sit, one bank after another round the lap.
      { what: 'crowd', at: [1500, 1660], side: 'left', gap: 5, size: 34 },
      { what: 'crowd', at: [2090, 2230], side: 'left', gap: 5, size: 20 },
      { what: 'crowd', at: [2640, 2760], side: 'right', gap: 5, size: 34 },
      { what: 'crowd', at: [3110, 3320], side: 'left', gap: 5, size: 30 },
      { what: 'crowd', at: [3500, 3640], side: 'left', gap: 5, size: 30 },
      { what: 'crowd', at: [3900, 4080], side: 'left', gap: 5, size: 30 },
      { what: 'crowd', at: [4085, 4205], side: 'right', gap: 4, size: 32 },
      { what: 'tents', at: [1540, 1580], side: 'left', gap: 46, size: 26 },
      { what: 'tents', at: [3190, 3250], side: 'left', gap: 42, size: 26 },
      { what: 'tents', at: [3960, 4020], side: 'left', gap: 42, size: 26 },
      { what: 'flags', at: [1600, 1660], side: 'left', gap: 2, size: 28 },
      { what: 'flags', at: [2100, 2160], side: 'left', gap: 2, size: 28 },
      { what: 'flags', at: [3240, 3300], side: 'left', gap: 2, size: 28 },
      { what: 'flags', at: [4110, 4170], side: 'right', gap: 2, size: 28 },
    ],
  },
  mugello: {
    ...DEFAULT,
    palette: { ...mediterranean, grass: ['#7c8a4c', '#95995a', '#7d9147', '#8a9a50'], verge: '#8f9c5c', woods: 1.4 },
    colours: [GREEN, WHITE, RED],
    extras: [{ what: 'church', at: 2520, side: 'left', gap: 90, size: 20 }],
  },
  'red-bull-ring': {
    ...DEFAULT,
    palette: { ...alpine, relief: 0.6 },
    colours: [RED, WHITE, NAVY],
    horizon: { peaks: { height: 640, from: -180, to: 180 } },
    extras: [
      { what: 'farmhouse', at: 700, side: 'left', gap: 45, size: 14 },
      { what: 'farmhouse', at: 1750, side: 'left', gap: 40, size: 16 },
      { what: 'farmhouse', at: 2600, side: 'left', gap: 40, size: 13 },
      { what: 'church', at: 1250, side: 'left', gap: 90, size: 20 },
      { what: 'cows', at: [1500, 2100], side: 'left', gap: 10, size: 0 },
      { what: 'cows', at: [600, 1000], side: 'left', gap: 10, size: 0 },
    ],
  },
  fuji: {
    ...DEFAULT,
    palette: { ...ardennes, sky: '#a9cbe6', relief: 0.4 },
    colours: [RED, WHITE],
    horizon: { volcano: 285 },
  },
  suzuka: {
    ...DEFAULT,
    palette: { ...ardennes, sky: '#a9cbe6', relief: 0.5, woods: 1.3 },
    colours: [RED, WHITE, NAVY],
    stands: [9, 5],
    // The big wheel of the amusement park beside the main straight.
    extras: [{ what: 'ferris-wheel', at: 5560, side: 'left', gap: 60, size: 50 }],
  },
  'le-mans': {
    ...DEFAULT,
    palette: { ...lowland, woods: 1.6 },
    colours: [BLUE, WHITE, RED],
    stands: [10, 4],
    bridge: 760,
    extras: [{ what: 'ferris-wheel', at: 13_420, side: 'right', gap: 70, size: 50 }],
  },
  silverstone: { ...DEFAULT, palette: flat, colours: [NAVY, RED, WHITE], stands: [10, 6], bridge: 4560 },
  hockenheim: { ...german, palette: { ...lowland, woods: 1.8 }, stands: [7, 5] },
  nurburgring: { ...german, stands: [7, 4] },
  norisring: { ...german, palette: { ...flat, woods: 1.4 }, stands: [3, 1] },
  sachsenring: { ...german, palette: { ...ardennes, relief: 0.3, woods: 1.1 } },
  portimao: { ...DEFAULT, palette: { ...mediterranean, relief: 0.4 }, colours: [GREEN, RED, YELLOW] },
  monaco: { ...DEFAULT, palette: { ...mediterranean, relief: 0, bounce: '#8d877c', verge: '#8f8c86' }, colours: [RED, WHITE], plain: true, pitFloors: 2, haze: [700, 5600] },
  montreal: {
    ...canadian,
    palette: { ...forest, relief: 0.1, woods: 1.8 },
    horizon: { city: { bearing: 300, spread: 34, towers: 46, height: 210 } },
  },
  mosport: { ...canadian, stands: [3, 0] },
  'watkins-glen-long': watkinsGlen,
  'watkins-glen-short': watkinsGlen,
  'laguna-seca': { ...american, palette: golden, stands: [4, 1], bridge: 3420 },
  daytona: {
    ...daytona,
    extras: [
      { what: 'palms', at: [500, 2200], side: 'left', gap: 8, size: 60 },
      { what: 'floodlights', at: [4150, 5600], side: 'right', gap: 30, size: 40 },
      { what: 'floodlights', at: [2350, 3800], side: 'right', gap: 30, size: 40 },
    ],
  },
  'daytona-oval': {
    ...daytona,
    extras: [
      { what: 'floodlights', at: [0, 4000], side: 'right', gap: 30, size: 40 },
      { what: 'palms', at: [1500, 2500], side: 'left', gap: 40, size: 60 },
    ],
  },
  indianapolis,
  'indianapolis-oval': indianapolis,
  // The bowl and its infield are in bristol.ts.
  'bristol-oval': {
    ...american,
    palette: { ...forest, relief: 0.5, woods: 0.8, verge: '#5a5d60' },
    colours: [RED, WHITE],
    wall: ['#e9eaea', '#e1e3e3'],
    bothWalls: true,
    banners: ['#1b1d20', '#24272b'],
    towns: ['BRISTOL', 'THUNDER VALLEY'],
    road: '#a8a59c',
    garages: false,
  },
  // What stands round these is in speedways.ts.
  'auto-club-oval': {
    ...american,
    palette: { ...golden, relief: 0, woods: 0 },
    towns: ['FONTANA', 'SAN BERNARDINO'],
    // The San Gabriel and San Bernardino Mountains.
    horizon: { peaks: { height: 560, from: -60, to: 75 } },
    extras: [{ what: 'floodlights', at: [660, 2650], side: 'right', gap: 14, size: 32 }],
  },
  'chicagoland-oval': {
    ...american,
    palette: { ...flat, woods: 0.3 },
    towns: ['CHICAGOLAND', 'JOLIET'],
    extras: [{ what: 'floodlights', at: [300, 2180], side: 'right', gap: 14, size: 32 }],
  },
  'kansas-oval': {
    ...american,
    palette: { ...flat, woods: 0.3 },
    towns: ['KANSAS CITY', 'WYANDOTTE'],
    extras: [{ what: 'floodlights', at: [390, 2130], side: 'right', gap: 14, size: 32 }],
  },
  // Its stands and landmarks are in dover.ts.
  'dover-oval': { ...american, palette: { ...flat, woods: 0.35 }, road: '#a8a59c', towns: ['DOVER', 'MONSTER MILE'], garages: false },
  // The Mojave Desert, with bare mountains all around.
  'las-vegas-oval': {
    ...american,
    palette: {
      ...golden,
      grass: ['#b5a487', '#bfae91', '#ad9c80', '#b9a88b'],
      verge: '#b3a184',
      bounce: '#a3937a',
      trees: ['#6f7a4e', '#7d8757', '#646f46'],
      hills: ['#7f6f6b', '#8b7a72', '#74686b'],
      relief: 0.5,
      woods: 0,
    },
    towns: ['LAS VEGAS', 'NEVADA'],
    extras: [{ what: 'floodlights', at: [420, 2000], side: 'right', gap: 14, size: 32 }],
  },
  // Its stand and landmarks are in homestead.ts.
  'homestead-oval': {
    ...american,
    // Light from below is the colour of sand, or the tan buildings would look green in the shade.
    palette: { ...tropical, bounce: '#b9a284', relief: 0, woods: 0.2, trees: ['#4d6b34', '#5b7a3b', '#6a8743', '#466331'] },
    colours: [TEAL, '#e58a2e', '#d1649b', WHITE],
    wall: [TEAL, TEAL],
    bothWalls: true,
    towns: ['HOMESTEAD', 'MIAMI'],
    banners: [TEAL, '#2b7d80'],
    garages: false,
    extras: [{ what: 'floodlights', at: [380, 2110], side: 'right', gap: 12, size: 32 }],
  },
  'michigan-oval': { ...american, palette: { ...forest, relief: 0.1, woods: 0.9 }, towns: ['MICHIGAN', 'IRISH HILLS'] },
  // Its stand, suites and garages are in pocono.ts.
  'pocono-oval': { ...american, palette: { ...forest, relief: 0.1, woods: 0.6 }, towns: ['POCONO', 'LONG POND'], garages: false },
  'talladega-oval': { ...american, palette: { ...forest, relief: 0.1, woods: 0.6 }, towns: ['TALLADEGA', 'ALABAMA'] },
  'milwaukee-oval': { ...american, palette: { ...flat, woods: 0.35 }, colours: [BLUE, WHITE, RED], wall: [BLUE, WHITE], towns: ['MILWAUKEE', 'WEST ALLIS'] },
  'charlotte-oval': charlotte,
  'charlotte-roval': { ...charlotte, extras: [{ what: 'floodlights', at: [2720, 2995], side: 'right', gap: 14, size: 32 }] },
  interlagos: {
    ...DEFAULT,
    palette: { ...tropical, relief: 0.25 },
    kerbs: [YELLOW, '#2f7d46'],
    colours: [GREEN, YELLOW, BLUE],
    horizon: { city: { bearing: 0, spread: 170, towers: 170, height: 95 } },
    extras: [{ what: 'palms', at: [1450, 2100], side: 'right', gap: 8, size: 45 }],
  },
  chang: {
    ...DEFAULT,
    palette: { ...tropical, relief: 0.12 },
    colours: [RED, WHITE, NAVY],
    extras: [
      { what: 'palms', at: [500, 1000], side: 'right', gap: 6, size: 24 },
      { what: 'palms', at: [2500, 4000], side: 'right', gap: 10, size: 50 },
    ],
  },
  // An old airport, now a park. Nothing but walls on the apron: no decoration yet.
  berlin: BERLIN,
  'berlin-clockwise': BERLIN,
  // The lake and the city are in city.ts, the airport in burke.ts. Where its stands were isn't known to us: the race built them up every year.
  cleveland: {
    ...american,
    palette: { ...flat, relief: 0, woods: 0 },
    street: true,
    towns: ['CLEVELAND', 'LAKE ERIE'],
    stands: [8, 4],
    // Downtown is 1 to 2 km away, and has to be seen.
    haze: [900, 5200],
    extras: [
      // Along the start straight, on the way to turn 1.
      { what: 'grandstand', at: [110, 330], side: 'right', gap: 3, size: 52 },
      { what: 'flags', at: [1240, 1420], side: 'left', gap: 2, size: 42 },
    ],
  },
  // The port of Red Hook. Its quays, ships and cranes and the city across the water are in city.ts and newYork.ts.
  'new-york': {
    ...american,
    palette: { ...flat, relief: 0, bounce: '#a3a198', woods: 0 },
    kerbs: [RED, WHITE],
    wall: ['#3b3f9e', '#e9e8ef'],
    bothWalls: true,
    colours: ['#3b3f9e', WHITE, RED],
    stands: [5, 2],
    street: true,
    towns: ['NEW YORK', 'BROOKLYN'],
    extras: [
      // White marquees between the two sides of the hairpin, as on the photos, and the fan village. Their exact places are our own.
      { what: 'tents', at: [1515, 1590], side: 'right', gap: 2.5, size: 26 },
      { what: 'tents', at: [1290, 1380], side: 'left', gap: 5, size: 33 },
      // Along the back straight, in front of the warehouses.
      { what: 'bleachers', at: [510, 700], side: 'left', gap: 2.5, size: 34 },
      { what: 'crowd', at: [1845, 1900], side: 'left', gap: 1.5, size: 2 },
      { what: 'crowd', at: [1115, 1230], side: 'left', gap: 2.4, size: 3 },
    ],
    // Manhattan is 2.5 to 5 km away, and has to be seen.
    haze: [1300, 8500],
  },
  // Streets between walls. No decoration yet.
  bern: {
    ...DEFAULT,
    palette: { ...lowland, relief: 0, woods: 0 },
    colours: ['#1c5fc0', WHITE, NAVY, '#23a7c4'],
    stands: [7, 3],
    street: true,
    // At the top and bottom of Aargauerstalden and by Egelgasse, as on the plan for the residents (bsd-bern.ch).
    bridge: [171, 716, 1841],
    towns: ['BERN', 'BÄRENGRABEN'],
    extras: [
      { what: 'vip-hall', at: 752, side: 'right', gap: 3, size: 44 },
      // The plan's stand on Laubeggstrasse. Its other one, outside turn 1, comes with the hall (bernRace.ts).
      { what: 'bleachers', at: [2560, 2650], side: 'right', gap: 2.5, size: 26 },
      // Our own, ahead of the grid, where the houses leave room.
      { what: 'bleachers', at: [2230, 2500], side: 'left', gap: 2.5, size: 28 },
      { what: 'bleachers', at: [2230, 2500], side: 'right', gap: 2.5, size: 28 },
      // The plan's free zone on the river side of Aargauerstalden, and on the path below the rose garden.
      { what: 'crowd', at: [160, 663], side: 'right', gap: 2.4, size: 8 },
      { what: 'crowd', at: [219, 454], side: 'left', gap: 26, size: 5 },
      // The neighbours' zones above the road, down to Tavelplätzli.
      { what: 'crowd', at: [495, 678], side: 'left', gap: 12, size: 7 },
      { what: 'crowd', at: [785, 860], side: 'left', gap: 5, size: 8 },
      { what: 'crowd', at: [872, 927], side: 'left', gap: 8, size: 8 },
      { what: 'crowd', at: [944, 1006], side: 'left', gap: 9, size: 9 },
      // Our own again.
      { what: 'crowd', at: [1100, 1440], side: 'right', gap: 2.4, size: 5 },
      // Between the houses and the wall.
      { what: 'crowd', at: [1620, 1930], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [2060, 2540], side: 'right', gap: 2.4, size: 4 },
      { what: 'crowd', at: [2060, 2540], side: 'left', gap: 2.4, size: 4 },
      { what: 'flags', at: [450, 640], side: 'left', gap: 2, size: 42 },
      { what: 'flags', at: [2290, 2560], side: 'left', gap: 2, size: 42 },
    ],
  },
  // Streets between walls, and the road over the lap (overpass.ts).
  rome: {
    ...DEFAULT,
    palette: { ...mediterranean, sky: '#bcd6ea', bounce: '#b7b7b4', relief: 0, woods: 0 },
    kerbs: [RED, WHITE],
    colours: ['#1f5fc4', '#f0b323', '#a3283a', WHITE],
    // Blue and white, as in Luke's photos of the race.
    wall: ['#1f5fc4', '#eceeee'],
    bothWalls: true,
    tyres: ['#1f5fc4', WHITE],
    // Its palaces, streets and pines are in city.ts and rome.ts, from the map and the region's survey.
    over: true,
    haze: [900, 5200],
    stands: [8, 2],
    street: true,
    towns: ['ROMA', 'EUR'],
    // Over the start, as in the photo of the grid. Its exact place, and all below, are our own.
    bridge: 1990,
    extras: [
      // On the lawns along the grid, and across from La Nuvola.
      { what: 'grandstand', at: [2050, 2105], side: 'right', gap: 3, size: 48 },
      { what: 'bleachers', at: [1880, 2045], side: 'right', gap: 3, size: 36 },
      { what: 'bleachers', at: [2150, 2262], side: 'right', gap: 3, size: 34 },
      { what: 'bleachers', at: [2300, 2420], side: 'left', gap: 3, size: 36 },
      // By the Palazzo dei Congressi, before and after the finish line.
      { what: 'bleachers', at: [2680, 2745], side: 'right', gap: 3, size: 30 },
      { what: 'bleachers', at: [160, 360], side: 'left', gap: 3, size: 36 },
      { what: 'crowd', at: [160, 360], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1400, 1600], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1130, 1370], side: 'right', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1760, 1880], side: 'right', gap: 2.4, size: 5 },
      { what: 'crowd', at: [2460, 2590], side: 'right', gap: 2.4, size: 4 },
      { what: 'flags', at: [1420, 1590], side: 'right', gap: 2, size: 42 },
      { what: 'flags', at: [2470, 2590], side: 'left', gap: 2, size: 42 },
      { what: 'flags', at: [380, 530], side: 'right', gap: 2, size: 42 },
    ],
  },
  // Half indoors, in the ExCeL's exhibition halls (excel.ts, with the stands under its roof). The docks around are in docklands.ts.
  london: {
    ...DEFAULT,
    palette: { ...lowland, relief: 0, bounce: '#a3a198', woods: 0 },
    kerbs: [RED, WHITE],
    tyres: [BLUE, WHITE],
    wall: [BLUE, WHITE],
    bothWalls: true,
    // As in Luke's photos: yellow on the way down to the dock, white, black and orange beside it.
    stretches: [
      { from: 300, to: 505, colours: [YELLOW, YELLOW], names: [1, 1] },
      { from: 1560, to: 1690, colours: [WHITE, '#1d1f22'], names: [3, 5] },
      { from: 1690, to: 1870, colours: ['#e2572b', WHITE], names: [5, 3] },
    ],
    colours: [BLUE, WHITE, RED],
    stands: [4, 1],
    boards: true,
    towns: ['LONDON', 'ROYAL DOCKS'],
    over: true,
    clearCameras: 16,
    // In front of the stands indoors.
    fences: [{ from: -196, to: 130, side: 'right' }],
    extras: [
      // Along the roads north and east of the halls. Their places are our own.
      { what: 'bleachers', at: [640, 760], side: 'right', gap: 3, size: 36 },
      { what: 'covered-stand', at: [1080, 1200], side: 'left', gap: 4, size: 48 },
      { what: 'tents', at: [1390, 1540], side: 'right', gap: 6, size: 26 },
      { what: 'crowd', at: [780, 920], side: 'right', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1400, 1550], side: 'left', gap: 2.4, size: 4 },
      { what: 'flags', at: [660, 900], side: 'left', gap: 2, size: 36 },
      { what: 'flags', at: [1240, 1360], side: 'left', gap: 2, size: 36 },
    ],
    // The O2 is 1.9 km away and Canary Wharf 3.4 km.
    haze: [900, 6500],
  },
  // The Sambadrome and Avenida Olavo Fontoura, between white walls. The city, the river and the trees are in city.ts, from
  // the map and the laser survey, the hall and the paint in saoPaulo.ts, and the stands of the Sambadrome in sambadrome.ts.
  'sao-paulo': {
    ...DEFAULT,
    palette: { ...tropical, sky: '#b4d3e8', bounce: '#a3a596', relief: 0.55, woods: 0 },
    kerbs: [YELLOW, GREEN],
    colours: [GREEN, YELLOW, BLUE],
    // As in Luke's photos of the race.
    wall: [WHITE, '#e2e4e4'],
    bothWalls: true,
    tyres: ['#d8402f', WHITE],
    over: true,
    haze: [900, 5200],
    // The Serra da Cantareira to the north, and the towers of the centre to the south.
    horizon: { hills: { from: 290, to: 70 }, city: { bearing: 178, spread: 75, towers: 60, height: 130 } },
    stands: [6, 1],
    street: true,
    towns: ['SÃO PAULO', 'ANHEMBI'],
    bridge: 700,
    // The Sambadrome's stands are where they really are. The rest are our own places.
    extras: [
      { what: 'sambadrome', at: 0, side: 'left', gap: 0, size: 0 },
      { what: 'bleachers', at: [1230, 1420], side: 'left', gap: 3, size: 40 },
      { what: 'bleachers', at: [1560, 1740], side: 'left', gap: 3, size: 40 },
      { what: 'crowd', at: [480, 640], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1420, 1560], side: 'left', gap: 2.4, size: 4 },
      { what: 'flags', at: [780, 1000], side: 'left', gap: 2, size: 42 },
      { what: 'flags', at: [2230, 2340], side: 'left', gap: 2, size: 42 },
      { what: 'palms', at: [560, 1040], side: 'right', gap: 3, size: 24 },
    ],
  },
  // The harbour, the hills and the city are from the map (land.ts, town.ts, hongKong.ts), the pits and paddock in hongKongRace.ts.
  'hong-kong': {
    ...DEFAULT,
    palette: { ...tropical, relief: 0.42, bounce: '#9a9c93', verge: '#a5a39a', woods: 0 },
    colours: [RED, YELLOW, BLUE, GREEN],
    stands: [0, 0],
    street: true,
    // From the piers to the town, over Man Yiu Street.
    bridge: 841,
    towns: ['HONG KONG', 'CENTRAL'],
    // The hills behind Kowloon.
    horizon: { hills: { from: -55, to: 75 } },
    haze: [900, 6200],
    // As on the event map of 2016: rows on scaffolding, in many colours.
    extras: [
      { what: 'bleachers', at: [1219, 1304], side: 'left', gap: 2.5, size: 26 },
      { what: 'bleachers', at: [1364, 1411], side: 'left', gap: 2.5, size: 21 },
      { what: 'bleachers', at: [1429, 1511], side: 'left', gap: 2.5, size: 24 },
      { what: 'bleachers', at: [459, 774], side: 'left', gap: 2.5, size: 34 },
      { what: 'bleachers', at: [70, 165], side: 'left', gap: 2.5, size: 28 },
      { what: 'bleachers', at: [1844, 1874], side: 'left', gap: 2.5, size: 26 },
      { what: 'crowd', at: [244, 454], side: 'left', gap: 2.4, size: 5 },
      { what: 'crowd', at: [802, 886], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1059, 1179], side: 'left', gap: 2.4, size: 4 },
      { what: 'flags', at: [244, 439], side: 'left', gap: 8, size: 42 },
      { what: 'flags', at: [1064, 1159], side: 'left', gap: 2, size: 42 },
    ],
  },
  // The park's roads and parade ground between walls, in dry summer grass. The arena and the building over the road are in santiago.ts, the rest of the park in city.ts and santiagoPark.ts.
  santiago: {
    ...DEFAULT,
    // Planes, elms and oaks, with a cedar here and there.
    palette: { ...mediterranean, sky: '#bcd4e8', trees: ['#4f7038', '#5d7f40', '#456633', '#6c8a48', '#3c5a34'], full: true, tall: 1.3, relief: 0, woods: 0 },
    kerbs: [RED, WHITE],
    // Purple and turquoise, as on the flags and signs in a photo of the race in 2020.
    colours: ['#4a3488', '#21a3bd', WHITE],
    wall: ['#4a3488', '#21a3bd'],
    bothWalls: true,
    stands: [5, 2],
    street: true,
    towns: ['SANTIAGO', 'CHILE'],
    // The Andes, 25 to 60 km to the east.
    horizon: { peaks: { height: 560, from: 18, to: 168, apart: 6 } },
    haze: [900, 6500],
    bridge: 2290,
    // Where the stands and crowds were isn't known: all but the reviewing stand are our own.
    extras: [
      { what: 'elipse', at: 20, side: 'left', gap: 0, size: 115 },
      { what: 'crowd', at: [890, 985], side: 'right', gap: 2.4, size: 4 },
      { what: 'flags', at: [990, 1118], side: 'right', gap: 2, size: 42 },
      { what: 'bleachers', at: [1238, 1318], side: 'left', gap: 4, size: 38 },
      { what: 'crowd', at: [1330, 1450], side: 'left', gap: 2.4, size: 5 },
      { what: 'flags', at: [1460, 1590], side: 'right', gap: 2, size: 42 },
      { what: 'crowd', at: [1600, 1665], side: 'right', gap: 2.4, size: 5 },
      // The fan village on the lawns beside the parade ground.
      { what: 'palms', at: [1720, 1930], side: 'right', gap: 5, size: 21 },
      { what: 'tents', at: [1730, 1930], side: 'right', gap: 30, size: 33 },
      { what: 'crowd', at: [1740, 1900], side: 'right', gap: 2.4, size: 5 },
    ],
  },
  // Streets between walls around Les Invalides.
  paris: {
    ...DEFAULT,
    palette: { ...lowland, relief: 0, woods: 0, bounce: '#a8a69d', trees: ['#3f5c34', '#4a673b', '#567443', '#35502e', '#637f49'], full: true },
    kerbs: [RED, WHITE],
    colours: ['#1f3f9c', '#f5c81e', WHITE],
    // Blue and yellow, as in Luke's photos of the race.
    wall: ['#1f3f9c', '#f5c81e'],
    bothWalls: true,
    tyres: ['#1f3f9c', '#f5c81e'],
    // Les Invalides, its lawns and trees, the houses, the Seine and the Eiffel Tower are in city.ts and paris.ts, from the national map and survey.
    over: true,
    haze: [900, 5200],
    stands: [0, 0],
    street: true,
    towns: ['PARIS', 'INVALIDES'],
    // Where they are along the lap, and all below, is our own.
    bridge: [430, 1390],
    extras: [
      { what: 'grandstand', at: [205, 330], side: 'right', gap: 3, size: 40 },
      { what: 'bleachers', at: [345, 600], side: 'right', gap: 3, size: 36 },
      { what: 'bleachers', at: [200, 600], side: 'left', gap: 3, size: 30 },
      { what: 'bleachers', at: [1000, 1060], side: 'right', gap: 3, size: 26 },
      { what: 'bleachers', at: [1180, 1540], side: 'right', gap: 3, size: 34 },
      { what: 'bleachers', at: [1590, 1690], side: 'right', gap: 3, size: 30 },
      { what: 'bleachers', at: [30, 140], side: 'right', gap: 3, size: 30 },
      { what: 'crowd', at: [180, 610], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [640, 750], side: 'right', gap: 2.4, size: 5 },
      { what: 'crowd', at: [830, 880], side: 'left', gap: 2.4, size: 5 },
      { what: 'crowd', at: [970, 1070], side: 'left', gap: 2.4, size: 5 },
      { what: 'crowd', at: [1170, 1550], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1575, 1700], side: 'left', gap: 2.4, size: 5 },
      { what: 'flags', at: [640, 750], side: 'left', gap: 2, size: 36 },
      { what: 'flags', at: [1600, 1690], side: 'left', gap: 2, size: 36 },
      { what: 'flags', at: [40, 140], side: 'left', gap: 2, size: 36 },
    ],
  },
  // Streets between walls, on dry red earth. Its houses, hotels and gardens are in city.ts and marrakesh.ts, the pits in marrakeshRace.ts.
  marrakesh: {
    ...DEFAULT,
    palette: { ...mediterranean, grass: ['#a97a58', '#b88a68', '#a37455', '#b18262'], verge: '#b08263', bounce: '#a07a5e', trees: ['#6f7d4c', '#7b8757', '#65743f', '#86905f'], round: 1, relief: 0, woods: 0 },
    colours: [RED, GREEN, WHITE],
    stands: [6, 2],
    street: true,
    towns: ['MARRAKECH', 'MOROCCO'],
    // About where the map of the race shows them: before turn 2, and between turns 7 and 8.
    bridge: [480, 1810],
    // The High Atlas, 45 to 70 km to the south, and the Koutoubia over the old town.
    horizon: { peaks: { height: 300, from: 108, to: 222, apart: 6 }, minaret: 348 },
    haze: [700, 6000],
    extras: [
      { what: 'bleachers', at: [36, 170], side: 'right', gap: 3, size: 40 },
      { what: 'covered-stand', at: [1360, 1480], side: 'left', gap: 4, size: 56 },
      { what: 'bleachers', at: [2290, 2420], side: 'left', gap: 3, size: 40 },
      // The fan village on the open ground between turns 7 and 12.
      { what: 'tents', at: [2440, 2560], side: 'left', gap: 8, size: 33 },
      { what: 'tents', at: [2300, 2420], side: 'left', gap: 20, size: 33 },
      { what: 'crowd', at: [2440, 2560], side: 'left', gap: 2.4, size: 5 },
      { what: 'crowd', at: [1500, 1600], side: 'left', gap: 2.4, size: 5 },
      { what: 'flags', at: [1610, 1740], side: 'left', gap: 2, size: 42 },
      { what: 'flags', at: [900, 1040], side: 'right', gap: 2.5, size: 42 },
      { what: 'palms', at: [2130, 2600], side: 'right', gap: 4, size: 15 },
      { what: 'palms', at: [2630, 2760], side: 'left', gap: 4, size: 14 },
      { what: 'palms', at: [1900, 2080], side: 'right', gap: 4, size: 13 },
      { what: 'palms', at: [330, 560], side: 'right', gap: 5, size: 18 },
    ],
  },
  // The city around it is in city.ts and montreal.ts, from the map and Canada's laser survey.
  'montreal-street': {
    ...DEFAULT,
    palette: { ...lowland, sky: '#a9cbea', relief: 0, bounce: '#a3a198', woods: 0 },
    kerbs: [RED, WHITE],
    colours: ['#4b2a7b', WHITE, '#1f5fc4', RED],
    // Purple and white, as in Luke's photos of the race.
    wall: ['#4b2a7b', '#eceeee'],
    bothWalls: true,
    tyres: ['#4b2a7b', WHITE],
    over: true,
    haze: [1300, 6500],
    stands: [7, 3],
    street: true,
    towns: ['MONTREAL', 'QUEBEC'],
    // Over the start straight, as in the photo. Its exact place, and all below, are our own.
    bridge: 2650,
    // High fences along the houses of Boulevard René-Lévesque, as in the photo. Where people sit or stand there are fences anyway.
    fences: [
      { from: 2520, to: 2711, side: 'left' },
      { from: 0, to: 280, side: 'left' },
    ],
    extras: [
      // Beside the car parks inside turns 2 and 3, and on both sides of the ramp down from the bridge.
      { what: 'grandstand', at: [530, 650], side: 'right', gap: 4, size: 56 },
      { what: 'bleachers', at: [670, 790], side: 'right', gap: 4, size: 36 },
      { what: 'bleachers', at: [900, 1020], side: 'left', gap: 3, size: 26 },
      { what: 'bleachers', at: [1330, 1540], side: 'left', gap: 3, size: 32 },
      { what: 'bleachers', at: [1640, 1700], side: 'left', gap: 3, size: 28 },
      { what: 'bleachers', at: [2380, 2560], side: 'right', gap: 3, size: 34 },
      // On the pavements of Rue Berri and Boulevard René-Lévesque.
      { what: 'crowd', at: [1080, 1300], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1730, 1880], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1990, 2280], side: 'right', gap: 2.4, size: 4 },
      { what: 'crowd', at: [2480, 2690], side: 'left', gap: 2.4, size: 4 },
      { what: 'crowd', at: [60, 270], side: 'left', gap: 2.4, size: 3 },
      { what: 'flags', at: [1990, 2280], side: 'left', gap: 2, size: 42 },
      { what: 'flags', at: [700, 800], side: 'left', gap: 2, size: 42 },
    ],
  },
  // Public roads, and the running track of the Olympic Stadium, between blue walls.
  seoul: {
    ...DEFAULT,
    palette: { ...lowland, relief: 0, woods: 0, bounce: '#a3a29c' },
    colours: ['#3fa9dc', WHITE, BLUE],
    wall: ['#3fa9dc', '#3a9fd0'],
    bothWalls: true,
    tyres: ['#3a9fd0', WHITE],
    // Its two stadiums are in seoul.ts, its halls, river and tower in jamsil.ts, and the apartments, streets and trees in city.ts, all from the map.
    over: true,
    haze: [900, 5200],
    stands: [5, 1],
    street: true,
    towns: ['SEOUL', 'JAMSIL'],
    // On Olympic-ro, before the grid. All places below are our own.
    bridge: 2120,
    // Behind both walls in the Olympic Stadium, as in Luke's photo.
    fences: [
      { from: 425, to: 850, side: 'left' },
      { from: 425, to: 850, side: 'right' },
    ],
    extras: [
      { what: 'grandstand', at: [2170, 2330], side: 'left', gap: 3, size: 48 },
      { what: 'bleachers', at: [1020, 1130], side: 'left', gap: 3, size: 34 },
      { what: 'bleachers', at: [1240, 1400], side: 'right', gap: 3, size: 36 },
      { what: 'crowd', at: [1150, 1230], side: 'right', gap: 2.4, size: 4 },
      { what: 'crowd', at: [1620, 1800], side: 'right', gap: 2.4, size: 4 },
      { what: 'flags', at: [150, 200], side: 'left', gap: 2, size: 42 },
      { what: 'flags', at: [1520, 1610], side: 'right', gap: 2, size: 42 },
    ],
  },
  // The Rambla between walls, with the beach and the ocean beside it: city.ts, from the map. No decoration yet.
  'punta-del-este': {
    ...DEFAULT,
    palette: { ...lowland, sky: '#bfd6e6', grass: ['#8b9358', '#97a064', '#7f9052', '#8c9a5b'], verge: '#93a060', bounce: '#a39c84', relief: 0, woods: 0 },
    colours: ['#2fa7d6', WHITE, BLUE],
    wall: ['#38a9db', '#2f9fd2'],
    bothWalls: true,
    tyres: ['#2f9fd2', WHITE],
    boards: true,
    towns: ['PUNTA DEL ESTE', 'URUGUAY'],
    banners: ['#1b4f9c', '#1577b8'],
    // Its towers are in city.ts, from the map, and its paddock in puntaRace.ts. No stands, crowds or palms yet.
    plain: true,
  },
  // Its streets and harbour are in city.ts, from the map. No decoration yet.
  'long-beach': { ...american, palette: { ...mediterranean, relief: 0, bounce: '#a3a198', woods: 0 }, plain: true },
  // Its town, beach and river are in city.ts, from the map. The hills are inland, behind the river.
  'surfers-paradise': {
    ...DEFAULT,
    // The parks have their trees from the map.
    palette: { ...tropical, relief: 0.4, bounce: '#a3a198', woods: 0 },
    horizon: { hills: { from: 200, to: 325 } },
    colours: ['#0f8f9c', '#f7b52c', WHITE, '#e2572b'],
    stands: [9, 5],
    street: true,
    // Over the start straight, and over the beach front.
    bridge: [4180, 2640],
    extras: [
      // Along the beach, looking down on the chicanes.
      { what: 'grandstand', at: [2925, 3130], side: 'right', gap: 2.5, size: 50 },
      { what: 'bleachers', at: [1640, 1900], side: 'right', gap: 2.5, size: 44 },
      { what: 'bleachers', at: [2440, 2600], side: 'right', gap: 2.5, size: 44 },
      { what: 'tents', at: [2690, 2900], side: 'right', gap: 4, size: 34 },
      { what: 'flags', at: [1930, 2230], side: 'right', gap: 2, size: 42 },
      { what: 'flags', at: [3150, 3330], side: 'right', gap: 2, size: 42 },
    ],
  },
  'mount-panorama': {
    ...DEFAULT,
    palette: bathurst,
    colours: [BLUE, RED, WHITE, YELLOW],
    stands: [5, 2],
    // The footbridge over Conrod Straight, on the crest before The Chase.
    bridge: 4860,
    // The sun goes down in the west, over Mountain Straight.
    evening: { bearing: 262, height: 13, sun: '#ffc590', glow: '#ffc873', high: '#5d6fa3' },
    extras: [
      { what: 'hill-sign', at: 1560, side: 'left', gap: 45, size: 150 },
      { what: 'windmill', at: 760, side: 'right', gap: 45, size: 11 },
      { what: 'windmill', at: 4300, side: 'right', gap: 50, size: 12 },
      // The camps are on top of the mountain, from Reid Park to Skyline and beside the Esses.
      { what: 'camps', at: [2130, 3060], side: 'right', gap: 5, size: 11 },
      { what: 'camps', at: [2130, 3060], side: 'right', gap: 17, size: 11 },
      { what: 'camps', at: [2230, 3040], side: 'left', gap: 5, size: 11 },
      { what: 'camps', at: [2300, 3000], side: 'left', gap: 18, size: 11 },
      { what: 'camps', at: [3130, 3640], side: 'right', gap: 6, size: 12 },
      { what: 'cows', at: [450, 1150], side: 'right', gap: 14, size: 0 },
      { what: 'cows', at: [4350, 4750], side: 'right', gap: 14, size: 0 },
      { what: 'kangaroos', at: [3900, 4250], side: 'left', gap: 7, size: 38 },
      { what: 'kangaroos', at: [1420, 1540], side: 'right', gap: 6, size: 30 },
    ],
  },
  // Tokyo's inner ring at night: an expressway on a viaduct between concrete walls, yellow and black where it turns.
  // The viaduct, tunnels, city and Tokyo Tower are in shuto.ts.
  'shuto-c1': {
    ...DEFAULT,
    palette: {
      ...lowland,
      sky: '#0b1022',
      bounce: '#5a4a3a',
      grass: ['#191c22', '#1d2026', '#16191e', '#20232a'],
      verge: '#3f4247',
      hills: ['#10131c', '#0e1119', '#12151f'],
      relief: 0,
      woods: 0,
    },
    kerbs: ['#e7c21f', '#1b1c1e'],
    colours: ['#e0462f', WHITE, '#1b1c1e'],
    wall: ['#96989a', '#a1a3a4'],
    bothWalls: true,
    stands: [0, 0],
    street: true,
    plain: true,
    over: true,
    towns: ['TOKYO', 'SHUTO C1'],
    haze: [260, 2400],
    night: { lamps: '#ffe2bd', strength: 1.5, fill: '#93a0c8', fillStrength: 0.95, clouds: '#2a2f3a' },
    // Wire fences on the walls of the invented straights (m from the start line).
    fences: [
      { from: 0, to: 640, side: 'left' },
      { from: 8050, to: 9124, side: 'left' },
      { from: 7560, to: 8000, side: 'left' },
      { from: 7560, to: 8000, side: 'right' },
    ],
  },
  // The black rocks and the red gully are in pedrasNegras.ts. Kerbs and flags in Angola's red, black and yellow.
  'pedras-negras': {
    ...DEFAULT,
    palette: malanje,
    kerbs: [RED, '#1d1d1f'],
    colours: [RED, '#1d1d1f', YELLOW],
    stands: [8, 4],
    // The Cuca bar, the jangos, the baobabs and the cloth on the walls are in angola.ts.
    extras: [
      // People on the slopes round the Anfiteatro and above the Queda.
      { what: 'crowd', at: [3240, 3620], side: 'left', gap: 6, size: 16 },
      { what: 'crowd', at: [2700, 2860], side: 'right', gap: 6, size: 12 },
      { what: 'tents', at: [3700, 3860], side: 'left', gap: 8, size: 30 },
      { what: 'flags', at: [5560, 5700], side: 'right', gap: 5, size: 40 },
    ],
  },
  // An invented volcano island: black lava down to the sea, no trees. The land, the lava tube and the sea are tracks/land/lava-coast.json,
  // the lighthouse, the mole and the lava stream are lavaCoast.ts.
  'lava-coast': {
    ...DEFAULT,
    palette: {
      ...mediterranean,
      sky: '#b9c6d3',
      bounce: '#6b5a4e',
      grass: ['#2c2927', '#3a3430', '#322e2b', '#383330'],
      verge: '#45403b',
      hills: ['#4a4744', '#55504b', '#403d3b'],
      relief: 0,
      woods: 0,
    },
    kerbs: ['#f07a1c', '#1b1c1e'],
    colours: ['#003893', WHITE, '#cf2027', '#f7d116'],
    stands: [6, 3],
    boards: true,
    towns: ['LAVA COAST', 'CABO VERDE'],
    // The flag's colours on the walls, stands and kerb-side cloths.
    banners: ['#003893', '#cf2027'],
    haze: [900, 6500],
  },
  kyalami: { ...DEFAULT, palette: highveld, colours: [GREEN, YELLOW, RED, BLUE] },
  // An invented circuit on Chongqing's ridge between two rivers, at night: neon towers, a viaduct and a spiral ramp.
  // The city, rivers, viaduct and signs are in chongqing.ts.
  chongqing: {
    ...DEFAULT,
    palette: {
      ...lowland,
      sky: '#0d0a1e',
      bounce: '#5a3f52',
      grass: ['#1a1c24', '#1e2029', '#171920', '#21232d'],
      verge: '#3d3f47',
      hills: ['#120f1f', '#100d1b', '#151223'],
      relief: 0,
      woods: 0,
    },
    kerbs: ['#ff2f7d', '#f3f3f0'],
    colours: ['#ff2f7d', '#19d3e6', '#ffc21a', WHITE],
    wall: ['#8d8f95', '#9a9ca2'],
    bothWalls: true,
    stands: [0, 0],
    street: true,
    plain: true,
    over: true,
    towns: ['CHONGQING', 'THE SLIPSTREAM'],
    haze: [300, 2600],
    night: { lamps: '#ffe0c4', strength: 1.5, fill: '#a394c8', fillStrength: 1.0, clouds: '#2c2836' },
    // A catch fence on the wall round the outside of Pagoda (Luke), which stands on the ridge (m from the start line).
    fences: [{ from: 2120, to: 2400, side: 'left' }],
  },
};

/** The stretch of coloured wall at this place on the lap. */
export const stretchAt = ({ stretches }: Look, s: number) => stretches?.find(({ from, to }) => s >= from && s < to);

export const lookOf = (trackId: string): Look => LOOKS[trackId] ?? DEFAULT;
