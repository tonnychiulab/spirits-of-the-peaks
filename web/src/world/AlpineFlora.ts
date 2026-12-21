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
 * v2.0 台灣山岳大走廊垂直植物林相（InstancedMesh 高效能程序化生成）：
 * - 太魯閣與合歡山低中海拔：蒼勁台灣鐵杉與紅檜巨木
 * - 雪山冷杉黑森林區段 (z: -42 ~ -132)：高聳密集的冷杉純林
 * - 合歡山稜線緩坡：金黃墨綠玉山箭竹叢與玉山杜鵑花海
 * - 玉山高海拔碎石稜線：迎風盤根的玉山圓柏
 */
export class AlpineFlora {
  public readonly group = new THREE.Group();
  private readonly azaleaBlossomMesh: THREE.InstancedMesh;
  private readonly pollenPoints: THREE.Points;
  private bloomIntensity = 0.28;
  private bloomTarget = 0.28;
  private readonly azaleaMat: THREE.MeshStandardMaterial;

  constructor(
    worldSize: number,
    maxHeight: number,
    getHeightAt: (x: number, z: number) => number,
    getExclusionWeightAt: (x: number, z: number) => number,
  ) {
    const rand = mulberry32(395202);
    const half = worldSize * 0.44;
    const dummy = new THREE.Object3D();

    const treePositions: Array<{ x: number; y: number; z: number; scale: number; tall: boolean }> = [];
    const bambooPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
    const juniperPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
    const azaleaPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];

    // 在雪山黑森林神木點 (-35, -82) 特地種植壯麗千年冷檜巨木
    treePositions.push({
      x: -35,
      y: getHeightAt(-35, -82),
      z: -82,
      scale: 2.8,
      tall: true,
    });

    // 1. 先針對「雪山冷杉黑森林」區段密集生成高大冷杉與鐵杉純林
    for (let i = 0; i < 420 && treePositions.length < 185; i += 1) {
      const x = -95 + rand() * 135;
      const z = -42 - rand() * 92;
      if (getExclusionWeightAt(x, z) > 0.25) continue;
      if (Math.hypot(x - 18, z + 26) < 14) continue;
      const y = getHeightAt(x, z);
      const slope = Math.hypot(
        Math.abs(getHeightAt(x + 2, z) - y) / 2,
        Math.abs(getHeightAt(x, z + 2) - y) / 2,
      );
      if (slope > 0.95) continue;
      treePositions.push({
        x,
        y,
        z,
        scale: 1.15 + rand() * 1.1,
        tall: true,
      });
    }

    // 2. 全山岳大走廊垂直海拔植被分佈
    for (let i = 0; i < 2400; i += 1) {
      const x = (rand() * 2 - 1) * half;
      const z = (rand() * 2 - 1) * half;

      if (getExclusionWeightAt(x, z) > 0.25) continue;
      if (Math.hypot(x - 18, z + 26) < 14) continue;
      if (Math.hypot(x, z + 205) < 16) continue;

      const y = getHeightAt(x, z);
      const hNorm = y / maxHeight;
      const slope = Math.hypot(
        Math.abs(getHeightAt(x + 2, z) - y) / 2,
        Math.abs(getHeightAt(x, z + 2) - y) / 2,
      );
      if (slope > 0.9) continue;

      if (hNorm >= 0.16 && hNorm < 0.62 && treePositions.length < 360) {
        treePositions.push({ x, y, z, scale: 0.85 + rand() * 1.1, tall: false });
      } else if (hNorm >= 0.42 && hNorm < 0.78 && bambooPositions.length < 360) {
        bambooPositions.push({ x, y, z, scale: 0.8 + rand() * 0.85 });
      } else if (hNorm >= 0.70 && hNorm < 0.92 && juniperPositions.length < 180) {
        juniperPositions.push({ x, y, z, scale: 0.75 + rand() * 0.85 });
      }

      if (hNorm >= 0.44 && hNorm < 0.85 && azaleaPositions.length < 220 && rand() < 0.38) {
        azaleaPositions.push({ x, y, z, scale: 0.75 + rand() * 0.75 });
      }
    }

    // --- 台灣鐵杉與雪山冷杉巨木 ---
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.45, 5.2, 6);
    trunkGeo.translate(0, 2.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453123, roughness: 0.95 });
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);

    const canopyLowerGeo = new THREE.ConeGeometry(2.6, 4.6, 7);
    canopyLowerGeo.translate(0, 5.4, 0);
    const canopyUpperGeo = new THREE.ConeGeometry(1.85, 3.8, 7);
    canopyUpperGeo.translate(0, 7.8, 0);
    const hemlockMat = new THREE.MeshStandardMaterial({ color: 0x1a3b27, roughness: 0.88 });
    const canopyLowerMesh = new THREE.InstancedMesh(canopyLowerGeo, hemlockMat, treePositions.length);
    const canopyUpperMesh = new THREE.InstancedMesh(canopyUpperGeo, hemlockMat, treePositions.length);

    treePositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.35, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(p.scale, p.scale * (p.tall ? 1.45 : 1.05), p.scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(idx, dummy.matrix);
      canopyLowerMesh.setMatrixAt(idx, dummy.matrix);
      canopyUpperMesh.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(trunkMesh, canopyLowerMesh, canopyUpperMesh);

    // --- 玉山箭竹叢 ---
    const bambooGeo = new THREE.ConeGeometry(1.0, 1.65, 5);
    bambooGeo.translate(0, 0.75, 0);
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

    // --- 玉山圓柏 ---
    const juniperGeo = new THREE.DodecahedronGeometry(1.15, 0);
    juniperGeo.scale(1.48, 0.58, 1.15);
    juniperGeo.translate(0, 0.58, 0);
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

    // --- 玉山杜鵑花叢 ---
    const bushGeo = new THREE.IcosahedronGeometry(0.85, 0);
    bushGeo.scale(1.25, 0.72, 1.25);
    bushGeo.translate(0, 0.42, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2e5838, roughness: 0.86 });
    const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, azaleaPositions.length);

    const blossomGeo = new THREE.DodecahedronGeometry(0.5, 0);
    blossomGeo.scale(1.38, 0.55, 1.38);
    blossomGeo.translate(0, 0.88, 0);
    this.azaleaMat = new THREE.MeshStandardMaterial({
      color: 0xf8c8dc,
      emissive: 0xf472b6,
      emissiveIntensity: 0.14,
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

    // --- 花粉與生機微粒 ---
    const pollenCount = 320;
    const pollenPos = new Float32Array(pollenCount * 3);
    for (let i = 0; i < pollenCount; i += 1) {
      const pick = azaleaPositions[i % Math.max(1, azaleaPositions.length)];
      if (pick) {
        pollenPos[i * 3 + 0] = pick.x + (rand() - 0.5) * 8;
        pollenPos[i * 3 + 1] = pick.y + 0.9 + rand() * 4.2;
        pollenPos[i * 3 + 2] = pick.z + (rand() - 0.5) * 8;
      }
    }
    const pollenGeo = new THREE.BufferGeometry();
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
    const pollenMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.34,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pollenPoints = new THREE.Points(pollenGeo, pollenMat);
    this.group.add(this.pollenPoints);
  }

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
}
