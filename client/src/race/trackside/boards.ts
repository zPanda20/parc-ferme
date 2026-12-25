/** Paints the sponsor boards of a street circuit. Apart from street.ts, which also runs where there is no page to draw on. */
import * as THREE from 'three';
import { BOARDS, NAMES } from './boardNames';

/** One board after another, from the top down, as street.ts lays them on the walls. */
export function paintBoards(scene: THREE.Object3D): void {
  const mesh = scene.getObjectByName(BOARDS) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
  if (!mesh) return;
  const [wide, high] = [1024, 128];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [wide, high * NAMES.length];
  const ink = canvas.getContext('2d')!;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  NAMES.forEach(([name, paint, colour], i) => {
    ink.fillStyle = paint;
    ink.fillRect(0, i * high, wide, high);
    ink.fillStyle = colour;
    ink.font = 'italic 900 92px "Archivo Variable", Arial, sans-serif';
    ink.fillText(name, wide / 2, (i + 0.54) * high, wide * 0.9);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  mesh.material.map = map;
}
