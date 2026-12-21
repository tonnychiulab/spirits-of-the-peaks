import * as THREE from 'three';

const RIVER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // 溪流微幅奔騰波紋
    float ripple = sin(uv.y * 55.0 - uTime * 4.5) * 0.14 + cos(uv.x * 14.0 + uTime * 3.1) * 0.08;
    pos.y += ripple;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RIVER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSunriseProgress;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // 立霧溪由上游往峽谷下游奔騰（沿 vUv.y 流動）
    vec2 flowUv = vec2(vUv.x * 5.0, vUv.y * 28.0 - uTime * 1.85);
    float n1 = noise(flowUv);
    float n2 = noise(flowUv * 2.3 + vec2(1.7, -uTime * 1.2));
    float rapid = n1 * 0.6 + n2 * 0.4;

    // 太魯閣立霧溪經典乳藍／蒂芬妮大理石礦物質溪水色澤
    vec3 deepTeal = vec3(0.11, 0.42, 0.49);
    vec3 glacialBlue = vec3(0.32, 0.72, 0.76);
    vec3 sunriseTint = vec3(0.95, 0.68, 0.48);

    vec3 waterCol = mix(deepTeal, glacialBlue, rapid);
    waterCol = mix(waterCol, sunriseTint, uSunriseProgress * 0.28);

    // 河岸兩側與激流處白色水花泡沫
    float bankFoam = smoothstep(0.35, 0.5, abs(vUv.x - 0.5));
    float crestFoam = smoothstep(0.68, 0.86, rapid);
    float foam = clamp(bankFoam * 0.75 + crestFoam * 0.85, 0.0, 1.0);

    vec3 finalCol = mix(waterCol, vec3(0.94, 0.98, 1.0), foam * 0.82);
    float edgeAlpha = 1.0 - smoothstep(0.43, 0.5, abs(vUv.x - 0.5));
    gl_FragColor = vec4(finalCol, clamp(edgeAlpha * 0.92, 0.0, 0.92));
  }
`;

/**
 * 太魯閣立霧溪流動溪谷水面（自訂 GLSL 激流泡沫著色器 + 峽谷濕潤大理石巨岩）。
 */
export class RiverStream {
  public readonly group = new THREE.Group();
  private readonly uniforms: {
    uTime: { value: number };
    uSunriseProgress: { value: number };
  };
  private targetSunrise = 0;

  constructor(maxHeight: number) {
    const riverPoints = [
      new THREE.Vector3(-26, maxHeight * 0.058, 320),
      new THREE.Vector3(-22, maxHeight * 0.068, 245),
      new THREE.Vector3(-34, maxHeight * 0.083, 182),
      new THREE.Vector3(-10, maxHeight * 0.098, 132),
      new THREE.Vector3( 34, maxHeight * 0.112,  95),
      new THREE.Vector3( 95, maxHeight * 0.128,  72),
    ];

    const curve = new THREE.CatmullRomCurve3(riverPoints);
    const segs = 120;
    const width = 26;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tangent = curve.getTangent(t).normalize();
      const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

      const leftPt = p.clone().addScaledVector(right, -width * 0.5);
      const rightPt = p.clone().addScaledVector(right, width * 0.5);

      positions.push(leftPt.x, leftPt.y, leftPt.z);
      positions.push(rightPt.x, rightPt.y, rightPt.z);
      uvs.push(0, t);
      uvs.push(1, t);

      if (i < segs) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    this.uniforms = {
      uTime: { value: 0 },
      uSunriseProgress: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: RIVER_VERTEX_SHADER,
      fragmentShader: RIVER_FRAGMENT_SHADER,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const riverMesh = new THREE.Mesh(geometry, material);
    this.group.add(riverMesh);

    // 溪畔太魯閣大理石巨岩點綴（InstancedMesh）
    const rockGeo = new THREE.DodecahedronGeometry(2.4, 1);
    rockGeo.scale(1.4, 0.72, 1.1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x7b878e,
      roughness: 0.78,
      metalness: 0.08,
    });
    const rockCount = 46;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i += 1) {
      const t = (i + 0.5) / rockCount;
      const p = curve.getPoint(t);
      const tangent = curve.getTangent(t).normalize();
      const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const side = i % 2 === 0 ? -1 : 1;
      const offset = side * (width * 0.42 + ((i * 7) % 5) * 1.4);
      dummy.position.set(p.x + right.x * offset, p.y + 0.4, p.z + right.z * offset);
      dummy.rotation.set((i % 3) * 0.3, i * 1.1, 0);
      const sc = 0.75 + ((i * 13) % 10) * 0.14;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(rocks);
  }

  setSunriseSummoned(summoned: boolean): void {
    this.targetSunrise = summoned ? 1 : 0;
  }

  update(dt: number, elapsed: number): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uSunriseProgress.value = THREE.MathUtils.lerp(
      this.uniforms.uSunriseProgress.value,
      this.targetSunrise,
      Math.min(1, dt * 0.8),
    );
  }
}
