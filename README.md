<div align="center">

<img src="./web/public/favicon.svg" alt="山靈印：百岳注音錄 Logo" width="84" height="84" />

# 山靈印：百岳注音錄

**Spirits of the Peaks: Bopomofo Odyssey**

結合**台灣百岳自然人文地景（太魯閣 × 合歡山 × 雪山 × 玉山）**與**台灣標準大千注音盲打**的 3D 探索網頁遊戲  
*C++20 (Emscripten / WebAssembly) · TypeScript · Three.js · GLSL · Web Audio API*

[![CI — Build & Verify](https://github.com/tonnychiulab/spirits-of-the-peaks/actions/workflows/ci.yml/badge.svg)](https://github.com/tonnychiulab/spirits-of-the-peaks/actions/workflows/ci.yml)
[![Play Live on Cloudflare Pages](https://img.shields.io/badge/線上立即試玩-Cloudflare%20Pages-F38020?style=flat&logo=cloudflare&logoColor=white)](https://spirits-of-the-peaks.pages.dev)

### 👉 [點此立即線上試玩：https://spirits-of-the-peaks.pages.dev](https://spirits-of-the-peaks.pages.dev)

</div>

---

## 遊戲截圖 (Screenshots)

| 啟程畫面：太魯閣 × 合歡山 × 雪山 × 玉山 | 太魯閣立霧溪峽谷車道・復古山林檔車騎行 |
| :---: | :---: |
| ![啟程歡迎畫面](./docs/screenshots/01-title-screen.png) | ![太魯閣峽谷騎車巡山](./docs/screenshots/02-taroko-motorcycle.png) |
| **第一人稱沉浸視角・遠眺高山稜線與發光注音石印** | **五大主題《台灣百岳自然人文圖鑑》** |
| ![第一人稱峽谷視角](./docs/screenshots/03-first-person-gorge.png) | ![台灣百岳自然人文圖鑑](./docs/screenshots/04-ecology-codex.png) |

---

## 關於本作 (About)

**《山靈印：百岳注音錄》** 是一部致敬台灣山林壯闊地景、垂直生態系與台灣獨有注音符號（Bopomofo）文化的 3D 網頁探索作品：

- **一條 680m 四段式連續中央山脈走廊**：從鬼斧神工的**太魯閣立霧溪峽谷盤山車道**出發，騎乘復古山林檔車衝上**合歡山台 14 甲武嶺（3,275m）稜線公路**俯瞰無邊雲海，穿過幽深的**雪山冷杉黑森林**，最終登頂東北亞第一高峰**玉山主峰（3,952m）**。
- **方向鍵巡山 ＋ 全鍵盤 41 鍵台灣大千注音盲打（免切系統輸入法、免按 E）**：主鍵盤 100% 解放給台灣標準大千注音（37 注音 + 4 聲調），靠近山徑發光石印直接敲出對應注音即可收錄，於「觀雲石台」與「主峰印台」直接雙手盲打整串詞彙凝印共鳴！
- **尊重山林與正向共生保育**：全作去除宗教祭儀字眼，改採自然山岳「共鳴石台／凝印共鳴」美學；首波策展五大主題共 **27 組台灣百岳自然人文詞條**，涵蓋高山植物（玉山圓柏、玉山杜鵑、台灣鐵杉、紅檜、一葉蘭等）、哺乳獸類、玉山 4 種代表飛羽（帝雉、金翼白眉、酒紅朱雀、五色鳥），以及兩棲與原生蛇類（台灣山椒魚＋娃娃魚溫馨科普、莫氏樹蛙、斯文豪氏赤蛙、菊池氏龜殼花、百步蛇、赤尾青竹絲），傳遞零戰鬥、安靜禮讓的自然保育觀念。

---

## 操作方式 (Controls)

### 桌機端（方向鍵專屬移動 ＋ 主鍵盤大千注音盲打）
| 按鍵 | 功能說明 |
| :--- | :--- |
| **`↑ ↓ ← →`** | 駕駛復古山林檔車 / 徒步前後移動與平滑轉身（滑鼠左鍵拖曳亦可 360° 環視風景） |
| **`Shift` / `Space`** | 催油門加速 / 跳躍 |
| **主鍵盤 41 鍵（台灣大千注音）** | 靠近發光注音石印時**免按 E、免切系統輸入法**直接敲出該注音收錄；開啟石台後直接盲打拼字 |
| **`Enter` / `Backspace`** | 靠近石台開啟介面 / 石台內凝印共鳴 / 退格刪除最後一符 |
| **`Alt + R`** | 🏍️ 切換 **復古山林檔車騎行 / 下車徒步探索** |
| **`Alt + V`** | 👁️ 切換 **第三人稱防穿牆跟隨視角 / 第一人稱沉浸視角** |
| **`Alt + N`** | 🧭 **防頭暈一鍵平滑對正目標**（點擊畫面上方指北針亦可觸發，並附 **🌿 野外辨位小抄**：☀️太陽、🌿植物苔蘚、🌙月亮與北極星） |
| **`Alt + H`** | 🛣️ **一鍵安全歸位**（隨時平安回到最近的安全車道／步道；另內建公路防衝崖護欄與墜谷落水自動歸位） |
| **`Tab` / `Esc`** | 📖 開關《台灣百岳自然人文圖鑑》 / 返回山林 |
| **`Alt + M` / `Alt + B`** | 🔊 切換程序化山林音效靜音 / ✨ 切換 `UnrealBloomPass` 輝光特效 |

### 手機 / 平板觸控端
- 自動偵測觸控裝置並啟用**左下半透明虛擬搖桿**、**右側滑動轉視角**，以及右下角「**回路面、騎/步、互動、跳躍**」專屬按鈕，靠近石印可點擊浮動提示一鍵收錄。

---

## 系統架構 (Architecture)

```mermaid
flowchart LR
    subgraph Wasm["C++20 WebAssembly 核心層 (cpp/)"]
        TG["TerrainGenerator<br/>680m 四段走廊 + Zero-Copy Views<br/>O(1) getHeightAt / roadMask / riverMask"]
        BE["BopomofoEngine<br/>國語聲韻合法性 Trie + 動態詞庫 Trie<br/>雙相容音節/單符 evaluateSequence()"]
    end

    subgraph Web["TypeScript + Three.js + GLSL 前端層 (web/)"]
        WB["WasmBridge.ts + BopomofoKeyboard.ts"]
        GS["GameState.ts (Simulation State)"]
        WORLD["MountainMesh + RiverStream + AlpineFlora<br/>SeaOfClouds + Atmosphere"]
        ENT["PlayerController + RiderAvatar<br/>BopomofoRune (3D TextGeometry) + SealPedestal"]
        UI["NatureSynth (Web Audio) + LoreOverlay"]
    end

    TG -- "Embind typed_memory_view" --> WB
    BE -- "Embind + registerEntry()" --> WB
    WB --> WORLD
    WB --> ENT
    ENT --> GS
    GS --> WORLD
    GS --> UI
```

- **詳細軟體設計規格書**：[`spirits-of-the-peaks-sdd.md`](./spirits-of-the-peaks-sdd.md)

---

## 五大精選百岳圖鑑主題（27 組詞條）

1. **山岳地景（3 主線）**：`雲海 (ㄩㄣˊ ㄏㄞˇ)`、`日出 (ㄖˋ ㄔㄨ)`、`玉山 (ㄩˋ ㄕㄢ)`（登頂完成玉山共鳴後觸發「全印覺醒」，解鎖全部 41 符自由盲打）
2. **高山植物與花間蝶（9 組）**：玉山圓柏、玉山杜鵑、台灣鐵杉、玉山箭竹、台灣紅檜、千年神木、台灣一葉蘭、台灣高山百合、台灣曙鳳蝶（共鳴植物時林間杜鵑花海綻放）
3. **山林哺乳獸類（5 組）**：台灣黑熊、台灣水鹿、台灣長鬃山羊、台灣山羌、台灣雲豹
4. **玉山高山飛羽（4 組）**：台灣帝雉、金翼白眉、酒紅朱雀、台灣五色鳥
5. **兩棲與原生蛇類（6 組）**：台灣山椒魚（含娃娃魚溫馨科普）、莫氏樹蛙、斯文豪氏赤蛙、菊池氏龜殼花、百步蛇、赤尾青竹絲

> **免重編 Wasm 擴充新生物**：直接編輯 [`web/src/data/taiwan_ecology_catalog.ts`](./web/src/data/taiwan_ecology_catalog.ts) 新增詞條，前端初始化時即會透過 C++ `BopomofoEngine::registerEntry()` 自動載入 Trie 引擎。

---

## 本地開發與驗證指令

### 1. 編譯 C++20 WebAssembly 核心（需 Emscripten SDK）
```bash
bash cpp/build.sh
```

### 2. 啟動本地開發伺服器
```bash
cd web
npm install
npm run dev
```

### 3. 執行統一回歸測試與建置驗證
```bash
cd web
npm run verify
```
涵蓋 `g++ -std=c++20` 原生核心測試、`tsc --noEmit`、`vitest run`（真實 `.wasm` 載入、27 組生態詞庫與 41 鍵台灣大千映射測試）、`vite build` 與靜態資源完整性稽核。

---

## 致謝與參考開源專案 (Acknowledgements)

本作能順利完成並於瀏覽器流暢呈現台灣百岳 3D 山林與注音文化，特別感謝以下開源專案、字型與基礎設施：

- **[Three.js](https://threejs.org/)** — 3D WebGL 渲染引擎、`TextGeometry` 立體注音石印與 `UnrealBloomPass` 後處理輝光管線。
- **[Emscripten](https://emscripten.org/)** — 將 C++20 地形生成與注音 Trie 引擎編譯為高效能 WebAssembly，並提供 Embind 與 Zero-Copy 記憶體視圖。
- **[Google Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC)**（SIL Open Font License 1.1）— 提供清晰完整的台灣注音符號字形，經子集化後用於 3D 立體注音石碑。
- **[Vite](https://vite.dev/) · [TypeScript](https://www.typescriptlang.org/) · [Vitest](https://vitest.dev/) · [opentype.js](https://opentype.js.org/)** — 現代化前端建置、型別安全、自動化測試與字型子集轉換工具鏈。
- **[Cloudflare Pages](https://pages.cloudflare.com/) & [GitHub Actions](https://github.com/features/actions)** — 提供全球邊緣靜態託管與自動化建置驗證 CI。
- **台灣山林與生態保育精神** — 致敬太魯閣、合歡山、雪山與玉山國家公園及所有守護台灣高山原生動植物的巡山員與生態研究者。
