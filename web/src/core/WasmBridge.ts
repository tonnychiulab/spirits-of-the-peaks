import { TAIWAN_ECOLOGY_CATALOG } from '../data/taiwan_ecology_catalog.ts';

export interface ResonanceResult {
  isValidSyllable: boolean;
  isResonanceTriggered: boolean;
  isSpellTriggered: boolean;
  matchedWord: string;
  actionCode: string;
  loreText: string;
}

export interface TrailWaypoint {
  x: number;
  y: number;
  z: number;
  id: string;
}

export interface TerrainMeshBuffers {
  gridSize: number;
  worldSize: number;
  maxHeight: number;
  vertices: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  trailMask: Float32Array;
  waypoints: TrailWaypoint[];
}

interface EmbindStringList {
  push_back(v: string): void;
  size(): number;
  get(i: number): string;
  delete(): void;
}

interface EmbindWaypointList {
  size(): number;
  get(i: number): TrailWaypoint;
  delete(): void;
}

interface EmbindTerrainGenerator {
  generate(): void;
  getVerticesView(): Float32Array;
  getNormalsView(): Float32Array;
  getIndicesView(): Uint32Array;
  getTrailMaskView(): Float32Array;
  getHeightAt(x: number, z: number): number;
  getTrailWeightAt(x: number, z: number): number;
  getWaypoints(): EmbindWaypointList;
  delete(): void;
}

interface EmbindBopomofoEngine {
  evaluateSequence(tokens: EmbindStringList): ResonanceResult;
  registerEntry(
    syllables: EmbindStringList,
    matchedWord: string,
    actionCode: string,
    loreText: string,
  ): void;
  isValidMandarinSyllable(syllable: string): boolean;
  normalizeToSyllables(tokens: EmbindStringList): EmbindStringList;
  entryCount(): number;
  delete(): void;
}

interface SpiritsCoreModule {
  StringList: new () => EmbindStringList;
  TerrainGenerator: new (
    gridSize: number,
    worldSize: number,
    maxHeight: number,
    seed: number,
  ) => EmbindTerrainGenerator;
  BopomofoEngine: new () => EmbindBopomofoEngine;
}

export interface TerrainConfig {
  gridSize: number;
  worldSize: number;
  maxHeight: number;
  seed: number;
}

export const DEFAULT_TERRAIN_CONFIG: TerrainConfig = {
  gridSize: 193,
  worldSize: 320,
  maxHeight: 88,
  seed: 3952,
};

/**
 * 橋接 C++20 Emscripten WebAssembly 核心與 TypeScript 前端。
 * 封裝 Zero-Copy 視圖讀取、Embind 物件釋放與資料驅動台灣生態詞庫動態註冊。
 */
export class WasmBridge {
  private module: SpiritsCoreModule | null = null;
  private terrain: EmbindTerrainGenerator | null = null;
  private engine: EmbindBopomofoEngine | null = null;
  private config: TerrainConfig = DEFAULT_TERRAIN_CONFIG;

  async init(moduleFactory?: () => Promise<unknown>): Promise<void> {
    if (this.module) return;

    let factory = moduleFactory;
    if (!factory) {
      const wasmMod = await import('../wasm/spirits_core.js');
      factory = wasmMod.default as () => Promise<unknown>;
    }
    this.module = (await factory()) as SpiritsCoreModule;
    this.engine = new this.module.BopomofoEngine();
    this.registerTaiwanEcologyCatalog();
  }

  private registerTaiwanEcologyCatalog(): void {
    if (!this.module || !this.engine) return;
    for (const entry of TAIWAN_ECOLOGY_CATALOG) {
      for (const triggerSyllables of entry.triggers) {
        const list = new this.module.StringList();
        try {
          for (const syl of triggerSyllables) {
            list.push_back(syl);
          }
          this.engine.registerEntry(list, entry.name, entry.actionCode, entry.loreText);
        } finally {
          list.delete();
        }
      }
    }
  }

  initTerrain(config: TerrainConfig = DEFAULT_TERRAIN_CONFIG): TerrainMeshBuffers {
    if (!this.module) {
      throw new Error('WasmBridge 尚未初始化，請先呼叫 init()。');
    }
    if (this.terrain) {
      this.terrain.delete();
      this.terrain = null;
    }

    this.config = config;
    this.terrain = new this.module.TerrainGenerator(
      config.gridSize,
      config.worldSize,
      config.maxHeight,
      config.seed,
    );
    this.terrain.generate();

    // Zero-Copy 讀取 Wasm 線性記憶體視圖，立即建立安全快照交給 WebGL GPU 上傳（避免後續 heap 成長造成視圖失效）
    const verticesView = this.terrain.getVerticesView();
    const normalsView = this.terrain.getNormalsView();
    const indicesView = this.terrain.getIndicesView();
    const trailMaskView = this.terrain.getTrailMaskView();

    const vertices = new Float32Array(verticesView);
    const normals = new Float32Array(normalsView);
    const indices = new Uint32Array(indicesView);
    const trailMask = new Float32Array(trailMaskView);

    const wpList = this.terrain.getWaypoints();
    const waypoints: TrailWaypoint[] = [];
    try {
      for (let i = 0; i < wpList.size(); i += 1) {
        const wp = wpList.get(i);
        waypoints.push({ x: wp.x, y: wp.y, z: wp.z, id: wp.id });
      }
    } finally {
      wpList.delete();
    }

    return {
      gridSize: config.gridSize,
      worldSize: config.worldSize,
      maxHeight: config.maxHeight,
      vertices,
      normals,
      indices,
      trailMask,
      waypoints,
    };
  }

  getHeightAt(x: number, z: number): number {
    if (!this.terrain) return 0;
    return this.terrain.getHeightAt(x, z);
  }

  getTrailWeightAt(x: number, z: number): number {
    if (!this.terrain) return 0;
    return this.terrain.getTrailWeightAt(x, z);
  }

  /** 將世界 Y 座標映射為真實玉山海拔公尺（2,200m ~ 3,952m） */
  worldYToAltitudeMeters(y: number): number {
    const ratio = Math.max(0, Math.min(1, y / (this.config.maxHeight * 0.94)));
    return Math.round(2200 + ratio * (3952 - 2200));
  }

  normalizeToSyllables(tokens: string[]): string[] {
    if (!this.module || !this.engine) return [];
    const input = new this.module.StringList();
    let outList: EmbindStringList | null = null;
    try {
      for (const tok of tokens) {
        input.push_back(tok);
      }
      outList = this.engine.normalizeToSyllables(input);
      const res: string[] = [];
      for (let i = 0; i < outList.size(); i += 1) {
        res.push(outList.get(i));
      }
      return res;
    } finally {
      input.delete();
      if (outList) outList.delete();
    }
  }

  isValidMandarinSyllable(syllable: string): boolean {
    if (!this.engine) return false;
    return this.engine.isValidMandarinSyllable(syllable);
  }

  evaluateSequence(tokens: string[]): ResonanceResult {
    if (!this.module || !this.engine) {
      return {
        isValidSyllable: false,
        isResonanceTriggered: false,
        isSpellTriggered: false,
        matchedWord: '',
        actionCode: '',
        loreText: '',
      };
    }
    const input = new this.module.StringList();
    try {
      for (const tok of tokens) {
        input.push_back(tok);
      }
      return this.engine.evaluateSequence(input);
    } finally {
      input.delete();
    }
  }

  getRegisteredEntryCount(): number {
    return this.engine ? this.engine.entryCount() : 0;
  }

  dispose(): void {
    if (this.terrain) {
      this.terrain.delete();
      this.terrain = null;
    }
    if (this.engine) {
      this.engine.delete();
      this.engine = null;
    }
    this.module = null;
  }
}
