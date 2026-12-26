/** The circuits with their real pit buildings: how to build them, and the paddock behind. */
import type { Track } from 'race-manager-3d-engine';
import type { Solid } from 'race-manager-3d-engine/director';
import type * as THREE from 'three';
import { BRNO, brnoPits } from './brnoPits';
import { DIJON, dijonPits } from './dijonPits';
import { ENNA, ennaPits } from './ennaPits';
import { HARBOURFRONT, harbourfront } from './hongKongRace';
import { imolaPits, PADDOCK, type OwnPits } from './imolaPits';
import { MARRAKESH, marrakeshRace } from './marrakeshRace';
import { PUNTA, puntaRace } from './puntaRace';
import { TEMPELHOF, tempelhof } from './tempelhofRace';

/** `heightAt` is the ground, if that isn't the track's own. */
export const OWN_PITS: Record<string, OwnPits & { build: (track: Track, heightAt?: (x: number, z: number) => number) => { group: THREE.Group; solids: Solid[] } }> = {
  imola: { ...PADDOCK, build: imolaPits },
  berlin: { ...TEMPELHOF, build: tempelhof },
  'berlin-clockwise': { ...TEMPELHOF, build: tempelhof },
  brno: { ...BRNO, build: brnoPits },
  dijon: { ...DIJON, build: dijonPits },
  'hong-kong': { ...HARBOURFRONT, build: harbourfront },
  marrakesh: { ...MARRAKESH, build: marrakeshRace },
  'punta-del-este': { ...PUNTA, build: puntaRace },
  'enna-pergusa': { ...ENNA, build: ennaPits },
};
