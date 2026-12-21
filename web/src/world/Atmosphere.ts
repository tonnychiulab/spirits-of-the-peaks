import * as THREE from 'three';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunriseProgress;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 sky = mix(uHorizonColor, uTopColor, smoothstep(0.45, 0.92, h));

    float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
    sky += uSunColor * pow(sunAmt, 14.0) * (0.28 + 0.42 * uSunriseProgress);
    sky += vec3(1.0, 0.96, 0.85) * pow(sunAmt, 220.0) * 1.1;

    gl_FragColor = vec4(sky, 1.0);
  }
`;

/**
 * 玉山天空穹頂、動態晨曦日照、指數體積霧，
 * 以及主峰共鳴時凝聚於 3,952m 上空的星芒粒子光雕「台灣雲豹」山林意象。
 */
export class Atmosphere {
  public readonly group = new THREE.Group();
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fog: THREE.FogExp2;

  private readonly skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunriseProgress: { value: number };
  };

  private readonly totemGroup = new THREE.Group();
  private readonly totemLinesMat: THREE.LineBasicMaterial;
  private readonly totemParticlesMat: THREE.PointsMaterial;
  private readonly haloRingA: THREE.Mesh;
  private readonly haloRingB: THREE.Mesh;

  private fogClearProgress = 0;
  private targetFogClear = 0;
  private sunriseProgress = 0;
  private targetSunrise = 0;
  private peakAwakenProgress = 0;
  private targetPeakAwaken = 0;

  private readonly mistTop = new THREE.Color(0x27405c);
  private readonly mistHorizon = new THREE.Color(0x9fb8c9);
  private readonly sunriseTop = new THREE.Color(0x1f3668);
  private readonly sunriseHorizon = new THREE.Color(0xf6a468);
  private readonly mistFogColor = new THREE.Color(0xa9bfce);
  private readonly sunriseFogColor = new THREE.Color(0xe6aa7c);

  constructor(scene: THREE.Scene, summitPosition: THREE.Vector3) {
    this.fog = new THREE.FogExp2(this.mistFogColor.getHex(), 0.0085);
    scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight(0xcbe2f5, 0x2b3c2c, 0.88);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xeef6ff, 1.35);
    this.sunLight.position.set(120, 42, -90);
    this.group.add(this.sunLight);

    // 天空穹頂
    this.skyUniforms = {
      uTopColor: { value: this.mistTop.clone() },
      uHorizonColor: { value: this.mistHorizon.clone() },
      uSunDir: { value: new THREE.Vector3(0.75, 0.14, -0.58).normalize() },
      uSunColor: { value: new THREE.Color(0xffb067) },
      uSunriseProgress: { value: 0 },
    };
    const skyGeo = new THREE.SphereGeometry(520, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.group.add(new THREE.Mesh(skyGeo, skyMat));

    // 建構 3,952m 主峰上空「台灣雲豹」星芒星座光雕意象
    this.totemGroup.position.set(summitPosition.x, summitPosition.y + 18, summitPosition.z - 8);
    this.totemLinesMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    this.totemParticlesMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.42,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const { lineGeo, pointsGeo } = this.buildCloudedLeopardConstellation();
    this.totemGroup.add(new THREE.LineSegments(lineGeo, this.totemLinesMat));
    this.totemGroup.add(new THREE.Points(pointsGeo, this.totemParticlesMat));

    // 雙層旋轉金色山靈光環
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.haloRingA = new THREE.Mesh(new THREE.RingGeometry(13.2, 13.8, 64), ringMatA);
    this.haloRingB = new THREE.Mesh(new THREE.RingGeometry(15.2, 15.55, 64), ringMatB);
    this.haloRingB.rotation.x = Math.PI * 0.28;
    this.totemGroup.add(this.haloRingA, this.haloRingB);
    this.totemGroup.visible = false;
    this.group.add(this.totemGroup);
  }

  /** 以三維星芒節點勾勒躍動中的台灣雲豹輪廓與雲狀斑紋粒子群 */
  private buildCloudedLeopardConstellation(): {
    lineGeo: THREE.BufferGeometry;
    pointsGeo: THREE.BufferGeometry;
  } {
    // 18 個優雅奔躍雲豹星芒關鍵點（頭部、耳尖、背脊、修長雲豹尾、前躍雙爪、後蹬雙腿）
    const nodes: Array<[number, number, number]> = [
      [-9.5,  3.2,  0.4], // 0 鼻尖
      [-8.4,  4.8,  0.3], // 1 額頭
      [-7.4,  5.7,  0.9], // 2 左耳尖
      [-7.2,  5.5, -0.7], // 3 右耳尖
      [-6.8,  3.0,  0.2], // 4 頸下
      [-5.2,  4.4,  0.0], // 5 肩胛
      [-1.0,  4.0,  0.0], // 6 背脊中段
      [ 3.6,  3.2,  0.0], // 7 腰背
      [ 6.4,  2.0,  0.0], // 8 尾根
      [ 9.4,  3.4,  0.5], // 9 雲豹長尾中段
      [12.2,  5.2,  0.2], // 10 雲豹長尾揚起尾尖
      [-7.8,  0.2,  1.2], // 11 前左爪（躍起）
      [-5.6, -1.6, -1.1], // 12 前右爪
      [-1.5,  1.2,  0.0], // 13 胸腹
      [ 2.6,  0.8,  0.0], // 14 後腹
      [ 5.4, -2.0,  1.1], // 15 後左腿蹬躍
      [ 7.8, -3.2, -1.0], // 16 後右足
      [-8.2,  2.2,  0.2], // 17 下頷
    ];

    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [1, 3], [2, 5], [3, 5], [0, 17], [17, 4], [4, 5],
      [5, 6], [6, 7], [7, 8], [8, 9], [9, 10],
      [4, 11], [5, 11], [4, 12], [5, 12],
      [4, 13], [13, 14], [14, 7], [13, 6],
      [7, 15], [14, 15], [8, 16], [15, 16],
    ];

    const linePositions: number[] = [];
    for (const [a, b] of edges) {
      linePositions.push(...nodes[a], ...nodes[b]);
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));

    // 圍繞星芒骨架灑落 1,400 顆金色與青玉雲豹星塵粒子
    const particlePositions: number[] = [];
    let seed = 3952;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 1400; i += 1) {
      const [a, b] = edges[i % edges.length];
      const t = nextRand();
      const spread = 0.65 + nextRand() * 1.1;
      const px = THREE.MathUtils.lerp(nodes[a][0], nodes[b][0], t) + (nextRand() - 0.5) * spread;
      const py = THREE.MathUtils.lerp(nodes[a][1], nodes[b][1], t) + (nextRand() - 0.5) * spread;
      const pz = THREE.MathUtils.lerp(nodes[a][2], nodes[b][2], t) + (nextRand() - 0.5) * spread;
      particlePositions.push(px, py, pz);
    }

    const pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute('position', new THREE.Float32BufferAttribute(particlePositions, 3));
    return { lineGeo, pointsGeo };
  }

  setFogCleared(cleared: boolean): void {
    this.targetFogClear = cleared ? 1 : 0;
  }

  setSunriseSummoned(summoned: boolean): void {
    this.targetSunrise = summoned ? 1 : 0;
  }

  setJadePeakAwakened(awakened: boolean): void {
    this.targetPeakAwaken = awakened ? 1 : 0;
  }

  update(dt: number, elapsed: number): void {
    this.fogClearProgress = THREE.MathUtils.lerp(this.fogClearProgress, this.targetFogClear, Math.min(1, dt * 0.9));
    this.sunriseProgress = THREE.MathUtils.lerp(this.sunriseProgress, this.targetSunrise, Math.min(1, dt * 0.75));
    this.peakAwakenProgress = THREE.MathUtils.lerp(this.peakAwakenProgress, this.targetPeakAwaken, Math.min(1, dt * 0.65));

    // 霧氣濃度：初始雲霧繚繞 (0.0085)，雲海共鳴後降至清晰遼闊 (0.0028)
    this.fog.density = THREE.MathUtils.lerp(0.0085, 0.0028, this.fogClearProgress);
    this.fog.color.copy(this.mistFogColor).lerp(this.sunriseFogColor, this.sunriseProgress);

    // 天空與太陽晨曦補間
    this.skyUniforms.uTopColor.value.copy(this.mistTop).lerp(this.sunriseTop, this.sunriseProgress);
    this.skyUniforms.uHorizonColor.value.copy(this.mistHorizon).lerp(this.sunriseHorizon, this.sunriseProgress);
    this.skyUniforms.uSunriseProgress.value = this.sunriseProgress;

    const sunElev = THREE.MathUtils.lerp(0.12, 0.42, this.sunriseProgress);
    this.skyUniforms.uSunDir.value.set(0.76, sunElev, -0.58).normalize();
    this.sunLight.position.copy(this.skyUniforms.uSunDir.value).multiplyScalar(180);
    this.sunLight.color.setHex(0xeef6ff).lerp(new THREE.Color(0xffb46e), this.sunriseProgress);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.35, 2.35, this.sunriseProgress);

    // 台灣雲豹星芒意象浮現與優雅律動
    if (this.peakAwakenProgress > 0.01) {
      this.totemGroup.visible = true;
      this.totemLinesMat.opacity = this.peakAwakenProgress * 0.82;
      this.totemParticlesMat.opacity = this.peakAwakenProgress * 0.92;
      (this.haloRingA.material as THREE.MeshBasicMaterial).opacity = this.peakAwakenProgress * 0.5;
      (this.haloRingB.material as THREE.MeshBasicMaterial).opacity = this.peakAwakenProgress * 0.42;

      this.totemGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.25;
      this.totemGroup.position.y += Math.sin(elapsed * 1.4) * 0.012;
      this.haloRingA.rotation.z = elapsed * 0.28;
      this.haloRingB.rotation.z = -elapsed * 0.21;
    }
  }
}
