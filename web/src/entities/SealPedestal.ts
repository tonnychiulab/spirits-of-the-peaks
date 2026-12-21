import * as THREE from 'three';
import type { PedestalId } from '../core/GameState.ts';

export interface PedestalSpot {
  id: PedestalId;
  title: string;
  subtitle: string;
  position: THREE.Vector3;
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  beamFlash: number;
}

/**
 * 玉山雙共鳴石台（依文化尊重審查定案，採自然山岳共鳴意象）：
 * 1. 風口「觀雲石台」(10, -4)：拼出「雲海」驅散迷霧、顯現登頂石階
 * 2. 海拔 3,952m 玉山「主峰印台」(0, -56)：附經典玉山主峰花崗板岩石碑，拼出「日出」與「玉山」完成山靈共鳴
 */
export class SealPedestalManager {
  public readonly group = new THREE.Group();
  public readonly pedestals: PedestalSpot[] = [];

  constructor(getHeightAt: (x: number, z: number) => number) {
    this.createPedestal({
      id: 'overlook',
      title: '合歡山武嶺 3,275m・觀雲石台',
      subtitle: '佇立台14甲最高點，排列注音石印與山谷雲海及百岳萬物共鳴',
      x: 18,
      z: -26,
      y: getHeightAt(18, -26),
      accentColor: 0x38bdf8,
      includeSummitMarker: false,
    });

    this.createPedestal({
      id: 'summit',
      title: '玉山主峰・3,952m 主峰印台',
      subtitle: '東北亞第一高峰石碑旁，凝印共鳴山岳晨曦與百岳圖鑑',
      x: 0,
      z: -205,
      y: getHeightAt(0, -205),
      accentColor: 0xfbbf24,
      includeSummitMarker: true,
    });
  }

  private createPedestal(opts: {
    id: PedestalId;
    title: string;
    subtitle: string;
    x: number;
    y: number;
    z: number;
    accentColor: number;
    includeSummitMarker: boolean;
  }): void {
    const g = new THREE.Group();
    g.position.set(opts.x, opts.y, opts.z);

    // 兩層天然板岩八角共鳴石台基座
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x3b4248,
      roughness: 0.85,
      metalness: 0.08,
    });
    const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 0.55, 8), stoneMat);
    baseLower.position.y = 0.25;
    const baseUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 0.45, 8), stoneMat);
    baseUpper.position.y = 0.72;
    g.add(baseLower, baseUpper);

    // 中央浮空共鳴光環
    const ringMat = new THREE.MeshStandardMaterial({
      color: opts.accentColor,
      emissive: opts.accentColor,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    });
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 12, 48), ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 1.05;
    g.add(ringMesh);

    // 4 根低矮指引石柱圍繞石台
    const pillarGeo = new THREE.BoxGeometry(0.42, 1.5, 0.42);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pillar = new THREE.Mesh(pillarGeo, stoneMat);
      pillar.position.set(Math.cos(a) * 2.75, 0.75, Math.sin(a) * 2.75);
      g.add(pillar);
    }

    // 若為主峰印台，於後方建立經典「玉山主峰 海拔 3,952 公尺」紀念石碑
    if (opts.includeSummitMarker) {
      const steleMat = new THREE.MeshStandardMaterial({
        color: 0x525b63,
        roughness: 0.78,
        metalness: 0.1,
      });
      const stele = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 0.48), steleMat);
      stele.position.set(0, 2.0, -3.1);
      g.add(stele);

      // 碑面微光銘牌
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(0.75, 2.4),
        new THREE.MeshBasicMaterial({
          color: 0xfef3c7,
          transparent: true,
          opacity: 0.85,
        }),
      );
      plaque.position.set(0, 2.1, -2.85);
      g.add(plaque);
    }

    // 共鳴成功時衝向雲霄的垂直光束（平時柔和低調指引方向）
    const beamMat = new THREE.MeshBasicMaterial({
      color: opts.accentColor,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 1.1, 46, 16, 1, true), beamMat);
    beamMesh.position.y = 23.5;
    g.add(beamMesh);

    this.group.add(g);
    this.pedestals.push({
      id: opts.id,
      title: opts.title,
      subtitle: opts.subtitle,
      position: new THREE.Vector3(opts.x, opts.y, opts.z),
      group: g,
      beamMesh,
      ringMesh,
      beamFlash: 0,
    });
  }

  findNearbyPedestal(playerPos: THREE.Vector3, maxDistance = 6.5): PedestalSpot | null {
    for (const p of this.pedestals) {
      const d = Math.hypot(playerPos.x - p.position.x, playerPos.z - p.position.z);
      if (d <= maxDistance) {
        return p;
      }
    }
    return null;
  }

  triggerResonanceBeam(id: PedestalId): void {
    const spot = this.pedestals.find((p) => p.id === id);
    if (spot) {
      spot.beamFlash = 1.0;
    }
  }

  update(dt: number, elapsed: number): void {
    for (const p of this.pedestals) {
      p.ringMesh.rotation.z = elapsed * 0.45;
      p.ringMesh.position.y = 1.08 + Math.sin(elapsed * 1.8) * 0.08;

      p.beamFlash = Math.max(0, p.beamFlash - dt * 0.55);
      const beamMat = p.beamMesh.material as THREE.MeshBasicMaterial;
      beamMat.opacity = 0.12 + p.beamFlash * 0.58 + Math.sin(elapsed * 2.0) * 0.03;
      const scaleXZ = 1 + p.beamFlash * 1.6;
      p.beamMesh.scale.set(scaleXZ, 1, scaleXZ);
    }
  }
}
