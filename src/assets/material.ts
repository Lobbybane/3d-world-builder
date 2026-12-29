/**
 * The one material every vendored model is drawn with, and the ground colour code it shares with
 * the terrain so lawns and land always match. Season, snow, rain, night and cloud shadows are
 * uniforms, so the whole diorama changes together.
 */
import { Color, DataTexture, DoubleSide, FrontSide, MeshStandardMaterial, Vector2, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { ROTORS } from '../config/motion.ts';
import { PALETTE, SEASON_GRASS } from '../config/palette.ts';

/** Shared by the city material, terrain and water. Changing a value changes the whole scene. */
export const sceneUniforms = {
  uTime: { value: 0 },
  uGrass: { value: new Color(SEASON_GRASS.summer.grass) },
  uGrassLight: { value: new Color(SEASON_GRASS.summer.light) },
  uGrassDark: { value: new Color(SEASON_GRASS.summer.dark) },
  uSnowColor: { value: new Color(PALETTE.snow) },
  /** 0 to 1: snow lying, wetness, night, share of windows lit, autumn or winter foliage. */
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uNight: { value: 0 },
  uFoliage: { value: new Color(1.35, 1.12, 1.1) },
  uWindowWarm: { value: new Color(PALETTE.windowWarm) },
  uWindowCool: { value: new Color(PALETTE.windowCool) },
  /** Strength and drift of cloud shadows. */
  uCloud: { value: 0.0 },
  uCloudDrift: { value: new Vector2() },
  /** A map overlay: one texel per tile, and how strongly it shows. */
  uOverlay: { value: null as DataTexture | null },
  uOverlayOn: { value: 0 },
  uMap: { value: new Vector2(1, 1) },
  /** Low mist: how thick, its colour as shown on screen, and its slow drift. */
  uFog: { value: 0 },
  uFogColor: { value: new Color(1, 1, 1) },
  /** Pools of lamplight: colour, with the height of the ground in alpha. See lightMap.ts. */
  uLamps: { value: null as DataTexture | null },
  uLampSpan: { value: new Vector4(1, 1, 0, 1) },
  /** Middles of turning blades (x, y, z) and how fast they turn; axis x when negative. */
  uHubs: { value: ROTORS.map((r) => new Vector4(...r.hub, r.axis === 'x' ? -r.speed : r.speed)) },
  uWind: { value: 0 },
};

/** Noise, ground colour, snow and cloud shadow, in world space. */
export const GROUND_GLSL = /* glsl */ `
uniform float uTime;
uniform vec3 uGrass;
uniform vec3 uGrassLight;
uniform vec3 uGrassDark;
uniform vec3 uSnowColor;
uniform float uSnow;
uniform float uWet;
uniform float uNight;
uniform vec3 uFoliage;
uniform vec3 uWindowWarm;
uniform vec3 uWindowCool;
uniform float uCloud;
uniform vec2 uCloudDrift;
uniform sampler2D uOverlay;
uniform float uOverlayOn;
uniform vec2 uMap;
uniform float uFog;
uniform vec3 uFogColor;
uniform sampler2D uLamps;
uniform vec4 uLampSpan;

float dHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float dNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dHash(i), dHash(i + vec2(1.0, 0.0)), u.x),
             mix(dHash(i + vec2(0.0, 1.0)), dHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
/** Broad soft patches of lighter and darker grass, the same on lawns, verges and open land. */
vec3 grassAt(vec2 p) {
  float broad = dNoise(p / 47.0) * 0.65 + dNoise(p / 15.0 + 7.3) * 0.35;
  vec3 c = mix(uGrassDark, uGrass, smoothstep(0.18, 0.5, broad));
  return mix(c, uGrassLight, smoothstep(0.52, 0.85, broad));
}
vec3 snowOver(vec3 c, float up, vec2 p) {
  if (uSnow <= 0.0) return c;
  // Lies in clean-edged patches that grow together, on flat ground first and steep roofs last.
  float patchy = dNoise(p / 7.3) * 0.62 + dNoise(p / 2.1) * 0.26 + dNoise(p / 0.7) * 0.06;
  float edge = mix(1.5, 0.28, uSnow);
  return mix(c, uSnowColor, smoothstep(edge, edge + 0.07, up * 0.72 + patchy * 0.72));
}
/** Paints an overlay over everything, keeping a little of the light and dark underneath. */
vec3 overlaid(vec3 c, vec2 p) {
  if (uOverlayOn <= 0.0) return c;
  vec4 o = texture2D(uOverlay, p / uMap);
  float tone = clamp(dot(c, vec3(0.3, 0.6, 0.1)) * 1.5 + 0.55, 0.6, 1.15);
  return mix(c, o.rgb * tone, o.a * uOverlayOn);
}
/** Lamplight falling on a point. It fades with height above the ground. */
vec3 lampLight(vec3 p) {
  if (uNight <= 0.0) return vec3(0.0);
  vec4 lamp = texture2D(uLamps, p.xz / uLampSpan.xy);
  float up = max(p.y - (lamp.a * uLampSpan.w + uLampSpan.z) - 0.6, 0.0);
  return lamp.rgb * lamp.rgb * exp(-up / 6.5) * uNight;
}
/** Dark tarmac still catches a visible pool of light. */
vec3 underLamp(vec3 c, vec3 p) {
  return mix(c, vec3(0.32), 0.38) * lampLight(p);
}
/** Mist lies on the ground in slow banks and thins out upwards, so roofs always stand clear. */
vec3 misted(vec3 c, vec3 p) {
  if (uFog <= 0.0) return c;
  float bank = dNoise((p.xz + vec2(uTime * 2.1, uTime * 1.2)) / 74.0) * 0.65 + dNoise((p.xz - vec2(uTime * 1.6, 0.0)) / 29.0) * 0.35;
  float low = exp(-max(p.y - 1.5, 0.0) / 10.0) * smoothstep(-16.0, -1.0, p.y);
  return mix(c, uFogColor, clamp(uFog * (0.1 + low * (0.28 + 0.62 * bank)), 0.0, 0.86));
}
float cloudShade(vec2 p) {
  if (uCloud <= 0.0) return 1.0;
  float n = dNoise((p + uCloudDrift) / 95.0) * 0.7 + dNoise((p + uCloudDrift) / 38.0) * 0.3;
  return 1.0 - uCloud * smoothstep(0.52, 0.68, n);
}
`;

const VERTEX_HEAD = /* glsl */ `
attribute vec4 surface;
varying vec4 vSurface;
varying vec3 vWorld;
varying vec3 vUp;
varying vec3 vLocal;
varying vec4 vTint;
varying float vSeed;
`;

const COLOR_VERTEX = /* glsl */ `
#ifdef USE_COLOR_ALPHA
  vColor = color;
#else
  vColor = vec4(color, 1.0);
#endif
vColor.rgb *= vColor.rgb;
vTint = vec4(1.0);
vSeed = 0.0;
#ifdef USE_BATCHING_COLOR
  vTint = getBatchingColor(getIndirectIndex(gl_DrawID));
#endif
`;

/** Turns windmill sails and turbine blades. Their surface number is 16 plus the number of their hub. */
const SPIN_HEAD = /* glsl */ `
uniform vec4 uHubs[${ROTORS.length}];
uniform float uWind;
vec3 spun(vec3 p, bool point) {
  vec4 hub = uHubs[int(surface.w) - 16];
  float angle = uWind * abs(hub.w);
  float c = cos(angle);
  float s = sin(angle);
  vec3 o = point ? hub.xyz : vec3(0.0);
  vec3 q = p - o;
  if (hub.w < 0.0) q = vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z);
  else q = vec3(c * q.x - s * q.y, s * q.x + c * q.y, q.z);
  return q + o;
}
`;
const SPIN_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
if (surface.w > 15.5) objectNormal = spun(objectNormal, false);
// The edge of a lawn is lit like the lawn, or a thin dark line would show round every lot.
if (surface.w > 0.5 && surface.w < 1.5 && position.y < 1.0) objectNormal = vec3(0.0, 1.0, 0.0);
`;
const SPIN_VERTEX = '#include <begin_vertex>\nif (surface.w > 15.5) transformed = spun(position, true);';

/** Bends a tile-sized model over uneven ground. The bend travels in the instance colour's red. */
const WARP_VERTEX = /* glsl */ `
#include <begin_vertex>
transformed.y += vTint.r * position.x * position.z;
`;
const WARP_NORMAL = /* glsl */ `
#include <defaultnormal_vertex>
#ifdef USE_BATCHING
{
  // Three.js cannot light sheared instances, and roads on hills are sheared.
  vec2 slope = vec2(batchingMatrix[0].y + vTint.r * position.z, batchingMatrix[2].y + vTint.r * position.x) * 2.2;
  transformedNormal = normalMatrix * normalize(objectNormal - vec3(slope.x, 0.0, slope.y) * objectNormal.y);
}
#endif
`;

const WORLD_VERTEX = /* glsl */ `
#include <worldpos_vertex>
{
  vec4 at = vec4(transformed, 1.0);
  vec3 up = surface.w > 0.5 && surface.w < 1.5 && position.y < 1.0 ? vec3(0.0, 1.0, 0.0) : vec3(normal);
  vLocal = position;
  #ifdef USE_BATCHING
    at = batchingMatrix * at;
    up = mat3(batchingMatrix) * up;
    vSeed = fract(dot(batchingMatrix[3].xz, vec2(0.0137, 0.0291)));
  #endif
  #ifdef USE_INSTANCING
    at = instanceMatrix * at;
    up = mat3(instanceMatrix) * up;
  #endif
  at = modelMatrix * at;
  vWorld = at.xyz;
  vUp = normalize(mat3(modelMatrix) * up);
  vSurface = vec4(surface.xyz / 255.0, surface.w);
}
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vSurface;
varying vec3 vWorld;
varying vec3 vUp;
varying vec3 vLocal;
varying vec4 vTint;
varying float vSeed;
${GROUND_GLSL}
`;

/** Surface numbers here match \`Surface\` in surface.ts. */
const COLOR_FRAGMENT = /* glsl */ `
float kind = floor(vSurface.w + 0.5);
vec3 paint = vColor.rgb;
float upness = normalize(vUp).y;
if (kind == 1.0) {
  // Lawns take the colour of the land, keeping their own light or dark mowing.
  float tone = clamp(dot(paint, vec3(0.3, 0.6, 0.1)) / 0.36, 0.86, 1.28);
  paint = grassAt(vWorld.xz) * mix(1.0, tone, 0.42);
} else if (kind == 2.0) {
  paint *= uFoliage;
} else if (kind == 7.0 || kind == 8.0) {
  paint *= vTint.rgb;
}
// Soft contact shading where walls meet the ground, and under eaves.
float contact = mix(0.74, 1.0, smoothstep(0.0, 3.2, vLocal.y));
paint *= mix(1.0, contact, 1.0 - smoothstep(0.2, 0.7, abs(upness)));
paint *= mix(0.8, 1.0, smoothstep(-0.9, -0.1, upness));
if (kind != 4.0) {
  // Traffic keeps streets half clear.
  paint = mix(paint, snowOver(paint, kind == 3.0 ? upness - 0.25 : upness, vWorld.xz), kind == 6.0 ? 0.5 : 1.0);
  paint *= mix(1.0, kind == 6.0 ? 0.62 : 0.82, uWet * smoothstep(0.0, 0.6, upness));
}
// Empty buildings fade to a tired grey.
float worn = 1.0 - vTint.a;
paint = mix(paint, vec3(dot(paint, vec3(0.3, 0.55, 0.15))) * vec3(0.72, 0.68, 0.62), worn * 0.8);
diffuseColor.rgb *= overlaid(paint, vWorld.xz);
diffuseColor.a *= vColor.a;
`;

/** Previews: the model as a tinted glassy copy, green where it fits and red where it does not. */
const GHOST_FRAGMENT = /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, vGhost, 0.5);
diffuseColor.a = 0.78;
`;

const EMISSIVE_FRAGMENT = /* glsl */ `
#include <emissivemap_fragment>
{
  if (kind == 3.0 && uNight > 0.0) {
    // One window at a time: a cell of the wall is lit or not, changing slowly through the night.
    vec3 across = abs(vUp.x) > abs(vUp.z) ? vLocal.zyx : vLocal.xyz;
    vec2 cell = floor(vec2(across.x / 2.1, across.y / 2.9));
    float pick = dHash(cell + floor(vSeed * 971.0) + (abs(vUp.x) > abs(vUp.z) ? 31.0 : 0.0));
    float slow = dHash(cell * 1.7 + floor(vSeed * 331.0 + uTime / 47.0));
    float lit = step(0.46, pick * 0.75 + slow * 0.25) * vTint.a;
    vec3 tone = mix(uWindowWarm, uWindowCool, step(0.84, pick));
    totalEmissiveRadiance += tone * lit * uNight * (0.55 + 0.75 * pick) * (upness > 0.6 ? 0.25 : 1.0);
  }
  totalEmissiveRadiance += underLamp(diffuseColor.rgb, vWorld);
  totalEmissiveRadiance += vColor.rgb * vSurface.z * mix(0.35, 2.4, uNight) * (kind == 4.0 ? 1.0 : 0.0);
}
`;

const ROUGHNESS_FRAGMENT = /* glsl */ `
float roughnessFactor = clamp(vSurface.x, 0.12, 1.0);
if (kind == 3.0) roughnessFactor = min(roughnessFactor, 0.22);
roughnessFactor = mix(roughnessFactor, kind == 6.0 ? 0.16 : 0.4, uWet * smoothstep(0.3, 0.8, upness) * 0.85);
`;

/** Mist goes on last, in screen colours, so it matches the backdrop exactly. */
export const misty = (fragment: string): string => fragment.replace('#include <fog_fragment>', 'gl_FragColor.rgb = misted(gl_FragColor.rgb, vWorld);');

/** Adds lamplight to a material that has no glow of its own. */
export const lamplit = (fragment: string): string =>
  fragment.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += underLamp(diffuseColor.rgb, vWorld);');

/** A plain painted material for things made in code, with the same snow, lamplight and mist as the models. */
export function plainMaterial(paint: string): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: paint, roughness: 0.95 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sceneUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying float vUpness;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
          place = place * instanceMatrix;
        #endif
        vWorld = (place * vec4(position, 1.0)).xyz;
        vUpness = normalize(mat3(place) * normal).y;`);
    shader.fragmentShader = shadeByClouds(
      lamplit(
        shader.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\nvarying float vUpness;\n${GROUND_GLSL}`)
          .replace('#include <color_fragment>', 'diffuseColor.rgb = overlaid(snowOver(diffuseColor.rgb, vUpness, vWorld.xz), vWorld.xz);'),
      ),
    );
  };
  material.customProgramCacheKey = () => 'plain';
  return material;
}

export interface CityMaterialOptions {
  /** For glass and other see-through parts. */
  clear?: boolean;
  /** For tile-sized pieces that follow the ground. The instance colour then holds the bend, not paint. */
  warp?: boolean;
  /** For placement previews. Implies warp; the instance colour's alpha says whether it fits. */
  ghost?: boolean;
}

function patch(shader: WebGLProgramParametersWithUniforms, { warp, ghost }: CityMaterialOptions): void {
  Object.assign(shader.uniforms, sceneUniforms, { uGood: { value: new Color(PALETTE.good) }, uBad: { value: new Color(PALETTE.bad) } });
  const bent = warp || ghost;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}${ghost ? 'varying vec3 vGhost;\nuniform vec3 uGood;\nuniform vec3 uBad;' : ''}`)
    .replace('#include <color_vertex>', COLOR_VERTEX)
    .replace('#include <worldpos_vertex>', WORLD_VERTEX + (ghost ? 'vGhost = vTint.a > 0.5 ? uGood : uBad;\n' : '') + (bent ? 'vTint = vec4(1.0);\n' : ''));
  shader.vertexShader = shader.vertexShader.replace('attribute vec4 surface;', `attribute vec4 surface;${SPIN_HEAD}`);
  if (!bent) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', SPIN_NORMAL).replace('#include <begin_vertex>', SPIN_VERTEX);
  if (bent) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', WARP_VERTEX).replace('#include <defaultnormal_vertex>', WARP_NORMAL);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}${ghost ? 'varying vec3 vGhost;' : ''}`)
    .replace('#include <color_fragment>', COLOR_FRAGMENT + (ghost ? GHOST_FRAGMENT : ''))
    .replace('#include <roughnessmap_fragment>', ROUGHNESS_FRAGMENT)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y * 0.7;')
    .replace('#include <emissivemap_fragment>', EMISSIVE_FRAGMENT);
  shader.fragmentShader = shadeByClouds(shader.fragmentShader);
}

/** Dims direct light under drifting clouds and lays the mist over the finished colour. */
export function shadeByClouds(fragment: string): string {
  return misty(fragment).replace(
    '#include <lights_fragment_end>',
    '#include <lights_fragment_end>\n{ float shade = cloudShade(vWorld.xz); reflectedLight.directDiffuse *= shade; reflectedLight.directSpecular *= shade; }',
  );
}

export function createCityMaterial(options: CityMaterialOptions = {}): MeshStandardMaterial {
  const { clear = false, warp = false, ghost = false } = options;
  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: clear ? DoubleSide : FrontSide,
    transparent: clear || ghost,
    depthWrite: !clear,
  });
  material.onBeforeCompile = (shader) => patch(shader, options);
  material.customProgramCacheKey = () => `city${clear ? '-clear' : ''}${warp ? '-warp' : ''}${ghost ? '-ghost' : ''}`;
  return material;
}
