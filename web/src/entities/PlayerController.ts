import * as THREE from 'three';

export interface PlayerMoveInput {
  forward: number; // -1 ~ 1
  right: number;   // -1 ~ 1
  sprint: boolean;
  jump: boolean;
}

/**
 * 雙平台自適應第一人稱登山控制器：
 * - 桌機：WASD / 方向鍵移動、Shift 健行加速、Space 跳躍、PointerLock 滑鼠視角（亦支援按住拖曳轉視角）
 * - 手機 / 觸控裝置：接收虛擬搖桿移動向量與右側觸控滑動視角
 * - 物理：即時呼叫 C++ Wasm getHeightAt(x, z) 精確貼地，並對風口雲霧封路區提供溫柔提示
 */
export class PlayerController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly position = new THREE.Vector3();

  private yaw = Math.PI; // 面向北方（-Z 玉山主峰方向）
  private pitch = 0.08;
  private velocityY = 0;
  private isGrounded = true;
  private readonly eyeHeight = 2.05;
  private readonly gravity = 24.0;
  private readonly jumpSpeed = 9.2;
  private readonly walkSpeed = 12.0;
  private readonly sprintSpeed = 20.5;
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

  private readonly getHeightAt: (x: number, z: number) => number;
  private readonly domElement: HTMLElement;
  private readonly onInteractPressed: () => void;
  private readonly onMistBarrierHit: () => void;

  constructor(options: {
    camera: THREE.PerspectiveCamera;
    domElement: HTMLElement;
    spawnPosition: THREE.Vector3;
    worldSize: number;
    getHeightAt: (x: number, z: number) => number;
    onInteractPressed: () => void;
    onMistBarrierHit: () => void;
  }) {
    this.camera = options.camera;
    this.domElement = options.domElement;
    this.getHeightAt = options.getHeightAt;
    this.onInteractPressed = options.onInteractPressed;
    this.onMistBarrierHit = options.onMistBarrierHit;
    this.worldHalfBound = options.worldSize * 0.46;

    this.position.copy(options.spawnPosition);
    this.position.y = this.getHeightAt(this.position.x, this.position.z);
    this.syncCamera();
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
        // 部分嵌入式或行動環境不支援 pointerLock，自動退回拖曳轉視角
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

  /** 供手機觸控右側滑動視角呼叫 */
  applyLookDelta(dx: number, dy: number, sensitivity = 0.0042): void {
    if (!this.inputEnabled) return;
    this.yaw -= dx * sensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sensitivity,
      -Math.PI * 0.42,
      Math.PI * 0.44,
    );
  }

  /** 供手機觸控左側虛擬搖桿呼叫 */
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
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock();
      }
    }
  }

  setFogCleared(cleared: boolean): void {
    this.fogCleared = cleared;
  }

  isLocked(): boolean {
    return this.isPointerLocked;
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

    if (this.inputEnabled) {
      // 鍵盤 Q/E 輔助轉頭（支援純鍵盤或觸控板操作）
      if (this.keys.has('KeyQ')) this.yaw += safeDt * 1.8;

      const input = this.sampleInput();
      if (input.jump && this.isGrounded) {
        this.velocityY = this.jumpSpeed;
        this.isGrounded = false;
      }

      const speed = input.sprint ? this.sprintSpeed : this.walkSpeed;
      const forwardVec = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const rightVec = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      const moveDelta = new THREE.Vector3()
        .addScaledVector(forwardVec, input.forward * speed * safeDt)
        .addScaledVector(rightVec, input.right * speed * safeDt);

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

      // 未達成「雲海」共鳴前，風口以北（z < -13）濃霧覆蓋且石階未顯現，溫柔阻擋並提示於觀雲石台凝印
      if (!this.fogCleared && candidateZ < -13.0) {
        if (elapsed - this.lastMistWarningAt > 3.2) {
          this.lastMistWarningAt = elapsed;
          this.onMistBarrierHit();
        }
      } else {
        const curGround = this.getHeightAt(this.position.x, this.position.z);
        const nextGround = this.getHeightAt(candidateX, candidateZ);
        const horizDist = Math.hypot(candidateX - this.position.x, candidateZ - this.position.z);
        const slope = horizDist > 1e-4 ? (nextGround - curGround) / horizDist : 0;

        // 限制過陡懸崖攀爬（斜率 > 1.35 且向上爬時阻擋），保持貼合山徑與稜線探索感
        if (slope < 1.38 || !this.isGrounded) {
          this.position.x = candidateX;
          this.position.z = candidateZ;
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

    this.syncCamera();
  }

  private syncCamera(): void {
    this.camera.position.set(
      this.position.x,
      this.position.y + this.eyeHeight,
      this.position.z,
    );
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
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
