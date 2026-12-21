import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 台灣百岳海拔垂直立體植物林相 (InstancedMesh 高效能程序化生成)：
 * - 低中海拔霧林帶：台灣鐵杉與千年紅檜巨木
 * - 中高海拔緩坡：玉山箭竹叢與盤根玉山圓柏
 * - 碎石坡與稜線兩側：玉山杜鵑花叢（共鳴高山植物時綻放粉白花海與花粉微粒）
 */
export class AlpineFlora {
  public readonly group = new THREE.Group();
  private readonly azaleaBlossomMesh: THREE.InstancedMesh;
  private readonly pollenPoints: THREE.Points;
  private bloomIntensity = 0.25;
  private bloomTarget = 0.25;
  private readonly azaleaMat: THREE.MeshStandardMaterial;

  constructor(
    worldSize: number,
    maxHeight: number,
    getHeightAt: (x: number, z: number) => number,
    getTrailWeightAt: (x: number, z: number) => number,
  ) {
    const rand = mulberry32(395201);
    const half = worldSize * 0.44;
    const dummy = new THREE.Object3D();

    // 1. 台灣鐵杉與紅檜樹幹 / 雙層傘狀針葉冠
    const treePositions: Array<{ x: number; y: number; z: number; scale: number; isGiant: boolean }> = [];
    // 2. 玉山箭竹叢
    const bambooPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
    // 3. 玉山圓柏（高海拔盤根灌木）
    const juniperPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
    // 4. 玉山杜鵑花叢
    const azaleaPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];

    // 在紅檜神木觀景點 (-21, 61) 特別種植一株壯麗千年神木
    const giantY = getHeightAt(-21, 61);
    treePositions.push({ x: -21, y: giantY, z: 61, scale: 2.35, isGiant: true });

    for (let i = 0; i < 1400; i += 1) {
      const x = (rand() * 2 - 1) * half;
      const z = (rand() * 2 - 1) * half;

      // 避開主步道中心與兩座共鳴石台平台
      if (getTrailWeightAt(x, z) > 0.35) continue;
      if (Math.hypot(x - 10, z + 4) < 9.5) continue;
      if (Math.hypot(x, z + 56) < 12) continue;

      const y = getHeightAt(x, z);
      const hNorm = y / maxHeight;

      // 簡易坡度估算
      const slopeX = Math.abs(getHeightAt(x + 1.5, z) - y) / 1.5;
      const slopeZ = Math.abs(getHeightAt(x, z + 1.5) - y) / 1.5;
      if (Math.hypot(slopeX, slopeZ) > 0.85) continue;

      if (hNorm >= 0.24 && hNorm < 0.56 && treePositions.length < 220) {
        treePositions.push({
          x,
          y,
          z,
          scale: 0.75 + rand() * 0.95,
          isGiant: false,
        });
      } else if (hNorm >= 0.45 && hNorm < 0.76 && bambooPositions.length < 260) {
        bambooPositions.push({ x, y, z, scale: 0.7 + rand() * 0.7 });
      } else if (hNorm >= 0.66 && hNorm < 0.91 && juniperPositions.length < 130) {
        juniperPositions.push({ x, y, z, scale: 0.65 + rand() * 0.8 });
      }

      if (hNorm >= 0.48 && hNorm < 0.86 && azaleaPositions.length < 150 && rand() < 0.36) {
        azaleaPositions.push({ x, y, z, scale: 0.65 + rand() * 0.65 });
      }
    }

    // --- 建構台灣鐵杉與紅檜 InstancedMesh ---
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.38, 4.2, 6);
    trunkGeo.translate(0, 2.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3527, roughness: 0.95 });
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);

    const canopyLowerGeo = new THREE.ConeGeometry(2.3, 3.6, 7);
    canopyLowerGeo.translate(0, 4.4, 0);
    const canopyUpperGeo = new THREE.ConeGeometry(1.65, 2.8, 7);
    canopyUpperGeo.translate(0, 6.2, 0);
    const hemlockMat = new THREE.MeshStandardMaterial({ color: 0x1e422d, roughness: 0.88 });
    const canopyLowerMesh = new THREE.InstancedMesh(canopyLowerGeo, hemlockMat, treePositions.length);
    const canopyUpperMesh = new THREE.InstancedMesh(canopyUpperGeo, hemlockMat, treePositions.length);

    treePositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.3, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(p.scale, p.scale * (p.isGiant ? 1.35 : 1.0), p.scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(idx, dummy.matrix);
      canopyLowerMesh.setMatrixAt(idx, dummy.matrix);
      canopyUpperMesh.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(trunkMesh, canopyLowerMesh, canopyUpperMesh);

    // --- 建構玉山箭竹叢 InstancedMesh ---
    const bambooGeo = new THREE.ConeGeometry(0.85, 1.45, 5);
    bambooGeo.translate(0, 0.65, 0);
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0x4e7432, roughness: 0.85 });
    const bambooMesh = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooPositions.length);
    bambooPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.1, p.z);
      dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
      dummy.scale.set(p.scale * 1.25, p.scale * 0.85, p.scale * 1.25);
      dummy.updateMatrix();
      bambooMesh.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(bambooMesh);

    // --- 建構玉山圓柏（風雪盤曲低矮樹冠）---
    const juniperGeo = new THREE.DodecahedronGeometry(1.05, 0);
    juniperGeo.scale(1.45, 0.58, 1.15);
    juniperGeo.translate(0, 0.55, 0);
    const juniperMat = new THREE.MeshStandardMaterial({ color: 0x2a4e36, roughness: 0.9 });
    const juniperMesh = new THREE.InstancedMesh(juniperGeo, juniperMat, juniperPositions.length);
    juniperPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.15, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      juniperMesh.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(juniperMesh);

    // --- 建構玉山杜鵑花叢（基底綠葉 + 可綻放粉白花海）---
    const bushGeo = new THREE.IcosahedronGeometry(0.75, 0);
    bushGeo.scale(1.2, 0.72, 1.2);
    bushGeo.translate(0, 0.4, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2e5838, roughness: 0.86 });
    const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, azaleaPositions.length);

    const blossomGeo = new THREE.DodecahedronGeometry(0.45, 0);
    blossomGeo.scale(1.35, 0.55, 1.35);
    blossomGeo.translate(0, 0.82, 0);
    this.azaleaMat = new THREE.MeshStandardMaterial({
      color: 0xf8c8dc,
      emissive: 0xf472b6,
      emissiveIntensity: 0.12,
      roughness: 0.55,
    });
    this.azaleaBlossomMesh = new THREE.InstancedMesh(
      blossomGeo,
      this.azaleaMat,
      azaleaPositions.length,
    );

    const colorChoice = [new THREE.Color(0xfce7f3), new THREE.Color(0xf9a8d4), new THREE.Color(0xffffff)];
    azaleaPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.1, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      bushMesh.setMatrixAt(idx, dummy.matrix);
      this.azaleaBlossomMesh.setMatrixAt(idx, dummy.matrix);
      this.azaleaBlossomMesh.setColorAt(idx, colorChoice[idx % colorChoice.length]);
    });
    if (this.azaleaBlossomMesh.instanceColor) {
      this.azaleaBlossomMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(bushMesh, this.azaleaBlossomMesh);

    // --- 花粉與山林生機微粒 ---
    const pollenCount = 260;
    const pollenPos = new Float32Array(pollenCount * 3);
    for (let i = 0; i < pollenCount; i += 1) {
      const pick = azaleaPositions[i % Math.max(1, azaleaPositions.length)];
      if (pick) {
        pollenPos[i * 3 + 0] = pick.x + (rand() - 0.5) * 6;
        pollenPos[i * 3 + 1] = pick.y + 0.8 + rand() * 3.5;
        pollenPos[i * 3 + 2] = pick.z + (rand() - 0.5) * 6;
      }
    }
    const pollenGeo = new THREE.BufferGeometry();
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
    const pollenMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.28,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pollenPoints = new THREE.Points(pollenGeo, pollenMat);
    this.group.add(this.pollenPoints);
  }

  /** 拼出高山植物共鳴詞彙時呼叫，觸發杜鵑花海盛開與林間生機微粒 */
  triggerFloraBloom(bloomCount: number): void {
    this.bloomTarget = Math.min(1.0, 0.55 + bloomCount * 0.18);
  }

  update(dt: number, elapsed: number): void {
    this.bloomIntensity = THREE.MathUtils.lerp(
      this.bloomIntensity,
      this.bloomTarget,
      Math.min(1, dt * 1.6),
    );
    this.azaleaMat.emissiveIntensity =
      0.08 + this.bloomIntensity * (0.48 + Math.sin(elapsed * 2.0) * 0.12);

    const pMat = this.pollenPoints.material as THREE.PointsMaterial;
    pMat.opacity = Math.max(0, (this.bloomIntensity - 0.3) * 0.85);
    this.pollenPoints.position.y = Math.sin(elapsed * 0.9) * 0.35;
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}
