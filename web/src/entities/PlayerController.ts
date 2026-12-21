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
 * - 預設為「復古山林機車 + 第三人稱跟隨視角」，按 R 切換騎車/徒步，按 V 切換第三/第一人稱
 * - 桌機：WASD / 方向鍵移動與轉向、Shift 加速、Space 跳躍、PointerLock 或滑鼠拖曳轉視角
 * - 手機：左下虛擬搖桿移動、右側滑動轉視角、右下互動/跳躍/切換按鈕
 */
export class PlayerController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly position = new THREE.Vector3();
  public readonly avatar: RiderAvatar;

  private travelMode: TravelMode = 'motorcycle';
  private cameraMode: CameraMode = 'third_person';

  private yaw = 0; // 0 表示面向 -Z（一路向北：太魯閣 -> 合歡山 -> 雪山 -> 玉山）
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

  private readonly smoothCamPos = new THREE.Vector3();
  private readonly smoothLookAt = new THREE.Vector3();
  private camInitialized = false;

  private readonly getHeightAt: (x: number, z: number) => number;
  private readonly domElement: HTMLElement;
  private readonly onInteractPressed: () => void;
  private readonly onMistBarrierHit: () => void;
  private readonly onModeChanged: (travel: TravelMode, cam: CameraMode) => void;

  constructor(options: {
    camera: THREE.PerspectiveCamera;
    domElement: HTMLElement;
    spawnPosition: THREE.Vector3;
    worldSize: number;
    getHeightAt: (x: number, z: number) => number;
    onInteractPressed: () => void;
    onMistBarrierHit: () => void;
    onModeChanged: (travel: TravelMode, cam: CameraMode) => void;
  }) {
    this.camera = options.camera;
    this.domElement = options.domElement;
    this.getHeightAt = options.getHeightAt;
    this.onInteractPressed = options.onInteractPressed;
    this.onMistBarrierHit = options.onMistBarrierHit;
    this.onModeChanged = options.onModeChanged;
    this.worldHalfBound = options.worldSize * 0.46;

    this.avatar = new RiderAvatar();
    this.avatar.setMode(this.travelMode);

    this.position.copy(options.spawnPosition);
    this.position.y = this.getHeightAt(this.position.x, this.position.z);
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
    this.keys.add(e.code);
    if (e.code === 'KeyE') {
      this.onInteractPressed();
    } else if (e.code === 'KeyR') {
      this.toggleTravelMode();
    } else if (e.code === 'KeyV') {
      this.toggleCameraMode();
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

  getCurrentSpeed(): number {
    return Math.abs(this.currentSpeed);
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

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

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

    if (this.inputEnabled) {
      const input = this.sampleInput();
      if (input.jump && this.isGrounded) {
        this.velocityY = this.jumpSpeed;
        this.isGrounded = false;
      }

      const moveDelta = new THREE.Vector3();

      if (this.travelMode === 'motorcycle') {
        // 復古山林檔車駕駛物理：W/S 油門煞車、A/D 柔和轉向過彎微傾
        const maxSpeed = input.sprint ? this.bikeBoostSpeed : this.bikeCruiseSpeed;
        const targetSpeed = input.forward >= 0 ? input.forward * maxSpeed : input.forward * 12.0;
        const accel = input.forward !== 0 ? 3.2 : 2.6;
        this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, Math.min(1, safeDt * accel));

        steerVisual = input.right;
        if (Math.abs(input.right) > 0.01) {
          const turnRate = 1.65 * (0.45 + 0.55 * Math.min(1, Math.abs(this.currentSpeed) / 14));
          const dirSign = this.currentSpeed >= -0.2 ? 1 : -1;
          this.yaw -= input.right * turnRate * dirSign * safeDt;
        }

        const forwardVec = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        moveDelta.addScaledVector(forwardVec, this.currentSpeed * safeDt);
      } else {
        // 徒步探索模式：靈活八方向移動
        const speed = input.sprint ? this.walkSprintSpeed : this.walkSpeed;
        const forwardVec = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const rightVec = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        moveDelta
          .addScaledVector(forwardVec, input.forward * speed * safeDt)
          .addScaledVector(rightVec, input.right * speed * safeDt);
        this.currentSpeed = Math.hypot(moveDelta.x, moveDelta.z) / Math.max(1e-4, safeDt);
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

      // 未於武嶺觀雲石台完成「雲海」共鳴前，雪山黑森林出口雲霧石階處 (z < -126) 暫由雲霧提示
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

        if (slope < 1.45 || !this.isGrounded) {
          this.position.x = candidateX;
          this.position.z = candidateZ;
        } else {
          this.currentSpeed *= 0.4;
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

    // 第三人稱防穿牆跟隨視角（騎車稍遠展現壯闊車道與群峰，徒步稍近便於觀察石印）
    const dist = this.travelMode === 'motorcycle' ? 8.2 : 5.6;
    const heightOffset = this.travelMode === 'motorcycle' ? 3.4 : 2.6;

    const backX = Math.sin(this.yaw) * Math.cos(this.pitch) * dist;
    const backZ = Math.cos(this.yaw) * Math.cos(this.pitch) * dist;
    const desiredX = this.position.x + backX;
    const desiredZ = this.position.z + backZ;
    let desiredY = this.position.y + heightOffset + Math.sin(this.pitch) * dist * 0.55;

    // 攝影機地形防穿地檢查：確保鏡頭永遠高於後方山壁至少 1.2m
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
