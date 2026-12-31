/**
 * What rain does to the picture: a grey sky, less light and nearer haze, darker ground, a road that
 * shines and holds puddles, and falling drops. All of it can change during a race. The look and the
 * road's shader come from RallyX Manager, where the weather stays the same.
 */
import { Effects, type Stage } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { Rain, rainClock } from './rain';
import type { EveningSky } from './trackside/sunset';

const GREY = new THREE.Color('#8f9aa4');
/** The sun, and the haze (m), when it pours. */
const SUN_IN_RAIN = 1.1;
const HAZE_IN_RAIN: [near: number, far: number] = [90, 1350];
/** What is left of the brightness of the road and of everything else once soaked. */
const WET_ROAD = 0.5;
const WET_GROUND = 0.85;
/** Drops fall around the camera only when it is lower than this above the ground (m). */
const RAIN_BELOW = 250;
/** Seconds in which the picture follows a change. */
const FOLLOW = 2;

const NOISE = /* glsl */ `
float rxHash( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float rxNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rxHash( i ), rxHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( rxHash( i + vec2( 0.0, 1.0 ) ), rxHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
`;

/** Shared by every road: there is one weather at a time. */
const road = {
  skyLow: { value: new THREE.Color() },
  skyHigh: { value: new THREE.Color() },
  rainClock,
  /** Water on the road, and how hard it rains. */
  water: { value: 0 },
  raining: { value: 0 },
  /** 1 where the cars have dried the middle of the road, 0 when it is wet all over. */
  dryLine: { value: 0 },
};

/** Lets a road of the engine's track model get wet. Dry, it looks as it did. */
export function canGetWet(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>): void {
  // 0 in the middle of the road to 1 at its edges. The engine lays four squares across it, of two triangles each.
  const across = Float32Array.from({ length: mesh.geometry.attributes.position!.count }, (_, i) => {
    const square = Math.floor(i / 6) % 4;
    const right = [1, 4, 5].includes(i % 6) ? 1 : 0;
    return Math.abs((square + right) / 2 - 1);
  });
  mesh.geometry.setAttribute('across', new THREE.BufferAttribute(across, 1));
  mesh.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, road);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float across; varying float vAcross; varying vec3 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAcross = across; vRoad = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vAcross; varying vec3 vRoad;
uniform vec3 skyLow; uniform vec3 skyHigh; uniform float rainClock; uniform float water; uniform float raining; uniform float dryLine;
${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float rxWet = 0.0; float rxPuddle = 0.0;
if ( water > 0.0 ) {
  float rxPatch = 0.65 * rxNoise( vRoad.xz * 0.16 ) + 0.35 * rxNoise( vRoad.xz * 0.55 );
  float film = smoothstep( 0.0, 0.35, water );
  // Dried by the cars in the middle, still wet at the edges, with ragged borders.
  rxWet = film * ( 1.0 - dryLine * ( 1.0 - smoothstep( 0.35, 0.95, vAcross * 0.75 + rxPatch * 0.55 ) ) );
  float puddles = 0.45 * water;
  rxPuddle = smoothstep( 1.0 - puddles, 1.1 - puddles, rxPatch + 0.12 * vAcross ) * rxWet;
  diffuseColor.rgb *= mix( mix( 1.0, ${WET_ROAD.toFixed(2)}, rxWet ), 0.3, rxPuddle );
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if ( rxWet > 0.0 ) {
  vec3 toEye = normalize( cameraPosition - vRoad );
  vec3 up = vec3( 0.0, 1.0, 0.0 );
  // The road's grain breaks the shine up; rain rings ruffle the puddles. Both fade with distance.
  float near = 1.0 - smoothstep( 15.0, 70.0, length( cameraPosition - vRoad ) );
  vec2 grain = vec2( rxNoise( vRoad.xz * 9.0 ), rxNoise( vRoad.zx * 9.0 + 31.0 ) ) - 0.5;
  up.xz += grain * 0.22 * near * ( 1.0 - rxPuddle );
  if ( raining > 0.0 && near > 0.0 ) {
    vec2 cell = floor( vRoad.xz * 2.2 );
    float r = rxHash( cell );
    float age = fract( rainClock * 1.7 + r );
    vec2 q = fract( vRoad.xz * 2.2 ) - 0.5 - 0.25 * ( vec2( r, rxHash( cell + 9.0 ) ) - 0.5 );
    float d = length( q );
    up.xz += normalize( q + 1e-4 ) * sin( ( d - age * 0.42 ) * 38.0 ) * smoothstep( 0.09, 0.0, abs( d - age * 0.42 ) ) * ( 1.0 - age ) * 0.4 * raining * near * ( 0.35 + 0.65 * rxPuddle );
  }
  up = normalize( up );
  vec3 bounce = reflect( -toEye, up );
  vec3 sky = mix( skyLow, skyHigh, smoothstep( 0.0, 0.65, bounce.y ) );
  float grazing = pow( 1.0 - clamp( dot( toEye, up ), 0.0, 1.0 ), 3.0 );
  outgoingLight = mix( outgoingLight, sky, rxWet * mix( 0.06 + 0.6 * grazing, 0.3 + 0.65 * grazing, rxPuddle ) );
}
#include <opaque_fragment>`,
      );
  };
}

/** A ceiling of cloud around the camera: brighter at the horizon, heavier overhead. */
function clouds(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: { low: road.skyLow, high: road.skyHigh, cover: { value: 0 } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: /* glsl */ `
uniform vec3 low; uniform vec3 high; uniform float cover; varying vec3 vDir;
${NOISE}
void main() {
  vec3 d = normalize( vDir );
  float up = max( d.y, 0.0 );
  // The cloud base as a flat sheet: it closes up towards the horizon.
  vec2 p = d.xz / ( up + 0.12 );
  float n = 0.6 * rxNoise( p * 1.6 ) + 0.28 * rxNoise( p * 3.7 + 7.0 ) + 0.12 * rxNoise( p * 8.3 );
  float t = smoothstep( 0.02, 0.4, up );
  gl_FragColor = vec4( mix( low, mix( high, low, smoothstep( 0.25, 0.8, n ) ), t ), cover * t );
  #include <colorspace_fragment>
}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 24, 16), material);
  dome.renderOrder = -3;
  dome.frustumCulled = false;
  return dome;
}

const lerp = THREE.MathUtils.lerp;

/** The most of the engine's spray that is let through. It was made for 15 rally cars: 24 of ours, at twice the speed, would vanish in it. */
const SPRAY = 0.3;

/** The engine's particles, with as much spray as there is water on the road. */
export class WetEffects extends Effects {
  water = 0;

  override emit(...args: Parameters<Effects['emit']>): void {
    if (args[0] === 'mist' && Math.random() > SPRAY * Math.min(1, 0.25 + this.water)) return;
    super.emit(...args);
  }
}

export class WeatherLook {
  /** What shows now, on its way to what was asked for. NaN: nothing has been shown yet. */
  private rain = NaN;
  private water = NaN;
  private readonly drops = new Rain();
  private readonly dome = clouds();
  private readonly sky: THREE.Color;
  private readonly grey: THREE.Color;
  private readonly fog: THREE.Fog;
  private readonly haze: [near: number, far: number];
  private readonly suns: { light: THREE.DirectionalLight; intensity: number }[] = [];
  /** Everything around the track that gets darker when wet, with its colour on a dry day. */
  private readonly grounds: { material: THREE.MeshStandardMaterial; dry: THREE.Color }[] = [];

  constructor(
    private readonly stage: Stage,
    scenery: THREE.Object3D,
    private readonly evening: EveningSky | null = null,
    /** The colour of a sky full of rain, if not daylight's grey. */
    clouds?: string,
  ) {
    const { scene } = stage;
    this.sky = (scene.background as THREE.Color).clone();
    this.grey = clouds ? new THREE.Color(clouds) : GREY;
    this.fog = scene.fog as THREE.Fog;
    this.haze = [this.fog.near, this.fog.far];
    scene.traverse((o) => {
      if (o instanceof THREE.DirectionalLight) this.suns.push({ light: o, intensity: o.intensity });
    });
    scenery.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.name.startsWith('Road_')) return;
      for (const material of [o.material].flat() as THREE.Material[])
        if (material instanceof THREE.MeshStandardMaterial) this.grounds.push({ material, dry: material.color.clone() });
    });
    scene.add(this.drops.object, this.dome);
    if (evening) scene.add(evening);
  }

  /** How hard it rains and how wet the road looks now, 0 to 1. */
  get now(): { rain: number; water: number } {
    return { rain: this.rain || 0, water: this.water || 0 };
  }

  /**
   * Call once the camera is in place.
   * @param passed race time since the last picture
   * @param plain leave out the haze, the clouds and the drops: for the view of the whole circuit
   * @param indoors is the camera under a roof? No drops fall there
   */
  update(rain: number, water: number, passed: number, seconds: number, plain: boolean, indoors = false): void {
    const share = Number.isNaN(this.rain) ? 1 : 1 - Math.exp(-seconds / FOLLOW);
    this.rain = settle(lerp(this.rain || 0, rain, share), rain);
    this.water = settle(lerp(this.water || 0, water, share), water);
    const { scene, camera } = this.stage;

    // Clouds are there before the rain is at its hardest, and stay a while over a wet road.
    const cover = Math.min(1, Math.max(this.rain * 2.5, this.water * 1.2));
    const sky = (scene.background as THREE.Color).copy(this.sky).lerp(this.grey, 0.9 * cover);
    this.fog.color.copy(sky);
    this.fog.near = lerp(this.haze[0], HAZE_IN_RAIN[0], this.rain);
    this.fog.far = lerp(this.haze[1], HAZE_IN_RAIN[1], this.rain);
    for (const { light, intensity } of this.suns) light.intensity = lerp(intensity, SUN_IN_RAIN, plain ? 0 : cover);
    for (const { material, dry } of this.grounds) material.color.copy(dry).multiplyScalar(lerp(1, WET_GROUND, this.water));

    road.skyLow.value.copy(sky);
    road.skyHigh.value.copy(sky).multiplyScalar(0.55);
    road.water.value = this.water;
    road.raining.value = this.rain;
    // The cars only dry a line once the rain has let up.
    road.dryLine.value = this.water > 0 ? 0.9 * THREE.MathUtils.clamp((this.water - this.rain) / 0.15, 0, 1) * (1 - THREE.MathUtils.smoothstep(this.water, 0.3, 0.6)) : 0;

    if (this.evening) {
      this.evening.visible = cover < 1 && !plain;
      this.evening.position.copy(camera.position);
      this.evening.material.uniforms.share!.value = 1 - cover;
    }
    this.dome.visible = cover > 0 && !plain;
    this.dome.position.copy(camera.position);
    this.dome.material.uniforms.cover!.value = cover;
    const low = camera.position.y - this.stage.groundAt(camera.position.x, camera.position.z) < RAIN_BELOW;
    this.drops.update(low && !plain && !indoors ? this.rain : 0, Math.max(0, Math.min(passed, 0.1)), camera);
  }

  /** Keeps what stands on the horizon as far from the camera as ever, and hides it behind the rain. */
  fade(horizon: THREE.Mesh<THREE.BufferGeometry, THREE.Material>): void {
    const { x, z } = this.stage.camera.position;
    horizon.position.set(x, horizon.position.y, z);
    horizon.material.opacity = 1 - Math.min(1, Math.max(this.rain * 2.5, this.water * 1.2));
  }

  /** The next race here gets the same scenery, so it has to be dry again. */
  dispose(): void {
    for (const { material, dry } of this.grounds) material.color.copy(dry);
    road.water.value = road.raining.value = 0;
    this.drops.dispose();
    this.evening?.removeFromParent();
    this.evening?.geometry.dispose();
    this.evening?.material.dispose();
    this.dome.removeFromParent();
    this.dome.geometry.dispose();
    this.dome.material.dispose();
  }
}

/** The last bit at once, or a dry road would never be quite dry. */
const settle = (value: number, target: number) => (Math.abs(value - target) < 0.004 ? target : value);
