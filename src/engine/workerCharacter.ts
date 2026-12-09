import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface WorkerPoseParams {
  dt: number;
  time: number;
  walkSpeed: number;
  walkWeight: number; // 0 = standing idle, 1 = full walk stride
  crouch: number; // 0..1 crouch & reach forward
  armInward: number; // 0..1 grip Google logo with both hands
  waveWeight: number; // 0..1 wave goodbye
  headYaw: number;
  logoWorldPos: THREE.Vector3;
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _desDir = new THREE.Vector3();
const _qWorld = new THREE.Quaternion();
const _qParent = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qTargetLocal = new THREE.Quaternion();

function aimBoneWorld(
  bone: THREE.Object3D,
  childBone: THREE.Object3D,
  targetWorldPos: THREE.Vector3,
  blend: number
): void {
  if (blend <= 0.001 || !bone.parent) return;

  bone.updateMatrixWorld(true);
  bone.getWorldPosition(_vA);
  childBone.getWorldPosition(_vB);

  _curDir.subVectors(_vB, _vA);
  if (_curDir.lengthSq() < 1e-6) return;
  _curDir.normalize();

  _desDir.subVectors(targetWorldPos, _vA);
  if (_desDir.lengthSq() < 1e-6) return;
  _desDir.normalize();

  _qDelta.setFromUnitVectors(_curDir, _desDir);

  bone.getWorldQuaternion(_qWorld);
  bone.parent.getWorldQuaternion(_qParent);

  const newWorldQ = _qDelta.multiply(_qWorld);
  _qTargetLocal.copy(_qParent).invert().multiply(newWorldQ);
  bone.quaternion.slerp(_qTargetLocal, Math.min(1, blend));
  bone.updateMatrixWorld(true);
}

/**
 * Strips root-motion position tracks so world placement is controlled deterministically
 * while retaining full natural skeletal joint rotations.
 */
function stripPositionTracks(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  cloned.tracks = cloned.tracks.filter(
    (track) => !track.name.endsWith('.position')
  );
  return cloned;
}

/**
 * Real photorealistic rigged adult male worker (`/models/masculine_worker.glb`)
 * featuring full facial geometry (eyes, nose, mouth, hair), articulated 5-finger hands,
 * motion-captured Idle + Walk skeletal clips, and world-space 2-bone arm IK.
 */
export class WorkerCharacter {
  public readonly root = new THREE.Group();
  public readonly carryAnchor = new THREE.Object3D();

  private readonly modelHolder = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;

  private hips: THREE.Object3D | null = null;
  private spine: THREE.Object3D | null = null;
  private spine2: THREE.Object3D | null = null;
  private head: THREE.Object3D | null = null;
  private headTop: THREE.Object3D | null = null;

  private leftArm: THREE.Object3D | null = null;
  private leftForeArm: THREE.Object3D | null = null;
  private leftHand: THREE.Object3D | null = null;

  private rightArm: THREE.Object3D | null = null;
  private rightForeArm: THREE.Object3D | null = null;
  private rightHand: THREE.Object3D | null = null;

  private leftUpLeg: THREE.Object3D | null = null;
  private leftLeg: THREE.Object3D | null = null;
  private leftFoot: THREE.Object3D | null = null;

  private rightUpLeg: THREE.Object3D | null = null;
  private rightLeg: THREE.Object3D | null = null;
  private rightFoot: THREE.Object3D | null = null;

  private baseHipsY = 1.019;

  constructor() {
    // Masculine_TPose natively faces +Z with height ~1.84m
    this.modelHolder.scale.setScalar(0.97); // ~1.78m realistic adult male
    this.root.add(this.modelHolder);

    this.carryAnchor.position.set(0, 1.18, 0.56);
    this.root.add(this.carryAnchor);

    const base = import.meta.env.BASE_URL;
    const loader = new GLTFLoader();
    void Promise.all([
      loader.loadAsync(`${base}models/masculine_worker.glb`),
      loader.loadAsync(`${base}models/anim_idle.glb`),
      loader.loadAsync(`${base}models/anim_walk.glb`),
    ]).then(([charGltf, idleGltf, walkGltf]) => {
      const model = charGltf.scene;

      // Convert KHR_materials_unlit MeshBasicMaterial to physically-lit StandardMaterial
      // so the character receives real sunlight shading, facial contours, and cast shadows.
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;

          const oldMat = mesh.material as
            | THREE.MeshBasicMaterial
            | THREE.MeshStandardMaterial;
          if (oldMat) {
            const litMat = new THREE.MeshStandardMaterial({
              map: oldMat.map ?? null,
              normalMap:
                'normalMap' in oldMat ? (oldMat.normalMap ?? null) : null,
              roughness: 0.72,
              metalness: 0.04,
              envMapIntensity: 0.65,
            });
            mesh.material = litMat;
          }
        }
      });

      this.hips = model.getObjectByName('Hips') ?? null;
      this.spine = model.getObjectByName('Spine') ?? null;
      this.spine2 = model.getObjectByName('Spine2') ?? null;
      this.head = model.getObjectByName('Head') ?? null;
      this.headTop = model.getObjectByName('HeadTop_End') ?? null;

      this.leftArm = model.getObjectByName('LeftArm') ?? null;
      this.leftForeArm = model.getObjectByName('LeftForeArm') ?? null;
      this.leftHand = model.getObjectByName('LeftHand') ?? null;

      this.rightArm = model.getObjectByName('RightArm') ?? null;
      this.rightForeArm = model.getObjectByName('RightForeArm') ?? null;
      this.rightHand = model.getObjectByName('RightHand') ?? null;

      this.leftUpLeg = model.getObjectByName('LeftUpLeg') ?? null;
      this.leftLeg = model.getObjectByName('LeftLeg') ?? null;
      this.leftFoot = model.getObjectByName('LeftFoot') ?? null;

      this.rightUpLeg = model.getObjectByName('RightUpLeg') ?? null;
      this.rightLeg = model.getObjectByName('RightLeg') ?? null;
      this.rightFoot = model.getObjectByName('RightFoot') ?? null;

      if (this.hips) {
        this.baseHipsY = this.hips.position.y;
      }

      this.modelHolder.add(model);

      this.mixer = new THREE.AnimationMixer(model);

      if (idleGltf.animations.length > 0) {
        const idleClip = stripPositionTracks(idleGltf.animations[0]);
        this.idleAction = this.mixer.clipAction(idleClip);
        this.idleAction.play();
      }

      if (walkGltf.animations.length > 0) {
        const walkClip = stripPositionTracks(walkGltf.animations[0]);
        this.walkAction = this.mixer.clipAction(walkClip);
        this.walkAction.play();
      }
    });
  }

  public applyPose(p: WorkerPoseParams): void {
    if (!this.mixer || !this.idleAction || !this.walkAction) return;

    const w = Math.max(0, Math.min(1, p.walkWeight));
    this.idleAction.setEffectiveWeight(1 - w);
    this.walkAction.setEffectiveWeight(w);
    this.walkAction.setEffectiveTimeScale(Math.max(0.85, p.walkSpeed));

    this.mixer.update(p.dt);

    // Keep Hips horizontally anchored and apply natural crouch drop
    if (this.hips) {
      this.hips.position.set(0, this.baseHipsY - p.crouch * 0.28, 0);
    }

    this.root.updateMatrixWorld(true);

    const forward = new THREE.Vector3(0, 0, 1)
      .applyQuaternion(this.root.quaternion)
      .normalize();
    const up = new THREE.Vector3(0, 1, 0);
    // +Z forward × +Y up -> (-1,0,0) right; up × forward -> (+1,0,0) anatomical left
    const leftSide = new THREE.Vector3().crossVectors(up, forward).normalize();

    // 1. Crouch spine & bend knees forward anatomically
    if (p.crouch > 0.005) {
      if (this.spine && this.spine2) {
        const spPos = new THREE.Vector3();
        this.spine.getWorldPosition(spPos);
        const leanTarget = spPos
          .clone()
          .addScaledVector(up, 0.34)
          .addScaledVector(forward, 0.32 * p.crouch);
        aimBoneWorld(this.spine, this.spine2, leanTarget, p.crouch);
      }

      const bendLeg = (
        upLeg: THREE.Object3D | null,
        leg: THREE.Object3D | null,
        foot: THREE.Object3D | null
      ) => {
        if (!upLeg || !leg || !foot) return;
        const hipPos = new THREE.Vector3();
        upLeg.getWorldPosition(hipPos);
        const kneeTarget = hipPos
          .clone()
          .addScaledVector(up, -0.3)
          .addScaledVector(forward, 0.34);
        aimBoneWorld(upLeg, leg, kneeTarget, p.crouch);

        const kneePos = new THREE.Vector3();
        leg.getWorldPosition(kneePos);
        const ankleTarget = kneePos
          .clone()
          .addScaledVector(up, -0.4)
          .addScaledVector(forward, -0.1);
        aimBoneWorld(leg, foot, ankleTarget, p.crouch);
      };

      bendLeg(this.leftUpLeg, this.leftLeg, this.leftFoot);
      bendLeg(this.rightUpLeg, this.rightLeg, this.rightFoot);
    }

    // 2. Subtle head gaze tracking toward Google logo or departing truck
    if (this.head && this.headTop && Math.abs(p.headYaw) > 0.01) {
      const hPos = new THREE.Vector3();
      this.head.getWorldPosition(hPos);
      const lookTarget = hPos
        .clone()
        .addScaledVector(up, 0.24)
        .addScaledVector(forward, 0.08)
        .addScaledVector(leftSide, -Math.sin(p.headYaw) * 0.14);
      aimBoneWorld(this.head, this.headTop, lookTarget, 0.65);
    }

    // 3. Real 2-Bone World Arm Tracking to Grip & Carry Google 'G'
    if (p.armInward > 0.01) {
      const gripArm = (
        upper: THREE.Object3D | null,
        fore: THREE.Object3D | null,
        hand: THREE.Object3D | null,
        sideSign: number // +1 anatomical left, -1 anatomical right
      ) => {
        if (!upper || !fore || !hand) return;
        const shoulderPos = new THREE.Vector3();
        upper.getWorldPosition(shoulderPos);

        const targetHandPos = p.logoWorldPos
          .clone()
          .addScaledVector(leftSide, sideSign * 0.45)
          .addScaledVector(up, -0.02);

        const midElbowTarget = shoulderPos
          .clone()
          .lerp(targetHandPos, 0.5)
          .addScaledVector(up, -0.16)
          .addScaledVector(leftSide, sideSign * 0.18);

        aimBoneWorld(upper, fore, midElbowTarget, p.armInward);
        aimBoneWorld(fore, hand, targetHandPos, p.armInward);
      };

      gripArm(this.leftArm, this.leftForeArm, this.leftHand, 1);
      gripArm(this.rightArm, this.rightForeArm, this.rightHand, -1);
    } else if (
      p.waveWeight > 0.01 &&
      this.rightArm &&
      this.rightForeArm &&
      this.rightHand
    ) {
      const shoulderPos = new THREE.Vector3();
      this.rightArm.getWorldPosition(shoulderPos);
      const elbowTarget = shoulderPos
        .clone()
        .addScaledVector(up, 0.18)
        .addScaledVector(leftSide, -0.28)
        .addScaledVector(forward, 0.12);
      aimBoneWorld(this.rightArm, this.rightForeArm, elbowTarget, p.waveWeight);

      const elbowPos = new THREE.Vector3();
      this.rightForeArm.getWorldPosition(elbowPos);
      const waveTarget = elbowPos
        .clone()
        .addScaledVector(up, 0.34)
        .addScaledVector(leftSide, -0.08 + Math.sin(p.time * 7.5) * 0.16)
        .addScaledVector(forward, 0.14);
      aimBoneWorld(this.rightForeArm, this.rightHand, waveTarget, p.waveWeight);
    }

    this.carryAnchor.position.set(0, 1.18 - p.crouch * 0.44, 0.58);
  }
}
