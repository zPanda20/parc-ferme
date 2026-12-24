/**
 * Writes what the livery garage (zPanda20/livery-garage) shows of this game: `garage.json`, with the
 * cars, teams and liveries and where their files are, and a small picture of every livery in `garage/`.
 * `npm run build:pages` runs it, so they are published with the game and always up to date.
 *
 *   npx tsx liveries/build/garage.ts [folder]     (default: dist/client)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CARS, LIVERY_BOX, MODEL_FILES } from '../../assets/cars/openWheel';
import { drivers, teams } from '../../data/teams.json';
import { CHASSIS } from '../../shared/carSetup';
import { LAYOUT } from '../layout';
import list from '../liveries.json';
import { HEIGHT, pictureOf, WIDTH } from './garagePicture';

interface Entry {
  id: string;
  image?: string;
  team?: string;
  seat?: number;
  paint?: string;
  paint2?: string;
  number?: { plate?: string; color?: string };
}
const root = resolve(import.meta.dirname, '../..');
/** Where the model says each corner takes its paint from: see `paintOut` in assets/cars/build/shapes.ts. */
const paintFrom = { position: '_paint' };

export const garage = {
  format: 1,
  game: { id: 'parc-ferme', name: 'Parc Fermé' },
  /** The cars and paintings are read from the repository, as it was when this was published. */
  files: `https://raw.githubusercontent.com/zPanda20/parc-ferme/${process.env.GITHUB_SHA ?? 'main'}/`,
  template: LIVERY_BOX,
  // Any team can choose either chassis, so teams have no car of their own here.
  cars: CHASSIS.map((id) => ({
    id,
    name: `Open-wheel, ${id.replace('-', ' ')}`,
    file: `assets/cars/${MODEL_FILES[id]}.glb`,
    paintFrom,
    livery: CARS[id].livery,
    plates: CARS[id].plates,
    lamps: CARS[id].lamps,
  })),
  teams: teams.map(({ id, name, colours }) => ({ id, name, colours })),
  liveries: (list.liveries as Entry[]).flatMap(({ id, image, team: teamId, seat, paint, paint2, number }) => {
    const team = teams.find((t) => t.id === teamId);
    if (!team || !image) return [];
    return {
      id,
      team: team.id,
      seat,
      image: `liveries/${image}`,
      picture: `garage/${id}.webp`,
      paint: paint ?? team.colours[0]!,
      paint2: paint2 ?? team.colours[1]!,
      number: { value: String(drivers.find((d) => d.team === team.id && d.seat === (seat ?? 1))?.number ?? ''), plate: 'none', ...number },
    };
  }),
};

async function write(folder: string): Promise<void> {
  mkdirSync(join(folder, 'garage'), { recursive: true });
  const car = garage.cars[0]!;
  const file = readFileSync(join(root, car.file));
  const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  const draw = pictureOf(scene, { template: LAYOUT, livery: car.livery, paintFrom });
  const canvas = createCanvas(LAYOUT.width, LAYOUT.height);
  const ctx = canvas.getContext('2d');
  const small = createCanvas(WIDTH, HEIGHT);
  const smallCtx = small.getContext('2d');
  for (const { image, picture, paint, paint2 } of garage.liveries) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(await loadImage(join(root, image)), 0, 0, canvas.width, canvas.height);
    const data = smallCtx.createImageData(WIDTH, HEIGHT);
    data.data.set(draw(ctx.getImageData(0, 0, canvas.width, canvas.height).data, paint, paint2));
    smallCtx.putImageData(data, 0, 0);
    writeFileSync(join(folder, picture), await small.encode('webp', 85));
  }
  writeFileSync(join(folder, 'garage.json'), JSON.stringify(garage));
  console.log(`garage.json: ${garage.cars.length} cars, ${garage.teams.length} teams, ${garage.liveries.length} liveries`);
}

if (process.argv[1] === import.meta.filename) await write(resolve(process.argv[2] ?? join(root, 'dist/client')));
