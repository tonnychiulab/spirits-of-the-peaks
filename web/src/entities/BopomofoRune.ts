import * as THREE from 'three';
import { FontLoader, type Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { RUNE_PLACEMENTS, type RunePlacementSpec } from '../data/taiwan_ecology_catalog.ts';

export interface RuneInstance {
  spec: RunePlacementSpec;
  group: THREE.Group;
  baseY: number;
  collected: boolean;
  phaseOffset: number;
}

const ZONE_COLORS: Record<RunePlacementSpec['zone'], { emissive: number; particle: number }> = {
  main_early: { emissive: 0x38bdf8, particle: 0x7dd3fc },     // 青玉藍（主線前段）
  main_late: { emissive: 0xfbbf24, particle: 0xfde68a },      // 晨曦金（主線後段）
  flora_trail: { emissive: 0x34d399, particle: 0x6ee7b7 },    // 翠林綠（高山植物線索）
  wildlife_trail: { emissive: 0xfb923c, particle: 0xfdba74 }, // 琥珀暖橘（動物生態線索）
};

/**
 * 載入輕量化 3D 注音字型子集，建立帶倒角厚度的古老板岩發光注音石印，
 * 附帶上下浮動、自轉與上升靈氣微粒效果。
 */
export class BopomofoRuneManager {
  public readonly group = new THREE.Group();
  private readonly runes: RuneInstance[] = [];
  private font: Font | null = null;

  async loadAndSpawn(
    getHeightAt: (x: number, z: number) => number,
    fontUrl = './fonts/BopomofoSubset.json',
  ): Promise<void> {
    const loader = new FontLoader();
    this.font = await new Promise<Font>((resolve, reject) => {
      loader.load(fontUrl, resolve, undefined, reject);
    });

    const pedestalGeo = new THREE.CylinderGeometry(0.62, 0.85, 0.35, 6);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x2d353b,
      roughness: 0.88,
      metalness: 0.12,
    });

    RUNE_PLACEMENTS.forEach((spec, idx) => {
      const y = getHeightAt(spec.x, spec.z);
      const colors = ZONE_COLORS[spec.zone];
      const runeGroup = new THREE.Group();
      runeGroup.position.set(spec.x, y, spec.z);

      // 小型六角板岩底座（標示石印原本佇立位置）
      const baseStone = new THREE.Mesh(pedestalGeo, pedestalMat);
      baseStone.position.y = 0.16;
      runeGroup.add(baseStone);

      // 浮空 3D 倒角立體注音石印本體
      const floatingHolder = new THREE.Group();
      floatingHolder.name = 'floatingRune';
      floatingHolder.position.y = 1.65;

      if (this.font) {
        const textGeo = new TextGeometry(spec.symbol, {
          font: this.font,
          size: 1.05,
          depth: 0.24,
          curveSegments: 6,
          bevelEnabled: true,
          bevelThickness: 0.04,
          bevelSize: 0.03,
          bevelSegments: 2,
        });
        textGeo.center();

        const stoneMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: colors.emissive,
          emissiveIntensity: 1.15,
          roughness: 0.42,
          metalness: 0.25,
        });
        const textMesh = new THREE.Mesh(textGeo, stoneMat);
        floatingHolder.add(textMesh);
      }

      // 環繞符文的微光石框
      const haloGeo = new THREE.TorusGeometry(0.95, 0.035, 8, 28);
      const haloMat = new THREE.MeshBasicMaterial({
        color: colors.emissive,
        transparent: true,
        opacity: 0.65,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      floatingHolder.add(halo);

      // 上升靈氣微粒 (THREE.Points)
      const pCount = 16;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i += 1) {
        const angle = (i / pCount) * Math.PI * 2;
        const r = 0.55 + (i % 3) * 0.28;
        pPos[i * 3 + 0] = Math.cos(angle) * r;
        pPos[i * 3 + 1] = (i / pCount) * 2.2 - 0.8;
        pPos[i * 3 + 2] = Math.sin(angle) * r;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: colors.particle,
        size: 0.14,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const particles = new THREE.Points(pGeo, pMat);
      particles.name = 'runeParticles';
      floatingHolder.add(particles);

      runeGroup.add(floatingHolder);
      this.group.add(runeGroup);

      this.runes.push({
        spec,
        group: runeGroup,
        baseY: y,
        collected: false,
        phaseOffset: idx * 0.7,
      });
    });
  }

  /** 查詢玩家附近可拾取的最近注音石印 */
  findNearestUncollected(playerPos: THREE.Vector3, maxDistance = 4.8): RuneInstance | null {
    let best: RuneInstance | null = null;
    let bestDist = maxDistance;
    for (const r of this.runes) {
      if (r.collected) continue;
      const d = Math.hypot(playerPos.x - r.spec.x, playerPos.z - r.spec.z);
      if (d < bestDist) {
        bestDist = d;
        best = r;
      }
    }
    return best;
  }

  markCollected(symbol: string): boolean {
    const target = this.runes.find((r) => r.spec.symbol === symbol && !r.collected);
    if (!target) return false;
    target.collected = true;
    const holder = target.group.getObjectByName('floatingRune');
    if (holder) {
      holder.visible = false;
    }
    return true;
  }

  update(_dt: number, elapsed: number): void {
    for (const r of this.runes) {
      if (r.collected) continue;
      const holder = r.group.getObjectByName('floatingRune');
      if (!holder) continue;
      holder.position.y = 1.65 + Math.sin(elapsed * 2.1 + r.phaseOffset) * 0.24;
      holder.rotation.y = elapsed * 0.85 + r.phaseOffset;
    }
  }

  getTotalCount(): number {
    return this.runes.length;
  }
}
