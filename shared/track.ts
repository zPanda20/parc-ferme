/** The circuits, in the engine's track format (its docs/API.md, "Tracks"). docs/tracks.md has their sources. */
import type { TrackDef } from 'race-manager-3d-engine';
import type { CarType } from './carSetup';
import autoClubOval from '../tracks/auto-club-oval.json';
import barcelona from '../tracks/barcelona.json';
import bern from '../tracks/bern.json';
import berlin from '../tracks/berlin.json';
import berlinClockwise from '../tracks/berlin-clockwise.json';
import bristolOval from '../tracks/bristol-oval.json';
import brno from '../tracks/brno.json';
import chang from '../tracks/chang.json';
import charlotteOval from '../tracks/charlotte-oval.json';
import charlotteRoval from '../tracks/charlotte-roval.json';
import chicagolandOval from '../tracks/chicagoland-oval.json';
import chongqing from '../tracks/chongqing.json';
import cleveland from '../tracks/cleveland.json';
import daytona from '../tracks/daytona.json';
import daytonaOval from '../tracks/daytona-oval.json';
import dijon from '../tracks/dijon.json';
import doverOval from '../tracks/dover-oval.json';
import ennaPergusa from '../tracks/enna-pergusa.json';
import fuji from '../tracks/fuji.json';
import hockenheim from '../tracks/hockenheim.json';
import homesteadOval from '../tracks/homestead-oval.json';
import hongKong from '../tracks/hong-kong.json';
import imola from '../tracks/imola.json';
import indianapolis from '../tracks/indianapolis.json';
import indianapolisOval from '../tracks/indianapolis-oval.json';
import interlagos from '../tracks/interlagos.json';
import kansasOval from '../tracks/kansas-oval.json';
import kyalami from '../tracks/kyalami.json';
import lagunaSeca from '../tracks/laguna-seca.json';
import lasVegasOval from '../tracks/las-vegas-oval.json';
import leMans from '../tracks/le-mans.json';
import london from '../tracks/london.json';
import longBeach from '../tracks/long-beach.json';
import marrakesh from '../tracks/marrakesh.json';
import michiganOval from '../tracks/michigan-oval.json';
import milwaukeeOval from '../tracks/milwaukee-oval.json';
import monaco from '../tracks/monaco.json';
import montreal from '../tracks/montreal.json';
import montrealStreet from '../tracks/montreal-street.json';
import monza from '../tracks/monza.json';
import mosport from '../tracks/mosport.json';
import mountPanorama from '../tracks/mount-panorama.json';
import mugello from '../tracks/mugello.json';
import newYork from '../tracks/new-york.json';
import norisring from '../tracks/norisring.json';
import nurburgring from '../tracks/nurburgring.json';
import paris from '../tracks/paris.json';
import poconoOval from '../tracks/pocono-oval.json';
import portimao from '../tracks/portimao.json';
import puntaDelEste from '../tracks/punta-del-este.json';
import redBullRing from '../tracks/red-bull-ring.json';
import rome from '../tracks/rome.json';
import sachsenring from '../tracks/sachsenring.json';
import santiago from '../tracks/santiago.json';
import saoPaulo from '../tracks/sao-paulo.json';
import seoul from '../tracks/seoul.json';
import lavaCoast from '../tracks/lava-coast.json';
import shutoC1 from '../tracks/shuto-c1.json';
import pedrasNegras from '../tracks/pedras-negras.json';
import silverstone from '../tracks/silverstone.json';
import spa from '../tracks/spa.json';
import surfersParadise from '../tracks/surfers-paradise.json';
import suzuka from '../tracks/suzuka.json';
import valencia from '../tracks/valencia.json';
import watkinsGlenLong from '../tracks/watkins-glen-long.json';
import watkinsGlenShort from '../tracks/watkins-glen-short.json';
import talladegaOval from '../tracks/talladega-oval.json';
import testCircuit from '../tracks/test-circuit.json';

const REAL = [
  autoClubOval,
  barcelona,
  bern,
  berlin,
  berlinClockwise,
  bristolOval,
  brno,
  chang,
  charlotteOval,
  charlotteRoval,
  chicagolandOval,
  chongqing,
  cleveland,
  daytona,
  daytonaOval,
  dijon,
  doverOval,
  ennaPergusa,
  fuji,
  hockenheim,
  homesteadOval,
  hongKong,
  imola,
  indianapolis,
  indianapolisOval,
  interlagos,
  kansasOval,
  kyalami,
  lagunaSeca,
  lasVegasOval,
  leMans,
  london,
  longBeach,
  marrakesh,
  michiganOval,
  milwaukeeOval,
  monaco,
  montreal,
  montrealStreet,
  monza,
  mosport,
  mountPanorama,
  mugello,
  newYork,
  norisring,
  nurburgring,
  paris,
  poconoOval,
  portimao,
  puntaDelEste,
  redBullRing,
  rome,
  sachsenring,
  santiago,
  saoPaulo,
  seoul,
  shutoC1,
  pedrasNegras,
  lavaCoast,
  silverstone,
  spa,
  surfersParadise,
  suzuka,
  talladegaOval,
  valencia,
  watkinsGlenLong,
  watkinsGlenShort,
] as unknown as TrackDef[];

/** The circuits a season is drawn from. */
export const REAL_TRACKS: readonly string[] = REAL.map((t) => t.id);

/** The ovals raced all the way round: every one once in a speedway championship, which ends at the finale. */
export const SPEEDWAYS: readonly string[] = REAL_TRACKS.filter((id) => id.endsWith('-oval'));
export const SPEEDWAY_FINALE = 'indianapolis-oval';

/** Stock cars race on the ovals only. */
export const mayRace = (cars: CarType, trackId: string): boolean => cars !== 'stock' || SPEEDWAYS.includes(trackId);

/** In the order the lobby lists them: the test circuit, then the real ones by name. */
export const TRACKS: readonly TrackDef[] = [
  testCircuit as unknown as TrackDef,
  ...REAL.sort((a, b) => a.name.localeCompare(b.name, 'en')),
];

/** Small and quick to prepare, so the server always has it ready. */
export const DEFAULT_TRACK = testCircuit.id;

export const isTrack = (id: string): boolean => TRACKS.some((t) => t.id === id);

/** Cars can only stop where there is one. */
export const hasPitLane = (def: TrackDef): boolean => def.data?.pitBoxes !== undefined;

export function trackDef(id: string): TrackDef {
  const def = TRACKS.find((t) => t.id === id);
  if (!def) throw new Error(`Unknown track '${id}'.`);
  return def;
}
