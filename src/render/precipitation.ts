/** Rain and snow over the diorama: chunky streaks and round flakes, drawn in one go each. */
import { Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Object3D } from 'three';
import { PALETTE } from '../config/palette.ts';
import { TILE } from '../config/scale.ts';

const VERTEX = /* glsl */ `
attribute vec4 seed;
uniform float uTime;
uniform vec3 uCentre;
uniform vec3 uBox;
uniform vec2 uMap;
uniform float uAmount;
uniform float uFlakes;
uniform float uSize;
uniform float uSpeed;
uniform vec2 uLean;
uniform float uNear;
varying vec2 vAt;
varying float vFade;
void main() {
  vAt = uv * 2.0 - 1.0;
  float fall = uTime * uSpeed * (0.8 + 0.4 * seed.w);
  vec3 p = seed.xyz * uBox;
  p.y -= fall;
  p.xz += uLean * fall;
  if (uFlakes > 0.5) p.xz += vec2(sin(uTime * 0.9 + seed.w * 40.0), cos(uTime * 0.7 + seed.x * 40.0)) * uSize * 5.0;
  // Wrap round the point being looked at, so that the shower stays put as the camera moves.
  vec3 low = uCentre - vec3(uBox.x * 0.5, 0.0, uBox.z * 0.5);
  p = low + mod(p - low, uBox);
  float inside = step(0.0, p.x) * step(0.0, p.z) * step(p.x, uMap.x) * step(p.z, uMap.y) * step(seed.w, uAmount);
  float part = (p.y - low.y) / uBox.y;
  vFade = smoothstep(0.0, 0.04, part) * smoothstep(1.0, 0.75, part);
  vec4 view = viewMatrix * vec4(p, 1.0);
  // Nothing right in front of the lens.
  inside *= smoothstep(uNear * 0.3, uNear * 0.6, -view.z);
  if (uFlakes > 0.5) view.xy += position.xy * uSize * (0.7 + 0.7 * seed.w) * inside;
  else {
    vec3 down = normalize((viewMatrix * vec4(uLean.x, -1.0, uLean.y, 0.0)).xyz);
    vec3 side = normalize(cross(down, view.xyz));
    view.xyz += (side * position.x * uSize * 0.085 + down * position.y * uSize * (1.1 + 0.8 * seed.w)) * inside;
  }
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uFlakes;
uniform float uOpacity;
varying vec2 vAt;
varying float vFade;
void main() {
  float a = uFlakes > 0.5 ? smoothstep(1.0, 0.72, length(vAt)) : smoothstep(1.0, 0.4, abs(vAt.x)) * smoothstep(1.0, 0.55, abs(vAt.y));
  gl_FragColor = vec4(uColor, a * vFade * uOpacity);
  if (gl_FragColor.a < 0.01) discard;
  #include <colorspace_fragment>
}
`;

function shower(count: number, flakes: boolean): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('uv', quad.getAttribute('uv'));
  g.setAttribute('seed', new InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => Math.random()), 4));
  g.instanceCount = count;
  const mesh = new Mesh(
    g,
    new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
      uniforms: {
        uTime: { value: 0 }, uCentre: { value: new Vector3() }, uBox: { value: new Vector3() }, uMap: { value: new Vector2() }, uAmount: { value: 0 }, uFlakes: { value: flakes ? 1 : 0 },
        uSize: { value: 1 }, uSpeed: { value: 1 }, uNear: { value: 1 }, uLean: { value: new Vector2(0.12, 0.05) }, uColor: { value: new Color(flakes ? PALETTE.snow : PALETTE.rain) }, uOpacity: { value: 1 },
      },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.visible = false;
  mesh.name = flakes ? 'snowfall' : 'rainfall';
  return mesh;
}

export class Precipitation {
  private readonly rain = shower(7000, false);
  private readonly snow = shower(6000, true);
  private clock = 0;

  constructor(parent: Object3D) {
    parent.add(this.rain, this.snow);
  }

  setQuality(quality: 'high' | 'low'): void {
    for (const m of [this.rain, this.snow]) m.geometry.instanceCount = quality === 'high' ? m.geometry.getAttribute('seed').count : 1500;
  }

  update(dt: number, rain: number, snow: number, target: Vector3, distance: number, width: number, height: number, light: Color): void {
    this.clock += dt;
    // Drops grow with distance, so a shower reads the same from anywhere.
    const reach = Math.min(1250, 60 + distance * 1.15);
    for (const [mesh, amount, flakes] of [[this.rain, rain, false], [this.snow, snow, true]] as const) {
      mesh.visible = amount > 0.02;
      if (!mesh.visible) continue;
      const u = mesh.material.uniforms;
      u['uNear'].value = distance;
      u['uTime'].value = this.clock;
      u['uAmount'].value = amount;
      (u['uCentre'].value as Vector3).set(target.x, Math.max(-1, target.y - 4), target.z);
      const tall = Math.min(260, 45 + reach * 0.3);
      (u['uBox'].value as Vector3).set(reach, tall, reach);
      (u['uMap'].value as Vector2).set(width * TILE, height * TILE);
      u['uSize'].value = flakes ? 0.24 + distance * 0.0027 : 1.1 + distance * 0.0145;
      u['uSpeed'].value = flakes ? 4 + distance * 0.018 : 48 + distance * 0.13;
      (u['uColor'].value as Color).set(flakes ? PALETTE.snow : PALETTE.rain).multiply(light).multiplyScalar(flakes ? 1.15 : 1.05);
      u['uOpacity'].value = flakes ? 0.95 : 0.4;
    }
  }
}
