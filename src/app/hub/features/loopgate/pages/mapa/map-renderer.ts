import { gsap } from 'gsap';
import {
  LoopgateAccountState,
  LoopgateMapEdge,
  LoopgateMapNode,
  LoopgateReferralStatus,
  userTitle,
} from '../../loopgate.model';
import {
  BRAZIL_BOUNDS,
  WORLD_BOUNDS,
  WorldBounds,
  WorldGeometry,
  WorldPoint,
  boundsOf,
  insideBrazil,
  project,
} from './map-geo';

export interface MapSettings {
  readonly connections: boolean;
  readonly labels: boolean;
  readonly inactive: boolean;
  readonly animate: boolean;
}

export interface MapItem {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly nodes: readonly LoopgateMapNode[];
}

export interface MapView {
  readonly latitude: number;
  readonly longitude: number;
  readonly zoom: number;
}

export interface MapCallbacks {
  frame(): void;
  hover(item: MapItem | null): void;
  pick(item: MapItem | null): void;
}

interface Star {
  readonly node: LoopgateMapNode;
  readonly world: WorldPoint;
  readonly phase: number;
  readonly speed: number;
  readonly order: number;
  readonly recent: boolean;
  readonly label: string;
  sx: number;
  sy: number;
  item: DrawnItem | null;
}

interface DrawnItem {
  key: string;
  x: number;
  y: number;
  stars: Star[];
  state: LoopgateAccountState;
}

interface Camera {
  cx: number;
  cy: number;
  scale: number;
}

interface StaticCache {
  cx: number;
  cy: number;
  scale: number;
  width: number;
  height: number;
  at: number;
}

interface Palette {
  readonly core: string;
  readonly glow: string;
}

const PALETTE: Readonly<Record<LoopgateAccountState, Palette>> = {
  active: { core: '#f4fbff', glow: '111, 182, 255' },
  suspended: { core: '#ffe4de', glow: '232, 80, 58' },
  deleted: { core: '#c9c7c0', glow: '150, 150, 150' },
};

const EDGE_COLORS: Readonly<Record<LoopgateReferralStatus, string>> = {
  VISITED: '240, 238, 230',
  JOINED: '111, 182, 255',
  CONVERTED: '242, 193, 78',
};

const TAU = Math.PI * 2;
const MAX_SCALE = 600000;
const CLUSTER_CELL = 30;
const HIT_RADIUS = 16;
const DRAG_THRESHOLD = 4;
const STATIC_PAD = 1.4;
const STATIC_IDLE_MS = 90;
const SPRITE = 96;
const STARFIELD = 512;
const DOT_SPACING = 4;
const Y_MIN = 0.1;
const Y_MAX = 0.86;
const RECENT_MS = 15 * 60 * 1000;
const EDGE_SEGMENTS = 28;
const LABEL_LIMIT = 60;
const GRATICULE_STEPS = [30, 15, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05];

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0) / 4294967295;
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function makeSprite(palette: Palette): HTMLCanvasElement {
  const canvas = makeCanvas(SPRITE, SPRITE);
  const ctx = canvas.getContext('2d');
  if (ctx === null) return canvas;
  const half = SPRITE / 2;

  const halo = ctx.createRadialGradient(half, half, 0, half, half, half);
  halo.addColorStop(0, `rgba(${palette.glow}, 0.95)`);
  halo.addColorStop(0.12, `rgba(${palette.glow}, 0.55)`);
  halo.addColorStop(0.4, `rgba(${palette.glow}, 0.12)`);
  halo.addColorStop(1, `rgba(${palette.glow}, 0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, SPRITE, SPRITE);

  ctx.globalCompositeOperation = 'lighter';
  for (const horizontal of [true, false]) {
    const ray = horizontal
      ? ctx.createLinearGradient(0, half, SPRITE, half)
      : ctx.createLinearGradient(half, 0, half, SPRITE);
    ray.addColorStop(0, `rgba(${palette.glow}, 0)`);
    ray.addColorStop(0.5, `rgba(255, 255, 255, 0.85)`);
    ray.addColorStop(1, `rgba(${palette.glow}, 0)`);
    ctx.fillStyle = ray;
    if (horizontal) ctx.fillRect(0, half - 0.75, SPRITE, 1.5);
    else ctx.fillRect(half - 0.75, 0, 1.5, SPRITE);
  }

  ctx.fillStyle = palette.core;
  ctx.beginPath();
  ctx.arc(half, half, SPRITE * 0.055, 0, TAU);
  ctx.fill();
  return canvas;
}

function makeStarfield(): HTMLCanvasElement {
  const canvas = makeCanvas(STARFIELD, STARFIELD);
  const ctx = canvas.getContext('2d');
  if (ctx === null) return canvas;
  for (let i = 0; i < 260; i += 1) {
    const x = hash(`sx${i}`) * STARFIELD;
    const y = hash(`sy${i}`) * STARFIELD;
    const size = 0.3 + hash(`ss${i}`) * 0.9;
    ctx.fillStyle = `rgba(214, 228, 255, ${0.08 + hash(`sa${i}`) * 0.32})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TAU);
    ctx.fill();
  }
  return canvas;
}

export class MapRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites: Record<LoopgateAccountState, HTMLCanvasElement>;
  private readonly starfield = makeStarfield();
  private readonly staticCanvas = makeCanvas(1, 1);
  private readonly staticCtx: CanvasRenderingContext2D | null;
  private readonly camera: Camera = { cx: 0.5, cy: 0.5, scale: 1000 };
  private readonly motion = { intro: 0, edges: 0 };
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private readonly offs: Array<() => void> = [];
  private readonly proxies = new Set<object>();

  private width = 1;
  private height = 1;
  private dpr = 1;
  private staticDpr = 1;
  private geometry: WorldGeometry | null = null;
  private dotPattern: CanvasPattern | null = null;
  private cache: StaticCache | null = null;
  private staticDirty = true;
  private lastCameraChange = 0;

  private stars: Star[] = [];
  private byId = new Map<string, Star>();
  private edges: LoopgateMapEdge[] = [];
  private items: DrawnItem[] = [];
  private layoutKey = '';
  private settings: MapSettings = { connections: false, labels: false, inactive: true, animate: true };
  private reduced = false;

  private frame = 0;
  private running = false;
  private dirty = true;
  private destroyed = false;
  private hoverKey: string | null = null;
  private selectedId: string | null = null;

  private dragging = false;
  private moved = false;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private lastT = 0;
  private velX = 0;
  private velY = 0;
  private pinchDistance = 0;
  private sized = false;
  private introStarted = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: MapCallbacks,
  ) {
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;
    this.staticCtx = this.staticCanvas.getContext('2d');
    this.sprites = {
      active: makeSprite(PALETTE.active),
      suspended: makeSprite(PALETTE.suspended),
      deleted: makeSprite(PALETTE.deleted),
    };
    this.bind();
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    this.invalidate();
  }

  setGeometry(geometry: WorldGeometry | null): void {
    this.geometry = geometry;
    this.staticDirty = true;
    this.cache = null;
    this.invalidate();
  }

  setSettings(settings: MapSettings): void {
    const previous = this.settings;
    this.settings = settings;
    if (previous.inactive !== settings.inactive) this.layoutKey = '';
    if (previous.connections !== settings.connections) {
      gsap.killTweensOf(this.motion, 'edges');
      const target = settings.connections ? 1 : 0;
      if (this.reduced) this.motion.edges = target;
      else {
        gsap.to(this.motion, {
          edges: target,
          duration: settings.connections ? 1.4 : 0.4,
          ease: settings.connections ? 'power2.out' : 'power2.in',
          onUpdate: () => this.invalidate(),
        });
      }
    }
    this.invalidate();
    this.loop();
  }

  setData(nodes: readonly LoopgateMapNode[], edges: readonly LoopgateMapEdge[]): void {
    const now = Date.now();
    const groups = new Map<string, number>();
    const located = nodes.filter(
      (node) =>
        node.latitude !== null &&
        node.longitude !== null &&
        Number.isFinite(node.latitude) &&
        Number.isFinite(node.longitude),
    );

    this.stars = located.map((node, index) => {
      const latitude = node.latitude as number;
      const longitude = node.longitude as number;
      const groupKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
      const slot = groups.get(groupKey) ?? 0;
      groups.set(groupKey, slot + 1);
      const base = project(latitude, longitude);
      const radius = slot === 0 ? 0 : 0.00025 * Math.sqrt(slot);
      const angle = slot * 2.399963;
      const seen = node.lastSeenAt === null ? NaN : Date.parse(node.lastSeenAt);
      return {
        node,
        world: { x: base.x + Math.cos(angle) * radius, y: base.y + Math.sin(angle) * radius },
        phase: hash(node.userId) * TAU,
        speed: 0.6 + hash(`${node.userId}s`) * 1.5,
        order: located.length <= 1 ? 0 : index / (located.length - 1),
        recent: Number.isFinite(seen) && now - seen < RECENT_MS,
        label: userTitle(node),
        sx: 0,
        sy: 0,
        item: null,
      };
    });

    this.byId = new Map(this.stars.map((star) => [star.node.userId, star]));
    this.edges = edges.filter(
      (edge) => this.byId.has(edge.hostId) && this.byId.has(edge.guestId),
    );
    this.layoutKey = '';

    if (this.sized && !this.introStarted && this.stars.length > 0) {
      this.fitDefault(false);
      this.intro();
    }
    this.invalidate();
  }

  resize(width: number, height: number): void {
    if (width < 2 || height < 2) return;
    this.width = width;
    this.height = height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.staticDpr = Math.min(this.dpr, 1.5);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.staticCanvas.width = Math.round(width * STATIC_PAD * this.staticDpr);
    this.staticCanvas.height = Math.round(height * STATIC_PAD * this.staticDpr);
    this.dotPattern = null;
    this.cache = null;
    this.staticDirty = true;
    if (!this.sized) {
      this.sized = true;
      this.fitDefault(false);
      if (this.stars.length > 0) this.intro();
    } else {
      this.constrain();
    }
    this.layoutKey = '';
    this.invalidate();
  }

  start(): void {
    if (this.destroyed || this.running) return;
    this.running = true;
    this.loop();
  }

  stop(): void {
    this.running = false;
    if (this.frame !== 0) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
    this.stopCamera();
    gsap.killTweensOf(this.motion);
    for (const off of this.offs) off();
    this.offs.length = 0;
    this.pointers.clear();
  }

  view(): MapView {
    const longitude = this.camera.cx * 360 - 180;
    const latitude =
      (Math.atan(Math.sinh(Math.PI * (1 - 2 * this.camera.cy))) * 180) / Math.PI;
    return { latitude, longitude, zoom: Math.log2(this.camera.scale / 256) };
  }

  locatedCount(): number {
    return this.stars.length;
  }

  screenOf(userId: string): { x: number; y: number; visible: boolean } | null {
    const star = this.byId.get(userId);
    if (star === undefined) return null;
    const x = star.item === null ? this.toScreenX(star.world.x) : star.item.x;
    const y = star.item === null ? this.toScreenY(star.world.y) : star.item.y;
    const visible =
      this.isShown(star) && x >= -20 && y >= -20 && x <= this.width + 20 && y <= this.height + 20;
    return { x, y, visible };
  }

  screenOfItem(key: string): { x: number; y: number } | null {
    const item = this.items.find((entry) => entry.key === key);
    return item === undefined ? null : { x: item.x, y: item.y };
  }

  setHover(key: string | null): void {
    if (this.hoverKey === key) return;
    this.hoverKey = key;
    this.invalidate();
  }

  setSelected(userId: string | null): void {
    this.selectedId = userId;
    this.invalidate();
  }

  zoomBy(factor: number): void {
    this.zoomAt(this.width / 2, this.height / 2, this.camera.scale * factor, 0.45);
  }

  panBy(dx: number, dy: number): void {
    const camera = this.camera;
    this.flyTo(camera.cx + dx / camera.scale, camera.cy + dy / camera.scale, camera.scale, 0.35);
  }

  fitDefault(animate: boolean): void {
    const shown = this.stars.filter((star) => this.isShown(star));
    let bounds: WorldBounds = BRAZIL_BOUNDS;
    if (shown.length > 0) {
      let inBrazil = 0;
      for (const star of shown) {
        if (insideBrazil(star.node.latitude as number, star.node.longitude as number)) inBrazil += 1;
      }
      if (inBrazil * 2 < shown.length) {
        bounds = boundsOf(shown.map((star) => star.world)) ?? WORLD_BOUNDS;
      }
    }
    this.fit(bounds, animate, 0.14);
  }

  focusNode(userId: string, minZoomScale = 0): void {
    const star = this.byId.get(userId);
    if (star === undefined) return;
    const scale = clamp(Math.max(this.camera.scale, minZoomScale), this.minScale(), MAX_SCALE);
    this.flyTo(star.world.x, star.world.y, scale, 0.9);
  }

  revealNode(userId: string): void {
    const star = this.byId.get(userId);
    if (star === undefined) return;
    let scale = Math.max(this.camera.scale, this.minScale() * 3);
    for (let i = 0; i < 12; i += 1) {
      if (!this.sharesCell(star, scale)) break;
      scale *= 2;
    }
    this.flyTo(star.world.x, star.world.y, clamp(scale, this.minScale(), MAX_SCALE), 1);
  }

  private sharesCell(star: Star, scale: number): boolean {
    const cell = this.cellSize(scale);
    const kx = Math.floor(star.world.x / cell);
    const ky = Math.floor(star.world.y / cell);
    for (const other of this.stars) {
      if (other === star || !this.isShown(other)) continue;
      if (Math.floor(other.world.x / cell) === kx && Math.floor(other.world.y / cell) === ky) {
        return true;
      }
    }
    return false;
  }

  private intro(): void {
    this.introStarted = true;
    gsap.killTweensOf(this.motion, 'intro');
    if (this.reduced) {
      this.motion.intro = 1;
      this.motion.edges = this.settings.connections ? 1 : 0;
      return;
    }
    this.motion.intro = 0;
    gsap.to(this.motion, {
      intro: 1,
      duration: 2,
      ease: 'power2.out',
      onUpdate: () => this.invalidate(),
    });
    const target = { cx: this.camera.cx, cy: this.camera.cy, scale: this.camera.scale };
    this.camera.scale = Math.max(this.minScale(), target.scale * 0.72);
    this.constrain();
    gsap.to(this.camera, {
      cx: target.cx,
      cy: target.cy,
      scale: target.scale,
      duration: 1.8,
      ease: 'expo.out',
      onUpdate: () => this.cameraChanged(),
    });
  }

  private bind(): void {
    const on = <E extends Event>(
      target: EventTarget,
      type: string,
      handler: (event: E) => void,
      options?: AddEventListenerOptions,
    ): void => {
      const listener = handler as EventListener;
      target.addEventListener(type, listener, options);
      this.offs.push(() => target.removeEventListener(type, listener, options));
    };

    on<PointerEvent>(this.canvas, 'pointerdown', (event) => this.onDown(event));
    on<PointerEvent>(this.canvas, 'pointermove', (event) => this.onMove(event));
    on<PointerEvent>(this.canvas, 'pointerup', (event) => this.onUp(event));
    on<PointerEvent>(this.canvas, 'pointercancel', (event) => this.onUp(event));
    on<PointerEvent>(this.canvas, 'pointerleave', () => {
      if (!this.dragging) this.emitHover(null);
    });
    on<WheelEvent>(this.canvas, 'wheel', (event) => this.onWheel(event), { passive: false });
    on<MouseEvent>(this.canvas, 'dblclick', (event) => {
      const point = this.local(event);
      this.zoomAt(point.x, point.y, this.camera.scale * 2, 0.5);
    });
  }

  private local(event: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private onDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = this.local(event);
    this.pointers.set(event.pointerId, point);
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      /* pointer already released */
    }
    this.stopCamera();
    if (this.pointers.size === 1) {
      this.dragging = true;
      this.moved = false;
      this.downX = this.lastX = point.x;
      this.downY = this.lastY = point.y;
      this.lastT = performance.now();
      this.velX = 0;
      this.velY = 0;
    } else if (this.pointers.size === 2) {
      this.moved = true;
      this.pinchDistance = this.pinchSpan();
    }
  }

  private onMove(event: PointerEvent): void {
    const point = this.local(event);
    if (!this.pointers.has(event.pointerId)) {
      this.emitHover(this.itemAt(point.x, point.y));
      return;
    }
    this.pointers.set(event.pointerId, point);

    if (this.pointers.size >= 2) {
      const span = this.pinchSpan();
      const centre = this.pinchCentre();
      if (this.pinchDistance > 0 && span > 0) {
        this.applyZoom(centre.x, centre.y, this.camera.scale * (span / this.pinchDistance));
      }
      this.pinchDistance = span;
      return;
    }

    if (!this.dragging) return;
    const dx = point.x - this.lastX;
    const dy = point.y - this.lastY;
    if (!this.moved && Math.hypot(point.x - this.downX, point.y - this.downY) < DRAG_THRESHOLD) {
      return;
    }
    if (!this.moved) {
      this.moved = true;
      this.emitHover(null);
      this.canvas.style.cursor = 'grabbing';
    }
    const now = performance.now();
    const dt = Math.max(1, now - this.lastT);
    this.velX = this.velX * 0.6 + (dx / dt) * 0.4;
    this.velY = this.velY * 0.6 + (dy / dt) * 0.4;
    this.lastX = point.x;
    this.lastY = point.y;
    this.lastT = now;
    this.camera.cx -= dx / this.camera.scale;
    this.camera.cy -= dy / this.camera.scale;
    this.cameraChanged();
  }

  private onUp(event: PointerEvent): void {
    if (!this.pointers.has(event.pointerId)) return;
    const point = this.local(event);
    this.pointers.delete(event.pointerId);
    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      /* capture already gone */
    }

    if (this.pointers.size === 1) {
      const rest = this.pointers.values().next().value;
      if (rest !== undefined) {
        this.lastX = rest.x;
        this.lastY = rest.y;
        this.lastT = performance.now();
        this.velX = 0;
        this.velY = 0;
      }
      return;
    }
    if (this.pointers.size > 0) return;

    const wasDragging = this.dragging;
    this.dragging = false;
    this.canvas.style.cursor = '';
    if (!wasDragging) return;

    if (!this.moved) {
      if (event.type === 'pointerup') this.click(point.x, point.y);
      return;
    }

    const idle = performance.now() - this.lastT;
    const speed = Math.hypot(this.velX, this.velY);
    if (this.reduced || idle > 80 || speed < 0.05) return;
    const throwMs = 320;
    gsap.to(this.camera, {
      cx: this.camera.cx - (this.velX * throwMs) / this.camera.scale,
      cy: this.camera.cy - (this.velY * throwMs) / this.camera.scale,
      duration: 0.9,
      ease: 'power3.out',
      onUpdate: () => this.cameraChanged(),
    });
  }

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    const point = this.local(event);
    const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1;
    const delta = clamp(event.deltaY * unit, -400, 400);
    const factor = Math.exp(-delta * (event.ctrlKey ? 0.012 : 0.0022));
    this.stopCamera();
    this.applyZoom(point.x, point.y, this.camera.scale * factor);
  }

  private click(x: number, y: number): void {
    const item = this.itemAt(x, y);
    if (item !== null && item.nodes.length > 1) {
      const drawn = this.items.find((entry) => entry.key === item.key);
      if (drawn !== undefined) this.zoomIntoCluster(drawn);
      this.callbacks.pick(null);
      return;
    }
    this.callbacks.pick(item);
  }

  private zoomIntoCluster(item: DrawnItem): void {
    const bounds = boundsOf(item.stars.map((star) => star.world));
    if (bounds === null) return;
    const before = this.camera.scale;
    this.fit(bounds, true, 0.3);
    const target = this.fitScale(bounds, 0.3);
    if (target <= before * 1.2) {
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      this.flyTo(cx, cy, clamp(before * 3, this.minScale(), MAX_SCALE), 0.8);
    }
  }

  private pinchSpan(): number {
    const points = Array.from(this.pointers.values());
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  private pinchCentre(): { x: number; y: number } {
    const points = Array.from(this.pointers.values());
    if (points.length < 2) return { x: this.width / 2, y: this.height / 2 };
    return { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
  }

  private emitHover(item: MapItem | null): void {
    const key = item === null ? null : item.key;
    if (key === this.hoverKey) return;
    this.hoverKey = key;
    this.canvas.style.cursor = item === null ? '' : 'pointer';
    this.invalidate();
    this.callbacks.hover(item);
  }

  private itemAt(x: number, y: number): MapItem | null {
    this.layout();
    let best: DrawnItem | null = null;
    let bestDistance = Infinity;
    for (const item of this.items) {
      const distance = Math.hypot(item.x - x, item.y - y);
      const reach = item.stars.length > 1 ? HIT_RADIUS + 6 : HIT_RADIUS;
      if (distance <= reach && distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    }
    return best === null ? null : this.expose(best);
  }

  private expose(item: DrawnItem): MapItem {
    return { key: item.key, x: item.x, y: item.y, nodes: item.stars.map((star) => star.node) };
  }

  private minScale(): number {
    return Math.max(this.width, this.height / (Y_MAX - Y_MIN));
  }

  private constrain(): void {
    const camera = this.camera;
    camera.scale = clamp(camera.scale, this.minScale(), MAX_SCALE);
    const halfW = this.width / 2 / camera.scale;
    const halfH = this.height / 2 / camera.scale;
    camera.cx = halfW >= 0.5 ? 0.5 : clamp(camera.cx, halfW, 1 - halfW);
    const top = Y_MIN + halfH;
    const bottom = Y_MAX - halfH;
    camera.cy = top >= bottom ? (Y_MIN + Y_MAX) / 2 : clamp(camera.cy, top, bottom);
  }

  private cameraChanged(): void {
    this.constrain();
    this.lastCameraChange = performance.now();
    this.staticDirty = true;
    this.invalidate();
  }

  private applyZoom(x: number, y: number, scale: number): void {
    const camera = this.camera;
    const next = clamp(scale, this.minScale(), MAX_SCALE);
    const wx = camera.cx + (x - this.width / 2) / camera.scale;
    const wy = camera.cy + (y - this.height / 2) / camera.scale;
    camera.scale = next;
    camera.cx = wx - (x - this.width / 2) / next;
    camera.cy = wy - (y - this.height / 2) / next;
    this.cameraChanged();
  }

  private zoomAt(x: number, y: number, scale: number, duration: number): void {
    const target = clamp(scale, this.minScale(), MAX_SCALE);
    this.stopCamera();
    if (this.reduced) {
      this.applyZoom(x, y, target);
      return;
    }
    const proxy = { log: Math.log(this.camera.scale) };
    gsap.to(proxy, {
      log: Math.log(target),
      duration,
      ease: 'power3.out',
      onUpdate: () => this.applyZoom(x, y, Math.exp(proxy.log)),
      onComplete: () => void this.proxies.delete(proxy),
    });
    this.proxies.add(proxy);
  }

  private stopCamera(): void {
    gsap.killTweensOf(this.camera);
    for (const proxy of this.proxies) gsap.killTweensOf(proxy);
    this.proxies.clear();
  }

  private fitScale(bounds: WorldBounds, padding: number): number {
    const spanX = Math.max(bounds.maxX - bounds.minX, 1e-6);
    const spanY = Math.max(bounds.maxY - bounds.minY, 1e-6);
    const usable = 1 - padding * 2;
    const scale = Math.min((this.width * usable) / spanX, (this.height * usable) / spanY);
    return clamp(scale, this.minScale(), Math.min(MAX_SCALE, this.minScale() * 220));
  }

  private fit(bounds: WorldBounds, animate: boolean, padding: number): void {
    const scale = this.fitScale(bounds, padding);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    if (!animate || this.reduced) {
      this.stopCamera();
      this.camera.cx = cx;
      this.camera.cy = cy;
      this.camera.scale = scale;
      this.cameraChanged();
      return;
    }
    this.flyTo(cx, cy, scale, 1.1);
  }

  private flyTo(cx: number, cy: number, scale: number, duration: number): void {
    this.stopCamera();
    if (this.reduced) {
      this.camera.cx = cx;
      this.camera.cy = cy;
      this.camera.scale = scale;
      this.cameraChanged();
      return;
    }
    const proxy = { t: 0 };
    const from = { cx: this.camera.cx, cy: this.camera.cy, log: Math.log(this.camera.scale) };
    const toLog = Math.log(scale);
    gsap.to(proxy, {
      t: 1,
      duration,
      ease: 'power3.inOut',
      onUpdate: () => {
        this.camera.scale = Math.exp(from.log + (toLog - from.log) * proxy.t);
        this.camera.cx = from.cx + (cx - from.cx) * proxy.t;
        this.camera.cy = from.cy + (cy - from.cy) * proxy.t;
        this.cameraChanged();
      },
      onComplete: () => void this.proxies.delete(proxy),
    });
    this.proxies.add(proxy);
  }

  private toScreenX(x: number): number {
    return (x - this.camera.cx) * this.camera.scale + this.width / 2;
  }

  private toScreenY(y: number): number {
    return (y - this.camera.cy) * this.camera.scale + this.height / 2;
  }

  private isShown(star: Star): boolean {
    return this.settings.inactive || star.node.state === 'active';
  }

  private cellSize(scale: number): number {
    const level = Math.floor(Math.log2(scale));
    return CLUSTER_CELL / Math.pow(2, level);
  }

  private layout(): void {
    const camera = this.camera;
    const level = Math.floor(Math.log2(camera.scale));
    const key = `${level}|${this.settings.inactive}|${this.stars.length}`;

    if (key !== this.layoutKey) {
      this.layoutKey = key;
      const cell = this.cellSize(camera.scale);
      const groups = new Map<string, DrawnItem>();
      for (const star of this.stars) {
        star.item = null;
        if (!this.isShown(star)) continue;
        const cellKey = `${Math.floor(star.world.x / cell)}:${Math.floor(star.world.y / cell)}`;
        let item = groups.get(cellKey);
        if (item === undefined) {
          item = { key: cellKey, x: 0, y: 0, stars: [], state: star.node.state };
          groups.set(cellKey, item);
        }
        item.stars.push(star);
        star.item = item;
      }
      this.items = Array.from(groups.values());
      for (const item of this.items) {
        if (item.stars.length === 1) item.key = `u:${item.stars[0].node.userId}`;
        else {
          item.key = `c:${level}:${item.key}`;
          item.state = item.stars.some((star) => star.node.state === 'active')
            ? 'active'
            : item.stars[0].node.state;
        }
      }
    }

    for (const item of this.items) {
      let x = 0;
      let y = 0;
      for (const star of item.stars) {
        star.sx = this.toScreenX(star.world.x);
        star.sy = this.toScreenY(star.world.y);
        x += star.sx;
        y += star.sy;
      }
      item.x = x / item.stars.length;
      item.y = y / item.stars.length;
    }
  }

  private invalidate(): void {
    this.dirty = true;
    this.loop();
  }

  private loop(): void {
    if (!this.running || this.destroyed || this.frame !== 0) return;
    this.frame = requestAnimationFrame((time) => {
      this.frame = 0;
      if (!this.running || this.destroyed) return;
      const animating = this.settings.animate && !this.reduced;
      if (this.dirty || animating || this.staticDirty) {
        this.dirty = false;
        this.draw(time);
        this.callbacks.frame();
      }
      if (animating || this.dirty || this.staticDirty) this.loop();
    });
  }

  private draw(time: number): void {
    const ctx = this.ctx;
    const width = this.width;
    const height = this.height;
    const seconds = time / 1000;
    const animating = this.settings.animate && !this.reduced;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    const sky = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.75,
    );
    sky.addColorStop(0, '#0c1424');
    sky.addColorStop(0.55, '#080b14');
    sky.addColorStop(1, '#040508');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    this.drawStarfield(seconds, animating);
    this.drawStatic(time);
    this.layout();
    this.drawGraticuleLabels();
    if (this.motion.edges > 0.001) this.drawEdges(seconds, animating);
    this.drawStars(seconds, animating);
    if (this.settings.labels) this.drawLabels();
  }

  private drawStarfield(seconds: number, animating: boolean): void {
    const ctx = this.ctx;
    const camera = this.camera;
    const drift = animating ? seconds * 1.2 : 0;
    const depth = Math.log2(camera.scale) * 9;
    const offsetX = -(((camera.cx * 900 + drift) % STARFIELD) + STARFIELD) % STARFIELD;
    const offsetY = -(((camera.cy * 900 + depth) % STARFIELD) + STARFIELD) % STARFIELD;
    ctx.globalAlpha = 0.9;
    for (let x = offsetX; x < this.width; x += STARFIELD) {
      for (let y = offsetY; y < this.height; y += STARFIELD) {
        ctx.drawImage(this.starfield, x, y);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawStatic(time: number): void {
    const camera = this.camera;
    const cache = this.cache;
    const paddedW = this.width * STATIC_PAD;
    const paddedH = this.height * STATIC_PAD;

    let needs = cache === null;
    if (cache !== null && this.staticDirty) {
      const ratio = camera.scale / cache.scale;
      const left = (cache.cx - cache.width / 2 / cache.scale - camera.cx) * camera.scale + this.width / 2;
      const top = (cache.cy - cache.height / 2 / cache.scale - camera.cy) * camera.scale + this.height / 2;
      const covered =
        left <= 0 &&
        top <= 0 &&
        left + cache.width * ratio >= this.width &&
        top + cache.height * ratio >= this.height;
      const scaled = Math.abs(ratio - 1) > 0.002;
      const idle = time - this.lastCameraChange > STATIC_IDLE_MS;
      const stale = time - cache.at > 140;
      if (!covered && stale) needs = true;
      else if (scaled && (idle || ((ratio > 1.6 || ratio < 0.6) && stale))) needs = true;
      else if (!scaled && covered) this.staticDirty = false;
      else if (!scaled && idle) needs = true;
    }

    if (needs) {
      this.renderStatic(paddedW, paddedH, time);
      this.staticDirty = false;
    }

    const current = this.cache;
    if (current === null) return;
    const ratio = camera.scale / current.scale;
    const left =
      (current.cx - current.width / 2 / current.scale - camera.cx) * camera.scale + this.width / 2;
    const top =
      (current.cy - current.height / 2 / current.scale - camera.cy) * camera.scale + this.height / 2;
    this.ctx.drawImage(this.staticCanvas, left, top, current.width * ratio, current.height * ratio);
  }

  private pattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    if (this.dotPattern !== null) return this.dotPattern;
    const size = Math.max(2, Math.round(DOT_SPACING * this.staticDpr));
    const tile = makeCanvas(size, size);
    const tileCtx = tile.getContext('2d');
    if (tileCtx === null) return null;
    tileCtx.fillStyle = 'rgba(150, 196, 255, 0.5)';
    tileCtx.beginPath();
    tileCtx.arc(size / 2, size / 2, Math.max(0.6, size * 0.19), 0, TAU);
    tileCtx.fill();
    this.dotPattern = ctx.createPattern(tile, 'repeat');
    return this.dotPattern;
  }

  private renderStatic(width: number, height: number, time: number): void {
    const ctx = this.staticCtx;
    if (ctx === null) return;
    const camera = this.camera;
    const k = this.staticDpr;
    const scale = camera.scale;
    const tx = width / 2 - camera.cx * scale;
    const ty = height / 2 - camera.cy * scale;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.staticCanvas.width, this.staticCanvas.height);

    ctx.setTransform(k, 0, 0, k, 0, 0);
    this.renderGraticule(ctx, width, height, scale, tx, ty);

    const geometry = this.geometry;
    if (geometry !== null) {
      ctx.save();
      ctx.setTransform(scale * k, 0, 0, scale * k, tx * k, ty * k);
      ctx.clip(geometry.land, 'evenodd');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(88, 140, 214, 0.075)';
      ctx.fillRect(0, 0, this.staticCanvas.width, this.staticCanvas.height);
      const pattern = this.pattern(ctx);
      if (pattern !== null) {
        const tile = Math.max(2, Math.round(DOT_SPACING * k));
        const ox = (((tx * k) % tile) + tile) % tile;
        const oy = (((ty * k) % tile) + tile) % tile;
        pattern.setTransform(new DOMMatrix([1, 0, 0, 1, ox, oy]));
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, this.staticCanvas.width, this.staticCanvas.height);
      }
      ctx.restore();

      ctx.setTransform(scale * k, 0, 0, scale * k, tx * k, ty * k);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(150, 196, 255, 0.16)';
      ctx.lineWidth = 0.7 / scale;
      ctx.stroke(geometry.borders);
      ctx.strokeStyle = 'rgba(111, 182, 255, 0.1)';
      ctx.lineWidth = 5 / scale;
      ctx.stroke(geometry.coast);
      ctx.strokeStyle = 'rgba(176, 214, 255, 0.5)';
      ctx.lineWidth = 0.9 / scale;
      ctx.stroke(geometry.coast);
    }

    this.cache = { cx: camera.cx, cy: camera.cy, scale, width, height, at: time };
  }

  private graticuleStep(scale: number): number {
    const degreesPerPixel = 360 / scale;
    for (let i = GRATICULE_STEPS.length - 1; i >= 0; i -= 1) {
      if (GRATICULE_STEPS[i] >= degreesPerPixel * 110) return GRATICULE_STEPS[i];
    }
    return GRATICULE_STEPS[0];
  }

  private renderGraticule(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scale: number,
    tx: number,
    ty: number,
  ): void {
    const step = this.graticuleStep(scale);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(150, 196, 255, 0.055)';
    ctx.beginPath();
    const west = ((0 - tx) / scale) * 360 - 180;
    const east = ((width - tx) / scale) * 360 - 180;
    for (let lon = Math.ceil(west / step) * step; lon <= east; lon += step) {
      const x = Math.round(((lon + 180) / 360) * scale + tx) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let lat = -80; lat <= 80; lat += step) {
      const y = Math.round(project(lat, 0).y * scale + ty) + 0.5;
      if (y < 0 || y > height) continue;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    const equator = Math.round(project(0, 0).y * scale + ty) + 0.5;
    if (equator >= 0 && equator <= height) {
      ctx.strokeStyle = 'rgba(150, 196, 255, 0.12)';
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.moveTo(0, equator);
      ctx.lineTo(width, equator);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawGraticuleLabels(): void {
    const ctx = this.ctx;
    const camera = this.camera;
    const step = this.graticuleStep(camera.scale);
    const digits = step < 1 ? 2 : 0;
    ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(176, 214, 255, 0.32)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    for (let lat = -80; lat <= 80; lat += step) {
      const y = this.toScreenY(project(lat, 0).y);
      if (y < 24 || y > this.height - 24) continue;
      const suffix = lat === 0 ? '' : lat > 0 ? 'N' : 'S';
      ctx.fillText(`${Math.abs(lat).toFixed(digits)}°${suffix}`, 10, y - 7);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const west = (camera.cx - this.width / 2 / camera.scale) * 360 - 180;
    const east = (camera.cx + this.width / 2 / camera.scale) * 360 - 180;
    for (let lon = Math.ceil(west / step) * step; lon <= east; lon += step) {
      const x = this.toScreenX((lon + 180) / 360);
      if (x < 60 || x > this.width - 60) continue;
      const suffix = lon === 0 ? '' : lon > 0 ? 'L' : 'O';
      ctx.fillText(`${Math.abs(lon).toFixed(digits)}°${suffix}`, x, this.height - 10);
    }
  }

  private appear(order: number): number {
    const intro = this.motion.intro;
    if (intro >= 1) return 1;
    return clamp((intro - order * 0.6) / 0.4, 0, 1);
  }

  private anchor(star: Star): { x: number; y: number } {
    const item = star.item;
    if (item === null) return { x: star.sx, y: star.sy };
    return { x: item.x, y: item.y };
  }

  private drawEdges(seconds: number, animating: boolean): void {
    const ctx = this.ctx;
    const reveal = this.motion.edges * clamp((this.motion.intro - 0.35) / 0.65, 0, 1);
    if (reveal <= 0.001) return;
    const selected = this.selectedId;
    const margin = 80;

    ctx.lineCap = 'round';
    for (let index = 0; index < this.edges.length; index += 1) {
      const edge = this.edges[index];
      const host = this.byId.get(edge.hostId);
      const guest = this.byId.get(edge.guestId);
      if (host === undefined || guest === undefined) continue;
      if (host.item === null || guest.item === null || host.item === guest.item) continue;

      const a = this.anchor(host);
      const b = this.anchor(guest);
      if (
        (a.x < -margin && b.x < -margin) ||
        (a.y < -margin && b.y < -margin) ||
        (a.x > this.width + margin && b.x > this.width + margin) ||
        (a.y > this.height + margin && b.y > this.height + margin)
      ) {
        continue;
      }

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 6) continue;
      const lift = Math.min(distance * 0.24, 220);
      const side = dx >= 0 ? 1 : -1;
      const cxp = (a.x + b.x) / 2 + (dy / distance) * lift * side;
      const cyp = (a.y + b.y) / 2 - (dx / distance) * lift * side;

      const related = selected !== null && (edge.hostId === selected || edge.guestId === selected);
      const dim = selected !== null && !related ? 0.25 : 1;
      const color = EDGE_COLORS[edge.status] ?? EDGE_COLORS.JOINED;
      const base = edge.status === 'VISITED' ? 0.22 : edge.status === 'CONVERTED' ? 0.75 : 0.55;
      const alpha = base * dim * (related ? 1.5 : 1);

      const steps = Math.max(2, Math.round(EDGE_SEGMENTS * reveal));
      ctx.setLineDash(edge.status === 'VISITED' ? [3, 6] : []);
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const u = Math.min(i / EDGE_SEGMENTS, reveal);
        const mt = 1 - u;
        const px = mt * mt * a.x + 2 * mt * u * cxp + u * u * b.x;
        const py = mt * mt * a.y + 2 * mt * u * cyp + u * u * b.y;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = `rgba(${color}, ${Math.min(1, alpha * 0.28)})`;
      ctx.lineWidth = related ? 5 : 3.5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(${color}, ${Math.min(1, alpha)})`;
      ctx.lineWidth = related ? 1.6 : 1;
      ctx.stroke();
      ctx.setLineDash([]);

      if (!animating || reveal < 0.99) continue;
      const pace = 0.16 + hash(edge.hostId + edge.guestId) * 0.12;
      const head = (seconds * pace + hash(edge.guestId)) % 1;
      ctx.globalCompositeOperation = 'lighter';
      for (let trail = 0; trail < 7; trail += 1) {
        const t = head - trail * 0.012;
        if (t < 0) break;
        const mt = 1 - t;
        const px = mt * mt * a.x + 2 * mt * t * cxp + t * t * b.x;
        const py = mt * mt * a.y + 2 * mt * t * cyp + t * t * b.y;
        const fade = (1 - trail / 7) * dim;
        ctx.fillStyle = `rgba(${color}, ${0.85 * fade})`;
        ctx.beginPath();
        ctx.arc(px, py, (trail === 0 ? 2.4 : 1.6) * (0.6 + fade * 0.4), 0, TAU);
        ctx.fill();
        if (trail === 0) {
          ctx.globalAlpha = 0.8 * dim;
          const sprite = this.sprites.active;
          ctx.drawImage(sprite, px - 11, py - 11, 22, 22);
          ctx.globalAlpha = 1;
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  private drawStars(seconds: number, animating: boolean): void {
    const ctx = this.ctx;
    const margin = 60;
    const selected = this.selectedId;

    for (const item of this.items) {
      if (
        item.x < -margin ||
        item.y < -margin ||
        item.x > this.width + margin ||
        item.y > this.height + margin
      ) {
        continue;
      }

      const lead = item.stars[0];
      const count = item.stars.length;
      const appear = this.appear(lead.order);
      if (appear <= 0) continue;
      const back = appear - 1;
      const pop = appear >= 1 ? 1 : Math.max(0, 1 + 2.70158 * back * back * back + 1.70158 * back * back);
      const twinkle = animating ? Math.sin(seconds * lead.speed + lead.phase) : 0;
      const hovered = this.hoverKey === item.key;
      const isSelected = count === 1 && selected === lead.node.userId;
      const emphasis = hovered || isSelected ? 1.35 : 1;
      const base = count > 1 ? 30 + Math.min(26, Math.log2(count) * 7) : 24;
      const size = base * emphasis * pop * (1 + twinkle * 0.14);
      const sprite = this.sprites[item.state];

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp((0.78 + twinkle * 0.22) * appear, 0, 1);
      ctx.drawImage(sprite, item.x - size, item.y - size, size * 2, size * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      if (animating && count === 1 && lead.recent) {
        const wave = (seconds * 0.6 + lead.phase) % 1;
        ctx.strokeStyle = `rgba(${PALETTE[item.state].glow}, ${0.55 * (1 - wave)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(item.x, item.y, 5 + wave * 20, 0, TAU);
        ctx.stroke();
      }

      if (count > 1) {
        const radius = 9 + Math.min(8, Math.log2(count) * 2);
        ctx.fillStyle = 'rgba(8, 12, 22, 0.82)';
        ctx.beginPath();
        ctx.arc(item.x, item.y, radius, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `rgba(${PALETTE[item.state].glow}, ${hovered ? 0.95 : 0.6})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#f0eee6';
        ctx.font = '600 10px "IBM Plex Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(count > 999 ? '999+' : String(count), item.x, item.y + 0.5);
      } else if (hovered || isSelected) {
        ctx.strokeStyle = `rgba(${PALETTE[item.state].glow}, 0.9)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(item.x, item.y, isSelected ? 11 : 9, 0, TAU);
        ctx.stroke();
      }
    }
  }

  private drawLabels(): void {
    const ctx = this.ctx;
    const visible = this.items.filter(
      (item) =>
        item.stars.length === 1 &&
        item.x > 0 &&
        item.y > 0 &&
        item.x < this.width &&
        item.y < this.height,
    );
    if (visible.length === 0 || visible.length > LABEL_LIMIT) return;
    ctx.font = '11px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const item of visible) {
      const star = item.stars[0];
      if (this.appear(star.order) < 1) continue;
      const text = star.label.length > 26 ? `${star.label.slice(0, 25)}…` : star.label;
      const x = item.x + 12;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(4, 5, 8, 0.85)';
      ctx.strokeText(text, x, item.y);
      ctx.fillStyle = 'rgba(240, 238, 230, 0.86)';
      ctx.fillText(text, x, item.y);
    }
  }
}
