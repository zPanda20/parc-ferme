/** The sky of an evening race: a low sun with a glow around it, and darker blue overhead. looks.ts says where the sun is. */
import * as THREE from 'three';
import type { Evening } from './looks';

/** Which way the sun is. Bearings are clockwise from north, and north is -z. */
export function towardsSun({ bearing, height }: Evening): [x: number, y: number, z: number] {
  const [b, h] = [THREE.MathUtils.degToRad(bearing), THREE.MathUtils.degToRad(height)];
  return [Math.sin(b) * Math.cos(h), Math.sin(h), -Math.cos(b) * Math.cos(h)];
}

export type EveningSky = THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;

/** @param haze the colour of the sky at the horizon, which is also the colour of the haze */
export function eveningSky(evening: Evening, haze: string): EveningSky {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      sun: { value: new THREE.Vector3(...towardsSun(evening)) },
      haze: { value: new THREE.Color(haze) },
      high: { value: new THREE.Color(evening.high) },
      glow: { value: new THREE.Color(evening.glow) },
      share: { value: 1 },
    },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: /* glsl */ `
uniform vec3 sun; uniform vec3 haze; uniform vec3 high; uniform vec3 glow; uniform float share; varying vec3 vDir;
void main() {
  vec3 d = normalize( vDir );
  float up = max( d.y, 0.0 );
  vec3 sky = mix( haze, high, smoothstep( 0.0, 0.55, up ) );
  float near = max( dot( d, sun ), 0.0 );
  // Down at the horizon it has to be the colour of the haze, or the land would end in a line.
  float clear = smoothstep( 0.0, 0.08, up );
  sky = mix( sky, glow, ( 0.55 * pow( near, 6.0 ) + 0.45 * pow( near, 60.0 ) ) * clear );
  // Thin bars of cloud, lit from below on the side of the sun.
  float bar = sin( d.y * 95.0 + 1.8 * sin( atan( d.x, d.z ) * 3.0 ) ) * sin( atan( d.x, d.z ) * 7.0 + d.y * 21.0 );
  float cloud = smoothstep( 0.45, 0.95, bar ) * smoothstep( 0.07, 0.15, up ) * ( 1.0 - smoothstep( 0.3, 0.5, up ) );
  sky = mix( sky, mix( high * 0.9, vec3( 1.0, 0.55, 0.35 ), 0.25 + 0.6 * near ), cloud * 0.5 );
  sky = mix( sky, vec3( 1.0, 0.95, 0.78 ), smoothstep( 0.9986, 0.9991, near ) );
  gl_FragColor = vec4( sky, share );
  #include <colorspace_fragment>
}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4500, 32, 20), material);
  dome.name = 'EveningSky';
  // Before the hills on the horizon.
  dome.renderOrder = -5;
  dome.frustumCulled = false;
  return dome;
}
