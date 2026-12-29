/**
 * Everything round the diorama: a soft gradient dome and the table it stands on, drawn as one
 * screen-filling shader so there is never a seam at the horizon, plus the sun, the sky fill and
 * the reflections made from the same colours.
 */
import {
  BackSide, Color, DirectionalLight, HemisphereLight, Mesh, NeutralToneMapping, PMREMGenerator, Scene, ShaderMaterial,
  SphereGeometry, Vector2, Vector3, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { SKY, type SkyLook } from '../config/palette.ts';
import { TILE } from '../config/scale.ts';

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uTable;
uniform vec3 uSunColor;
uniform vec3 uSunDirection;
uniform vec3 uEye;
uniform vec2 uHalf;
uniform float uTableY;
uniform float uStars;
varying vec3 vDirection;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec3 d = normalize(vDirection);
  float up = max(d.y, 0.0);
  vec3 sky = mix(uHorizon, uZenith, pow(up, 0.55));
  float toSun = max(dot(d, uSunDirection), 0.0);
  sky += uSunColor * (pow(toSun, 6.0) * 0.12 + pow(toSun, 90.0) * 0.35);
  if (uStars > 0.0 && d.y > 0.02) {
    vec2 cell = vec2(atan(d.z, d.x) * 70.0, d.y * 90.0);
    float star = hash(floor(cell));
    vec2 f = fract(cell) - 0.5;
    sky += vec3(0.9, 0.95, 1.0) * uStars * step(0.975, star) * smoothstep(0.28, 0.0, length(f)) * smoothstep(0.02, 0.2, d.y);
  }
  vec3 color = sky;
  if (d.y < 0.0) {
    // The table: brightest round the diorama, melting into the horizon far away.
    vec3 p = uEye + d * ((uTableY - uEye.y) / min(d.y, -0.0005));
    vec2 q = abs(p.xz) - uHalf;
    float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float size = max(uHalf.x, uHalf.y);
    float far = smoothstep(size * 0.2, size * 5.0, outside);
    vec3 table = mix(uTable, uHorizon, far);
    // Contact shadow, longer on the side away from the sun.
    vec2 lean = abs(p.xz + normalize(uSunDirection.xz) * size * 0.05) - uHalf;
    float leanOut = length(max(lean, 0.0)) + min(max(lean.x, lean.y), 0.0);
    float shade = exp(-max(outside, 0.0) / (size * 0.035)) * 0.34 + exp(-max(leanOut, 0.0) / (size * 0.11)) * 0.3;
    table *= 1.0 - min(shade, 0.62);
    color = mix(table, sky, smoothstep(-0.012, 0.0, d.y));
  }
  // A whisper of dither keeps the gradient free of bands.
  color += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

/** A look with its colours ready for blending. */
export interface SkyState {
  sun: Color;
  sunPower: number;
  fillSky: Color;
  fillGround: Color;
  fillPower: number;
  zenith: Color;
  horizon: Color;
  table: Color;
  environment: number;
  exposure: number;
}

export function skyState(look: SkyLook): SkyState {
  return {
    sun: new Color(look.sun), sunPower: look.sunPower, fillSky: new Color(look.fillSky), fillGround: new Color(look.fillGround), fillPower: look.fillPower,
    zenith: new Color(look.zenith), horizon: new Color(look.horizon), table: new Color(look.table), environment: look.environment, exposure: look.exposure,
  };
}

export class Backdrop {
  readonly sun = new DirectionalLight();
  readonly fill = new HemisphereLight();
  private readonly dome: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly pmrem: PMREMGenerator;
  private environment: WebGLRenderTarget | null = null;
  /** Direction towards the sun or moon. The models were designed for light from the north-west. */
  readonly direction = new Vector3(-1, 1.28, 0.55).normalize();
  readonly centre = new Vector3();
  tableY = -20;

  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;
    renderer.toneMapping = NeutralToneMapping;
    this.dome = new Mesh(
      new SphereGeometry(1, 48, 32),
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: BackSide,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
        uniforms: {
          uZenith: { value: new Color() },
          uHorizon: { value: new Color() },
          uTable: { value: new Color() },
          uSunColor: { value: new Color() },
          uSunDirection: { value: this.direction },
          uEye: { value: new Vector3() },
          uHalf: { value: new Vector2(400, 400) },
          uTableY: { value: this.tableY },
          uStars: { value: 0 },
        },
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.dome.name = 'backdrop';
    scene.add(this.dome);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.25;
    this.sun.shadow.radius = 2.2;
    scene.add(this.sun, this.sun.target, this.fill);
    this.pmrem = new PMREMGenerator(renderer);
    this.apply(skyState(SKY.day), 0);
  }

  /** Puts the map in the middle of the table. */
  frame(width: number, height: number, tableY: number): void {
    const u = this.dome.material.uniforms;
    this.centre.set((width * TILE) / 2, 0, (height * TILE) / 2);
    (u['uHalf'].value as Vector2).set((width * TILE) / 2, (height * TILE) / 2);
    this.tableY = tableY;
    u['uTableY'].value = tableY;
  }

  /** Sets the whole look. Call `refreshReflections` afterwards when the change is large. */
  apply(look: SkyState, stars: number, shadow = 1): void {
    const u = this.dome.material.uniforms;
    (u['uZenith'].value as Color).copy(look.zenith);
    (u['uHorizon'].value as Color).copy(look.horizon);
    (u['uTable'].value as Color).copy(look.table);
    (u['uSunColor'].value as Color).copy(look.sun);
    u['uStars'].value = stars;
    this.sun.color.copy(look.sun);
    this.sun.intensity = look.sunPower;
    this.sun.shadow.intensity = shadow;
    this.fill.color.copy(look.fillSky);
    this.fill.groundColor.copy(look.fillGround);
    this.fill.intensity = look.fillPower;
    this.scene.environmentIntensity = look.environment;
    this.renderer.toneMappingExposure = look.exposure;
  }

  /** Leaves the background empty, for icons. */
  hide(): void {
    this.dome.visible = false;
  }

  refreshReflections(): void {
    const eye = this.dome.material.uniforms['uEye'].value as Vector3;
    const keep = eye.clone();
    eye.set(0, 60, 0);
    const probe = new Scene();
    const parent = this.dome.parent;
    probe.add(this.dome);
    const next = this.pmrem.fromScene(probe, 0.02, 0.1, 10);
    parent?.add(this.dome);
    eye.copy(keep);
    this.scene.environment = next.texture;
    this.environment?.dispose();
    this.environment = next;
  }

  /** Follows the camera: keeps the dome round it and the shadows over what it sees. */
  follow(eye: Vector3, target: Vector3, reach: number): void {
    (this.dome.material.uniforms['uEye'].value as Vector3).copy(eye).sub(this.centre);
    const cam = this.sun.shadow.camera;
    const extent = Math.ceil(reach / 40) * 40;
    if (cam.right !== extent) {
      cam.left = cam.bottom = -extent;
      cam.right = cam.top = extent;
      cam.near = 10;
      cam.far = 2600;
      cam.updateProjectionMatrix();
      this.sun.shadow.normalBias = 0.05 + extent / 1100;
    }
    // Move in whole shadow texels, so edges do not crawl as the camera pans.
    const texel = (extent * 2) / this.sun.shadow.mapSize.x;
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), this.direction).normalize();
    const up = new Vector3().crossVectors(this.direction, right).normalize();
    const a = Math.round(target.dot(right) / texel) * texel;
    const b = Math.round(target.dot(up) / texel) * texel;
    const c = target.dot(this.direction);
    this.sun.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(this.direction, c);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.direction, 1300);
    this.sun.target.updateMatrixWorld();
  }
}
