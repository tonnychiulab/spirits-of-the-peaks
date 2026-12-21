# 軟體設計規格書 (SDD) — 《山靈印：百岳注音錄》
**專案代號**: `spirits-of-the-peaks`  
**目標開發代理**: AI CLI Agent (Agy CLI)  
**核心技術棧**: C++20 (Emscripten / WebAssembly) + TypeScript + Three.js + GLSL + Vite  
**版本**: v1.0.0  

---

## 1. 專案願景與架構總覽

### 1.1 專案簡介
《山靈印：百岳注音錄》(Spirits of the Peaks: Bopomofo Odyssey) 是一款結合**台灣高山百岳自然人文地景**與**台灣獨有注音符號（Bopomofo）文化**的 3D 探索解謎網頁遊戲。玩家扮演「尋山行者」，攀登程序化生成的台灣百岳 3D 地形，在雲海與神木林間蒐集發光的立體注音石印，並於風口「觀雲石台」與玉山「主峰印台」排列組合成合法的台灣自然詞彙（如 `ㄩˋ ㄕㄢ`、`ㄩㄣˊ ㄏㄞˇ`），進而觸發山林景致變化、解鎖百岳動植物生態圖鑑。

### 1.2 核心設計原則（高效能雙層架構）
為確保瀏覽器端 60 FPS 流暢運行並發揮 AI 開發最大效能，系統嚴格劃分為兩大模組：
1. **C++ WebAssembly 核心層 (`core-wasm`)**：負責所有 CPU 密集型運算，包含程序化百岳高度圖生成（Perlin Noise + 水力侵蝕）、地形網格頂點計算、簡易碰撞高度查詢，以及基於字典樹（Trie）的注音拼音與山靈印共鳴判定引擎。
2. **Three.js 前端渲染層 (`web-client`)**：負責 3D 場景渲染、自訂 GLSL 雲海與丁達爾光影 Shader、立體注音石碑網格生成（ExtrudeGeometry）、第一/第三人稱登山控制器、Web Audio 程序化山林音效與 UI 互動。

---

## 2. 目錄結構規範

請 Agy CLI 嚴格依照以下結構初始化與建置專案：

```text
spirits-of-the-peaks/
├── cpp/                          # C++20 核心運算與 Wasm 模組
│   ├── CMakeLists.txt
│   ├── build.sh                  # Emscripten 編譯腳本 (產出至 web/src/wasm/)
│   ├── include/
│   │   ├── terrain_gen.hpp       # 百岳地形生成與高度查詢
│   │   ├── bopomofo_trie.hpp     # 注音拼音合法性與山靈印共鳴 Trie 引擎
│   │   └── shared_types.hpp      # C++ 與 JS 共享記憶體資料結構
│   └── src/
│       ├── terrain_gen.cpp
│       ├── bopomofo_trie.cpp
│       └── bindings.cpp          # Embind 接口定義
├── web/                          # Vite + TypeScript + Three.js 前端專案
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── public/
│   │   └── fonts/                # 內建支持完整注音符號的開源字型 (如 NotoSansTC.json)
│   └── src/
│       ├── main.ts               # 應用程式進入點與主渲染迴圈
│       ├── wasm/                 # C++ 編譯產出的 .js 與 .wasm 檔案
│       ├── core/
│       │   ├── WasmBridge.ts     # 管理 Wasm 載入與 Zero-Copy 記憶體讀取
│       │   └── GameState.ts      # 遊戲狀態機 (探索 / 石台凝印 / 山峰共鳴)
│       ├── data/
│       │   └── taiwan_ecology_catalog.ts # 玉山五大主題生態詞庫資料表（免重編 Wasm 可擴充）
│       ├── world/
│       │   ├── MountainMesh.ts   # 接收 C++ 頂點數據並渲染台灣百岳地形
│       │   ├── AlpineFlora.ts    # 3D 海拔垂直植物林相 (鐵杉/紅檜/箭竹/圓柏/杜鵑花海)
│       │   ├── SeaOfClouds.ts    # 自訂 GLSL Shader 動態雲海與雲瀑
│       │   └── Atmosphere.ts     # 天空盒、動態日照、體積霧與星芒雲豹意象
│       ├── entities/
│       │   ├── PlayerController.ts # 桌機 + 手機雙平台登山移動、跳躍與地形貼地物理
│       │   ├── BopomofoRune.ts   # 3D 發光注音石印生成與互動邏輯
│       │   └── SealPedestal.ts   # 觀雲石台與主峰印台 3D 拼字插槽與光束特效
│       ├── audio/
│       │   └── NatureSynth.ts    # Web Audio API 程序化高山風聲、鳥鳴與山澗蛙鳴
│       └── ui/
│           └── LoreOverlay.ts    # 台灣百岳自然人文圖鑑與注音拼音提示介面
└── README.md
```

---

## 3. C++ WebAssembly 核心模組規格 (`cpp/`)

### 3.1 編譯環境與參數
* **編譯器**：Emscripten (`em++`)，啟用 `-O3` 最佳化。
* **綁定方式**：使用 `--bind` (Embind) 暴露類別與函式，並允許透過 `emscripten::val` 直接回傳 `Float32Array` 視圖（Zero-Copy 讀取線性記憶體，避免大量頂點複製開銷）。

### 3.2 地形生成引擎 (`TerrainGenerator`)
* **演算法**：多八度分形布朗運動（fBm Perlin/Simplex Noise）結合峭壁脊線濾波（Ridged Multifractal），模擬台灣中央山脈與玉山主峰的險峻稜線與碎石坡。
* **核心 API**：
  ```cpp
  class TerrainGenerator {
  public:
      TerrainGenerator(int gridSize, float worldSize, float maxHeight, uint32_t seed);
      void generate();
      // 回傳長度為 gridSize * gridSize * 3 的交錯頂點陣列 (x, y, z)
      emscripten::val getVerticesView();
      // 回傳法線陣列 (nx, ny, nz) 供 Three.js 光照計算
      emscripten::val getNormalsView();
      // 回傳三角形索引陣列 (Uint32Array)
      emscripten::val getIndicesView();
      // O(1) 雙線性插值查詢任意世界座標 (x, z) 的精確海拔高度 y，供角色貼地使用
      float getHeightAt(float worldX, float worldZ) const;
  };
  ```

### 3.3 注音言靈與共鳴引擎 (`BopomofoEngine`)
* **資料結構**：在 C++ 內部建構雙層字典樹（Trie）：
  1. **合法國語音節表**：驗證 `[聲母, 介音, 韻母, 聲調]` 是否符合標準台灣國語拼音規則（排除無效組合）。
  2. **百岳自然詞庫**：內建第一階段關卡（玉山主峰）核心景致與動植物詞庫，並開放 `registerEntry()` 動態註冊接口供前端資料表擴充。
* **核心 API**：
  ```cpp
  struct ResonanceResult {
      bool isValidSyllable;       // 是否為合法注音拼音
      bool isResonanceTriggered;  // 是否觸發山靈印共鳴
      std::string matchedWord;    // 對應中文字詞 (如 "玉山", "雲海", "日出", "黑熊", "玉山杜鵑")
      std::string actionCode;     // 觸發前端指令碼 (如 "AWAKEN_JADE_PEAK", "CLEAR_FOG", "SUMMON_SUNRISE")
      std::string loreText;       // 台灣百岳地理生態與人文解說文本
  };
  using SpellResult = ResonanceResult; // 向下相容別名

  class BopomofoEngine {
  public:
      BopomofoEngine();
      // 輸入注音符號序列 (支援音節陣列 {"ㄩˋ", "ㄕㄢ"} 或單符陣列 {"ㄩ", "ˋ", "ㄕ", "ㄢ"})
      ResonanceResult evaluateSequence(const std::vector<std::string>& bopomofoTokens) const;
      void registerEntry(const std::vector<std::string>& syllables,
                         const std::string& matchedWord,
                         const std::string& actionCode,
                         const std::string& loreText);
  };
  ```

---

## 4. Three.js 渲染與視覺規格 (`web/src/world/`)

### 4.1 台灣百岳材質與著色器 (`MountainMesh.ts`)
* 依據頂點高度 `y` 與法線坡度 `normal.y` 進行多層次混合著色（Vertex Color 或 Custom Shader）：
  * **海拔 2000m ~ 2800m**：深綠色台灣鐵杉與冷杉林帶。
  * **海拔 2800m ~ 3500m**：玉山圓柏與高山箭竹草坡（金黃與墨綠交織）。
  * **海拔 3500m 以上 / 陡峭岩壁**：灰白色板岩與碎石坡質感。

### 4.2 動態雲海 GLSL Shader (`SeaOfClouds.ts`)
* 建立覆蓋山谷的巨型水平網格平面（海拔約 `maxHeight * 0.45`）。
* 撰寫自訂 `ShaderMaterial`：
  * **Vertex Shader**：利用多層正弦波與噪點產生緩慢翻湧的「雲瀑」起伏。
  * **Fragment Shader**：結合 Simplex Noise 動態流動，並根據攝影機視角與山體深度計算邊緣柔化（Soft Particles / Depth Fade），避免雲海與山壁交界處產生生硬切線。

### 4.3 3D 立體注音符文 (`BopomofoRune.ts`)
* 使用 Three.js `TextGeometry` 或預設擠出路徑，將注音符號（如 `ㄅ、ㄆ、ㄇ、ㄩ、ㄕ、ㄢ、ˋ`）建立為具有倒角厚度的古老石刻符文。
* **視覺特效**：
  * 符文表面賦予 `MeshStandardMaterial`（深色板岩質感），凹槽與邊緣發散青藍色或金黃色自發光（`emissive`），搭配 `UnrealBloomPass` 產生神聖光暈。
  * 閒置時在空中緩慢上下浮動（Sin 波）並自轉，周圍伴隨上升的靈氣微粒（`THREE.Points`）。

---

## 5. 遊戲流程與第一關（玉山主峰）規格

### 5.1 核心遊玩迴圈
1. **山林探索**：玩家出生於玉山登山口上方稜線，透過 `WASD` 移動、`Space` 跳躍、滑鼠控制視角（PointerLockControls），角色高度即時呼叫 `WasmBridge.getHeightAt(x, z)` 緊貼地形。
2. **蒐集注音石印**：山徑與林間棲地散落發光的 3D 注音石印，靠近按 `E` 鍵或點擊即可永久收錄至隨身「山靈印羅盤」（可重複排列組合、不消耗）。
3. **雙石台凝印解謎**：於風口「觀雲石台」與玉山主峰（海拔 3,952m 標誌石碑旁「主峰印台」），將收集到的注音石印放入彈性序列槽並即時預覽音節。
4. **山林景致變化**：
   * 拼出 **`ㄩㄣˊ ㄏㄞˇ`（雲海）**：山谷雲層高速翻湧並散開迷霧，顯現通往主峰的步道石階。
   * 拼出 **`ㄖˋ ㄔㄨ`（日出）**：太陽從中央山脈後方升起，場景光源轉為金色晨曦，雲海染上橘紅霞光。
   * 拼出 **`ㄩˋ ㄕㄢ`（玉山）**：主峰上空凝聚「台灣雲豹」星芒粒子山林意象，完成第一關並觸發羅盤「全印覺醒」（解鎖全部 37 注音 + 4 聲調，可自由拼出 27 組玉山動植物與自然人文圖鑑）。

---

## 6. 給 Agy CLI 的分階段執行指令 (Milestone Tasks)

請依序執行以下 4 個開發任務，每完成一個階段需確保專案可無報錯編譯並啟動預覽：

### Milestone 1: 專案骨架與 C++ Wasm 管線建置
* 初始化 `web/`（Vite + TypeScript + Three.js）與 `cpp/` 目錄。
* 實作 `TerrainGenerator` 與 `BopomofoEngine` 的 C++ 程式碼與 Embind 綁定。
* 撰寫 `cpp/build.sh` 成功編譯出 `.wasm` 與 `.js` 膠水檔案，並在網頁 Console 驗證可成功呼叫 `evaluateSequence({"ㄩˋ", "ㄕㄢ"})` 並印出 `"玉山"`。

### Milestone 2: 百岳 3D 地形、GLSL 雲海與第一人稱探索
* 實作 `WasmBridge.ts` 讀取 C++ 產生的頂點與法線緩衝區，在 Three.js 中渲染出具有海拔植被分層色彩的 3D 玉山地形。
* 實作 `SeaOfClouds.ts` 自訂 GLSL 雲海著色器與基礎環境光照。
* 實作 `PlayerController.ts`，完成 `WASD` 登山移動與 `getHeightAt` 貼地碰撞。

### Milestone 3: 3D 注音符文、共鳴石台拼字與山林景致變化
* 載入支援完整注音字集的字型，實作 `BopomofoRune.ts` 生成發光立體注音石碑，散佈於登山路徑上供玩家拾取。
* 實作共鳴石台（`SealPedestal.ts`）與 UI 選單，允許玩家將收集到的注音填入插槽並送交 C++ 引擎驗證。
* 串接共鳴觸發事件：拼出 `ㄩㄣˊ ㄏㄞˇ`、`ㄖˋ ㄔㄨ`、`ㄩˋ ㄕㄢ` 時，動態改變場景霧氣濃度、太陽角度與粒子特效。

### Milestone 4: 程序化山林音效與百岳圖鑑打磨
* 實作 `NatureSynth.ts`，使用原生 Web Audio API 合成隨海拔高度變化的高山風聲（濾波白噪音）與清脆的五色鳥/帝雉鳥鳴。
* 實作 `LoreOverlay.ts`，在每次拼出合法台灣詞彙或通關時，展示台灣百岳海拔數據、原住民山林傳說與注音拼音教學卡片。
