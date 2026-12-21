# 山靈印：百岳注音錄 (Spirits of the Peaks: Bopomofo Odyssey)

結合**台灣玉山百岳自然人文地景**與**台灣獨有注音符號（Bopomofo）拼字解謎**的 3D 網頁探索遊戲。  
採用 **C++20 (Emscripten / WebAssembly)** 處理地形生成與雙層注音字典樹核心運算，搭配 **TypeScript + Three.js + GLSL + Web Audio API** 呈現 60 FPS 流暢山林體驗。

- **線上試玩（Cloudflare Pages）**：https://spirits-of-the-peaks.pages.dev
- **設計規格書**：[`spirits-of-the-peaks-sdd.md`](./spirits-of-the-peaks-sdd.md)

---

## 核心特色

1. **C++20 WebAssembly 高效能核心 (`cpp/`)**
   - `TerrainGenerator`：fBm + Ridged Multifractal 雕刻玉山主稜、碎石坡與登山步道，透過 Embind `typed_memory_view` 零拷貝傳輸頂點／法線／索引，並提供 $O(1)$ 網格三角形精確貼地查詢 `getHeightAt(x, z)`。
   - `BopomofoEngine`：雙層字典樹（第一層檢驗教育部標準台灣國語聲韻拼合規則，第二層查詢百岳自然生態詞庫），同時支援音節序列（`{"ㄩˋ", "ㄕㄢ"}`）與單符自動切分（`{"ㄩ", "ˋ", "ㄕ", "ㄢ"}`，陰平一聲免調號），並開放 `registerEntry()` 動態註冊接口——**未來新增台灣動植物物種免重編 C++ Wasm**。
2. **台灣百岳垂直生態之美 (`web/src/world/` & `web/src/data/`)**
   - 海拔三層材質著色（台灣鐵杉霧林帶 $\rightarrow$ 玉山箭竹草坡 $\rightarrow$ 3,500m 以上灰白古板岩碎石坡）。
   - `AlpineFlora.ts` 以 `THREE.InstancedMesh` 依真實海拔種植立體台灣鐵杉、千年紅檜神木、玉山箭竹、玉山圓柏與玉山杜鵑花叢（共鳴植物詞彙時綻放粉白花海）。
   - `SeaOfClouds.ts` 自訂 GLSL 動態翻湧雲海與晨曦霞光著色器。
   - **第一章（玉山主峰篇）五大精選主題共 27 組圖鑑詞條**：山岳地景（雲海／日出／玉山）、高山植物與花間曙鳳蝶、山林哺乳獸類、玉山 4 種代表飛羽（帝雉／金翼白眉／酒紅朱雀／五色鳥）、兩棲與原生蛇類（台灣山椒魚含娃娃魚溫馨科普／莫氏樹蛙／斯文豪氏赤蛙／菊池氏龜殼花／百步蛇／赤尾青竹絲，傳遞零戰鬥、尊重禮讓的山林保育觀念）。
3. **四段式台灣山岳大走廊與雙模式探索（騎車＋徒步／第三＆第一人稱）**
   - 一條 680 公尺連續中央山脈走廊：**太魯閣立霧溪峽谷車道（GLSL 流動激流溪水＋水聲） $\rightarrow$ 合歡山台 14 甲武嶺 3,275m 稜線公路（柏油標線、反光護欄與雲海） $\rightarrow$ 雪山冷杉黑森林步道 $\rightarrow$ 3,952m 玉山主峰印台**。
   - 桌機：**方向鍵 `↑↓←→`** 駕駛／徒步（主鍵盤 100% 解放給台灣大千注音）、`Shift` 加速、`Space` 跳躍、**靠近石印直接盲打大千注音收錄（免按 E、免切系統輸入法）**、`Enter` 開啟石台並直接鍵盤盲打凝印、`Alt+R` 切換騎車／徒步、`Alt+V` 切換第三／第一人稱、`Alt+H` 一鍵回到安全路面、`Tab` 查閱百岳圖鑑。
   - 手機／平板：自動啟用左下半透明虛擬搖桿、右側滑動轉視角與右下角「騎/步、互動、跳躍」觸控按鈕。
   - 登頂玉山主峰（3,952m）完成 `ㄩˋ ㄕㄢ` 共鳴後，羅盤觸發「全印覺醒」解鎖全部 37 個注音符號 + 4 個聲調，自由拼出全圖鑑 27 組自然詞條。
4. **原生 Web Audio API 程序化高山音效 (`NatureSynth.ts`)**
   - 零外部音檔，即時合成隨海拔變化的高山風聲、五色鳥木魚聲、高山鳥鳴、山澗蛙鳴與五聲音階共鳴泛音。

---

## 本地開發與驗證指令

### 1. 編譯 C++20 WebAssembly 核心（需 Emscripten SDK）
```bash
bash cpp/build.sh
```

### 2. 啟動前端開發伺服器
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
`npm run verify` 會依序執行：
1. `g++ -std=c++20` 原生 C++ 核心單元測試（地形網格、插值與注音 Trie）；
2. `tsc --noEmit` TypeScript 嚴格型別檢查；
3. `vitest run` Wasm 真實載入整合測試與全 27 組玉山生態詞庫回歸測試；
4. `vite build` 正式版建置；
5. `scripts/verify_assets.mjs` 靜態資源與 `.wasm` / 3D 字型完整性稽核。

---

## 如何擴充更多台灣百岳生物（免重編 Wasm）

直接編輯 [`web/src/data/taiwan_ecology_catalog.ts`](./web/src/data/taiwan_ecology_catalog.ts)，於 `TAIWAN_ECOLOGY_CATALOG` 新增一筆詞條（設定 `triggers` 注音音節陣列與生態解說），啟動時 `WasmBridge` 會自動透過 `registerEntry()` 註冊進 C++ Trie 引擎，無須重新編譯 C++ WebAssembly！
