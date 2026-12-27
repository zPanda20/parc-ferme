/** The stock cars and their liveries, as they came from the livery garage: see README.md. */
import type { BigNumberStyle } from './garage/bigNumbers';
import list from './cars.json';

type Vec3 = [number, number, number];

export interface StockLivery {
  /** The painting: `paintings/<id>.webp`. */
  id: string;
  /** The team. */
  name: string;
  /** The number it races with. */
  race: string;
  /** How that number is drawn. */
  number: BigNumberStyle;
  /** The car's two colours under the painting. */
  colours: [string, string];
  /** Worn now and then in place of the one with the same number that hasn't got this. */
  oneOff?: 'now and then' | 'often';
}

export interface GarageCar {
  id: string;
  name: string;
  /** The maker's badge on the nose and on the tail. */
  badge: { center: Vec3; normal: Vec3; width: number; height: number }[];
  liveries: StockLivery[];
}

export const STOCK_CARS = list as unknown as GarageCar[];
