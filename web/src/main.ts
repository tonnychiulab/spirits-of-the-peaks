import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import './style.css';
import { DEFAULT_TERRAIN_CONFIG, WasmBridge } from './core/WasmBridge.ts';
import { GameState } from './core/GameState.ts';
import { MountainMesh } from './world/MountainMesh.ts';
import { AlpineFlora } from './world/AlpineFlora.ts';
import { SeaOfClouds } from './world/SeaOfClouds.ts';
import { Atmosphere } from './world/Atmosphere.ts';
import { PlayerController } from './entities/PlayerController.ts';
import { BopomofoRuneManager } from './entities/BopomofoRune.ts';
import { SealPedestalManager } from './entities/SealPedestal.ts';
import { NatureSynth } from './audio/NatureSynth.ts';
import { LoreOverlay } from './ui/LoreOverlay.ts';

async function bootstrap(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud-root');
  if (!canvas || !hudRoot) {
    throw new Error('找不到 #scene-canvas 或 #hud-root 容器。');
  }

  // 1. 初始化 C++20 WebAssembly 核心與玉山 27 組生態資料表
  const wasm = new WasmBridge();
  await wasm.init();
  const terrainBuffers = wasm.initTerrain(DEFAULT_TERRAIN_CONFIG);

  // SDD Milestone 1 驗證：確認瀏覽器可呼叫 C++ evaluateSequence(["ㄩˋ", "ㄕㄢ"]) 並回傳 "玉山"
  const smokeCheck = wasm.evaluateSequence(['ㄩˋ', 'ㄕㄢ']);
  console.info(
    '[山靈印 Wasm Core Ready]',
    `evaluateSequence(["ㄩˋ", "ㄕㄢ"]) => "${smokeCheck.matchedWord}" (${smokeCheck.actionCode}),`,
    `entries=${wasm.getRegisteredEntryCount()}`,
  );

  // 2. 建立 Three.js 渲染器、場景與後處理輝光管線
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 1200);

  let bloomEnabled = true;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.42,
    0.65,
    0.72,
  );
  composer.addPass(bloomPass);

  // 3. 建構玉山百岳地形、海拔垂直立體植物林相、GLSL 動態雲海與天空大氣
  const getHeightAt = (x: number, z: number) => wasm.getHeightAt(x, z);
  const getTrailWeightAt = (x: number, z: number) => wasm.getTrailWeightAt(x, z);

  const mountain = new MountainMesh(terrainBuffers, getHeightAt);
  scene.add(mountain.group);

  const flora = new AlpineFlora(
    terrainBuffers.worldSize,
    terrainBuffers.maxHeight,
    getHeightAt,
    getTrailWeightAt,
  );
  scene.add(flora.group);

  const clouds = new SeaOfClouds(terrainBuffers.worldSize, terrainBuffers.maxHeight);
  scene.add(clouds.mesh);

  const summitWp = terrainBuffers.waypoints.find((w) => w.id === 'summit_pedestal');
  const summitPos = new THREE.Vector3(summitWp?.x ?? 0, summitWp?.y ?? 82, summitWp?.z ?? -56);
  const atmosphere = new Atmosphere(scene, summitPos);
  scene.add(atmosphere.group);

  // 4. 載入 3D 立體注音石印與雙共鳴石台（觀雲石台 + 3,952m 主峰印台）
  const runeManager = new BopomofoRuneManager();
  await runeManager.loadAndSpawn(getHeightAt, './fonts/BopomofoSubset.json');
  scene.add(runeManager.group);

  const pedestalManager = new SealPedestalManager(getHeightAt);
  scene.add(pedestalManager.group);

  // 5. 初始化模擬狀態機、程序化山林音效與登山控制器
  const gameState = new GameState();
  const synth = new NatureSynth();

  const spawnWp = terrainBuffers.waypoints.find((w) => w.id === 'spawn');
  const spawnPos = new THREE.Vector3(spawnWp?.x ?? 0, spawnWp?.y ?? 29, spawnWp?.z ?? 112);

  let currentInteractAction: (() => void) | null = null;

  const player = new PlayerController({
    camera,
    domElement: canvas,
    spawnPosition: spawnPos,
    worldSize: terrainBuffers.worldSize,
    getHeightAt,
    onInteractPressed: () => {
      if (currentInteractAction) currentInteractAction();
    },
    onMistBarrierHit: () => {
      synth.playInvalidTone();
      gameState.applyResonanceResult({
        isValidSyllable: true,
        isResonanceTriggered: false,
        isSpellTriggered: false,
        matchedWord: '',
        actionCode: '',
        loreText: '',
      });
      // 溫和提示先於風口觀雲石台拼出「雲海」
      const toast = document.querySelector('#hud-toast');
      if (toast) {
        toast.textContent = '前方風口雲霧濃密、石階未顯——請先於右側「觀雲石台」拼出「雲海 (ㄩㄣˊ ㄏㄞˇ)」撥雲見路！';
      }
    },
  });
  player.setInputEnabled(false); // 初始歡迎卡片顯示時暫停移動

  const handleResonateAttempt = () => {
    const snap = gameState.getSnapshot();
    if (snap.pedestalSlots.length === 0) return;
    const result = wasm.evaluateSequence(snap.pedestalSlots);
    const outcome = gameState.applyResonanceResult(result);

    if (outcome.status === 'resonated') {
      synth.playResonanceChord(result.actionCode);
      if (snap.activePedestal) {
        pedestalManager.triggerResonanceBeam(snap.activePedestal);
      }
    } else {
      synth.playInvalidTone();
    }
  };

  const overlay = new LoreOverlay(hudRoot, gameState, wasm, {
    onStartJourney: () => {
      synth.unlock();
      player.setInputEnabled(true);
    },
    onResonateAttempt: handleResonateAttempt,
    onToggleMute: () => {
      synth.unlock();
      const next = !synth.isMuted();
      synth.setMuted(next);
      return next;
    },
    onToggleBloom: () => {
      bloomEnabled = !bloomEnabled;
      return bloomEnabled;
    },
    onInteractClick: () => {
      if (currentInteractAction) currentInteractAction();
    },
    onTouchMove: (fwd, right) => player.setTouchMove(fwd, right),
    onTouchLook: (dx, dy) => player.applyLookDelta(dx, dy),
    onTouchJump: () => player.triggerJump(),
  });

  // 訂閱狀態機，驅動 3D 景致與輸入邊界同步
  gameState.subscribe((snap) => {
    const startBanner = document.querySelector<HTMLElement>('#start-banner');
    const started = startBanner ? startBanner.style.display === 'none' : true;
    player.setInputEnabled(started && snap.phase === 'EXPLORING');

    mountain.setCloudStairsRevealed(snap.effects.fogCleared);
    clouds.setFogCleared(snap.effects.fogCleared);
    atmosphere.setFogCleared(snap.effects.fogCleared);
    player.setFogCleared(snap.effects.fogCleared);

    clouds.setSunriseSummoned(snap.effects.sunriseSummoned);
    atmosphere.setSunriseSummoned(snap.effects.sunriseSummoned);

    atmosphere.setJadePeakAwakened(snap.effects.jadePeakAwakened);
    if (snap.effects.floraBloomCount > 0) {
      flora.triggerFloraBloom(snap.effects.floraBloomCount);
    }
  });

  // 全域快捷鍵：Tab 開關百岳圖鑑、Esc 返回山林、M 靜音、B 切換輝光
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab') {
      e.preventDefault();
      if (gameState.getSnapshot().phase === 'LORE_CODEX') {
        gameState.closeOverlay();
      } else {
        gameState.openLoreCodex();
      }
    } else if (e.code === 'Escape') {
      if (gameState.getSnapshot().phase !== 'EXPLORING') {
        gameState.closeOverlay();
      }
    } else if (e.code === 'KeyM' && gameState.getSnapshot().phase === 'EXPLORING') {
      synth.unlock();
      const next = !synth.isMuted();
      synth.setMuted(next);
      const btn = document.querySelector('#btn-mute');
      if (btn) btn.textContent = next ? '[M] 音效：關' : '[M] 音效：開';
    } else if (e.code === 'KeyB' && gameState.getSnapshot().phase === 'EXPLORING') {
      bloomEnabled = !bloomEnabled;
      const btn = document.querySelector('#btn-bloom');
      if (btn) btn.textContent = bloomEnabled ? '[B] 輝光：開' : '[B] 輝光：關';
    }
  });

  // 視窗 Resize 與 WebGL Context Loss 防護
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });

  // 暴露除錯與冒煙觀測鉤子（供測試與開發檢視）
  (window as unknown as Record<string, unknown>).__SPIRITS_DEBUG__ = {
    evaluateSequence: (tokens: string[]) => wasm.evaluateSequence(tokens),
    getState: () => gameState.getSnapshot(),
    getRegisteredEntryCount: () => wasm.getRegisteredEntryCount(),
    getRuneCount: () => runeManager.getTotalCount(),
  };

  // 6. 主渲染迴圈 (60 FPS)
  const clock = new THREE.Clock();
  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    player.update(dt, elapsed);
    mountain.update(dt, elapsed);
    flora.update(dt, elapsed);
    clouds.update(dt, elapsed);
    atmosphere.update(dt, elapsed);
    runeManager.update(dt, elapsed);
    pedestalManager.update(dt, elapsed);

    const altMeters = wasm.worldYToAltitudeMeters(player.position.y);
    overlay.updateAltitude(altMeters);

    const altRatio = THREE.MathUtils.clamp((altMeters - 2200) / (3952 - 2200), 0, 1);
    synth.update(elapsed, altRatio);

    // 偵測玩家身邊最近可互動之石印或共鳴石台
    if (gameState.getSnapshot().phase === 'EXPLORING') {
      const nearRune = runeManager.findNearestUncollected(player.position, 4.8);
      if (nearRune) {
        overlay.setInteractPrompt(`[E] 拾取注音石印「${nearRune.spec.symbol}」`);
        currentInteractAction = () => {
          if (runeManager.markCollected(nearRune.spec.symbol)) {
            gameState.collectRune(nearRune.spec.symbol);
            synth.playRunePickup();
          }
        };
      } else {
        const nearPedestal = pedestalManager.findNearbyPedestal(player.position, 6.8);
        if (nearPedestal) {
          overlay.setInteractPrompt(`[E] 開啟「${nearPedestal.title}」`);
          currentInteractAction = () => {
            gameState.openPedestal(nearPedestal.id);
          };
        } else {
          overlay.setInteractPrompt(null);
          currentInteractAction = null;
        }
      }
    } else {
      overlay.setInteractPrompt(null);
      currentInteractAction = null;
    }

    if (bloomEnabled) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };
  animate();
}

bootstrap().catch((err) => {
  console.error('[山靈印] 初始化失敗:', err);
  const hudRoot = document.querySelector('#hud-root');
  if (hudRoot) {
    hudRoot.innerHTML = `<div style="padding:24px;color:#fecaca;background:#1e1b24;">初始化失敗：${String(err)}</div>`;
  }
});
