import * as THREE from 'three';
import { RiderAvatar, type TravelMode } from './RiderAvatar.ts';

export type CameraMode = 'third_person' | 'first_person';

export interface PlayerMoveInput {
  forward: number;
  right: number;
  sprint: boolean;
  jump: boolean;
}

/**
 * 雙平台自適應「騎車＋徒步」雙模式＆「第三人稱／第一人稱」雙視角控制器：
 * - 內建人車三層零卡死安全防護：
 *   1. 公路騎車模式護欄柔和防衝崖擋牆（避免過彎高速衝下太魯閣／合歡山懸崖）
 *   2. 人車皆適用墜谷／落水自動歸位（跌落超過安全高差或落入立霧溪自動送回上一個安全點）
 *   3. 隨時按 H 鍵或點選 HUD/觸控鈕一鍵回到安全路面
 */
export class PlayerController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly position = new THREE.Vector3();
  public readonly avatar: RiderAvatar;

  private travelMode: TravelMode = 'motorcycle';
  private cameraMode: CameraMode = 'third_person';

  private yaw = 0;
  private pitch = 0.14;
  private currentSpeed = 0;
  private velocityY = 0;
  private isGrounded = true;

  private readonly gravity = 26.0;
  private readonly jumpSpeed = 10.2;
  private readonly walkSpeed = 13.5;
  private readonly walkSprintSpeed = 22.0;
  private readonly bikeCruiseSpeed = 30.0;
  private readonly bikeBoostSpeed = 44.0;
  private readonly worldHalfBound: number;

  private readonly keys = new Set<string>();
  private touchMove = { forward: 0, right: 0 };
  private isPointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private inputEnabled = true;
  private fogCleared = false;
  private lastMistWarningAt = 0;
  private lastGuardrailNoticeAt = 0;

  // 防頭暈自動平滑對正目標方向狀態
  private alignTargetYaw: number | null = null;
  private alignTimer = 0;

  // 人車安全歸位記錄點（定期記錄於合法路面／步道之安全座標）
  private readonly lastSafePosition = new THREE.Vector3();
  private lastSafeYaw = 0;
  private wasOnHighway = true;

  private readonly smoothCamPos = new THREE.Vector3();
  private readonly smoothLookAt = new THREE.Vector3();
  private camInitialized = false;

  private readonly getHeightAt: (x: number, z: number) => number;
  private readonly getRoadWeightAt: (x: number, z: number) => number;
  private readonly getTrailWeightAt: (x: number, z: number) => number;
  private readonly getRiverWeightAt: (x: number, z: number) => number;
  private readonly domElement: HTMLElement;
  private readonly onInteractPressed: () => void;
  private readonly onMistBarrierHit: () => void;
  private readonly onModeChanged: (travel: TravelMode, cam: CameraMode) => void;
  private readonly onSafetyNotice: (message: string) => void;
  private readonly onAlignRequested: () => void;

  constructor(options: {
    camera: THREE.PerspectiveCamera;
    domElement: HTMLElement;
    spawnPosition: THREE.Vector3;
    worldSize: number;
    getHeightAt: (x: number, z: number) => number;
    getRoadWeightAt: (x: number, z: number) => number;
    getTrailWeightAt: (x: number, z: number) => number;
    getRiverWeightAt: (x: number, z: number) => number;
    onInteractPressed: () => void;
    onMistBarrierHit: () => void;
    onModeChanged: (travel: TravelMode, cam: CameraMode) => void;
    onSafetyNotice: (message: string) => void;
    onAlignRequested: () => void;
  }) {
    this.camera = options.camera;
    this.domElement = options.domElement;
    this.getHeightAt = options.getHeightAt;
    this.getRoadWeightAt = options.getRoadWeightAt;
    this.getTrailWeightAt = options.getTrailWeightAt;
    this.getRiverWeightAt = options.getRiverWeightAt;
    this.onInteractPressed = options.onInteractPressed;
    this.onMistBarrierHit = options.onMistBarrierHit;
    this.onModeChanged = options.onModeChanged;
    this.onSafetyNotice = options.onSafetyNotice;
    this.onAlignRequested = options.onAlignRequested;
    this.worldHalfBound = options.worldSize * 0.46;

    this.avatar = new RiderAvatar();
    this.avatar.setMode(this.travelMode);

    this.position.copy(options.spawnPosition);
    this.position.y = this.getHeightAt(this.position.x, this.position.z);
    this.lastSafePosition.copy(this.position);
    this.lastSafeYaw = this.yaw;

    this.syncCamera(1);
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    window.addEventListener('mousemove', this.handleMouseMove);
    this.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.inputEnabled) return;

    // Alt 組合鍵專屬功能切換（零注音衝突、零瀏覽器 F1/F3 熱鍵衝突）
    if (e.altKey) {
      if (e.code === 'KeyR') {
        e.preventDefault();
        this.toggleTravelMode();
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        this.toggleCameraMode();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        this.rescueToSafeRoad('🛣️ 手動返回最近的安全車道／步道。');
      } else if (e.code === 'KeyN') {
        e.preventDefault();
        this.onAlignRequested();
      }
      return;
    }

    // 防止方向鍵與空白鍵捲動頁面
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    this.keys.add(e.code);
    if (e.code === 'Enter') {
      e.preventDefault();
      this.onInteractPressed();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerLockChange = (): void => {
    this.isPointerLocked = document.pointerLockElement === this.domElement;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.inputEnabled || e.button !== 0) return;
    if (!this.isPointerLocked && typeof this.domElement.requestPointerLock === 'function') {
      try {
        this.domElement.requestPointerLock();
      } catch {
        // Fallback to drag-look
      }
    }
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handleMouseUp = (): void => {
    this.isDraggingLook = false;
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.inputEnabled) return;
    if (this.isPointerLocked) {
      this.applyLookDelta(e.movementX, e.movementY, 0.0022);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.applyLookDelta(dx, dy, 0.0045);
    }
  };

  /** 一鍵或自動平安傳送回上一個安全車道／步道座標（人車皆適用） */
  rescueToSafeRoad(reason = '山靈微風已將你平安托回安全路面。'): void {
    this.position.copy(this.lastSafePosition);
    this.position.y = this.getHeightAt(this.position.x, this.position.z) + 0.15;
    this.yaw = this.lastSafeYaw;
    this.currentSpeed = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.camInitialized = false;
    this.onSafetyNotice(reason);
  }

  toggleTravelMode(): TravelMode {
    this.travelMode = this.travelMode === 'motorcycle' ? 'walking' : 'motorcycle';
    this.currentSpeed = 0;
    this.avatar.setMode(this.travelMode);
    this.onModeChanged(this.travelMode, this.cameraMode);
    return this.travelMode;
  }

  toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'third_person' ? 'first_person' : 'third_person';
    this.avatar.setVisible(this.cameraMode === 'third_person');
    this.onModeChanged(this.travelMode, this.cameraMode);
    return this.cameraMode;
  }

  getTravelMode(): TravelMode {
    return this.travelMode;
  }

  getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  /** 平滑溫柔地將車頭與鏡頭對準指定目標方向（防 3D 頭暈自動回正） */
  alignHeadingToYaw(targetYawRad: number, noticeText?: string): void {
    this.alignTargetYaw = targetYawRad;
    this.alignTimer = 0.75;
    if (noticeText) {
      this.onSafetyNotice(noticeText);
    }
  }

  getYaw(): number {
    return this.yaw;
  }

  getCurrentSpeed(): number {
    return Math.abs(this.currentSpeed);
  }

  getLastSafePosition(): THREE.Vector3 {
    return this.lastSafePosition.clone();
  }

  applyLookDelta(dx: number, dy: number, sensitivity = 0.0042): void {
    if (!this.inputEnabled) return;
    this.yaw -= dx * sensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sensitivity,
      -Math.PI * 0.25,
      Math.PI * 0.42,
    );
  }

  setTouchMove(forward: number, right: number): void {
    this.touchMove.forward = THREE.MathUtils.clamp(forward, -1, 1);
    this.touchMove.right = THREE.MathUtils.clamp(right, -1, 1);
  }

  triggerJump(): void {
    if (!this.inputEnabled || !this.isGrounded) return;
    this.velocityY = this.jumpSpeed;
    this.isGrounded = false;
  }

  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.touchMove.forward = 0;
      this.touchMove.right = 0;
      this.isDraggingLook = false;
      this.currentSpeed = 0;
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock();
      }
    }
  }

  setFogCleared(cleared: boolean): void {
    this.fogCleared = cleared;
  }

  private sampleInput(): PlayerMoveInput {
    let forward = this.touchMove.forward;
    let right = this.touchMove.right;

    // 全面改用方向鍵專屬移動，將整個主鍵盤 100% 解放給台灣大千注音盲打！
    if (this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('ArrowLeft')) right -= 1;

    const len = Math.hypot(forward, right);
    if (len > 1) {
      forward /= len;
      right /= len;
    }

    return {
      forward,
      right,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      jump: this.keys.has('Space'),
    };
  }

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);
    let steerVisual = 0;

    // 記錄安全點：只要腳踏在柏油車道或登山步道上（且不在河床內），即更新安全歸位點
    const curRoadW = this.getRoadWeightAt(this.position.x, this.position.z);
    const curTrailW = this.getTrailWeightAt(this.position.x, this.position.z);
    const curRiverW = this.getRiverWeightAt(this.position.x, this.position.z);
    if (this.isGrounded && curRiverW < 0.1 && (curRoadW > 0.35 || curTrailW > 0.35)) {
      this.lastSafePosition.copy(this.position);
      this.lastSafeYaw = this.yaw;
      this.wasOnHighway = curRoadW > 0.35;
    }

    if (this.inputEnabled) {
      const input = this.sampleInput();
      if (input.jump && this.isGrounded) {
        this.velocityY = this.jumpSpeed;
        this.isGrounded = false;
      }

      const moveDelta = new THREE.Vector3();

      if (this.travelMode === 'motorcycle') {
        const maxSpeed = input.sprint ? this.bikeBoostSpeed : this.bikeCruiseSpeed;
        const targetSpeed = input.forward >= 0 ? input.forward * maxSpeed : input.forward * 12.0;
        const accel = input.forward !== 0 ? 3.2 : 2.6;
        this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, Math.min(1, safeDt * accel));

        steerVisual = input.right;
        if (Math.abs(input.right) > 0.01) {
          this.alignTargetYaw = null;
          // 柔和轉向角速度，減少 3D 畫面急甩造成頭暈
          const turnRate = 1.45 * (0.45 + 0.55 * Math.min(1, Math.abs(this.currentSpeed) / 14));
          const dirSign = this.currentSpeed >= -0.2 ? 1 : -1;
          this.yaw -= input.right * turnRate * dirSign * safeDt;
        }

        const forwardVec = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        moveDelta.addScaledVector(forwardVec, this.currentSpeed * safeDt);
      } else {
        // 徒步探索模式：方向鍵 ↑↓ 前進後退、←→ 溫和平滑左右轉身
        if (Math.abs(input.right) > 0.01) {
          this.alignTargetYaw = null;
          this.yaw -= input.right * 1.75 * safeDt;
        }
        const speed = input.sprint ? this.walkSprintSpeed : this.walkSpeed;
        const forwardVec = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        moveDelta.addScaledVector(forwardVec, input.forward * speed * safeDt);
        this.currentSpeed = Math.hypot(moveDelta.x, moveDelta.z) / Math.max(1e-4, safeDt);
      }

      // 執行平滑自動對正（沿最短旋轉角度緩慢回正，同時將仰角歸平）
      if (this.alignTargetYaw !== null) {
        let diff = this.alignTargetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, safeDt * 6.5);
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0.12, Math.min(1, safeDt * 6.5));
        this.alignTimer -= safeDt;
        if (Math.abs(diff) < 0.015 || this.alignTimer <= 0) {
          this.yaw = this.alignTargetYaw;
          this.alignTargetYaw = null;
        }
      }

      const candidateX = THREE.MathUtils.clamp(
        this.position.x + moveDelta.x,
        -this.worldHalfBound,
        this.worldHalfBound,
      );
      const candidateZ = THREE.MathUtils.clamp(
        this.position.z + moveDelta.z,
        -this.worldHalfBound,
        this.worldHalfBound,
      );

      if (!this.fogCleared && candidateZ < -126.0) {
        this.currentSpeed *= 0.2;
        if (elapsed - this.lastMistWarningAt > 3.2) {
          this.lastMistWarningAt = elapsed;
          this.onMistBarrierHit();
        }
      } else {
        const curGround = this.getHeightAt(this.position.x, this.position.z);
        const nextGround = this.getHeightAt(candidateX, candidateZ);
        const horizDist = Math.hypot(candidateX - this.position.x, candidateZ - this.position.z);
        const slope = horizDist > 1e-4 ? (nextGround - curGround) / horizDist : 0;
        const nextRoadW = this.getRoadWeightAt(candidateX, candidateZ);
        const nextTrailW = this.getTrailWeightAt(candidateX, candidateZ);

        // 安全防護 1：公路騎車模式護欄柔和擋牆（在公路段過彎快衝出懸崖陡降時自動減速攔下）
        const isHighwayDropoff =
          this.travelMode === 'motorcycle' &&
          this.wasOnHighway &&
          this.position.z > -32 &&
          nextRoadW < 0.08 &&
          nextTrailW < 0.1 &&
          (nextGround < curGround - 1.1 || slope < -0.55);

        if (isHighwayDropoff) {
          this.currentSpeed *= 0.25;
          if (elapsed - this.lastGuardrailNoticeAt > 2.8) {
            this.lastGuardrailNoticeAt = elapsed;
            this.onSafetyNotice('公路護欄已緩衝防衝崖！（若欲下車深入林間或溪畔，可按 R 切換徒步）');
          }
        } else {
          // 徒步爬坡斜率上限放寬至 2.1，騎車 1.55，讓山徑與林間探索更順暢不卡腳
          const maxClimbSlope = this.travelMode === 'walking' ? 2.1 : 1.55;
          if (slope < maxClimbSlope || !this.isGrounded) {
            this.position.x = candidateX;
            this.position.z = candidateZ;
          } else {
            this.currentSpeed *= 0.4;
          }
        }
      }
    }

    // 重力與 O(1) Wasm 地形精確貼地
    const groundY = this.getHeightAt(this.position.x, this.position.z);
    if (!this.isGrounded) {
      this.velocityY -= this.gravity * safeDt;
      this.position.y += this.velocityY * safeDt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else {
      this.position.y = THREE.MathUtils.lerp(this.position.y, groundY, Math.min(1, safeDt * 18));
    }

    // 安全防護 2：人車通用「墜谷 / 落水自動安全歸位」
    const nowRoadW = this.getRoadWeightAt(this.position.x, this.position.z);
    const nowTrailW = this.getTrailWeightAt(this.position.x, this.position.z);
    const nowRiverW = this.getRiverWeightAt(this.position.x, this.position.z);
    const fellIntoRiver = nowRiverW > 0.48 && this.position.y < 18.0;
    const fellIntoValley =
      nowRoadW < 0.05 &&
      nowTrailW < 0.05 &&
      this.position.y < this.lastSafePosition.y - 14.0;

    if (fellIntoRiver || fellIntoValley) {
      this.rescueToSafeRoad(
        fellIntoRiver
          ? '山靈微風已將你從太魯閣立霧溪畔平安托回車道！（隨時可按 Alt+H 返回路面）'
          : '偵測到跌落深谷，山靈微風已將你平安送回安全路面！（隨時可按 Alt+H 返回路面）',
      );
    }

    this.avatar.setVisible(this.cameraMode === 'third_person');
    this.avatar.update(safeDt, Math.abs(this.currentSpeed), steerVisual, this.yaw, this.position);
    this.syncCamera(safeDt);
  }

  private syncCamera(dt: number): void {
    if (this.cameraMode === 'first_person') {
      const eyeH = this.travelMode === 'motorcycle' ? 2.15 : 1.95;
      this.camera.position.set(this.position.x, this.position.y + eyeH, this.position.z);
      const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
      return;
    }

    const dist = this.travelMode === 'motorcycle' ? 8.2 : 5.6;
    const heightOffset = this.travelMode === 'motorcycle' ? 3.4 : 2.6;

    const backX = Math.sin(this.yaw) * Math.cos(this.pitch) * dist;
    const backZ = Math.cos(this.yaw) * Math.cos(this.pitch) * dist;
    const desiredX = this.position.x + backX;
    const desiredZ = this.position.z + backZ;
    let desiredY = this.position.y + heightOffset + Math.sin(this.pitch) * dist * 0.55;

    const camGround = this.getHeightAt(desiredX, desiredZ);
    if (desiredY < camGround + 1.2) {
      desiredY = camGround + 1.2;
    }

    const lookTarget = new THREE.Vector3(
      this.position.x - Math.sin(this.yaw) * 4.0,
      this.position.y + 1.85,
      this.position.z - Math.cos(this.yaw) * 4.0,
    );

    if (!this.camInitialized) {
      this.smoothCamPos.set(desiredX, desiredY, desiredZ);
      this.smoothLookAt.copy(lookTarget);
      this.camInitialized = true;
    } else {
      const lerpFactor = Math.min(1, dt * 10);
      this.smoothCamPos.lerp(new THREE.Vector3(desiredX, desiredY, desiredZ), lerpFactor);
      this.smoothLookAt.lerp(lookTarget, lerpFactor);
    }

    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookAt);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
  }
}
