/// <reference types="vite/client" />
/** Which livery a car wears, and how to put it on. The list is liveries.json; see README.md. */
import { type Livery, type NumberStyle, type RaceCar } from 'race-manager-3d-engine/render';
import type { Material, Mesh } from 'three';
import file from './liveries.json';

export interface LiveryEntry {
  id: string;
  /** A PNG in this folder, painted on the template. */
  image?: string;
  /** Whose cars wear it. */
  team?: string;
  /** Only this one of the team's cars, from 1. Without a seat it is the team's standard livery. */
  seat?: number;
  /** What shows through transparent parts. Default: the team's own two colours. */
  paint?: string;
  paint2?: string;
  number?: NumberStyle;
}

export const LIVERIES = (file as { liveries: LiveryEntry[] }).liveries;

/** The number goes straight on the paint unless a livery asks for a plate. */
const PLAIN_NUMBER: NumberStyle = { plate: 'none' };

/** The entry for a car: the one for its seat, or else its team's. It never depends on who drives. */
export function findLivery(
  car: { teamId: string; seat: number },
  entries: readonly LiveryEntry[] = LIVERIES,
): LiveryEntry | undefined {
  const ofTeam = entries.filter((l) => l.team === car.teamId);
  return ofTeam.find((l) => l.seat === car.seat) ?? ofTeam.find((l) => !l.seat);
}

const images = import.meta.glob<string>('./*.png', { eager: true, query: '?url', import: 'default' });

/** An entry and the team's colours, as the engine wants them. Without an entry: just the team's colours. */
export function toLivery(entry: LiveryEntry | undefined, [colour1, colour2]: readonly [string, string]): Livery {
  const image = entry?.image ? images[`./${entry.image}`] : undefined;
  if (entry?.image && !image) console.warn(`Livery ${entry.id}: liveries/${entry.image} not found, using the team's colours`);
  return {
    image: image ?? null,
    paint: entry?.paint ?? colour1,
    paint2: entry?.paint2 ?? colour2,
    number: entry?.number ?? PLAIN_NUMBER,
  };
}

/** What a model can say about where its paint comes from: the attribute, and what the engine's shader takes in its place. */
const PAINT_FROM = {
  // The open-wheel cars.
  _paint: 'vLiveryPos = position;',
  // The wheels of the stock cars.
  _livery: 'vLiveryPos = position;',
  _liverynormal: 'vLiveryNormal = normal;',
} as const;

/**
 * Take the paint from where the model says, instead of from where each point is. Where a car is slimmer than the
 * one on the template, what is painted there moves along with its side. And wheels turn, so they can't go by where they are.
 */
function followPaint(car: RaceCar): void {
  const materials = new Map<Material, (keyof typeof PAINT_FROM)[]>();
  car.car.root.traverse((o) => {
    const { geometry, material } = o as Partial<Mesh>;
    const said = (Object.keys(PAINT_FROM) as (keyof typeof PAINT_FROM)[]).filter((name) => geometry?.hasAttribute(name));
    if (said.length > 0) for (const m of [material!].flat()) materials.set(m, said);
  });
  for (const [material, said] of materials) {
    if (material.userData.followsPaint) continue;
    material.userData.followsPaint = true;
    const { onBeforeCompile } = material;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(material, shader, renderer);
      for (const name of said) {
        const from = PAINT_FROM[name];
        if (!shader.vertexShader.includes(from)) console.warn("The engine's livery shader has changed: some liveries sit a little off.");
        shader.vertexShader = `attribute vec3 ${name};\n${shader.vertexShader.replace(from, `${from.split('=')[0]}= ${name};`)}`;
      }
    };
    material.customProgramCacheKey = () => `${key} from ${said.join()}`;
  }
}

/**
 * Put a livery on a car. Without an image the car shows its own two-colour design,
 * which the engine's `applyLivery` would cover with a generated one.
 */
export async function wearLivery(car: RaceCar, livery: Livery, number: number | string): Promise<void> {
  followPaint(car);
  car.setNumber(number, livery.number ?? PLAIN_NUMBER);
  if (livery.image) return car.applyLivery(livery);
  car.setColours(livery.paint, livery.paint2);
  car.setLiveryTexture(null);
}
