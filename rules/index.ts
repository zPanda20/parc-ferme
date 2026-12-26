/** The rules for each kind of car. */
import type { RulesPlugin } from 'race-manager-3d-engine';
import type { CarType } from '../shared/carSetup';
import { openWheel } from './openwheel';
import { stockCar } from './stock';

const RULES: Record<CarType, RulesPlugin> = { 'open-wheel': openWheel, stock: stockCar };

export const rulesFor = (cars: CarType = 'open-wheel'): RulesPlugin => RULES[cars];
