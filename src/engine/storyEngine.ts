import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  BRAND_COLORS,
  buildAmazonLettersSvg,
  buildAmazonSmileSvg,
  GOOGLE_G_SVG,
} from '../assets/logos';
import {
  buildExtrudedSvg,
  BuiltSvgGroup,
  recenterPartPivotsToBottom,
} from './svgMeshBuilder';
import { WorkerCharacter } from './workerCharacter';
import { AmazonTruck } from './amazonTruck';
import {
  createAsphaltTextures,
  createAtmosphericSkyTexture,
} from './proceduralTextures';

export interface StoryPurposeSlide {
  phase: number;
  eyebrow: string;
  headline: string;
  highlight: string;
  purpose: string;
  accent: string;
}

export const STORY_PURPOSE_SLIDES: StoryPurposeSlide[] = [
  {
    phase: 0,
    eyebrow: '01 · CURIOSITY IN MOTION',
    headline: 'Every journey starts with',
    highlight: 'a single search.',
    purpose:
      'Google represents human curiosity — bringing ideas, questions, and possibilities rolling forward.',
    accent: '#60a5fa',
  },
  {
    phase: 1,
    eyebrow: '02 · HUMAN EFFORT & PURPOSE',
    headline: 'People turn ideas into',
    highlight: 'real-world action.',
    purpose:
      'Technology alone is never enough — dedicated human effort lifts discovery onto the road of fulfillment.',
    accent: '#34a853',
  },
  {
    phase: 2,
    eyebrow: '03 · INTELLIGENCE MEETS DELIVERY',
    headline: 'Search powered by',
    highlight: 'unstoppable logistics.',
    purpose:
      'When Google’s knowledge rides inside Amazon’s fleet, every mile turns digital intent into tangible reality.',
    accent: '#ff9900',
  },
  {
    phase: 3,
    eyebrow: 'THE PURPOSE · A TO Z',
    headline: 'What you imagine,',
    highlight: 'delivered with a smile.',
    purpose:
      'Bridging curiosity and fulfillment — connecting what you search on Google with what arrives at your door.',
    accent: '#fbbf24',
  },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function easeOutBack(t: number): number {
  const u = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface DustPuff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class CurioArcEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;

  private readonly googleG: BuiltSvgGroup;
  private readonly amazonLetters: BuiltSvgGroup;
  private readonly amazonSmile: BuiltSvgGroup;
  private readonly letterXOffsets: number[];

  private readonly worker: WorkerCharacter;
  private readonly truck: AmazonTruck;
  private readonly trailLine: THREE.Mesh;
  private readonly writeSpark: THREE.Mesh;
  private readonly writeLight: THREE.PointLight;
  private readonly dustPuffs: DustPuff[] = [];

  private readonly onSlideChange?: (slide: StoryPurposeSlide) => void;
  private currentPhase = -1;

  private storyProgress = 0;
  private isUserOrbiting = false;
  private cameraOverrideLocked = false;
  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private resizeObserver: ResizeObserver;
  private holdAtEndTimer = 0;

  private triggeredBounce1 = false;
  private triggeredBounce2 = false;
  private triggeredPickup = false;
  private triggeredLetters = [false, false, false, false, false, false];

  private readonly laneZ = 0.85;
  private readonly writeZ = -1.45;
  private readonly googleRadius = 0.64;
  private readonly googleStopX = -7.25;
  private readonly googleStartX = -7.25 - 2 * Math.PI * 0.64;
  private readonly truckStartX = -0.8;
  private readonly truckEndX = 6.3;
  private readonly wordmarkCenterX = -0.8;
  private readonly wordmarkCenterY = 1.78;

  constructor(
    container: HTMLElement,
    onSlideChange?: (slide: StoryPurposeSlide) => void
  ) {
    this.container = container;
    this.onSlideChange = onSlideChange;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#253347', 28, 82);

    const skyTex = createAtmosphericSkyTexture();
    skyTex.mapping = THREE.EquirectangularReflectionMapping;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(90, 32, 24),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
    );
    this.scene.add(skyDome);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromEquirectangular(skyTex);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.95;

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 160);
    const initZ = this.computeAspectSafeZ(14.5, 9.5);
    this.camera.position.set(-4.6, 2.55, initZ);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.enableZoom = true;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 32.0;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = Math.PI * 0.1;
    this.controls.target.set(-4.6, 1.35, 0.2);

    this.controls.addEventListener('start', () => {
      this.isUserOrbiting = true;
      this.cameraOverrideLocked = true;
    });
    this.controls.addEventListener('end', () => {
      this.isUserOrbiting = false;
    });

    this.renderer.domElement.addEventListener('dblclick', () => {
      this.cameraOverrideLocked = false;
    });

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.2,
      0.4,
      0.86
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    const hemi = new THREE.HemisphereLight('#c8dff7', '#262d38', 0.98);
    this.scene.add(hemi);

    const sunLight = new THREE.DirectionalLight('#fff2db', 2.75);
    sunLight.position.set(11, 15, 11);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 52;
    sunLight.shadow.camera.left = -20;
    sunLight.shadow.camera.right = 20;
    sunLight.shadow.camera.top = 12;
    sunLight.shadow.camera.bottom = -8;
    sunLight.shadow.bias = -0.0004;
    this.scene.add(sunLight);

    const fillCool = new THREE.DirectionalLight('#93c5fd', 0.72);
    fillCool.position.set(-12, 7, -8);
    this.scene.add(fillCool);

    const { map: asphaltMap, roughnessMap: asphaltRough } =
      createAsphaltTextures();
    const groundMat = new THREE.MeshStandardMaterial({
      map: asphaltMap,
      roughnessMap: asphaltRough,
      roughness: 0.85,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const laneLineMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.72,
    });
    for (const zMark of [this.laneZ + 1.6, this.laneZ - 1.6]) {
      const roadLine = new THREE.Mesh(
        new THREE.BoxGeometry(56, 0.006, 0.1),
        laneLineMat
      );
      roadLine.position.set(0, 0.004, zMark);
      roadLine.receiveShadow = true;
      this.scene.add(roadLine);
    }

    const dashMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.65,
    });
    for (let dx = -20; dx <= 20; dx += 2.6) {
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.006, 0.08),
        dashMat
      );
      dash.position.set(dx, 0.004, this.laneZ);
      dash.receiveShadow = true;
      this.scene.add(dash);
    }

    this.buildLogisticsYardBackdrop();

    this.trailLine = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.02, 0.06),
      new THREE.MeshBasicMaterial({
        color: BRAND_COLORS.amazonOrange,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.trailLine.position.set(-4.5, 0.015, this.writeZ);
    this.trailLine.visible = false;
    this.scene.add(this.trailLine);

    this.writeSpark = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#ffd166' })
    );
    this.writeSpark.visible = false;
    this.scene.add(this.writeSpark);

    this.writeLight = new THREE.PointLight('#ff9900', 0, 5.5);
    this.scene.add(this.writeLight);

    this.googleG = buildExtrudedSvg(
      GOOGLE_G_SVG,
      {
        depth: 3.6,
        bevelThickness: 0.36,
        bevelSize: 0.22,
        bevelSegments: 5,
        curveSegments: 28,
        targetHeight: this.googleRadius * 2,
      },
      ['blue', 'green', 'yellow', 'red']
    );
    this.googleG.parts.forEach((p) => {
      p.mesh.castShadow = true;
      p.mesh.receiveShadow = true;
    });
    this.scene.add(this.googleG.group);

    this.amazonLetters = buildExtrudedSvg(
      buildAmazonLettersSvg('#f8fafc'),
      {
        depth: 18,
        bevelThickness: 1.6,
        bevelSize: 0.9,
        bevelSegments: 4,
        curveSegments: 22,
        targetHeight: 1.38,
      },
      ['a1', 'm', 'a2', 'z', 'o', 'n']
    );
    this.letterXOffsets = recenterPartPivotsToBottom(this.amazonLetters);
    this.amazonLetters.parts.forEach((p) => {
      p.mesh.castShadow = true;
      p.mesh.receiveShadow = true;
      p.mesh.scale.setScalar(0.0001);
      p.mesh.visible = false;
    });
    this.amazonLetters.group.position.set(
      this.wordmarkCenterX,
      this.wordmarkCenterY,
      this.writeZ
    );
    this.scene.add(this.amazonLetters.group);

    this.amazonSmile = buildExtrudedSvg(
      buildAmazonSmileSvg(BRAND_COLORS.amazonOrange),
      {
        depth: 18,
        bevelThickness: 1.6,
        bevelSize: 1.0,
        bevelSegments: 5,
        curveSegments: 28,
        targetHeight: 0.924,
      },
      ['smile-arc', 'smile-arrow']
    );
    recenterPartPivotsToBottom(this.amazonSmile);
    this.amazonSmile.parts.forEach((p) => {
      p.mesh.castShadow = true;
      const mat = p.mesh.material as THREE.MeshPhysicalMaterial;
      mat.emissive = new THREE.Color(BRAND_COLORS.amazonOrange);
      mat.emissiveIntensity = 0.25;
      p.mesh.scale.setScalar(0.0001);
      p.mesh.visible = false;
    });
    this.amazonSmile.group.position.set(
      this.wordmarkCenterX - 0.744,
      this.wordmarkCenterY - 1.208,
      this.writeZ + 0.05
    );
    this.scene.add(this.amazonSmile.group);

    this.worker = new WorkerCharacter();
    this.scene.add(this.worker.root);

    this.truck = new AmazonTruck();
    this.truck.root.position.set(this.truckStartX, 0, this.laneZ);
    this.scene.add(this.truck.root);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.emitSlide(0);
    this.animate();
  }

  private emitSlide(phase: number): void {
    if (phase === this.currentPhase) return;
    this.currentPhase = phase;
    const slide = STORY_PURPOSE_SLIDES[phase];
    if (slide) {
      this.onSlideChange?.(slide);
    }
  }

  private computeAspectSafeZ(requiredSpan: number, minZ: number): number {
    const halfW = requiredSpan * 0.5;
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const tanHalfH = tanHalfV * Math.max(this.camera.aspect, 0.55);
    return Math.max(minZ, halfW / tanHalfH);
  }

  private buildLogisticsYardBackdrop(): void {
    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#333d4b',
      roughness: 0.9,
      metalness: 0.05,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#1e2736',
      roughness: 0.82,
      metalness: 0.15,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.55,
      metalness: 0.45,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.35,
      metalness: 0.8,
    });
    const bollardMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.4,
      metalness: 0.2,
    });

    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(64, 0.22, 12),
      concreteMat
    );
    apron.position.set(0, 0.11, -11.5);
    apron.receiveShadow = true;
    this.scene.add(apron);

    const warehouse = new THREE.Mesh(
      new THREE.BoxGeometry(60, 8.2, 6),
      wallMat
    );
    warehouse.position.set(0, 4.1, -16.8);
    warehouse.receiveShadow = true;
    this.scene.add(warehouse);

    const dockLampMat = new THREE.MeshBasicMaterial({ color: '#fcd34d' });
    for (let bx = -18; bx <= 18; bx += 6.4) {
      const bay = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 4.2, 0.18),
        doorMat
      );
      bay.position.set(bx, 2.3, -13.75);
      this.scene.add(bay);

      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.18, 0.22),
        dockLampMat
      );
      lamp.position.set(bx, 4.75, -13.7);
      this.scene.add(lamp);
    }

    for (let px = -14; px <= 14; px += 7) {
      const bollard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.85, 12),
        bollardMat
      );
      bollard.position.set(px + 2.0, 0.425, -5.65);
      bollard.castShadow = true;
      this.scene.add(bollard);

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.1, 6.8, 12),
        steelMat
      );
      pole.position.set(px, 3.4, -5.85);
      pole.castShadow = true;
      this.scene.add(pole);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.1, 1.3),
        steelMat
      );
      arm.position.set(px, 6.75, -5.25);
      this.scene.add(arm);

      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.1, 0.26),
        dockLampMat
      );
      head.position.set(px, 6.68, -4.7);
      this.scene.add(head);
    }
  }

  private spawnDustPuff(x: number, y: number, z: number, color = '#94a3b8'): void {
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.045 + Math.random() * 0.03, 8, 8),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      );
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.25,
        y,
        z + (Math.random() - 0.5) * 0.25
      );
      this.scene.add(mesh);
      this.dustPuffs.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.1,
          0.35 + Math.random() * 0.75,
          (Math.random() - 0.5) * 0.8
        ),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
      });
    }
  }

  private updateDustPuffs(dt: number): void {
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const d = this.dustPuffs[i];
      d.life += dt;
      if (d.life >= d.maxLife) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
        this.dustPuffs.splice(i, 1);
        continue;
      }
      const ratio = d.life / d.maxLife;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.vel.multiplyScalar(0.95);
      d.mesh.scale.setScalar(1 + ratio * 1.6);
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - ratio) * 0.4;
    }
  }

  private resetTriggers(): void {
    this.triggeredBounce1 = false;
    this.triggeredBounce2 = false;
    this.triggeredPickup = false;
    this.triggeredLetters.fill(false);
  }

  private handleResize(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Crisp 22s continuous loop + 3.8s finale purpose hold
    if (this.storyProgress >= 0.996) {
      this.holdAtEndTimer += dt;
      if (this.holdAtEndTimer >= 3.8) {
        this.holdAtEndTimer = 0;
        this.storyProgress = 0;
        this.resetTriggers();
      }
    } else {
      this.storyProgress = Math.min(1, this.storyProgress + dt / 22.0);
    }

    const p = this.storyProgress;
    this.updateDustPuffs(dt);

    // Emit clean phase updates for Purpose backdrop typography
    if (p < 0.24) this.emitSlide(0);
    else if (p < 0.61) this.emitSlide(1);
    else if (p < 0.85) this.emitSlide(2);
    else this.emitSlide(3);

    // Truck motion & hydraulic ramp
    const driveT = smoothstep(0.62, 0.93, p);
    const currentTruckX = lerp(this.truckStartX, this.truckEndX, driveT);
    const isDriving = p > 0.62 && p < 0.93;
    this.truck.root.position.set(currentTruckX, 0, this.laneZ);
    this.truck.updateMotion(currentTruckX, elapsed, isDriving);

    if (isDriving && Math.random() < 0.22) {
      this.spawnDustPuff(currentTruckX - 2.9, 0.1, this.laneZ + 1.0, '#64748b');
    }

    const rampClose = smoothstep(0.585, 0.625, p);
    this.truck.setRampOpen(1 - rampClose);

    // Phase 1: Google 'G' rolls in
    const rollT = clamp01(p / 0.24);
    const rollEase = easeOutCubic(rollT);
    const rollX = lerp(this.googleStartX, this.googleStopX, rollEase);
    const rollAngle = -(rollX - this.googleStopX) / this.googleRadius;
    const bounceHop =
      Math.abs(Math.sin(rollT * Math.PI * 2.5)) *
      0.3 *
      Math.pow(1 - rollT, 1.35);

    if (rollT > 0.34 && !this.triggeredBounce1) {
      this.triggeredBounce1 = true;
      this.spawnDustPuff(rollX, 0.06, this.laneZ, '#94a3b8');
    }
    if (rollT > 0.67 && !this.triggeredBounce2) {
      this.triggeredBounce2 = true;
      this.spawnDustPuff(rollX, 0.06, this.laneZ, '#94a3b8');
    }

    // Phase 2: Real human worker lifts & loads Google into Amazon truck
    const wPos = new THREE.Vector3(-5.1, 0, 2.25);
    let wRotY = -2.15;
    let walkWeight = 0;
    let walkSpeed = 0;
    let crouch = 0;
    let armInward = 0;
    let waveWeight = 0;
    let headYaw = 0;

    if (p < 0.24) {
      wPos.set(-5.1, 0, 2.25);
      wRotY = lerp(-2.15, -1.75, rollT);
      headYaw = lerp(-0.35, 0.15, rollT);
    } else if (p < 0.33) {
      const t = smoothstep(0.24, 0.33, p);
      wPos.set(lerp(-5.1, -6.58, t), 0, lerp(2.25, this.laneZ, t));
      wRotY = lerp(-1.75, -Math.PI / 2, smoothstep(0.24, 0.29, p));
      walkWeight = 1;
      walkSpeed = 1.35;
    } else if (p < 0.39) {
      const t = smoothstep(0.33, 0.39, p);
      wPos.set(-6.58, 0, this.laneZ);
      wRotY = -Math.PI / 2;
      crouch = t;
      armInward = t;
    } else if (p < 0.45) {
      const t = smoothstep(0.39, 0.45, p);
      if (!this.triggeredPickup) {
        this.triggeredPickup = true;
        this.spawnDustPuff(this.googleStopX, 0.08, this.laneZ, '#cbd5e1');
      }
      wPos.set(-6.58, 0, this.laneZ);
      wRotY = -Math.PI / 2;
      crouch = 1 - t;
      armInward = 1;
    } else if (p < 0.545) {
      const tTurn = smoothstep(0.45, 0.48, p);
      const tWalk = smoothstep(0.47, 0.545, p);
      const wx = lerp(-6.58, -3.82, tWalk);
      const rampRatio = clamp01((wx - -6.16) / (-4.08 - -6.16));
      const wy = rampRatio * 0.88;
      wPos.set(wx, wy, this.laneZ);
      wRotY = lerp(-Math.PI / 2, Math.PI / 2, tTurn);
      walkWeight = Math.sin(tWalk * Math.PI);
      walkSpeed = 1.45;
      armInward = 1;
    } else if (p < 0.605) {
      const tExit = smoothstep(0.558, 0.605, p);
      const wx = lerp(-3.82, -5.85, tExit);
      const rampRatio = clamp01((wx - -6.16) / (-4.08 - -6.16));
      const wy = rampRatio * 0.88 * (1 - smoothstep(0.57, 0.6, p));
      const wz = lerp(this.laneZ, 2.38, smoothstep(0.575, 0.605, p));
      wPos.set(wx, wy, wz);
      wRotY = lerp(Math.PI / 2, 0.12, tExit);
      walkWeight = Math.sin(tExit * Math.PI);
      walkSpeed = 1.35;
      armInward = 1 - tExit;
    } else {
      const tWave = smoothstep(0.62, 0.72, p);
      wPos.set(-5.85, 0, 2.38);
      wRotY = lerp(0.12, 0.65, smoothstep(0.64, 0.86, p));
      headYaw = lerp(0, 0.35, smoothstep(0.66, 0.92, p));
      waveWeight = tWave * (1 - smoothstep(0.94, 0.99, p));
    }

    this.worker.root.position.copy(wPos);
    this.worker.root.rotation.y = wRotY;
    this.worker.root.updateMatrixWorld(true);
    this.truck.root.updateMatrixWorld(true);

    const handPos = new THREE.Vector3();
    this.worker.carryAnchor.getWorldPosition(handPos);

    const cargoPos = new THREE.Vector3();
    this.truck.cargoSlot.getWorldPosition(cargoPos);

    if (p < 0.39) {
      this.googleG.group.position.set(
        rollX,
        this.googleRadius + bounceHop,
        this.laneZ
      );
      this.googleG.group.rotation.set(0, 0, rollAngle);
    } else if (p < 0.548) {
      const grabBlend = smoothstep(0.39, 0.425, p);
      const floorPos = new THREE.Vector3(
        this.googleStopX,
        this.googleRadius,
        this.laneZ
      );
      this.googleG.group.position.lerpVectors(floorPos, handPos, grabBlend);
      this.googleG.group.rotation.set(0, lerp(0, wRotY * 0.22, grabBlend), 0);
    } else {
      const placeBlend = smoothstep(0.548, 0.576, p);
      this.googleG.group.position.lerpVectors(handPos, cargoPos, placeBlend);
      this.googleG.group.rotation.set(0, 0, 0);
    }

    this.worker.applyPose({
      dt,
      time: elapsed,
      walkSpeed,
      walkWeight,
      crouch,
      armInward,
      waveWeight,
      headYaw,
      logoWorldPos: this.googleG.group.position.clone(),
    });

    // Phase 3: Big truck drives & writes "amazon" in one line
    const truckRearX = currentTruckX - 3.28;
    const trailStart = -4.65;
    const trailEnd = Math.min(3.25, Math.max(trailStart, truckRearX));
    const trailLen = trailEnd - trailStart;

    if (p > 0.62 && trailLen > 0.05) {
      this.trailLine.visible = true;
      this.trailLine.scale.x = trailLen;
      this.trailLine.position.x = trailStart + trailLen * 0.5;
      const isDrawing = p < 0.91;
      this.writeSpark.visible = isDrawing;
      this.writeSpark.position.set(trailEnd, 0.06, this.writeZ);
      this.writeLight.position.set(trailEnd, 0.35, this.writeZ);
      this.writeLight.intensity = isDrawing ? 4.0 : 0;
    } else {
      this.trailLine.visible = false;
      this.writeSpark.visible = false;
      this.writeLight.intensity = 0;
    }

    this.amazonLetters.parts.forEach((part, idx) => {
      const letterWorldX = this.wordmarkCenterX + this.letterXOffsets[idx];
      const triggerDelta = truckRearX - letterWorldX;
      const pop = clamp01(triggerDelta / 0.85);

      if (p > 0.62 && pop > 0.01) {
        if (!this.triggeredLetters[idx] && pop > 0.1) {
          this.triggeredLetters[idx] = true;
          this.spawnDustPuff(letterWorldX, 0.1, this.writeZ, '#ff9900');
        }
        const s = easeOutBack(pop);
        part.mesh.visible = true;
        part.mesh.scale.set(
          lerp(0.55, 1.0, clamp01(pop * 1.4)),
          Math.max(0.001, s),
          lerp(0.55, 1.0, clamp01(pop * 1.4))
        );
      } else {
        part.mesh.visible = false;
        part.mesh.scale.setScalar(0.0001);
      }
    });

    const smileTrigger = smoothstep(0.84, 0.945, p);
    if (smileTrigger > 0.01) {
      this.amazonSmile.parts.forEach((part, idx) => {
        const localT = clamp01((smileTrigger - idx * 0.35) / 0.65);
        const s = easeOutBack(localT);
        part.mesh.visible = localT > 0.01;
        part.mesh.scale.set(
          Math.max(0.001, clamp01(localT * 1.2)),
          Math.max(0.001, s),
          Math.max(0.001, s)
        );
      });
    } else {
      this.amazonSmile.parts.forEach((part) => {
        part.mesh.visible = false;
        part.mesh.scale.setScalar(0.0001);
      });
    }

    // Aspect-safe framing keeping upper sky open for the editorial Purpose backdrop text
    if (!this.cameraOverrideLocked && !this.isUserOrbiting) {
      let desiredLookX = -4.5;
      let desiredLookY = 1.35;
      let desiredCamY = 2.55;
      let requiredSpan = 14.5;
      let minZ = 9.8;

      if (p < 0.24) {
        const t = smoothstep(0.0, 0.24, p);
        desiredLookX = lerp(-4.8, -3.2, t);
        desiredLookY = 1.35;
        desiredCamY = lerp(2.35, 2.55, t);
        requiredSpan = 14.2;
        minZ = 10.0;
      } else if (p < 0.6) {
        const t = smoothstep(0.24, 0.6, p);
        desiredLookX = lerp(-3.2, -2.0, t);
        desiredLookY = 1.4;
        desiredCamY = lerp(2.55, 2.85, t);
        requiredSpan = 13.8;
        minZ = 10.4;
      } else {
        const t = smoothstep(0.6, 0.9, p);
        desiredLookX = lerp(-2.0, 2.55, t);
        desiredLookY = 1.48;
        desiredCamY = lerp(2.85, 3.85, t);
        requiredSpan = lerp(13.8, 16.8, t);
        minZ = 11.4;
      }

      const safeZ = this.computeAspectSafeZ(requiredSpan, minZ);
      const desiredPos = new THREE.Vector3(desiredLookX, desiredCamY, safeZ);
      const desiredLook = new THREE.Vector3(desiredLookX, desiredLookY, 0.15);

      this.camera.position.lerp(desiredPos, 1 - Math.exp(-dt * 4.2));
      this.controls.target.lerp(desiredLook, 1 - Math.exp(-dt * 4.8));
    }

    this.controls.update();
    this.composer.render();
  };

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
