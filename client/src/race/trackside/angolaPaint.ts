/** Paints the boards of angola.ts: the Cuca bar's sign and walls, the flag, the cloth on the walls and the sable antelope. Apart from angola.ts, which also runs where there is no page to draw on. */
import * as THREE from 'three';

const FONT = '"Archivo Variable", "Helvetica Neue", Arial, sans-serif';
const BAR_YELLOW = '#f4b81a';
const MAROON = '#7c1a1c';
const BROWN = '#4a2417';
const FLAG_RED = '#cc092f';
const FLAG_YELLOW = '#ffcb00';

type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;


function texture(w: number, h: number, paint: Paint, repeat = 1): THREE.Texture | null {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const ink = canvas.getContext('2d');
  if (!ink) return null;
  paint(ink, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat !== 1) {
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.set(repeat, 1);
  }
  return map;
}

// --- The Cuca label, as in RallyX Manager ---------------------------------------------------------------------------

/** The white gull of the label, `r` px from its middle to a wing tip. */
function gull(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  g.moveTo(x - r, y - r * 0.5);
  g.bezierCurveTo(x - r * 0.55, y - r * 0.5, x - r * 0.2, y - r * 0.25, x + r * 0.02, y + r * 0.12);
  g.bezierCurveTo(x + r * 0.3, y - r * 0.12, x + r * 0.62, y - r * 0.2, x + r, y - r * 0.06);
  g.bezierCurveTo(x + r * 0.7, y - r * 0.02, x + r * 0.45, y + r * 0.12, x + r * 0.26, y + r * 0.36);
  g.bezierCurveTo(x + r * 0.12, y + r * 0.5, x - r * 0.12, y + r * 0.5, x - r * 0.26, y + r * 0.42);
  g.bezierCurveTo(x - r * 0.2, y + r * 0.36, x - r * 0.18, y + r * 0.3, x - r * 0.22, y + r * 0.22);
  g.bezierCurveTo(x - r * 0.42, y - r * 0.12, x - r * 0.66, y - r * 0.32, x - r, y - r * 0.5);
  g.fillStyle = '#fbf8ee';
  g.fill();
}

/** A maroon oval with a gold line, the name in script and the gull above it. `r` is half its width in px. */
function cucaLabel(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const oval = (f: number) => {
    g.beginPath();
    g.ellipse(x, y, r * f, r * 0.78 * f, 0, 0, Math.PI * 2);
  };
  oval(1);
  g.fillStyle = MAROON;
  g.fill();
  oval(0.93);
  g.lineWidth = r * 0.03;
  g.strokeStyle = '#e9b949';
  g.stroke();
  // The script, stroke by stroke, so that it looks the same on every computer.
  g.save();
  g.translate(x - r * 0.04, y + r * 0.12);
  g.scale(r, r);
  g.transform(1, 0, -0.14, 1, 0, 0);
  g.strokeStyle = '#f6e3b4';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 0.095;
  g.beginPath();
  g.moveTo(-0.2, -0.29);
  g.bezierCurveTo(-0.28, -0.46, -0.72, -0.34, -0.7, 0.02);
  g.bezierCurveTo(-0.68, 0.32, -0.36, 0.28, -0.24, 0.1);
  g.stroke();
  g.lineWidth = 0.08;
  g.beginPath();
  g.moveTo(-0.24, -0.08);
  g.bezierCurveTo(-0.3, 0.16, -0.2, 0.24, -0.1, 0.12);
  g.lineTo(-0.02, -0.08);
  g.bezierCurveTo(-0.08, 0.12, -0.02, 0.24, 0.08, 0.13);
  g.stroke();
  g.beginPath();
  g.moveTo(0.33, -0.04);
  g.bezierCurveTo(0.24, -0.14, 0.1, -0.02, 0.12, 0.1);
  g.bezierCurveTo(0.14, 0.24, 0.3, 0.2, 0.38, 0.1);
  g.stroke();
  g.beginPath();
  g.moveTo(0.68, -0.05);
  g.bezierCurveTo(0.54, -0.16, 0.42, 0, 0.43, 0.1);
  g.bezierCurveTo(0.45, 0.24, 0.6, 0.16, 0.68, -0.05);
  g.bezierCurveTo(0.62, 0.12, 0.68, 0.24, 0.8, 0.12);
  g.stroke();
  g.restore();
  gull(g, x + r * 0.16, y - r * 0.36, r * 0.26);
  g.fillStyle = '#f6e3b4';
  g.font = `700 ${r * 0.13}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('CERVEJA', x, y + r * 0.52);
}

/** "SOMOS Cuca", as painted on the wall, `reps` times over. */
const somos = (reps: number) =>
  texture(1024 * reps, 160, (g, w, h) => {
    g.fillStyle = BAR_YELLOW;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < reps; i++) {
      const x = i * 1024;
      g.fillStyle = BROWN;
      g.font = `900 122px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('SOMOS', x + 330, h * 0.54, 460);
      cucaLabel(g, x + 760, h * 0.5, 96);
    }
  });

/** Samakaka, the cloth of the south of Angola: rows of diamonds and zigzags in red, black, yellow and white. */
const samakaka = () =>
  texture(512, 128, (g, w, h) => {
    g.fillStyle = '#c4161c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#17130f';
    g.fillRect(0, 0, w, 14);
    g.fillRect(0, h - 14, w, 14);
    g.fillStyle = '#f6c21a';
    g.fillRect(0, 14, w, 6);
    g.fillRect(0, h - 20, w, 6);
    const diamond = (x: number, r: number, colour: string) => {
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(x, h / 2 - r);
      g.lineTo(x + r, h / 2);
      g.lineTo(x, h / 2 + r);
      g.lineTo(x - r, h / 2);
      g.fill();
    };
    for (let x = 32; x < w; x += 64) {
      diamond(x, 42, '#17130f');
      diamond(x, 32, '#f3efe4');
      diamond(x, 22, '#f6c21a');
      diamond(x, 12, '#c4161c');
      g.fillStyle = '#f3efe4';
      g.beginPath();
      g.moveTo(x + 32, h / 2 - 16);
      g.lineTo(x + 42, h / 2);
      g.lineTo(x + 32, h / 2 + 16);
      g.lineTo(x + 22, h / 2);
      g.fill();
    }
  });

/** The flag: red over black, with half a cog, a machete and a star in yellow. */
const flag = () =>
  texture(384, 256, (g, w, h) => {
    g.fillStyle = FLAG_RED;
    g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#0c0c0c';
    g.fillRect(0, h / 2, w, h / 2);
    g.strokeStyle = FLAG_YELLOW;
    g.fillStyle = FLAG_YELLOW;
    g.lineWidth = 13;
    g.setLineDash([11, 8]);
    g.beginPath();
    g.arc(w / 2 - 8, h / 2, 56, -Math.PI * 0.55, Math.PI * 0.62);
    g.stroke();
    g.setLineDash([]);
    g.lineWidth = 6;
    g.beginPath();
    g.arc(w / 2 - 8, h / 2, 47, -Math.PI * 0.55, Math.PI * 0.62);
    g.stroke();
    // The machete, from the lower left up across the cog.
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(w / 2 - 62, h / 2 + 58);
    g.lineTo(w / 2 + 44, h / 2 - 22);
    g.stroke();
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 9 : 22;
      g.lineTo(w / 2 - 4 + Math.cos(a) * r, h / 2 - 20 + Math.sin(a) * r);
    }
    g.fill();
  });

/** The giant sable antelope, the palanca negra gigante, from the side: with a white face and belly and horns that sweep back in an arc. Gilded, because black steel can't be seen before the black rocks. */
const palanca = () =>
  texture(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    g.fillStyle = '#e3a81f';
    g.strokeStyle = '#e3a81f';
    g.lineJoin = 'round';
    // Body, neck and head; it looks to the left.
    g.beginPath();
    g.moveTo(150, 250);
    g.bezierCurveTo(200, 222, 300, 226, 400, 240);
    g.bezierCurveTo(432, 250, 440, 300, 428, 340);
    g.lineTo(436, 470);
    g.lineTo(414, 470);
    g.lineTo(398, 362);
    g.bezierCurveTo(350, 372, 290, 372, 236, 356);
    g.lineTo(226, 470);
    g.lineTo(204, 470);
    g.lineTo(196, 350);
    g.bezierCurveTo(170, 330, 160, 300, 158, 276);
    g.lineTo(120, 214);
    g.lineTo(84, 232);
    g.lineTo(60, 226);
    g.lineTo(98, 176);
    g.lineTo(128, 160);
    g.lineTo(168, 196);
    g.closePath();
    g.fill();
    // The other two legs, the tail and the mane.
    for (const [x0, x1] of [[262, 268], [372, 366]] as const) {
      g.beginPath();
      g.moveTo(x0 - 10, 350);
      g.lineTo(x1 - 8, 470);
      g.lineTo(x1 + 10, 470);
      g.lineTo(x0 + 12, 350);
      g.fill();
    }
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(430, 262);
    g.quadraticCurveTo(462, 300, 452, 372);
    g.stroke();
    // Horns: two long arcs back over the shoulders.
    g.lineWidth = 11;
    g.lineCap = 'round';
    for (const shift of [0, 16]) {
      g.beginPath();
      g.moveTo(124 + shift, 162);
      g.bezierCurveTo(150 + shift, 40, 290 + shift, 20, 356 + shift, 150);
      g.stroke();
    }
    // Ear, white face stripe and belly.
    g.beginPath();
    g.moveTo(140, 168);
    g.lineTo(176, 150);
    g.lineTo(160, 186);
    g.fill();
    g.fillStyle = '#f3efe4';
    g.beginPath();
    g.moveTo(74, 222);
    g.lineTo(104, 184);
    g.lineTo(116, 190);
    g.lineTo(92, 226);
    g.fill();
    g.beginPath();
    g.moveTo(236, 352);
    g.bezierCurveTo(290, 366, 350, 366, 398, 358);
    g.bezierCurveTo(350, 344, 290, 342, 236, 352);
    g.fill();
  });

const sign = () =>
  texture(2048, 180, (c, w, h) => {
        c.fillStyle = '#f7cf2c';
        c.fillRect(0, 0, w, h);
        cucaLabel(c, 165, h / 2, 106);
        cucaLabel(c, w - 165, h / 2, 106);
        gull(c, 470, h * 0.52, 92);
        gull(c, w - 470, h * 0.52, 92);
        c.fillStyle = '#2b211b';
        c.font = `800 128px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('VIP LOUNGE', w / 2, h * 0.55, 800);
      });

export function paintAngola(scene: THREE.Object3D): void {
  const painters: Record<string, () => THREE.Texture | null> = { CucaWall: () => somos(2), CucaWallSide: () => somos(1), CucaSign: sign, AngolaFlag: flag, Palanca: palanca, Samakaka: samakaka };
  for (const [name, paint] of Object.entries(painters)) {
    const meshes = scene.getObjectsByProperty('name', name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
    if (meshes.length === 0) continue;
    const map = paint();
    if (!map) continue;
    for (const { material } of meshes) {
      material.map = map;
      material.color.set('#ffffff');
      material.needsUpdate = true;
    }
  }
}
