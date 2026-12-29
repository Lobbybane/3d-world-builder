/** The tabletop camera: smooth, zooms to the cursor, and never leaves the diorama. */
import { MathUtils, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { TILE } from '../config/scale.ts';

const FOV = 26;
const CLOSEST = 55;

interface Pose {
  x: number;
  z: number;
  distance: number;
  turn: number;
  /** Extra tilt the player added, on top of the tilt that comes with zoom. */
  tilt: number;
}

export class CameraRig {
  readonly camera = new PerspectiveCamera(FOV, 1, 5, 8000);
  readonly target = new Vector3();
  private free = false;
  private goal: Pose;
  private now: Pose;
  private width: number;
  private depth: number;
  private readonly ray = new Raycaster();
  private groundAt: (x: number, z: number) => number;
  private targetY = 0;

  constructor(width: number, depth: number, groundAt: (x: number, z: number) => number) {
    this.width = width * TILE;
    this.depth = depth * TILE;
    this.groundAt = groundAt;
    this.goal = this.home();
    this.now = { ...this.goal, distance: this.goal.distance * 1.25 };
    this.targetY = groundAt(this.goal.x, this.goal.z);
    this.place();
  }

  private home(): Pose {
    return { x: this.width / 2, z: this.depth / 2, distance: Math.max(this.width, this.depth) * 1.95, turn: Math.PI / 4, tilt: 0 };
  }

  resetTo(width: number, depth: number, groundAt: (x: number, z: number) => number): void {
    this.width = width * TILE;
    this.depth = depth * TILE;
    this.groundAt = groundAt;
    this.goal = this.home();
    this.now = { ...this.goal, distance: this.goal.distance * 1.25 };
  }

  get farthest(): number {
    return Math.max(this.width, this.depth) * 2.9;
  }

  get distance(): number {
    return this.now.distance;
  }

  get turn(): number {
    return this.now.turn;
  }

  /** Pixels that one metre covers at one metre away. */
  pixelsAtOne(viewHeight: number): number {
    return viewHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Free camera for photo mode: lower and closer than normal play allows. */
  setFree(on: boolean): void {
    this.free = on;
    this.limit();
  }

  private limit(): void {
    const g = this.goal;
    g.distance = MathUtils.clamp(g.distance, this.free ? 16 : CLOSEST, this.farthest);
    const margin = TILE * 2;
    g.x = MathUtils.clamp(g.x, -margin, this.width + margin);
    g.z = MathUtils.clamp(g.z, -margin, this.depth + margin);
    g.tilt = MathUtils.clamp(g.tilt, this.free ? -0.75 : -0.42, 0.45);
  }

  /** Height of the camera above the horizon, in radians: lower when close, higher when far. */
  private elevation(pose: Pose): number {
    const t = MathUtils.smoothstep(Math.log(pose.distance), Math.log(CLOSEST), Math.log(900));
    return MathUtils.clamp(MathUtils.lerp(0.5, 0.76, t) + pose.tilt, this.free ? 0.04 : 0.2, 1.45);
  }

  /** Moves across the ground: right and forward as seen on screen, in metres. */
  slide(right: number, forward: number): void {
    const { turn } = this.goal;
    this.goal.x += Math.cos(turn) * right - Math.sin(turn) * forward;
    this.goal.z += -Math.sin(turn) * right - Math.cos(turn) * forward;
    this.limit();
  }

  /** Drags the ground with the pointer. Deltas in pixels. */
  drag(dx: number, dy: number, viewHeight: number): void {
    const metres = this.now.distance / this.pixelsAtOne(viewHeight);
    this.slide(-dx * metres, (dy * metres) / Math.sin(this.elevation(this.now)));
    // Dragging should feel attached to the hand, so skip most of the smoothing.
    this.now.x = MathUtils.lerp(this.now.x, this.goal.x, 0.75);
    this.now.z = MathUtils.lerp(this.now.z, this.goal.z, 0.75);
  }

  rotate(turn: number, tilt: number): void {
    this.goal.turn += turn;
    this.goal.tilt += tilt;
    this.limit();
  }

  /** Zooms by a factor, keeping the ground point under the cursor where it is. */
  zoom(factor: number, over: Vector3 | null): void {
    const before = this.goal.distance;
    this.goal.distance *= factor;
    this.limit();
    const real = this.goal.distance / before;
    if (over) {
      this.goal.x = over.x + (this.goal.x - over.x) * real;
      this.goal.z = over.z + (this.goal.z - over.z) * real;
      this.limit();
    }
  }

  lookAt(x: number, z: number, distance?: number, turn?: number): void {
    this.goal.x = x;
    this.goal.z = z;
    if (distance !== undefined) this.goal.distance = distance;
    if (turn !== undefined) this.goal.turn = turn;
    this.goal.tilt = 0;
    this.limit();
  }

  /** Ends any smoothing at once (tests and photos). */
  settle(): void {
    this.now = { ...this.goal };
    this.targetY = this.groundAt(this.now.x, this.now.z);
    this.place();
  }

  update(dt: number): boolean {
    const k = 1 - Math.exp(-dt * 11);
    const n = this.now;
    const g = this.goal;
    const before = n.x + n.z + n.distance + n.turn + n.tilt + this.targetY;
    n.x += (g.x - n.x) * k;
    n.z += (g.z - n.z) * k;
    n.distance *= Math.exp(Math.log(g.distance / n.distance) * k);
    n.turn += (g.turn - n.turn) * k;
    n.tilt += (g.tilt - n.tilt) * k;
    this.targetY += (Math.max(0, this.groundAt(n.x, n.z)) - this.targetY) * (1 - Math.exp(-dt * 5));
    this.place();
    return Math.abs(before - (n.x + n.z + n.distance + n.turn + n.tilt + this.targetY)) > 1e-4;
  }

  private place(): void {
    const { x, z, distance, turn } = this.now;
    const up = this.elevation(this.now);
    this.target.set(x, this.targetY, z);
    const flat = Math.cos(up) * distance;
    this.camera.position.set(x + Math.sin(turn) * flat, this.targetY + Math.sin(up) * distance, z + Math.cos(turn) * flat);
    // Never dip into a hillside.
    const floor = Math.max(0, this.groundAt(this.camera.position.x, this.camera.position.z)) + (this.free ? 2 : 8);
    if (this.camera.position.y < floor) this.camera.position.y = floor;
    this.camera.near = Math.max(1, distance * 0.08);
    this.camera.far = distance * 3 + 4000;
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** A ray through a point on screen, from -1 to 1 on both axes. */
  rayThrough(point: Vector2): Raycaster {
    this.ray.setFromCamera(point, this.camera);
    return this.ray;
  }
}
