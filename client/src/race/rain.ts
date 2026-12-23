/**
 * Falling rain, from RallyX Manager: streaks in a box that travels with the camera, in one draw
 * call. The graphics card moves them. It runs on race time.
 */
import * as THREE from 'three';

const DROPS = 4500;
/** Size of the box (m), centred a little ahead of the camera. */
const BOX = new THREE.Vector3(44, 26, 44);
/** How the rain falls (m/s): a bit of wind. */
const FALL = new THREE.Vector3(1.6, -17, 0.9);
/** How clearly the drops show when it pours. */
const STRENGTH = 0.4;

const VERT = /* glsl */ `
attribute vec3 corner;
uniform vec3 box; uniform vec3 fall; uniform vec3 centre; uniform vec3 streak; uniform float time; uniform float amount;
varying float vAlpha;
void main() {
  vec3 p = mod( position * box + fall * time - centre, box ) - 0.5 * box + centre;
  vec3 along = streak * ( 0.75 + 0.5 * fract( corner.z * 7.0 ) );
  vec3 side = normalize( cross( along, p - cameraPosition ) );
  float d = length( p - cameraPosition );
  // At least about a pixel wide, or far drops would flicker.
  p += along * corner.y + side * corner.x * max( 0.007, d * 0.0009 );
  // None right on the lens, and the box's edge doesn't show. In light rain, fewer drops.
  vAlpha = smoothstep( 0.8, 3.5, d ) * ( 1.0 - smoothstep( 14.0, 23.0, d ) ) * step( corner.z, amount );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;
const FRAG = /* glsl */ `
uniform vec3 colour; uniform float strength; varying float vAlpha;
void main() { gl_FragColor = vec4( colour, vAlpha * strength ); }`;

/** Seconds of race time, for the drops and the rings they make in puddles. */
export const rainClock = { value: 0 };

export class Rain {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;
  private readonly last = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private readonly step = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();

  constructor() {
    const at = new Float32Array(DROPS * 12);
    const corner = new Float32Array(DROPS * 12);
    const index: number[] = [];
    for (let i = 0; i < DROPS; i++) {
      const p = [Math.random(), Math.random(), Math.random()];
      const drop = Math.random();
      for (let k = 0; k < 4; k++) {
        at.set(p, i * 12 + k * 3);
        corner.set([k % 2 ? 1 : -1, k < 2 ? 0 : 1, drop], i * 12 + k * 3);
      }
      const v = i * 4;
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geometry.setAttribute('corner', new THREE.BufferAttribute(corner, 3));
    geometry.setIndex(index);
    this.uniforms = {
      box: { value: BOX },
      fall: { value: FALL },
      centre: { value: new THREE.Vector3() },
      streak: { value: new THREE.Vector3() },
      time: rainClock,
      colour: { value: new THREE.Color('#dfe7ee') },
      strength: { value: STRENGTH },
      amount: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.object = new THREE.Mesh(geometry, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 3;
  }

  /** Call once the camera is in place. `amount`: how hard it rains, 0 to 1. `dt`: race time since the last picture. */
  update(amount: number, dt: number, camera: THREE.Camera): void {
    const { centre, streak, time } = this.uniforms;
    this.object.visible = amount > 0;
    this.uniforms.amount.value = amount;
    // Kept small for the graphics card's sake. The drops jump once every ten minutes.
    time.value = (time.value + dt) % 600;
    camera.getWorldDirection(this.ahead);
    centre.value.copy(camera.position).addScaledVector(this.ahead, 12);
    if (dt > 0) {
      this.step.copy(camera.position).sub(this.last);
      // Further than a camera moves in a picture: a cut.
      const cut = this.step.length() > 6;
      this.step.divideScalar(dt);
      if (cut || this.step.length() > 95) this.speed.set(0, 0, 0);
      else this.speed.lerp(this.step, 0.3);
    }
    this.last.copy(camera.position);
    // A streak is how far a drop moves across the picture while the shutter is open.
    streak.value.copy(FALL).addScaledVector(this.speed, -0.6).multiplyScalar(-0.032);
  }

  dispose(): void {
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
