import * as THREE from 'three';
import type { TerrainMeshBuffers } from '../core/WasmBridge.ts';

/**
 * 接收 C++20 Wasm 產生的頂點、法線、索引與步道遮罩緩衝區，
 * 透過海拔高度與法線坡度混合渲染台灣玉山三層垂直植被與古板岩碎石坡，
 * 並管理風口「雲霧步道石階」的顯現動畫。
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
    geometry.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
    geometry.computeBoundingSphere();

    // 使用 MeshStandardMaterial 搭配 onBeforeCompile 保留 PBR 光照與指數霧氣，同時注入台灣百岳海拔植被與坡度著色
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.04,
    });

    const maxH = buffers.maxHeight;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uMaxHeight = { value: maxH };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aTrailMask;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vTrailMask;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          vTrailMask = aTrailMask;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uMaxHeight;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vTrailMask;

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
          float micro = vnoise(vWorldPos.xz * 0.22) * 0.65 + vnoise(vWorldPos.xz * 0.85) * 0.35;

          // 1. 海拔 2,000m ~ 2,800m：深翠綠台灣鐵杉與冷杉霧林帶
          vec3 hemlockColor = mix(vec3(0.09, 0.20, 0.13), vec3(0.16, 0.29, 0.17), micro);

          // 2. 海拔 2,800m ~ 3,500m：玉山圓柏與高山箭竹草坡（金黃與墨綠交織）
          vec3 bambooColor = mix(vec3(0.24, 0.36, 0.16), vec3(0.55, 0.50, 0.24), micro);

          // 3. 海拔 3,500m 以上 / 陡峭岩壁：灰白玉山古板岩與風口碎石坡
          vec3 slateColor = mix(vec3(0.42, 0.45, 0.48), vec3(0.68, 0.70, 0.72), micro);

          // 4. 登山碎石步道質感
          vec3 trailColor = mix(vec3(0.47, 0.43, 0.36), vec3(0.62, 0.57, 0.48), micro);

          vec3 alpineColor = mix(hemlockColor, bambooColor, smoothstep(0.36, 0.54, hNorm));
          alpineColor = mix(alpineColor, slateColor, smoothstep(0.68, 0.82, hNorm));

          // 陡峭岩壁（坡度大）強制顯露台灣古板岩質感
          float cliffMask = 1.0 - smoothstep(0.56, 0.78, slope);
          alpineColor = mix(alpineColor, slateColor * 0.92, cliffMask * 0.85);

          // 混合玉山主稜登山步道
          alpineColor = mix(alpineColor, trailColor, clamp(vTrailMask * 0.82, 0.0, 0.82));

          diffuseColor.rgb *= alpineColor;`,
        );
    };

    this.terrainMesh = new THREE.Mesh(geometry, material);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.castShadow = false;
    this.group.add(this.terrainMesh);

    this.buildCloudStairs(getHeightAt);
    this.group.add(this.cloudStairsGroup);
  }

  private buildCloudStairs(getHeightAt: (x: number, z: number) => number): void {
    // 沿風口觀雲石台 (10, -4) -> 雲霧石階起點 (-6, -22) -> 碎石坡折返 (-12, -40) 排列 18 階青玉微光石階
    const start = new THREE.Vector2(6, -9);
    const mid = new THREE.Vector2(-6, -22);
    const end = new THREE.Vector2(-11, -38);

    const stepGeo = new THREE.BoxGeometry(3.4, 0.36, 1.55);
    const stepCount = 18;

    for (let i = 0; i < stepCount; i += 1) {
      const t = i / (stepCount - 1);
      // 二次貝茲曲線平滑連接風口與碎石坡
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
      mesh.position.set(x, y + 0.12, z);

      // 朝向下一階方向旋轉
      const tNext = Math.min(1, t + 0.05);
      const invN = 1 - tNext;
      const nx = invN * invN * start.x + 2 * invN * tNext * mid.x + tNext * tNext * end.x;
      const nz = invN * invN * start.y + 2 * invN * tNext * mid.y + tNext * tNext * end.y;
      mesh.lookAt(nx, y + 0.12, nz);
      mesh.userData.baseY = y + 0.12;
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

      const localReveal = THREE.MathUtils.clamp(this.stairsRevealProgress * 1.4 - idx * 0.025, 0, 1);
      mat.opacity = THREE.MathUtils.lerp(0.12, 0.96, localReveal);
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        0.15,
        0.65 + Math.sin(elapsed * 2.2 - idx * 0.35) * 0.2,
        localReveal,
      );
      mesh.position.y = baseY + (1 - localReveal) * (0.5 + Math.sin(elapsed * 1.5 + idx) * 0.15);
    }
  }

  dispose(): void {
    this.terrainMesh.geometry.dispose();
    (this.terrainMesh.material as THREE.Material).dispose();
    for (const m of this.stairMeshes) {
      (m.material as THREE.Material).dispose();
    }
  }
}
