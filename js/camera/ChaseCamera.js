import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const CAMERA_VIEWS = [
  { id: 'dynamic', label: 'DINÁMICA' },
  { id: 'tcam', label: 'T-CAM / CABINA' },
  { id: 'far', label: 'LEJANA' }
];

/**
 * Dynamic Broadcast & Photo Camera System (Phase 3)
 * Views in Race:
 * 1. 'dynamic' — Standard responsive third-person chase camera
 * 2. 'tcam'    — Classic F1 Onboard T-Cam above Halo (seeing front wing & steering wheel)
 *                & Clean Upper-Cockpit Fuselage View in Commercial Airliner mode
 * 3. 'far'     — Wide panoramic chase view (ideal to admire full airliner wingspan & contrails)
 * Also supports:
 * - HANGAR orbital turntable camera
 * - PODIUM celebration camera
 * - PHOTO free-orbit 3D camera while race is paused anywhere (even mid-air / mid-transformation!)
 */
export class ChaseCamera {
  constructor(camera, domElement, hangarOrigin) {
    this.camera = camera;
    this.hangarOrigin = hangarOrigin.clone();

    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.06;

    this.state = 'HANGAR'; // 'HANGAR' | 'TRANSITION' | 'CHASE' | 'PODIUM' | 'PHOTO'
    this.viewIndex = 0;    // 0: dynamic, 1: tcam, 2: far

    this.transitionProgress = 0;
    this.transitionDuration = 1.25;
    this.transStartPos = new THREE.Vector3();
    this.transStartLook = new THREE.Vector3();

    this.currentPos = new THREE.Vector3();
    this.currentLook = new THREE.Vector3();
    this.currentUp = new THREE.Vector3(0, 1, 0);

    this.shakeTrauma = 0;
    this.shakeTime = 0;

    this.podiumCenter = new THREE.Vector3();
    this.podiumAngle = 0;

    this._savedPrePhotoState = 'CHASE';
    this._tmpLocalPos = new THREE.Vector3();
    this._tmpLocalLook = new THREE.Vector3();
    this._tmpLocalUp = new THREE.Vector3();
  }

  getCurrentViewInfo() {
    return CAMERA_VIEWS[this.viewIndex];
  }

  cycleRaceCameraView() {
    this.viewIndex = (this.viewIndex + 1) % CAMERA_VIEWS.length;
    return CAMERA_VIEWS[this.viewIndex];
  }

  addShake(amount = 0.4) {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  enterHangarMode() {
    this.state = 'HANGAR';
    this.shakeTrauma = 0;
    this.orbit.enabled = true;
    this.orbit.enablePan = false;
    this.orbit.minDistance = 4.6;
    this.orbit.maxDistance = 12.8;
    this.orbit.minPolarAngle = Math.PI * 0.22;
    this.orbit.maxPolarAngle = Math.PI * 0.48;
    this.orbit.autoRotate = true;
    this.orbit.autoRotateSpeed = 0.55;

    this.camera.up.set(0, 1, 0);
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();

    this.orbit.target.set(this.hangarOrigin.x + 0.55, this.hangarOrigin.y + 1.05, this.hangarOrigin.z - 0.15);
    this.camera.position.set(this.hangarOrigin.x + 4.5, this.hangarOrigin.y + 2.65, this.hangarOrigin.z + 7.6);
    this.orbit.update();
  }

  adjustHangarDistanceForVehicle(mode) {
    if (this.state !== 'HANGAR') return;
    if (mode === 'jet') {
      this.orbit.target.set(this.hangarOrigin.x + 0.65, this.hangarOrigin.y + 1.15, this.hangarOrigin.z - 0.15);
      const dist = this.camera.position.distanceTo(this.orbit.target);
      if (dist < 9.2) {
        const dir = new THREE.Vector3().subVectors(this.camera.position, this.orbit.target).normalize();
        this.camera.position.copy(this.orbit.target).addScaledVector(dir, 9.8);
      }
    } else {
      this.orbit.target.set(this.hangarOrigin.x + 0.55, this.hangarOrigin.y + 1.05, this.hangarOrigin.z - 0.15);
    }
  }

  startTransitionToRace(controller) {
    this.state = 'TRANSITION';
    this.orbit.enabled = false;
    this.shakeTrauma = 0;
    this.transitionProgress = 0;
    this.transStartPos.copy(this.camera.position);
    this.transStartLook.copy(this.orbit.target);

    const { desiredPos, desiredLook } = this._computeChaseTargets(controller);
    this.currentPos.copy(desiredPos);
    this.currentLook.copy(desiredLook);
    this.currentUp.set(0, 1, 0);
  }

  enterPodiumMode(podiumOrigin) {
    this.state = 'PODIUM';
    this.orbit.enabled = false;
    this.shakeTrauma = 0;
    this.podiumCenter.copy(podiumOrigin).add(new THREE.Vector3(0, 1.35, 0));
    this.podiumAngle = 0.45;
    this.camera.up.set(0, 1, 0);
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Enters Free-Orbit 3D Photo Mode around the paused player vehicle!
   */
  enterPhotoMode(controller) {
    if (this.state === 'PHOTO') return;
    this._savedPrePhotoState = this.state === 'TRANSITION' ? 'CHASE' : this.state;
    this.state = 'PHOTO';

    this.camera.up.set(0, 1, 0);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();

    this.orbit.enabled = true;
    this.orbit.enablePan = true;
    this.orbit.autoRotate = false;
    this.orbit.minDistance = 2.6;
    this.orbit.maxDistance = 46.0;
    this.orbit.minPolarAngle = 0.06;
    this.orbit.maxPolarAngle = Math.PI * 0.88;

    const focusY = controller.rig.currentMode === 'jet' ? 1.15 : 0.65;
    this.orbit.target.copy(controller.pos).add(new THREE.Vector3(0, focusY, 0));

    // Place initial photo camera at a dramatic 3/4 front-side hero angle!
    const yaw = controller.yaw;
    const dist = controller.rig.currentMode === 'jet' ? 12.5 : 6.4;
    this.camera.position.set(
      controller.pos.x + Math.sin(yaw + 0.72) * dist,
      controller.pos.y + (controller.rig.currentMode === 'jet' ? 3.2 : 1.85),
      controller.pos.z + Math.cos(yaw + 0.72) * dist
    );
    this.orbit.update();
  }

  exitPhotoMode(controller) {
    if (this.state !== 'PHOTO') return;
    this.orbit.enabled = false;
    this.state = this._savedPrePhotoState || 'CHASE';
    if (controller) {
      const { desiredPos, desiredLook, desiredUp } = this._computeChaseTargets(controller);
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.currentUp.copy(desiredUp);
    }
  }

  _computeChaseTargets(controller) {
    const viewId = CAMERA_VIEWS[this.viewIndex].id;
    const isJet = controller.rig.currentMode === 'jet';
    const pos = controller.pos;
    const yaw = controller.yaw;
    const pitch = controller.pitch;
    const roll = controller.roll;

    // View 2: ONBOARD T-CAM (F1 Halo + Front Wing + Steering Wheel) / UPPER COCKPIT (Airliner)
    if (viewId === 'tcam') {
      controller.rig.group.updateMatrixWorld(true);
      if (!isJet) {
        this._tmpLocalPos.set(0, 1.07, -0.2);
        this._tmpLocalLook.set(0, 0.44, 7.2);
      } else {
        this._tmpLocalPos.set(0, 1.68, 1.75);
        this._tmpLocalLook.set(0, 1.32, 18.0);
      }
      controller.rig.group.localToWorld(this._tmpLocalPos);
      controller.rig.group.localToWorld(this._tmpLocalLook);
      this._tmpLocalUp.set(0, 1, 0).applyQuaternion(controller.rig.group.quaternion).normalize();

      return {
        desiredPos: this._tmpLocalPos.clone(),
        desiredLook: this._tmpLocalLook.clone(),
        desiredUp: this._tmpLocalUp.clone(),
        rigidLock: true
      };
    }

    // View 1 ('dynamic') or View 3 ('far')
    const isFar = viewId === 'far';

    if (!isJet) {
      const distBack = isFar ? 12.6 : 7.4;
      const heightUp = isFar ? 4.25 : 2.48;
      const desiredPos = new THREE.Vector3(
        pos.x - Math.sin(yaw) * distBack,
        pos.y + heightUp - Math.sin(pitch) * (isFar ? 3.2 : 2.2),
        pos.z - Math.cos(yaw) * distBack
      );
      const desiredLook = new THREE.Vector3(
        pos.x + Math.sin(yaw) * 4.8,
        pos.y + 1.08 + Math.sin(pitch) * 2.0,
        pos.z + Math.cos(yaw) * 4.8
      );
      return { desiredPos, desiredLook, desiredUp: new THREE.Vector3(0, 1, 0), rigidLock: false };
    } else {
      const cosP = Math.cos(pitch);
      const forward = new THREE.Vector3(
        Math.sin(yaw) * cosP,
        Math.sin(pitch),
        Math.cos(yaw) * cosP
      );

      const distBack = isFar ? 23.5 : 14.5;
      const heightUp = isFar ? 6.4 : 3.85;
      const desiredPos = pos
        .clone()
        .addScaledVector(forward, -distBack)
        .add(new THREE.Vector3(0, heightUp, 0));

      const desiredLook = pos
        .clone()
        .addScaledVector(forward, 8.0)
        .add(new THREE.Vector3(0, 1.15, 0));

      const desiredUp = new THREE.Vector3(0, 1, 0).applyAxisAngle(forward, -roll * 0.38);
      return { desiredPos, desiredLook, desiredUp, rigidLock: false };
    }
  }

  update(dt, controller) {
    this.shakeTime += dt;

    if (this.state === 'HANGAR' || this.state === 'PHOTO') {
      this.orbit.update();
      return;
    }

    if (this.state === 'PODIUM') {
      this.podiumAngle += dt * 0.32;
      const radius = 8.4;
      this.camera.position.set(
        this.podiumCenter.x + Math.sin(this.podiumAngle) * radius,
        this.podiumCenter.y + 1.65 + Math.sin(this.podiumAngle * 1.4) * 0.45,
        this.podiumCenter.z + Math.cos(this.podiumAngle) * radius
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.podiumCenter);
      return;
    }

    const { desiredPos, desiredLook, desiredUp, rigidLock } = this._computeChaseTargets(controller);
    const telemetry = controller.getTelemetry();

    if (this.state === 'TRANSITION') {
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      const t = this.transitionProgress;
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const midArcLift = Math.sin(t * Math.PI) * 16;
      this.camera.position.lerpVectors(this.transStartPos, desiredPos, ease);
      this.camera.position.y += midArcLift;

      const lookNow = new THREE.Vector3().lerpVectors(this.transStartLook, desiredLook, ease);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(lookNow);

      this.camera.fov = THREE.MathUtils.lerp(48, 62, ease);
      this.camera.updateProjectionMatrix();

      if (this.transitionProgress >= 1) {
        this.state = 'CHASE';
        this.currentPos.copy(desiredPos);
        this.currentLook.copy(desiredLook);
        this.currentUp.copy(desiredUp);
      }
      return;
    }

    if (rigidLock) {
      // Rigid Onboard T-Cam / Cockpit mount so vehicle chassis stays rock-solid in frame!
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
      this.currentUp.copy(desiredUp);
    } else {
      const posStiffness = telemetry.isJet ? 7.5 : 11.5;
      const lookStiffness = telemetry.isJet ? 10.0 : 15.0;
      this.currentPos.lerp(desiredPos, Math.min(1, dt * posStiffness));
      this.currentLook.lerp(desiredLook, Math.min(1, dt * lookStiffness));
      this.currentUp.lerp(desiredUp, Math.min(1, dt * 6.5)).normalize();
    }

    // Subtle Camera Shake (attenuated in T-Cam so cockpit stays comfortable!)
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.65);
    const shakeScale = rigidLock ? 0.28 : 1.0;
    const continuousBoostVib = telemetry.boostActive ? 0.14 : telemetry.slipstreamActive ? 0.08 : 0;
    const totalShake = (Math.pow(this.shakeTrauma, 1.6) * 0.34 + continuousBoostVib * 0.09) * shakeScale;

    const shakeOffsetX = Math.sin(this.shakeTime * 47.0) * totalShake;
    const shakeOffsetY = Math.cos(this.shakeTime * 59.0) * totalShake * 0.85;

    this.camera.position.set(
      this.currentPos.x + shakeOffsetX,
      this.currentPos.y + shakeOffsetY,
      this.currentPos.z
    );
    this.camera.up.copy(this.currentUp);
    this.camera.lookAt(this.currentLook);

    const viewId = CAMERA_VIEWS[this.viewIndex].id;
    const baseFov = viewId === 'tcam' ? 68 : viewId === 'far' ? 58 : telemetry.isJet ? 64 : 61;
    const speedExtra = telemetry.isJet
      ? THREE.MathUtils.clamp((telemetry.knots - 260) * 0.03, 0, 6)
      : THREE.MathUtils.clamp((telemetry.kmh - 180) * 0.035, 0, 6);
    const boostExtra = telemetry.boostActive ? 10.5 : telemetry.slipstreamActive ? 5.0 : 0;
    const targetFov = baseFov + speedExtra + boostExtra;

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 7.5));
      this.camera.updateProjectionMatrix();
    }
  }
}
