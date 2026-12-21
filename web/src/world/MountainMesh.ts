import * as THREE from 'three';
import type { TerrainMeshBuffers } from '../core/WasmBridge.ts';

/**
 * v2.0 台灣山岳大走廊地形渲染器：
 * - 太魯閣大理石峽谷峭壁與濕潤河床
 * - 台 14 甲線合歡山雙線柏油車道（含中央黃白標線與彎道反光護欄）
 * - 雪山冷杉黑森林步道與玉山古板岩碎石坡
 * - 四座經典公路與百岳地標牌、風口雲霧步道石階
 */
export class MountainMesh {
  public readonly group = new THREE.Group();
  public readonly terrainMesh: THREE.Mesh;
  private readonly cloudStairsGroup = new THREE.Group();
  private readonly stairMeshes: THREE.Mesh[] = [];
  private stairsRevealProgress = 0;
  private stairsTargetReveal = 0;

  constructor(buffers: TerrainMeshBuffers, getHeightAt: (x: number, z: number) => number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(buffers.vertices, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(buffers.normals, 3));
    geometry.setAttribute('aTrailMask', new THREE.BufferAttribute(buffers.trailMask, 1));
    geometry.setAttribute('aRoadMask', new THREE.BufferAttribute(buffers.roadMask, 1));
    geometry.setAttribute('aRiverMask', new THREE.BufferAttribute(buffers.riverMask, 1));
    geometry.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
    geometry.computeBoundingSphere();

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.05,
    });

    const maxH = buffers.maxHeight;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uMaxHeight = { value: maxH };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aTrailMask;
          attribute float aRoadMask;
          attribute float aRiverMask;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vTrailMask;
          varying float vRoadMask;
          varying float vRiverMask;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          vTrailMask = aTrailMask;
          vRoadMask = aRoadMask;
          vRiverMask = aRiverMask;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uMaxHeight;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vTrailMask;
          varying float vRoadMask;
          varying float vRiverMask;

          float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }

          float vnoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash21(i);
            float b = hash21(i + vec2(1.0, 0.0));
            float c = hash21(i + vec2(0.0, 1.0));
            float d = hash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float hNorm = clamp(vWorldPos.y / uMaxHeight, 0.0, 1.0);
          float slope = clamp(vWorldNormal.y, 0.0, 1.0);
          float micro = vnoise(vWorldPos.xz * 0.16) * 0.65 + vnoise(vWorldPos.xz * 0.65) * 0.35;

          // 1. 低海拔太魯閣亞熱帶闊葉與大理石峽谷峭壁紋理
          float marbleBand = sin(vWorldPos.y * 0.55 + vnoise(vWorldPos.xz * 0.08) * 6.0) * 0.5 + 0.5;
          vec3 marbleCliff = mix(vec3(0.36, 0.40, 0.43), vec3(0.74, 0.77, 0.78), marbleBand * 0.75);
          vec3 gorgeForest = mix(vec3(0.08, 0.22, 0.13), vec3(0.15, 0.32, 0.18), micro);

          // 2. 合歡山箭竹草坡（金黃與墨綠交織）
          vec3 bambooColor = mix(vec3(0.24, 0.38, 0.16), vec3(0.58, 0.52, 0.23), micro);

          // 3. 雪山黑森林冷杉林底層（深幽墨綠松針地衣）
          vec3 blackForestFloor = mix(vec3(0.07, 0.15, 0.10), vec3(0.14, 0.24, 0.15), micro);

          // 4. 玉山主峰 3,500m+ 古板岩與風口碎石坡
          vec3 slateColor = mix(vec3(0.43, 0.46, 0.50), vec3(0.70, 0.72, 0.74), micro);

          vec3 alpineColor = mix(gorgeForest, bambooColor, smoothstep(0.34, 0.52, hNorm));
          // 雪山黑森林區段 (z: -42 ~ -132) 深林色調
          float xueshanZone = smoothstep(-32.0, -58.0, vWorldPos.z) * (1.0 - smoothstep(-118.0, -142.0, vWorldPos.z));
          alpineColor = mix(alpineColor, blackForestFloor, xueshanZone * 0.72);
          alpineColor = mix(alpineColor, slateColor, smoothstep(0.74, 0.86, hNorm));

          // 陡峭岩壁：南段太魯閣顯露大理石條紋崖壁，北段高山顯露古板岩
          float tarokoMask = smoothstep(70.0, 150.0, vWorldPos.z);
          float cliffMask = 1.0 - smoothstep(0.54, 0.78, slope);
          vec3 cliffTex = mix(slateColor * 0.92, marbleCliff, tarokoMask);
          alpineColor = mix(alpineColor, cliffTex, cliffMask * 0.88);

          // 立霧溪河床濕潤灰白卵石
          vec3 riverBedCol = mix(vec3(0.25, 0.34, 0.36), vec3(0.54, 0.60, 0.62), micro);
          alpineColor = mix(alpineColor, riverBedCol, clamp(vRiverMask * 0.9, 0.0, 0.9));

          // 高山柏油公路（台 14 甲線合歡山＆太魯閣車道：深灰瀝青 + 中央金黃標線 + 邊緣白線）
          vec3 asphalt = mix(vec3(0.17, 0.18, 0.20), vec3(0.24, 0.25, 0.27), micro);
          float centerLine = smoothstep(0.86, 0.96, vRoadMask);
          float edgeLine = smoothstep(0.25, 0.36, vRoadMask) * (1.0 - smoothstep(0.42, 0.54, vRoadMask));
          float dash = step(0.35, fract((vWorldPos.z + vWorldPos.x) * 0.14));
          vec3 roadTex = mix(asphalt, vec3(0.92, 0.76, 0.24), centerLine * dash * 0.85);
          roadTex = mix(roadTex, vec3(0.86, 0.88, 0.90), edgeLine * 0.55);
          alpineColor = mix(alpineColor, roadTex, smoothstep(0.18, 0.55, vRoadMask));

          // 雪山與玉山碎石登山步道
          vec3 trailColor = mix(vec3(0.47, 0.43, 0.36), vec3(0.62, 0.57, 0.48), micro);
          alpineColor = mix(alpineColor, trailColor, clamp(vTrailMask * 0.84, 0.0, 0.84));

          diffuseColor.rgb *= alpineColor;`,
        );
    };

    this.terrainMesh = new THREE.Mesh(geometry, material);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);

    this.buildHighwayGuardrails(getHeightAt);
    this.buildCorridorLandmarks(getHeightAt);
    this.buildCloudStairs(getHeightAt);
    this.group.add(this.cloudStairsGroup);
  }

  /** 沿太魯閣峽谷至合歡山武嶺盤山車道兩側佈置經典反光柱護欄 */
  private buildHighwayGuardrails(getHeightAt: (x: number, z: number) => number): void {
    const roadPts = [
      new THREE.Vector3( 22, 0, 265),
      new THREE.Vector3( 18, 0, 208),
      new THREE.Vector3(-12, 0, 156),
      new THREE.Vector3(-44, 0, 106),
      new THREE.Vector3( 10, 0,  58),
      new THREE.Vector3( 46, 0,  12),
      new THREE.Vector3( 18, 0, -26),
    ];
    const curve = new THREE.CatmullRomCurve3(roadPts);
    const postCount = 96;

    const postGeo = new THREE.CylinderGeometry(0.09, 0.1, 1.1, 6);
    postGeo.translate(0, 0.55, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ea, roughness: 0.5, metalness: 0.3 });
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCount * 2);

    const reflectorGeo = new THREE.BoxGeometry(0.16, 0.22, 0.16);
    reflectorGeo.translate(0, 0.98, 0);
    const reflectorMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
    });
    const reflectors = new THREE.InstancedMesh(reflectorGeo, reflectorMat, postCount * 2);

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < postCount; i += 1) {
      const t = i / (postCount - 1);
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

      for (const side of [-1, 1]) {
        const px = p.x + right.x * side * 5.2;
        const pz = p.z + right.z * side * 5.2;
        const py = getHeightAt(px, pz);
        dummy.position.set(px, py - 0.1, pz);
        dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        posts.setMatrixAt(idx, dummy.matrix);
        reflectors.setMatrixAt(idx, dummy.matrix);
        idx += 1;
      }
    }
    this.group.add(posts, reflectors);
  }

  /** 四座台灣公路與百岳經典地標木碑／觀景牌（使用 CanvasTexture 動態繪製清晰繁體中文字） */
  private buildCorridorLandmarks(getHeightAt: (x: number, z: number) => number): void {
    const signs = [
      { title: '太魯閣峽谷', sub: '立霧溪盤山車道 · 850m', x: 28, z: 256, rotY: -0.4 },
      { title: '合歡山・武嶺', sub: '台14甲線 · 海拔 3,275m', x: 26, z: -24, rotY: -0.6 },
      { title: '雪山・黑森林', sub: '台灣冷杉與鐵杉純林 · 3,420m', x: -12, z: -66, rotY: 0.45 },
      { title: '玉山主峰', sub: '東北亞第一高峰 · 3,952m', x: 5, z: -201, rotY: -0.25 },
    ];

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.85 });

    for (const s of signs) {
      const y = getHeightAt(s.x, s.z);
      const g = new THREE.Group();
      g.position.set(s.x, y, s.z);
      g.rotation.y = s.rotY;

      const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8), poleMat);
      poleL.position.set(-1.55, 1.8, 0);
      const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8), poleMat);
      poleR.position.set(1.55, 1.8, 0);
      g.add(poleL, poleR);

      // 以 CanvasTexture 繪製高對比台灣公路／國家公園風格導覽牌
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 192;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#153429';
        ctx.fillRect(0, 0, 512, 192);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 8;
        ctx.strokeRect(10, 10, 492, 172);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 54px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.title, 256, 88);
        ctx.fillStyle = '#fde68a';
        ctx.font = '600 28px "Noto Sans TC", sans-serif';
        ctx.fillText(s.sub, 256, 146);
      }

      const tex = new THREE.CanvasTexture(canvas);
      const boardMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.55,
        emissive: 0x0f251e,
        emissiveIntensity: 0.35,
      });
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.35, 0.18), boardMat);
      board.position.set(0, 3.05, 0);
      g.add(board);

      this.group.add(g);
    }
  }

  private buildCloudStairs(getHeightAt: (x: number, z: number) => number): void {
    // 連接雪山黑森林穿出 (-34, -124) -> 玉山碎石折返 (-12, -166) -> 主峰前 (-3, -192)
    const start = new THREE.Vector2(-32, -126);
    const mid = new THREE.Vector2(-12, -166);
    const end = new THREE.Vector2(-3, -193);

    const stepGeo = new THREE.BoxGeometry(4.2, 0.4, 1.8);
    const stepCount = 26;

    for (let i = 0; i < stepCount; i += 1) {
      const t = i / (stepCount - 1);
      const inv = 1 - t;
      const x = inv * inv * start.x + 2 * inv * t * mid.x + t * t * end.x;
      const z = inv * inv * start.y + 2 * inv * t * mid.y + t * t * end.y;
      const y = getHeightAt(x, z);

      const mat = new THREE.MeshStandardMaterial({
        color: 0x8ea3a6,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        roughness: 0.65,
        transparent: true,
        opacity: 0.14,
      });

      const mesh = new THREE.Mesh(stepGeo, mat);
      mesh.position.set(x, y + 0.15, z);

      const tNext = Math.min(1, t + 0.04);
      const invN = 1 - tNext;
      const nx = invN * invN * start.x + 2 * invN * tNext * mid.x + tNext * tNext * end.x;
      const nz = invN * invN * start.y + 2 * invN * tNext * mid.y + tNext * tNext * end.y;
      mesh.lookAt(nx, y + 0.15, nz);
      mesh.userData.baseY = y + 0.15;
      mesh.userData.index = i;

      this.stairMeshes.push(mesh);
      this.cloudStairsGroup.add(mesh);
    }
  }

  setCloudStairsRevealed(revealed: boolean): void {
    this.stairsTargetReveal = revealed ? 1 : 0;
  }

  update(dt: number, elapsed: number): void {
    this.stairsRevealProgress = THREE.MathUtils.lerp(
      this.stairsRevealProgress,
      this.stairsTargetReveal,
      Math.min(1, dt * 1.4),
    );

    for (const mesh of this.stairMeshes) {
      const idx = mesh.userData.index as number;
      const baseY = mesh.userData.baseY as number;
      const mat = mesh.material as THREE.MeshStandardMaterial;

      const localReveal = THREE.MathUtils.clamp(this.stairsRevealProgress * 1.5 - idx * 0.02, 0, 1);
      mat.opacity = THREE.MathUtils.lerp(0.12, 0.96, localReveal);
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        0.15,
        0.65 + Math.sin(elapsed * 2.2 - idx * 0.35) * 0.2,
        localReveal,
      );
      mesh.position.y = baseY + (1 - localReveal) * (0.6 + Math.sin(elapsed * 1.5 + idx) * 0.15);
    }
  }

  dispose(): void {
    this.terrainMesh.geometry.dispose();
    (this.terrainMesh.material as THREE.Material).dispose();
  }
}
