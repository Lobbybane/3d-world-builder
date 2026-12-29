/** Beams on the road ahead of vehicles after dark. */
import { AdditiveBlending, Color, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, type Object3D } from 'three';
import { PALETTE } from '../config/palette.ts';
import { TILE } from '../config/scale.ts';

const MOST = 340;
const LENGTH = 13;
const WIDTH = 6.4;

export class Headlights {
  private readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly matrix = new Matrix4();
  private readonly place = new Matrix4();
  private used = 0;

  constructor(parent: Object3D) {
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
    this.mesh = new InstancedMesh(
      plane,
      new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        uniforms: { uColor: { value: new Color(PALETTE.lamp) }, uStrength: { value: 0 } },
        vertexShader: 'varying vec2 vAt; void main() { vAt = vec2(position.x, position.z * 2.0); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying vec2 vAt;
          void main() {
            float spread = 0.3 + 0.7 * vAt.x;
            float a = smoothstep(1.0, 0.15, abs(vAt.y) / spread) * smoothstep(1.0, 0.1, vAt.x) * smoothstep(0.0, 0.05, vAt.x);
            gl_FragColor = vec4(uColor * a * uStrength, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
      MOST,
    );
    this.mesh.name = 'headlights';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    parent.add(this.mesh);
  }

  begin(night: number): boolean {
    this.used = 0;
    this.mesh.material.uniforms['uStrength'].value = night * 0.4;
    return night > 0.05;
  }

  /** Adds a beam for a vehicle standing at `matrix`, `reach` metres from its middle to its nose. */
  add(matrix: Matrix4, reach: number): void {
    if (this.used >= MOST) return;
    this.place.set(LENGTH, 0, 0, TILE / 2 + reach, 0, 1, 0, 0.16, 0, 0, WIDTH, TILE / 2, 0, 0, 0, 1);
    this.mesh.setMatrixAt(this.used++, this.matrix.multiplyMatrices(matrix, this.place));
  }

  end(): void {
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
