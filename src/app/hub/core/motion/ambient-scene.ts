import * as THREE from 'three';
import { prefersReducedMotion } from './motion';

export interface AmbientScene {
  mount(host: HTMLElement): void;
  setActivity(level: number): void;
  setDormant(dormant: boolean): void;
  destroy(): void;
}

const PAPER = 0xf0eee6;
const PARTICLE_COUNT = 880;
const FIELD_RADIUS = 3.2;
const MAX_PIXEL_RATIO = 2;
const DORMANT_OPACITY = 0.05;
const BASE_OPACITY = 0.14;
const ACTIVE_OPACITY = 0.4;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function webglAvailable(): boolean {
  if (typeof document === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const context =
      probe.getContext('webgl2') ??
      probe.getContext('webgl') ??
      probe.getContext('experimental-webgl');
    if (context === null) return false;
    const lose = (context as WebGLRenderingContext).getExtension('WEBGL_lose_context');
    if (lose !== null) lose.loseContext();
    return true;
  } catch {
    return false;
  }
}

class ParticleAmbientScene implements AmbientScene {
  private host: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private points: THREE.Points | null = null;
  private pointsGeometry: THREE.BufferGeometry | null = null;
  private pointsMaterial: THREE.PointsMaterial | null = null;
  private mesh: THREE.LineSegments | null = null;
  private meshGeometry: THREE.BufferGeometry | null = null;
  private meshSource: THREE.BufferGeometry | null = null;
  private meshMaterial: THREE.LineBasicMaterial | null = null;
  private observer: ResizeObserver | null = null;
  private frame = 0;
  private targetActivity = 0;
  private activity = 0;
  private dormant = true;
  private paused = false;
  private destroyed = false;
  private elapsed = 0;
  private lastTime = 0;
  private readonly onVisibility = (): void => {
    this.paused = typeof document !== 'undefined' && document.visibilityState !== 'visible';
    if (this.paused) this.stopLoop();
    else this.startLoop();
  };

  mount(host: HTMLElement): void {
    if (this.destroyed || this.host !== null) return;
    this.host = host;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
    camera.position.set(0, 0, 7.4);
    this.camera = camera;

    const positions = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const radius = FIELD_RADIUS * Math.cbrt(Math.random());
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.62;
      positions[i * 3 + 2] = radius * Math.cos(phi);
    }

    const pointsGeometry = new THREE.BufferGeometry();
    pointsGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pointsMaterial = new THREE.PointsMaterial({
      color: PAPER,
      size: 0.014,
      sizeAttenuation: true,
      transparent: true,
      opacity: DORMANT_OPACITY,
      depthWrite: false,
    });
    const points = new THREE.Points(pointsGeometry, pointsMaterial);
    scene.add(points);
    this.pointsGeometry = pointsGeometry;
    this.pointsMaterial = pointsMaterial;
    this.points = points;

    const meshSource = new THREE.IcosahedronGeometry(2.45, 1);
    const meshGeometry = new THREE.WireframeGeometry(meshSource);
    const meshMaterial = new THREE.LineBasicMaterial({
      color: PAPER,
      transparent: true,
      opacity: DORMANT_OPACITY * 0.8,
      depthWrite: false,
    });
    const mesh = new THREE.LineSegments(meshGeometry, meshMaterial);
    scene.add(mesh);
    this.meshSource = meshSource;
    this.meshGeometry = meshGeometry;
    this.meshMaterial = meshMaterial;
    this.mesh = mesh;

    this.resize();

    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(host);
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
      this.paused = document.visibilityState !== 'visible';
    }

    this.renderFrame(0);
    if (!this.paused) this.startLoop();
  }

  setActivity(level: number): void {
    this.targetActivity = clamp01(level);
    if (this.dormant) return;
    this.startLoop();
  }

  setDormant(dormant: boolean): void {
    this.dormant = dormant;
    if (dormant) {
      this.targetActivity = 0;
      this.activity = 0;
      this.stopLoop();
      this.applyOpacity();
      this.renderOnce();
      return;
    }
    if (!this.paused) this.startLoop();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopLoop();

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
    this.observer?.disconnect();
    this.observer = null;

    if (this.points !== null && this.scene !== null) this.scene.remove(this.points);
    if (this.mesh !== null && this.scene !== null) this.scene.remove(this.mesh);

    this.pointsGeometry?.dispose();
    this.pointsMaterial?.dispose();
    this.meshGeometry?.dispose();
    this.meshSource?.dispose();
    this.meshMaterial?.dispose();

    const canvas = this.renderer?.domElement ?? null;
    this.renderer?.dispose();
    if (canvas !== null && canvas.parentNode !== null) canvas.parentNode.removeChild(canvas);

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.points = null;
    this.pointsGeometry = null;
    this.pointsMaterial = null;
    this.mesh = null;
    this.meshGeometry = null;
    this.meshSource = null;
    this.meshMaterial = null;
    this.host = null;
  }

  private startLoop(): void {
    if (this.destroyed || this.paused || this.dormant || this.frame !== 0) return;
    this.lastTime = 0;
    this.frame = requestAnimationFrame((time) => this.tick(time));
  }

  private stopLoop(): void {
    if (this.frame !== 0) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }

  private tick(time: number): void {
    this.frame = 0;
    if (this.destroyed) return;
    const delta = this.lastTime === 0 ? 16 : Math.min(time - this.lastTime, 64);
    this.lastTime = time;
    this.elapsed += delta;
    this.activity += (this.targetActivity - this.activity) * 0.05;
    this.renderFrame(delta);
    if (!this.paused && !this.dormant) {
      this.frame = requestAnimationFrame((next) => this.tick(next));
    }
  }

  private renderFrame(delta: number): void {
    const renderer = this.renderer;
    const scene = this.scene;
    const camera = this.camera;
    if (renderer === null || scene === null || camera === null) return;

    if (!this.dormant && this.points !== null && this.mesh !== null) {
      const speed = 0.00002 + this.activity * 0.00016;
      this.points.rotation.y += delta * speed;
      this.points.rotation.x = Math.sin(this.elapsed * 0.00008) * 0.12 * (0.3 + this.activity);
      this.mesh.rotation.y -= delta * speed * 0.6;
      this.mesh.rotation.z = Math.cos(this.elapsed * 0.00006) * 0.08;
    }

    this.applyOpacity();
    renderer.render(scene, camera);
  }

  private applyOpacity(): void {
    const pointsMaterial = this.pointsMaterial;
    const meshMaterial = this.meshMaterial;
    if (pointsMaterial === null || meshMaterial === null) return;
    if (this.dormant) {
      pointsMaterial.opacity = DORMANT_OPACITY;
      meshMaterial.opacity = DORMANT_OPACITY * 0.8;
      return;
    }
    const opacity = BASE_OPACITY + (ACTIVE_OPACITY - BASE_OPACITY) * this.activity;
    pointsMaterial.opacity = opacity;
    meshMaterial.opacity = opacity * 0.5;
  }

  private renderOnce(): void {
    if (this.renderer === null || this.scene === null || this.camera === null) return;
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const host = this.host;
    const renderer = this.renderer;
    const camera = this.camera;
    if (host === null || renderer === null || camera === null) return;
    const width = Math.max(host.clientWidth, 1);
    const height = Math.max(host.clientHeight, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    this.renderOnce();
  }
}

export function createAmbientScene(): AmbientScene | null {
  if (prefersReducedMotion()) return null;
  if (!webglAvailable()) return null;
  return new ParticleAmbientScene();
}
