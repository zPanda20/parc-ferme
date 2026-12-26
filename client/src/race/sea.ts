/** Open water: a flat sheet, with its waves and the sky's shine worked out per pixel. */
import * as THREE from 'three';

const SIZE = 40_000;
const DEEP = '#1f5f7d';
/** Waves can't be told apart from here on (m). */
const CALM = 900;

/** To the horizon, in two triangles. */
export function buildSea(level: number, sky: string): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const mesh = openWater(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), sky, { color: DEEP });
  mesh.position.y = level;
  return mesh;
}

/** @param waves how high they are, against those at sea */
export function openWater(
  geometry: THREE.BufferGeometry,
  sky: string,
  { waves = 1, ...look }: { waves?: number; color?: string; vertexColors?: boolean },
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const clock = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ ...look, roughness: 0.38 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { seaClock: clock, seaSky: { value: new THREE.Color(sky) }, seaWaves: { value: waves } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSea; uniform float seaClock; uniform float seaWaves; uniform vec3 seaSky;
// The slope of a few waves that run across each other.
vec2 seaSlope( vec2 p ) {
  vec2 slope = vec2( 0.0 );
  slope += vec2( 0.8, 0.6 ) * cos( dot( p, vec2( 0.8, 0.6 ) ) * 0.55 + seaClock * 1.1 );
  slope += vec2( -0.5, 0.86 ) * cos( dot( p, vec2( -0.5, 0.86 ) ) * 0.83 + seaClock * 1.4 + 1.7 );
  slope += vec2( 0.97, -0.26 ) * cos( dot( p, vec2( 0.97, -0.26 ) ) * 1.31 + seaClock * 1.9 + sin( p.y * 0.21 ) * 2.0 );
  slope += vec2( 0.2, 0.98 ) * cos( dot( p, vec2( 0.2, 0.98 ) ) * 2.17 - seaClock * 2.3 + sin( p.x * 0.33 ) * 2.0 );
  return slope;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec3 seaEye = cameraPosition - vSea;
float seaNear = 1.0 - smoothstep( 60.0, ${CALM.toFixed(1)}, length( seaEye ) );
vec2 seaTilt = seaSlope( vSea.xz ) * 0.035 * seaWaves * seaNear;
vec3 seaUp = normalize( vec3( -seaTilt.x, 1.0, -seaTilt.y ) );
normal = normalize( ( viewMatrix * vec4( seaUp, 0.0 ) ).xyz );`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float seaGrazing = pow( 1.0 - clamp( dot( normalize( seaEye ), seaUp ), 0.0, 1.0 ), 4.0 );
outgoingLight = mix( outgoingLight, seaSky, 0.04 + 0.6 * seaGrazing );
#include <opaque_fragment>`,
      );
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.onBeforeRender = () => {
    clock.value = (performance.now() / 1000) % 3600;
  };
  return mesh;
}
