import * as THREE from 'three';

export type TravelMode = 'motorcycle' | 'walking';

/**
 * 復古越野山林檔車（致敬合歡山台 14 甲線騎行）與徒步尋山行者第三人稱模型：
 * - 騎車模式：附圓形暖光大燈、旋轉前後輪、青銅復古油箱、寬手把、過彎車身側傾
 * - 徒步模式：戴斗笠／登山背囊的尋山行者，行走時肢體自然擺動
 */
export class RiderAvatar {
  public readonly group = new THREE.Group();
  private readonly bikeRig = new THREE.Group();
  private readonly walkerRig = new THREE.Group();
  private readonly frontWheel: THREE.Mesh;
  private readonly rearWheel: THREE.Mesh;
  private readonly headlight: THREE.SpotLight;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;

  private mode: TravelMode = 'motorcycle';
  private leanAngle = 0;
  private wheelSpin = 0;
  private walkCycle = 0;

  constructor() {
    // ================= 1. 復古越野山林檔車 + 騎士 =================
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.32, metalness: 0.55 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.85 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e4d3c, roughness: 0.8 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.35, metalness: 0.2 });

    // 車輪（朝向 -Z 前進）
    const wheelGeo = new THREE.TorusGeometry(0.42, 0.13, 10, 22);
    wheelGeo.rotateY(Math.PI / 2);
    this.frontWheel = new THREE.Mesh(wheelGeo, tireMat);
    this.frontWheel.position.set(0, 0.48, -0.92);
    this.rearWheel = new THREE.Mesh(wheelGeo, tireMat);
    this.rearWheel.position.set(0, 0.48, 0.88);
    this.bikeRig.add(this.frontWheel, this.rearWheel);

    // 車架、引擎與排氣管
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 1.45), frameMat);
    chassis.position.set(0, 0.68, 0);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.72), tankMat);
    tank.position.set(0, 1.02, -0.25);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.85), tireMat);
    seat.position.set(0, 0.96, 0.42);
    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6), chromeMat);
    forkL.position.set(-0.18, 0.92, -0.78);
    forkL.rotation.x = 0.28;
    const forkR = forkL.clone();
    forkR.position.x = 0.18;
    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), chromeMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.32, -0.62);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.15, 8), chromeMat);
    exhaust.rotation.x = Math.PI / 2 - 0.12;
    exhaust.position.set(0.28, 0.56, 0.55);

    // 圓形復古暖光頭燈 & 紅色尾燈
    const lampLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.12, 14),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
    );
    lampLens.rotation.x = Math.PI / 2;
    lampLens.position.set(0, 1.18, -0.94);

    const tailLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.1, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    tailLight.position.set(0, 0.98, 1.02);

    this.headlight = new THREE.SpotLight(0xffe6b3, 18, 42, Math.PI * 0.28, 0.55, 1.2);
    this.headlight.position.set(0, 1.25, -1.0);
    const target = new THREE.Object3D();
    target.position.set(0, 0.4, -14);
    this.bikeRig.add(target);
    this.headlight.target = target;

    // 騎乘中的尋山行者上身與安全帽
    const riderTorso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.34), jacketMat);
    riderTorso.position.set(0, 1.46, 0.25);
    riderTorso.rotation.x = -0.22;
    const riderPack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.22), tankMat);
    riderPack.position.set(0, 1.5, 0.52);
    riderPack.rotation.x = -0.22;
    const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), helmetMat);
    riderHead.position.set(0, 1.98, 0.12);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.14), frameMat);
    visor.position.set(0, 1.97, -0.04);

    this.bikeRig.add(
      chassis,
      tank,
      seat,
      forkL,
      forkR,
      handlebar,
      exhaust,
      lampLens,
      tailLight,
      this.headlight,
      riderTorso,
      riderPack,
      riderHead,
      visor,
    );

    // ================= 2. 徒步尋山行者模型（戴山林斗笠 + 登山杖背包）=================
    const legGeo = new THREE.CapsuleGeometry(0.11, 0.58, 4, 8);
    this.leftLeg = new THREE.Mesh(legGeo, frameMat);
    this.leftLeg.position.set(-0.15, 0.48, 0);
    this.rightLeg = new THREE.Mesh(legGeo, frameMat);
    this.rightLeg.position.set(0.15, 0.48, 0);

    const wTorso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.32), jacketMat);
    wTorso.position.set(0, 1.24, 0);
    const wPack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), tankMat);
    wPack.position.set(0, 1.28, 0.26);

    const armGeo = new THREE.CapsuleGeometry(0.085, 0.48, 4, 8);
    this.leftArm = new THREE.Mesh(armGeo, jacketMat);
    this.leftArm.position.set(-0.34, 1.18, 0);
    this.rightArm = new THREE.Mesh(armGeo, jacketMat);
    this.rightArm.position.set(0.34, 1.18, 0);

    const wHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), helmetMat);
    wHead.position.set(0, 1.82, 0);
    // 經典台灣山林竹編斗笠
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.46, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.85 }),
    );
    hat.position.set(0, 2.02, 0);

    this.walkerRig.add(
      this.leftLeg,
      this.rightLeg,
      wTorso,
      wPack,
      this.leftArm,
      this.rightArm,
      wHead,
      hat,
    );
    this.walkerRig.visible = false;

    this.group.add(this.bikeRig, this.walkerRig);
  }

  setMode(mode: TravelMode): void {
    this.mode = mode;
    this.bikeRig.visible = mode === 'motorcycle';
    this.walkerRig.visible = mode === 'walking';
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  update(dt: number, speed: number, steerInput: number, yaw: number, pos: THREE.Vector3): void {
    this.group.position.copy(pos);
    this.group.rotation.y = yaw;

    if (this.mode === 'motorcycle') {
      // 過彎車身自然側傾 + 車輪依速度旋轉
      const targetLean = -steerInput * Math.min(1, speed / 18) * 0.28;
      this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetLean, Math.min(1, dt * 8));
      this.bikeRig.rotation.z = this.leanAngle;

      this.wheelSpin += speed * dt * 2.1;
      this.frontWheel.rotation.x = -this.wheelSpin;
      this.rearWheel.rotation.x = -this.wheelSpin;
    } else {
      // 徒步步伐肢體擺動
      if (speed > 0.4) {
        this.walkCycle += dt * speed * 1.15;
        const swing = Math.sin(this.walkCycle) * 0.55;
        this.leftLeg.rotation.x = swing;
        this.rightLeg.rotation.x = -swing;
        this.leftArm.rotation.x = -swing * 0.7;
        this.rightArm.rotation.x = swing * 0.7;
      } else {
        this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, Math.min(1, dt * 10));
        this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, Math.min(1, dt * 10));
        this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, Math.min(1, dt * 10));
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0, Math.min(1, dt * 10));
      }
    }
  }
}
