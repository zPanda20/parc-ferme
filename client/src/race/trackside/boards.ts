/** Paints the sponsor boards of a street circuit. Apart from street.ts, which also runs where there is no page to draw on. */
import * as THREE from 'three';
import { BOARDS, NAMES } from './boardNames';

/**
 * One board after another, from the top down, as street.ts lays them on the walls.
 * @param towns what the boards with the names of the town and its coast say somewhere else
 * @param banners two colours that all boards take turns in, with white letters
 */
export function paintBoards(scene: THREE.Object3D, towns?: readonly [string, string], banners?: readonly [string, string]): void {
  const meshes = scene.getObjectsByProperty('name', BOARDS) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
  if (meshes.length === 0) return;
  const [wide, high] = [1024, 128];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [wide, high * NAMES.length];
  const ink = canvas.getContext('2d')!;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  NAMES.forEach(([usual, paint, colour], i) => {
    const name = (i === 0 && towns?.[0]) || (i === NAMES.length - 1 && towns?.[1]) || usual;
    ink.fillStyle = banners?.[i % 2] ?? paint;
    ink.fillRect(0, i * high, wide, high);
    ink.fillStyle = banners ? '#ffffff' : colour;
    ink.font = 'italic 900 92px "Archivo Variable", Arial, sans-serif';
    ink.fillText(name, wide / 2, (i + 0.54) * high, wide * 0.9);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  for (const { material } of meshes) material.map = map;
}
