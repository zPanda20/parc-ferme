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
/** The emblem of Angola's flag, half a cog, a machete and a star, as the outlines of the flag's public drawing, 900 by 600. */
const EMBLEM = [
  'M390.858 205.797h36.644l11.112-34.537 11.41 34.537h36.64l-29.433 21.926 11.409 35.135-30.026-21.324-29.731 21.324 11.41-35.135z',
  'M524.801 394.706l-28.827-22.53c29.127-23.724 48.052-60.064 48.052-100.605 0-61.866-44.144-113.824-102.411-126.137l4.504-21.025c8.11 1.803 17.624 5.217 25.432 7.916l7.51-12.608c8.1 3.9 17.118 7.803 24.621 12.608l-5.703 13.518c7.51 4.808 16.575 12.251 21.616 18.112l11.277-8.809c6.008 6.604 13.218 13.507 18.323 20.721l-10.211 10.512c6.594 9.68 9.143 14.135 14.004 25.287l14.327-3.36c2.706 8.408 6.814 18.702 8.32 27.408l-13.566 5.332c1.62 6.766 3.718 18.584 3.583 28.525-.011.598-.056 1.276-.056 1.878l14.167 2.021c-.6 8.712-.897 18.625-2.704 27.333h-14.714c-2.1 9.005-4.81 20.02-8.11 28.425l12.308 7.213c-3.901 7.805-7.8 17.117-12.908 24.626l-13.514-5.703c-5.11 7.505-10.81 14.71-17.118 21.321l8.706 11.41c-2.398 2.1-4.502 4.205-6.908 6.61m-63.362-2.704l21.772 13.12c-2.03 1.857-8.112 5.006-9.724 5.644l3.56 13.666c-8.407 2.708-17.42 6.608-26.724 8.412l-5.405-13.513c-8.71 1.8-17.416 3-26.427 3l-1.807 14.114c-8.406-.598-18.617 0-27.928-2.102v-14.11c-8.411-1.506-16.519-3.606-24.324-6.312l-6.91 12.322c-7.207-3.01-16.816-6.615-24.628-11.416l5.108-13.514c-6.31-3.307-12.015-7.509-17.42-11.72l13.515-17.118c22.226 17.722 50.153 28.228 80.787 28.228 16.221 0 32.132-2.697 46.555-8.7',
  'M552.192 426.811L408.462 317.43l-1.31 1.866 143.36 109.573-8.509 10.647-139.753-89.64c-37.839-23.726-36.337-42.344-28.528-62.466l6.608-16.217c3.605 21.023 25.223 36.944 47.748 54.658l126.914 97.497zm36.084 32.6a2.23 2.23 0 0 1-2.23-2.238 2.23 2.23 0 0 1 2.23-2.232c1.237 0 2.24 1 2.24 2.232a2.238 2.238 0 0 1-2.24 2.239m-8.59-6.308a2.24 2.24 0 0 1-2.237-2.235 2.236 2.236 0 1 1 2.237 2.235m-8.79-7.006c-1.232 0-2.236-1-2.236-2.231a2.236 2.236 0 0 1 4.47 0c0 1.231-1 2.231-2.234 2.231m29.554 12.4l-43.065-33.365-12.514 16.127 37.41 26.235c3.005 2.1 3.3 11.718 14.407 13.222 4.513.596 7.508-2.71 7.508-2.71 4.84-5.892 3.521-14.003-3.746-19.51',
];

/** The flag of Angola, three by two: red over black, the emblem in the middle. */
const flag = () =>
  texture(450, 300, (g, w, h) => {
    g.fillStyle = '#0a0a0a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = FLAG_RED;
    g.fillRect(0, 0, w, h / 2);
    g.save();
    g.scale(w / 900, h / 600);
    g.fillStyle = FLAG_YELLOW;
    for (const d of EMBLEM) g.fill(new Path2D(d), 'evenodd');
    g.restore();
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
