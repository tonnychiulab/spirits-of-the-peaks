import * as THREE from 'three';

const CLOUD_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uClearProgress;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWave;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec4 world = modelMatrix * vec4(pos, 1.0);

    float speed = mix(0.28, 0.72, uClearProgress);
    float w1 = sin(world.x * 0.032 + uTime * speed) * cos(world.z * 0.028 - uTime * speed * 0.7);
    float w2 = noise(world.xz * 0.022 + vec2(uTime * 0.08 * (1.0 + uClearProgress), -uTime * 0.05));
    float wave = w1 * 2.2 + (w2 - 0.5) * 5.2;

    // 雲海共鳴觸發後，山谷中央雲層略微沉降翻湧，展現遼闊群峰與隱藏石階
    float summitDist = length(world.xz - vec2(0.0, -30.0));
    float partDip = (1.0 - smoothstep(18.0, 95.0, summitDist)) * uClearProgress * 7.5;

    pos.y += wave - partDip;
    vWave = wave;
    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }
`;

const CLOUD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uClearProgress;
  uniform float uSunriseProgress;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWave;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float flow = uTime * mix(0.045, 0.11, uClearProgress);
    vec2 p = vWorldPos.xz * 0.016;
    float n1 = fbm(p + vec2(flow, -flow * 0.55));
    float n2 = fbm(p * 1.9 - vec2(flow * 0.8, flow * 0.4));
    float density = smoothstep(0.24, 0.78, n1 * 0.65 + n2 * 0.45);

    // 雲海色彩：從高山晨霧藍白，過渡至日出共鳴後的金橘霞光
    vec3 mistBase = vec3(0.76, 0.84, 0.92);
    vec3 mistHighlight = vec3(0.95, 0.98, 1.0);
    vec3 sunriseBase = vec3(0.94, 0.56, 0.36);
    vec3 sunriseHighlight = vec3(1.0, 0.89, 0.66);

    vec3 baseCol = mix(mistBase, sunriseBase, uSunriseProgress);
    vec3 highCol = mix(mistHighlight, sunriseHighlight, uSunriseProgress);
    float crest = smoothstep(-2.0, 3.2, vWave);
    vec3 color = mix(baseCol, highCol, clamp(density * 0.7 + crest * 0.35, 0.0, 1.0));

    // 邊緣柔化（外緣天際漸淡 + 中心主峰區在撥雲見日後柔化淡出）
    float radialFade = 1.0 - smoothstep(0.32, 0.5, length(vUv - 0.5));
    float centerOpen = mix(1.0, smoothstep(16.0, 72.0, length(vWorldPos.xz - vec2(0.0, -24.0))), uClearProgress * 0.65);
    float alpha = clamp(density * 0.86 * radialFade * centerOpen, 0.0, 0.88);

    if (alpha < 0.02) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

/**
 * 台灣百岳動態雲海與雲瀑（自訂 GLSL ShaderMaterial）。
 */
export class SeaOfClouds {
  public readonly mesh: THREE.Mesh;
  private readonly uniforms: {
    uTime: { value: number };
    uClearProgress: { value: number };
    uSunriseProgress: { value: number };
  };
  private targetClear = 0;
  private targetSunrise = 0;

  constructor(worldSize: number, maxHeight: number) {
    const planeSize = worldSize * 2.4;
    const geometry = new THREE.PlaneGeometry(planeSize, planeSize, 128, 128);
    geometry.rotateX(-Math.PI / 2);

    this.uniforms = {
      uTime: { value: 0 },
      uClearProgress: { value: 0 },
      uSunriseProgress: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT_SHADER,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.y = maxHeight * 0.41;
  }

  setFogCleared(cleared: boolean): void {
    this.targetClear = cleared ? 1 : 0;
  }

  setSunriseSummoned(summoned: boolean): void {
    this.targetSunrise = summoned ? 1 : 0;
  }

  update(dt: number, elapsed: number): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uClearProgress.value = THREE.MathUtils.lerp(
      this.uniforms.uClearProgress.value,
      this.targetClear,
      Math.min(1, dt * 0.9),
    );
    this.uniforms.uSunriseProgress.value = THREE.MathUtils.lerp(
      this.uniforms.uSunriseProgress.value,
      this.targetSunrise,
      Math.min(1, dt * 0.8),
    );
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
