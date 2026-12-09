import * as THREE from 'three';
import {
  BRAND_COLORS,
  buildAmazonLettersSvg,
  buildAmazonSmileSvg,
} from '../assets/logos';
import { buildExtrudedSvg } from './svgMeshBuilder';
import {
  createDotSafetyTapeTexture,
  createTireTreadTexture,
} from './proceduralTextures';

/**
 * Large, realistic, original-style Amazon Prime Box/Semi Truck facing +X.
 * ~6.65m long, ~3.32m tall with tandem dual rear axles, treaded rubber tires,
 * DOT conspicuity tape, visible cab interior & wipers, Prime fleet livery, and hydraulic ramp.
 */
export class AmazonTruck {
  public readonly root = new THREE.Group();
  public readonly chassisGroup = new THREE.Group();
  public readonly cargoSlot = new THREE.Object3D();

  private readonly wheels: THREE.Group[] = [];
  private readonly rampPivot = new THREE.Group();
  private readonly cargoLight: THREE.PointLight;
  private readonly wheelRadius = 0.48;
  private lastX = 0;
  private wheelAngle = 0;

  constructor() {
    this.root.add(this.chassisGroup);

    const dotTapeTex = createDotSafetyTapeTexture();
    const tireTex = createTireTreadTexture();

    // Original Amazon Prime Fleet Palette
    const primeSlateMat = new THREE.MeshPhysicalMaterial({
      color: '#232f3e',
      roughness: 0.34,
      metalness: 0.38,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
    });
    const cabBodyMat = new THREE.MeshPhysicalMaterial({
      color: '#1b2432',
      roughness: 0.28,
      metalness: 0.45,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    });
    const cargoWallMat = new THREE.MeshPhysicalMaterial({
      color: '#263345',
      roughness: 0.38,
      metalness: 0.35,
      clearcoat: 0.65,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.26,
      metalness: 0.85,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.12,
      metalness: 0.95,
    });
    const frameDarkMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.68,
      metalness: 0.38,
    });
    const orangeMat = new THREE.MeshPhysicalMaterial({
      color: BRAND_COLORS.amazonOrange,
      roughness: 0.24,
      metalness: 0.25,
      emissive: BRAND_COLORS.amazonOrange,
      emissiveIntensity: 0.2,
    });
    const glassShowcaseMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.05,
      metalness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const cabGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#334155',
      roughness: 0.06,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const dotTapeMat = new THREE.MeshStandardMaterial({
      map: dotTapeTex,
      roughness: 0.35,
      metalness: 0.2,
      emissive: '#ffffff',
      emissiveMap: dotTapeTex,
      emissiveIntensity: 0.14,
    });

    // 1. Heavy Steel Chassis Frame Rails & Fuel Tanks
    for (const zRail of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(6.45, 0.22, 0.16),
        frameDarkMat
      );
      rail.position.set(-0.02, 0.68, zRail);
      rail.castShadow = true;
      this.chassisGroup.add(rail);
    }

    for (const zTank of [-0.94, 0.94]) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 1.35, 22),
        chromeMat
      );
      tank.rotation.z = Math.PI / 2;
      tank.position.set(0.35, 0.58, zTank);
      tank.castShadow = true;
      this.chassisGroup.add(tank);
    }

    // 2. Massive Cargo Box Body (x: -3.28 .. +1.35, y: 0.88 .. 3.28)
    const cargoFloor = new THREE.Mesh(
      new THREE.BoxGeometry(4.65, 0.16, 2.42),
      frameDarkMat
    );
    cargoFloor.position.set(-0.96, 0.84, 0);
    cargoFloor.castShadow = true;
    cargoFloor.receiveShadow = true;
    this.chassisGroup.add(cargoFloor);

    for (const zSide of [-1.18, 1.18]) {
      const lowerPanel = new THREE.Mesh(
        new THREE.BoxGeometry(4.62, 0.78, 0.06),
        primeSlateMat
      );
      lowerPanel.position.set(-0.96, 1.29, zSide);
      lowerPanel.castShadow = true;
      this.chassisGroup.add(lowerPanel);

      // Authentic DOT Red/White Reflective Safety Tape along lower cargo edge
      const dotStrip = new THREE.Mesh(
        new THREE.BoxGeometry(4.56, 0.06, 0.072),
        dotTapeMat
      );
      dotStrip.position.set(-0.96, 0.93, zSide);
      this.chassisGroup.add(dotStrip);

      // Amber side marker clearance lights
      for (const mx of [-3.1, -0.96, 1.18]) {
        const sideMarker = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.045, 0.08),
          orangeMat
        );
        sideMarker.position.set(mx, 0.99, zSide);
        this.chassisGroup.add(sideMarker);
      }
    }

    // Upper roof & Prime pinstripe
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(4.68, 0.16, 2.46),
      aluminumMat
    );
    roof.position.set(-0.96, 3.22, 0);
    roof.castShadow = true;
    this.chassisGroup.add(roof);

    for (const zSide of [-1.18, 1.18]) {
      const upperRail = new THREE.Mesh(
        new THREE.BoxGeometry(4.64, 0.28, 0.06),
        primeSlateMat
      );
      upperRail.position.set(-0.96, 3.04, zSide);
      upperRail.castShadow = true;
      this.chassisGroup.add(upperRail);

      const pinStripe = new THREE.Mesh(
        new THREE.BoxGeometry(4.65, 0.045, 0.075),
        orangeMat
      );
      pinStripe.position.set(-0.96, 2.91, zSide);
      this.chassisGroup.add(pinStripe);
    }

    // Structural mullions framing showcase glass
    const mullionGeo = new THREE.BoxGeometry(0.11, 2.28, 0.11);
    const mullionXs = [-3.24, -1.72, -0.2, 1.3];
    for (const mx of mullionXs) {
      for (const mz of [-1.17, 1.17]) {
        const pillar = new THREE.Mesh(mullionGeo, cargoWallMat);
        pillar.position.set(mx, 2.02, mz);
        pillar.castShadow = true;
        this.chassisGroup.add(pillar);
      }
    }

    const bulkhead = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 2.34, 2.36),
      cargoWallMat
    );
    bulkhead.position.set(1.3, 2.04, 0);
    bulkhead.castShadow = true;
    this.chassisGroup.add(bulkhead);

    const windowGeo = new THREE.BoxGeometry(4.42, 1.24, 0.03);
    const winFront = new THREE.Mesh(windowGeo, glassShowcaseMat);
    winFront.position.set(-0.96, 2.28, 1.18);
    const winBack = new THREE.Mesh(windowGeo, glassShowcaseMat);
    winBack.position.set(-0.96, 2.28, -1.18);
    this.chassisGroup.add(winFront, winBack);

    // Authentic Amazon Fleet Branding on both sides
    const addSideBranding = (zPos: number, rotY: number) => {
      const group = new THREE.Group();
      group.position.set(-0.96, 1.33, zPos);
      group.rotation.y = rotY;

      const letters = buildExtrudedSvg(buildAmazonLettersSvg('#f8fafc'), {
        depth: 4,
        bevelThickness: 0.4,
        bevelSize: 0.25,
        bevelSegments: 2,
        curveSegments: 18,
        targetHeight: 0.38,
      });
      letters.group.position.set(0, 0.08, 0);

      const smile = buildExtrudedSvg(
        buildAmazonSmileSvg(BRAND_COLORS.amazonOrange),
        {
          depth: 4,
          bevelThickness: 0.4,
          bevelSize: 0.25,
          bevelSegments: 2,
          curveSegments: 20,
          targetHeight: 0.25,
        }
      );
      smile.group.position.set(-0.2, -0.24, 0.01);
      smile.parts.forEach((p) => {
        const m = p.mesh.material as THREE.MeshPhysicalMaterial;
        m.emissive = new THREE.Color(BRAND_COLORS.amazonOrange);
        m.emissiveIntensity = 0.25;
      });

      group.add(letters.group, smile.group);
      this.chassisGroup.add(group);
    };

    addSideBranding(1.22, 0);
    addSideBranding(-1.22, Math.PI);

    // Interior Cargo Light & Pad
    this.cargoLight = new THREE.PointLight('#fffbeb', 6.5, 6.5);
    this.cargoLight.position.set(-0.85, 2.95, 0);
    this.chassisGroup.add(this.cargoLight);

    const interiorPad = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.05, 1.55),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.5,
        emissive: '#1e293b',
        emissiveIntensity: 0.35,
      })
    );
    interiorPad.position.set(-0.85, 0.94, 0);
    this.chassisGroup.add(interiorPad);

    this.cargoSlot.position.set(-0.85, 1.72, 0);
    this.chassisGroup.add(this.cargoSlot);

    // Rear Wheel-Well Fender Skirts, Mudflaps, Bumper & Taillights
    const rearBumper = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.24, 2.44),
      chromeMat
    );
    rearBumper.position.set(-3.32, 0.66, 0);
    this.chassisGroup.add(rearBumper);

    const tailLightMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    for (const zSide of [-1.06, 1.06]) {
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.24, 0.16),
        tailLightMat
      );
      tail.position.set(-3.29, 0.96, zSide);
      this.chassisGroup.add(tail);

      const flap = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.52, 0.58),
        frameDarkMat
      );
      flap.position.set(-3.22, 0.44, zSide * 0.92);
      this.chassisGroup.add(flap);

      // Fender arch bar above rear tandem wheels
      const fender = new THREE.Mesh(
        new THREE.BoxGeometry(2.25, 0.08, 0.45),
        frameDarkMat
      );
      fender.position.set(-2.13, 0.98, zSide * 0.95);
      this.chassisGroup.add(fender);
    }

    // 3. Hydraulic Rear Tailgate Ramp
    this.rampPivot.position.set(-3.28, 0.88, 0);
    this.chassisGroup.add(this.rampPivot);

    const rampSlab = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 2.25, 2.26),
      cargoWallMat
    );
    rampSlab.position.set(0, 1.125, 0);
    rampSlab.castShadow = true;
    rampSlab.receiveShadow = true;
    this.rampPivot.add(rampSlab);

    for (let r = 0.28; r <= 2.05; r += 0.28) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.125, 0.035, 2.04),
        aluminumMat
      );
      rib.position.set(0, r, 0);
      this.rampPivot.add(rib);
    }

    // 4. Sculpted Aerodynamic Tractor Cab + Visible Interior Driver Seat & Steering Wheel
    const cabShell = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.86, 2.24),
      cabBodyMat
    );
    cabShell.position.set(1.9, 1.26, 0);
    cabShell.castShadow = true;
    this.chassisGroup.add(cabShell);

    const cabBackWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.85, 2.22),
      cabBodyMat
    );
    cabBackWall.position.set(1.42, 2.05, 0);
    this.chassisGroup.add(cabBackWall);

    const cabRoof = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.14, 2.2),
      cabBodyMat
    );
    cabRoof.position.set(1.9, 2.46, 0);
    cabRoof.castShadow = true;
    this.chassisGroup.add(cabRoof);

    // Cab corner A-pillars
    for (const pz of [-1.05, 1.05]) {
      const aPillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.78, 0.1),
        cabBodyMat
      );
      aPillar.position.set(2.38, 2.06, pz);
      aPillar.rotation.z = 0.24;
      this.chassisGroup.add(aPillar);
    }

    // Visible Interior Dashboard, Steering Wheel & Driver Seat
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.24, 1.85),
      frameDarkMat
    );
    dash.position.set(2.26, 1.78, 0);
    this.chassisGroup.add(dash);

    const steeringWheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.02, 8, 20),
      frameDarkMat
    );
    steeringWheel.position.set(2.14, 1.92, 0.48);
    steeringWheel.rotation.y = Math.PI / 2;
    steeringWheel.rotation.x = 0.45;
    this.chassisGroup.add(steeringWheel);

    const driverSeat = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.65, 0.44),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
    );
    driverSeat.position.set(1.74, 1.92, 0.48);
    this.chassisGroup.add(driverSeat);

    // Aerodynamic Front Hood
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(0, 0);
    hoodShape.lineTo(1.06, 0);
    hoodShape.quadraticCurveTo(1.16, 0, 1.16, 0.14);
    hoodShape.lineTo(1.12, 0.72);
    hoodShape.quadraticCurveTo(1.08, 0.92, 0.86, 0.96);
    hoodShape.lineTo(0, 1.06);
    hoodShape.closePath();

    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
      depth: 2.06,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    hoodGeo.translate(0, 0, -1.03);
    const hoodMesh = new THREE.Mesh(hoodGeo, cabBodyMat);
    hoodMesh.position.set(2.18, 0.76, 0);
    hoodMesh.castShadow = true;
    this.chassisGroup.add(hoodMesh);

    // Roof Aero Deflector
    const deflectorShape = new THREE.Shape();
    deflectorShape.moveTo(0, 0);
    deflectorShape.lineTo(1.05, 0);
    deflectorShape.quadraticCurveTo(0.45, 0.55, 0, 0.85);
    deflectorShape.closePath();
    const deflectorGeo = new THREE.ExtrudeGeometry(deflectorShape, {
      depth: 2.12,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    deflectorGeo.translate(0, 0, -1.06);
    const deflector = new THREE.Mesh(deflectorGeo, primeSlateMat);
    deflector.position.set(1.36, 2.46, 0);
    deflector.castShadow = true;
    this.chassisGroup.add(deflector);

    // Windshield + Wiper Blades + Side Cab Windows
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.72, 1.98),
      cabGlassMat
    );
    windshield.position.set(2.44, 2.08, 0);
    windshield.rotation.z = 0.24;
    this.chassisGroup.add(windshield);

    for (const wz of [-0.42, 0.42]) {
      const wiper = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.02, 0.54),
        frameDarkMat
      );
      wiper.position.set(2.54, 1.84, wz);
      wiper.rotation.x = 0.22;
      this.chassisGroup.add(wiper);
    }

    const sideCabWin = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.62, 2.24),
      cabGlassMat
    );
    sideCabWin.position.set(1.94, 2.08, 0);
    this.chassisGroup.add(sideCabWin);

    // Cab door handles, grab bars & chrome front grille + license plate
    for (const side of [-1, 1]) {
      const doorHandle = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.04, 0.04),
        chromeMat
      );
      doorHandle.position.set(1.75, 1.48, side * 1.13);
      this.chassisGroup.add(doorHandle);
    }

    const frontBumper = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.34, 2.34),
      chromeMat
    );
    frontBumper.position.set(3.32, 0.62, 0);
    frontBumper.castShadow = true;
    this.chassisGroup.add(frontBumper);

    const licensePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.16, 0.34),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
    );
    licensePlate.position.set(3.45, 0.62, 0);
    this.chassisGroup.add(licensePlate);

    const grilleFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.64, 1.24),
      chromeMat
    );
    grilleFrame.position.set(3.35, 1.18, 0);
    this.chassisGroup.add(grilleFrame);

    for (let gy = -0.22; gy <= 0.22; gy += 0.11) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.035, 1.12),
        frameDarkMat
      );
      slat.position.set(3.37, 1.18 + gy, 0);
      this.chassisGroup.add(slat);
    }

    for (const zEx of [-1.14, 1.14]) {
      const stack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, 2.3, 14),
        chromeMat
      );
      stack.position.set(1.42, 2.15, zEx);
      stack.castShadow = true;
      this.chassisGroup.add(stack);
    }

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.04, 0.22),
        chromeMat
      );
      arm.position.set(2.38, 2.08, side * 1.18);
      const mirror = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.34, 0.14),
        chromeMat
      );
      mirror.position.set(2.42, 2.05, side * 1.3);
      mirror.castShadow = true;
      this.chassisGroup.add(arm, mirror);

      const step = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.06, 0.14),
        aluminumMat
      );
      step.position.set(1.88, 0.48, side * 1.12);
      this.chassisGroup.add(step);
    }

    // Glowing Headlights, Amber Clearance Lights & Beams
    const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
    const markerMat = new THREE.MeshBasicMaterial({ color: '#ff9900' });

    for (const zSide of [-0.88, 0.88]) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.18, 0.32),
        headlightMat
      );
      lamp.position.set(3.34, 0.98, zSide);
      this.chassisGroup.add(lamp);

      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 4.2, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.075,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.rotation.z = Math.PI / 2;
      beam.position.set(5.35, 0.56, zSide);
      this.chassisGroup.add(beam);
    }

    for (const zMark of [-0.75, 0, 0.75]) {
      const amberBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 10, 10),
        markerMat
      );
      amberBulb.position.set(1.42, 3.24, zMark);
      this.chassisGroup.add(amberBulb);
    }

    // 5. Six Treaded Heavy-Duty Commercial Wheels (Front Steer + Tandem Dual Rear Axles)
    const tireSideMat = new THREE.MeshStandardMaterial({
      color: '#11161f',
      roughness: 0.86,
      metalness: 0.06,
    });
    const tireTreadMat = new THREE.MeshStandardMaterial({
      map: tireTex,
      bumpMap: tireTex,
      bumpScale: 0.03,
      roughness: 0.88,
      metalness: 0.05,
    });

    const wheelCoords: [number, number][] = [
      [2.42, 1.12],
      [2.42, -1.12],
      [-1.58, 1.12],
      [-1.58, -1.12],
      [-2.68, 1.12],
      [-2.68, -1.12],
    ];

    for (const [wx, wz] of wheelCoords) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, this.wheelRadius, wz);

      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(
          this.wheelRadius,
          this.wheelRadius,
          0.34,
          36
        ),
        [tireTreadMat, tireSideMat, tireSideMat]
      );
      tire.rotation.x = Math.PI / 2;
      tire.castShadow = true;

      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.36, 22),
        chromeMat
      );
      rim.rotation.x = Math.PI / 2;

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.39, 14),
        orangeMat
      );
      hub.rotation.x = Math.PI / 2;

      // 6 lug nuts around rim
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const lug = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.018, 0.38, 8),
          frameDarkMat
        );
        lug.rotation.x = Math.PI / 2;
        lug.position.set(Math.cos(ang) * 0.18, Math.sin(ang) * 0.18, 0);
        wGroup.add(lug);
      }

      wGroup.add(tire, rim, hub);
      this.wheels.push(wGroup);
      this.root.add(wGroup);
    }
  }

  public setRampOpen(rampOpen: number): void {
    const clamped = Math.max(0, Math.min(1, rampOpen));
    this.rampPivot.rotation.z = clamped * 1.963;
  }

  public updateMotion(currentX: number, time: number, isDriving: boolean): void {
    const dx = currentX - this.lastX;
    this.lastX = currentX;
    this.wheelAngle -= dx / this.wheelRadius;
    for (const w of this.wheels) {
      w.rotation.z = this.wheelAngle;
    }

    const vib = isDriving
      ? Math.sin(time * 28) * 0.008
      : Math.sin(time * 16) * 0.0025;
    this.chassisGroup.position.y = vib;
  }
}
