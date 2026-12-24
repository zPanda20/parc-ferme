import { readdirSync, readFileSync } from 'node:fs';
import { cloneCar, createLiveryMaterial, panelById, prepareCar } from 'race-manager-3d-engine/render';
import type { RaceCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { type Face, facesOf, reached, share, viewPanel } from '../liveries/build/view';
import { openWheelCar } from '../assets/cars/build/openWheel';
import { drivers, startingTeams, teams } from '../data/teams.json';
import driverIds from '../data/driverIds.json';
import { CHASSIS } from '../shared/carSetup';
import { TEAMS_IN_RACE } from '../shared/protocol';
import { LAYOUT } from '../liveries/layout';
import { CARS, MODEL_FILES } from '../assets/cars/openWheel';
import { findLivery, LIVERIES, toLivery, wearLivery } from '../liveries/liveries';
import before from './liveriesBeforeSeats.json';

const folder = new URL('../liveries/', import.meta.url);

test('every livery in the list has its picture, in the size of the template, and an owner that exists', () => {
  expect(new Set(LIVERIES.map((l) => l.id)).size).toBe(LIVERIES.length);
  const files = readdirSync(folder);
  for (const { image, team, seat } of LIVERIES) {
    if (image) {
      expect(files).toContain(image);
      const png = readFileSync(new URL(image, folder));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([LAYOUT.width, LAYOUT.height]);
    }
    if (team) expect(teams.map((t) => t.id)).toContain(team);
    if (seat) expect(drivers.some((d) => d.team === team && d.seat === seat)).toBe(true);
  }
});

test('every car of every team has a livery of its own, and no two cars share a number', () => {
  const worn = drivers.map((d) => findLivery({ teamId: d.team, seat: d.seat })?.id);
  expect(worn).toEqual(drivers.map((d) => `${d.team}-${d.seat}`));
  expect(new Set(drivers.map((d) => d.number)).size).toBe(drivers.length);
  for (const { id } of teams) expect(drivers.filter((d) => d.team === id).map((d) => d.seat)).toEqual([1, 2]);
});

test('the teams a new room starts with fill a race', () => {
  expect(new Set(startingTeams).size).toBe(TEAMS_IN_RACE);
  for (const id of startingTeams) expect(teams.map((t) => t.id)).toContain(id);
});

test('the template stays as it was when liveries were painted on it', () => {
  // A change here moves every painted livery on the car.
  expect(LAYOUT.pxPerM).toBe(190);
  expect(LAYOUT.panels.map((p) => [p.id, p.x, p.y])).toEqual([
    ['left', 24, 46],
    ['right', 1034, 46],
    ['top', 24, 336],
    ['front', 1034, 336],
    ['rear', 1436, 336],
  ]);
});

test("a seat's livery comes before the team's, and is never another team's", () => {
  const list = [{ id: 'second', team: 'a', seat: 2 }, { id: 'team', team: 'a' }, { id: 'other', team: 'c', seat: 1 }];
  expect(findLivery({ teamId: 'a', seat: 2 }, list)?.id).toBe('second');
  expect(findLivery({ teamId: 'a', seat: 1 }, list)?.id).toBe('team');
  expect(findLivery({ teamId: 'b', seat: 2 }, list)).toBeUndefined();
  expect(findLivery({ teamId: 'c', seat: 2 }, list)).toBeUndefined();
});

/**
 * liveriesBeforeSeats.json is what the game itself said each driver wore, by their old id, just
 * before liveries moved from drivers to seats. It proves that change and nothing else: once a
 * livery, a number or a line-up changes on purpose, delete this test and that file.
 */
test('every car looks exactly as it did when liveries belonged to drivers', () => {
  const now = Object.entries(driverIds).map(([old, id]) => {
    const { team, seat, number: raceNumber } = drivers.find((d) => d.id === id)!;
    const entry = findLivery({ teamId: team, seat })!;
    const livery = toLivery(entry, teams.find((t) => t.id === team)!.colours as [string, string]);
    return [old, { raceNumber, livery: entry.id, ...livery, image: livery.image!.split('/').pop() }];
  });
  expect(now).toHaveLength(drivers.length);
  expect(Object.fromEntries(now)).toEqual(before);
});

test("no driver's id has a team in it", () => {
  expect(new Set(drivers.map((d) => d.id)).size).toBe(drivers.length);
  for (const { id } of drivers) expect(teams.filter((t) => id.includes(t.id))).toEqual([]);
});

test("without a livery a car wears its team's colours", () => {
  expect(toLivery(undefined, ['#111111', '#222222'])).toEqual({ image: null, paint: '#111111', paint2: '#222222', number: { plate: 'none' } });
});

test('a panel shows the face nearest to it, and flat faces take all their paint from one panel', () => {
  const left = panelById(LAYOUT, 'left');
  const wall = (x: number): Face => ({ points: [[x, 0, -1], [x, 0, 1], [x, 1, 0]], normal: [1, 0, 0], material: 'Paint' });
  const { width, face } = viewPanel(LAYOUT, left, [wall(0.2), wall(0.9), wall(0.5)], 1);
  const middle = Math.round((LAYOUT.pxPerM * 0.8)) * width + Math.round(width / 2);
  expect(face[middle]).toBe(1);
  expect(share(LAYOUT, left, [1, 0, 0])).toBeCloseTo(1);
  expect(share(LAYOUT, panelById(LAYOUT, 'top'), [1, 0, 0])).toBe(0);
  expect(reached(LAYOUT, [1, 0, 0])).toBe(true);
  expect(reached(LAYOUT, [0, -1, 0])).toBe(false);
});

test.each(CHASSIS)('nothing painted sticks out of a panel on a %s car', (chassis) => {
  for (const { points } of facesOf(openWheelCar(chassis, 'near')).filter((f) => f.material.startsWith('Paint'))) {
    for (const panel of LAYOUT.panels) {
      for (const p of points) {
        const u = p.reduce((sum, v, i) => sum + v * panel.uAxis[i]!, 0) - panel.u0;
        const v = p.reduce((sum, c, i) => sum + c * panel.vAxis[i]!, 0) - panel.v0;
        expect(u >= 0 && u <= panel.widthM && v >= 0 && v <= panel.heightM).toBe(true);
      }
    }
  }
});

test.each(CHASSIS)('on a %s car the engine takes the paint from where the model says', async (chassis) => {
  const file = readFileSync(new URL(`../assets/cars/${MODEL_FILES[chassis]}.glb`, import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer, '');
  const template = prepareCar(scene, { ...CARS[chassis], layout: LAYOUT });
  const materials = Object.fromEntries(Object.entries(template.liveryMaterials).map(([name, m]) => [name, createLiveryMaterial(m, LAYOUT)]));
  // As much of a RaceCar as this needs: the number plates only work in a browser.
  const car = { car: cloneCar(template, materials), setNumber() {}, setColours() {}, setLiveryTexture() {} } as unknown as RaceCar;
  for (let twice = 0; twice < 2; twice++) await wearLivery(car, toLivery(undefined, ['#111111', '#222222']), 7);
  for (const material of Object.values(materials)) {
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    // If this fails after an engine update: its livery shader has changed, and followPaint() in liveries.ts has to change with it.
    expect(shader.vertexShader.split('vLiveryPos = _paint;').length - 1).toBe(chassis === 'low-downforce' ? 1 : 0);
    expect(shader.vertexShader.split('attribute vec3 _paint;').length - 1).toBe(chassis === 'low-downforce' ? 1 : 0);
  }
});
