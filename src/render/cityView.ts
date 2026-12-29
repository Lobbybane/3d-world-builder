/** Draws a city. Reads the sim's state and never changes it. */
import { Color, Frustum, Matrix4, PCFShadowMap, Scene, Sphere, Vector2, Vector3, WebGLRenderer } from 'three';
import { sceneUniforms } from '../assets/material.ts';
import type { ModelLibrary } from '../assets/library.ts';
import { DRAWING } from '../config/drawing.ts';
import { ZONE_COLORS, PALETTE } from '../config/palette.ts';
import { TILE, WATER_SURFACE } from '../config/scale.ts';
import { zoneKind, type Building, type World } from '../sim/world.ts';
import { Atmosphere } from './atmosphere.ts';
import { Backdrop } from './backdrop.ts';
import { Badges } from './badges.ts';
import { BuildingView } from './buildings.ts';
import { Ballast } from './ballast.ts';
import { CarView } from './cars.ts';
import { CameraRig } from './cameraRig.ts';
import { Clouds } from './clouds.ts';
import { Foundations } from './foundations.ts';
import { groundHeight, pickGround } from './ground.ts';
import { Headlights } from './headlights.ts';
import { LightMap } from './lightMap.ts';
import { ModelBatch } from './modelBatch.ts';
import { OverlayView } from './overlay.ts';
import { PeopleView } from './people.ts';
import { Precipitation } from './precipitation.ts';
import { PreviewView } from './preview.ts';
import { Puffs } from './puffs.ts';
import { RideView } from './rides.ts';
import { TilePieces, roadPieces } from './roads.ts';
import { SLAB_BASE, TerrainView } from './terrain.ts';
import { TileMarks, type Mark } from './tileMarks.ts';
import { TrainView } from './trains.ts';
import { TreeView } from './trees.ts';

export interface FrameStats {
  drawCalls: number;
  triangles: number;
}

const ZONES = ZONE_COLORS.map((c) => new Color(c));

export class CityView {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly backdrop: Backdrop;
  readonly rig: CameraRig;
  readonly library: ModelLibrary;
  world: World;
  terrain: TerrainView;
  readonly treeBatch: ModelBatch;
  readonly trees: TreeView;
  readonly roads: TilePieces;
  readonly buildings: BuildingView;
  readonly preview: PreviewView;
  readonly cars: CarView;
  readonly trains: TrainView;
  readonly people: PeopleView;
  readonly atmosphere: Atmosphere;
  readonly rides: RideView;
  readonly puffs: Puffs;
  readonly lightMap = new LightMap();
  private readonly headlights: Headlights;
  readonly clouds: Clouds;
  private readonly precipitation: Precipitation;
  private readonly lightColor = new Color();
  private readonly ballast: Ballast;
  /** How fast street life runs: 0 while the city is paused. */
  pace = 1;
  readonly overlay = new OverlayView();
  readonly badges: Badges;
  private readonly foundations: Foundations;
  private readonly zoneMarks: TileMarks;
  private readonly selectMarks: TileMarks;
  /** Zones show strongly while planning, faintly otherwise. */
  private planning = false;
  private zonesDirty = true;
  readonly batches: ModelBatch[] = [];
  private photo = false;
  private readonly hoverMarks: TileMarks;
  private detailClock = 0;
  /** Above 1 when the last frames were too heavy; see DRAWING. */
  pressure = 1;
  quality: 'high' | 'low' = 'high';
  readonly stats: FrameStats = { drawCalls: 0, triangles: 0 };

  constructor(canvas: HTMLCanvasElement, library: ModelLibrary, world: World, options: { alpha?: boolean } = {}) {
    this.library = library;
    this.world = world;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: options.alpha ?? false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.rig = new CameraRig(world.width, world.height, (x, z) => groundHeight(this.world, x, z));
    this.backdrop = new Backdrop(this.scene, this.renderer);
    this.backdrop.frame(world.width, world.height, SLAB_BASE);
    this.backdrop.refreshReflections();
    this.terrain = new TerrainView(world);
    this.scene.add(this.terrain.group);
    this.treeBatch = this.addBatch({ name: 'trees', full: 210, mid: 74, budget: 330_000 });
    this.trees = new TreeView(this.treeBatch, world);
    this.roads = new TilePieces(this.addBatch({ name: 'roads', full: 150, mid: 1e9, budget: 220_000, castShadow: false, warp: true }), roadPieces);
    this.buildings = new BuildingView(this.addBatch({ name: 'buildings', full: 330, mid: 120, budget: 640_000 }));
    this.preview = new PreviewView(this.scene, this.addBatch({ name: 'preview', full: 120, mid: 60, budget: 120_000, castShadow: false, ghost: true }));
    this.cars = new CarView(this.addBatch({ name: 'cars', full: 420, mid: 95, budget: 150_000 }), library, world);
    this.trains = new TrainView(this.addBatch({ name: 'trains', full: 420, mid: 60, budget: 80_000 }), world);
    this.people = new PeopleView(this.scene, library, world);
    this.rides = new RideView(this.addBatch({ name: 'rides', full: 200, mid: 60, budget: 80_000 }), library);
    this.puffs = new Puffs(this.scene, library);
    this.headlights = new Headlights(this.scene);
    this.clouds = new Clouds(this.scene);
    this.precipitation = new Precipitation(this.scene);
    this.atmosphere = new Atmosphere(this.backdrop);
    this.atmosphere.onSeason = (season, atOnce) => this.trees.setSeason(season, atOnce);
    this.buildings.onBuild = (x, z, size) => this.puffs.burst(x, groundHeight(this.world, x, z), z, size);
    this.ballast = new Ballast(this.scene);
    this.foundations = new Foundations(this.scene);
    this.badges = new Badges(this.scene, library);
    this.zoneMarks = new TileMarks(this.scene, { lift: 0.25, inset: 0.5, order: 4 });
    this.selectMarks = new TileMarks(this.scene, { lift: 0.5, onTop: true, order: 9 });
    this.hoverMarks = new TileMarks(this.scene, { lift: 0.4, onTop: true, order: 9 });
    this.resize();
  }

  addBatch(options: ConstructorParameters<typeof ModelBatch>[2]): ModelBatch {
    const batch = new ModelBatch(this.scene, this.library, options);
    this.batches.push(batch);
    return batch;
  }

  /** Low graphics drops shadows and sharpness, for slow computers. */
  setQuality(quality: 'high' | 'low'): void {
    this.quality = quality;
    this.precipitation.setQuality(quality);
    this.backdrop.sun.castShadow = quality === 'high';
    this.resize();
  }

  /** Whether the browser can draw a whole batch in one call. Without it every model is a call of its own. Firefox cannot, as of 2026. */
  get drawsInBulk(): boolean {
    return this.renderer.extensions.has('WEBGL_multi_draw');
  }

  resize(): void {
    const { innerWidth: w, innerHeight: h, devicePixelRatio } = window;
    this.renderer.setPixelRatio(this.quality === 'low' ? 0.6 : Math.min(2, devicePixelRatio));
    this.renderer.setSize(w, h, false);
    this.rig.resize(w / h);
  }

  /** Brings the drawing up to date with everything the sim marked as changed. */
  sync(): void {
    const { changes } = this.world;
    if (changes.all) {
      this.rebuild();
      changes.clear();
      return;
    }
    if (changes.terrain.size + changes.tiles.size + changes.buildings.size === 0) return;
    for (const i of changes.terrain) changes.tiles.add(i);
    const ground = [...changes.terrain, ...this.terrain.uncovered(changes.tiles)];
    if (ground.length) this.terrain.update(ground);
    if (changes.tiles.size > 0) {
      this.trees.update(changes.tiles);
      this.roads.update(this.world, changes.tiles);
      this.ballast.refresh(this.world);
    }
    if (changes.buildings.size > 0) {
      this.buildings.update(this.world, changes.buildings);
      this.rides.update(this.world, changes.buildings);
      this.puffs.refresh();
    }
    this.lightMap.refresh();
    if (changes.buildings.size + changes.terrain.size > 0) this.foundations.rebuild(this.world);
    this.zonesDirty = true;
    this.badges.refresh();
    changes.clear();
  }

  private rebuild(): void {
    this.buildings.rebuild(this.world);
    this.rides.rebuild(this.world);
    this.puffs.refresh();
    this.lightMap.refresh();
    this.foundations.rebuild(this.world);
    this.zonesDirty = true;
    this.trees.setWorld(this.world);
    this.roads.rebuild(this.world);
    this.ballast.refresh(this.world);
    this.cars.setWorld(this.world);
    this.trains.setWorld(this.world);
    this.people.setWorld(this.world);
  }

  setWorld(world: World): void {
    this.world = world;
    this.atmosphere.reset();
    this.terrain.dispose();
    this.terrain = new TerrainView(world);
    this.scene.add(this.terrain.group);
    this.rebuild();
    this.backdrop.frame(world.width, world.height, SLAB_BASE);
    this.rig.resetTo(world.width, world.height, (x, z) => groundHeight(this.world, x, z));
    world.changes.clear();
  }

  /** The ground under a point on screen, in pixels from the top left. */
  groundUnder(px: number, py: number): Vector3 | null {
    const point = new Vector2((px / window.innerWidth) * 2 - 1, 1 - (py / window.innerHeight) * 2);
    return pickGround(this.world, this.rig.rayThrough(point).ray);
  }

  tileUnder(px: number, py: number): { x: number; y: number } | null {
    const at = this.groundUnder(px, py);
    if (!at) return null;
    const x = Math.floor(at.x / TILE);
    const y = Math.floor(at.z / TILE);
    return this.world.inside(x, y) ? { x, y } : null;
  }

  /** Where the middle of a tile is on screen, in pixels. */
  screenOf(x: number, y: number): { x: number; y: number } {
    const at = new Vector3((x + 0.5) * TILE, 0, (y + 0.5) * TILE);
    at.y = Math.max(WATER_SURFACE, groundHeight(this.world, at.x, at.z));
    at.project(this.rig.camera);
    return { x: ((at.x + 1) / 2) * window.innerWidth, y: ((1 - at.y) / 2) * window.innerHeight };
  }

  setHover(tile: { x: number; y: number } | null): void {
    if (tile) this.hoverMarks.set(this.world, [{ ...tile, color: new Color(PALETTE.select), fill: 0.12, border: 0.95 }]);
    else this.hoverMarks.clear();
  }

  /** Frames a building or a single tile as chosen. */
  select(area: Pick<Building, 'x' | 'y' | 'w' | 'h'> | null): void {
    if (!area) return this.selectMarks.clear();
    const marks: Mark[] = [];
    for (const i of this.world.tilesOf(area)) marks.push({ x: i % this.world.width, y: Math.floor(i / this.world.width), color: new Color(PALETTE.select), fill: 0.22, border: 1 });
    this.selectMarks.set(this.world, marks);
  }

  /** Shows zones clearly on every tile, built on or not. */
  setPlanning(on: boolean): void {
    if (this.planning === on) return;
    this.planning = on;
    this.zonesDirty = true;
  }

  /** Photo mode: only the city itself, with no signs or marks, and a freer camera. */
  setPhoto(on: boolean): void {
    this.photo = on;
    this.zonesDirty = true;
    this.badges.visible = !on;
    this.rig.setFree(on);
    if (!on) return;
    this.overlay.show(this.world, null);
    this.setHover(null);
    this.select(null);
  }

  /** A sharp picture of what is on screen now. */
  picture(): Promise<Blob | null> {
    const { innerWidth: w, innerHeight: h, devicePixelRatio } = window;
    this.renderer.setPixelRatio(Math.max(1, Math.min(4096 / w, Math.max(2, devicePixelRatio))));
    this.renderer.setSize(w, h, false);
    this.updateDetail();
    this.renderer.render(this.scene, this.rig.camera);
    const taken = new Promise<Blob | null>((done) => this.renderer.domElement.toBlob(done, 'image/png'));
    this.resize();
    this.renderer.render(this.scene, this.rig.camera);
    return taken;
  }

  /** A small picture for the list of saved cities, as a data address. */
  thumbnail(width = 256, height = 160): string {
    const from = this.renderer.domElement;
    this.renderer.render(this.scene, this.rig.camera);
    const small = document.createElement('canvas');
    small.width = width;
    small.height = height;
    const c = small.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    const scale = Math.min(from.width / width, from.height / height);
    c.drawImage(from, (from.width - width * scale) / 2, (from.height - height * scale) / 2, width * scale, height * scale, 0, 0, width, height);
    return small.toDataURL('image/webp', 0.8);
  }

  private drawZones(): void {
    const { world } = this;
    const marks: Mark[] = [];
    for (let i = 0; i < world.size; i++) {
      if (this.photo || !world.zone[i] || (world.buildingAt[i] && !this.planning)) continue;
      marks.push({ x: i % world.width, y: Math.floor(i / world.width), color: ZONES[zoneKind(world.zone[i])], fill: this.planning ? 0.5 : 0.26, border: this.planning ? 0.95 : 0.5 });
    }
    this.zoneMarks.set(world, marks);
    this.zonesDirty = false;
  }

  updateDetail(): void {
    const drawn = this.stats.triangles;
    if (drawn > DRAWING.most) this.pressure = Math.min(DRAWING.furthest, this.pressure * DRAWING.tighten);
    else if (drawn < DRAWING.calm) this.pressure = Math.max(1, this.pressure / DRAWING.relax);
    const { camera } = this.rig;
    const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const sphere = new Sphere();
    const pixels = this.rig.pixelsAtOne(this.renderer.domElement.clientHeight || window.innerHeight);
    for (const batch of this.batches)
      batch.updateDetail(camera.position, pixels, (centre, radius) => {
        sphere.center.copy(centre);
        sphere.radius = radius * 1.3;
        return frustum.intersectsSphere(sphere);
      }, this.pressure);
  }

  render(dt: number): void {
    sceneUniforms.uTime.value += dt;
    const { atmosphere, rig, world } = this;
    atmosphere.update(world, this.pace > 0 ? dt : 0, dt);
    this.zoneMarks.dim(this.planning ? 1 : 1 - 0.7 * atmosphere.snow, 1 - 0.55 * atmosphere.night);
    this.trees.animate(dt);
    this.rides.animate(this.pace > 0 ? dt : 0);
    this.puffs.update(world, dt, rig.target);
    this.lightMap.update(world, dt);
    this.clouds.update(this.pace > 0 ? dt : 0, world.width, world.height, atmosphere.look.cover, atmosphere.look.wind, atmosphere.night, rig.camera.position);
    this.precipitation.update(dt, atmosphere.look.rain, atmosphere.look.snow, rig.target, rig.distance, world.width, world.height, atmosphere.lightOn(this.lightColor));
    this.cars.onPose = this.headlights.begin(Math.max(atmosphere.night, atmosphere.look.rain * 0.35)) ? (m, reach) => this.headlights.add(m, reach) : null;
    this.buildings.animate(dt);
    this.trains.update(dt * this.pace);
    this.cars.blocked = this.trains.blocked;
    this.cars.update(dt * this.pace);
    this.headlights.end();
    this.people.update(dt * this.pace, this.rig.distance, this.rig.camera.position);
    if (this.zonesDirty) this.drawZones();
    this.overlay.update(this.world, dt);
    this.badges.update(this.world, dt);
    const moved = this.rig.update(dt);
    this.detailClock -= dt;
    if (this.detailClock <= 0 || (moved && this.detailClock < 0.08)) {
      this.updateDetail();
      this.detailClock = 0.2;
    }
    const reach = Math.min(Math.max(this.world.width, this.world.height) * TILE * 0.78, this.rig.distance * 0.75 + 60);
    this.backdrop.follow(this.rig.camera.position, this.rig.target, reach);
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.rig.camera);
    this.stats.drawCalls = this.renderer.info.render.calls;
    this.stats.triangles = this.renderer.info.render.triangles;
  }
}
