import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import './style.css';
import { DEFAULT_TERRAIN_CONFIG, WasmBridge } from './core/WasmBridge.ts';
import { GameState } from './core/GameState.ts';
import { bopomofoToKeyLabel, codeToBopomofo } from './core/BopomofoKeyboard.ts';
import { computeTargetBearing, yawToCompassHeading } from './core/CompassNav.ts';
import { MountainMesh } from './world/MountainMesh.ts';
import { RiverStream } from './world/RiverStream.ts';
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

  // 1. 初始化 C++20 WebAssembly 核心與台灣百岳 27 組生態資料表
  const wasm = new WasmBridge();
  await wasm.init();
  const terrainBuffers = wasm.initTerrain(DEFAULT_TERRAIN_CONFIG);

  const smokeCheck = wasm.evaluateSequence(['ㄩˋ', 'ㄕㄢ']);
  console.info(
    '[山靈印 Wasm Core Ready]',
    `evaluateSequence(["ㄩˋ", "ㄕㄢ"]) => "${smokeCheck.matchedWord}" (${smokeCheck.actionCode}),`,
    `entries=${wasm.getRegisteredEntryCount()}`,
  );

  // 2. 建立 Three.js 渲染器、場景與遠景攝影機（配合 680m 四段山岳走廊大尺度）
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 2200);

  let bloomEnabled = true;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.38,
    0.65,
    0.74,
  );
  composer.addPass(bloomPass);

  // 3. 建構太魯閣立霧溪峽谷、合歡山台14甲公路、雪山黑森林與玉山主峰
  const getHeightAt = (x: number, z: number) => wasm.getHeightAt(x, z);
  const getExclusionWeightAt = (x: number, z: number) =>
    Math.max(wasm.getTrailWeightAt(x, z), wasm.getRoadWeightAt(x, z), wasm.getRiverWeightAt(x, z));

  const mountain = new MountainMesh(terrainBuffers, getHeightAt);
  scene.add(mountain.group);

  const river = new RiverStream(terrainBuffers.maxHeight);
  scene.add(river.group);

  const flora = new AlpineFlora(
    terrainBuffers.worldSize,
    terrainBuffers.maxHeight,
    getHeightAt,
    getExclusionWeightAt,
  );
  scene.add(flora.group);

  const clouds = new SeaOfClouds(terrainBuffers.worldSize, terrainBuffers.maxHeight);
  scene.add(clouds.mesh);

  const summitWp = terrainBuffers.waypoints.find((w) => w.id === 'summit_pedestal');
  const summitPos = new THREE.Vector3(summitWp?.x ?? 0, summitWp?.y ?? 139, summitWp?.z ?? -205);
  const atmosphere = new Atmosphere(scene, summitPos);
  // 配合 680m 大走廊尺度微調霧氣密度，確保太魯閣與合歡山壯闊視野清晰遼闊
  atmosphere.fog.density = 0.0036;
  scene.add(atmosphere.group);

  // 4. 載入 3D 立體注音石印與雙共鳴石台（武嶺觀雲石台 + 3,952m 玉山主峰印台）
  const runeManager = new BopomofoRuneManager();
  await runeManager.loadAndSpawn(getHeightAt, './fonts/BopomofoSubset.json');
  scene.add(runeManager.group);

  const pedestalManager = new SealPedestalManager(getHeightAt);
  scene.add(pedestalManager.group);

  // 5. 初始化模擬狀態機、程序化山林音效與雙模式控制器
  const gameState = new GameState();
  const synth = new NatureSynth();

  const spawnWp = terrainBuffers.waypoints.find((w) => w.id === 'spawn');
  const spawnPos = new THREE.Vector3(spawnWp?.x ?? 22, spawnWp?.y ?? 24, spawnWp?.z ?? 265);

  let currentInteractAction: (() => void) | null = null;
  let nearestTargetRuneSymbol: string | null = null;
  let showKeyHints = false;
  let overlayRef: LoreOverlay | null = null;
  const isTouchDevice =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;

  const getActiveNavTarget = (): { x: number; z: number; label: string } => {
    const snap = gameState.getSnapshot();
    if (!snap.effects.fogCleared) {
      return { x: 18, z: -26, label: '武嶺觀雲石台' };
    }
    return { x: 0, z: -205, label: '玉山主峰印台' };
  };

  const alignPlayerToTarget = () => {
    const target = getActiveNavTarget();
    const bearing = computeTargetBearing(player.position.x, player.position.z, target.x, target.z);
    player.alignHeadingToYaw(
      bearing.targetYawRad,
      `🧭 已平滑對正「${target.label}」（距離 ${Math.round(bearing.distanceMeters)}m）。`,
    );
  };

  const player = new PlayerController({
    camera,
    domElement: canvas,
    spawnPosition: spawnPos,
    worldSize: terrainBuffers.worldSize,
    getHeightAt,
    getRoadWeightAt: (x, z) => wasm.getRoadWeightAt(x, z),
    getTrailWeightAt: (x, z) => wasm.getTrailWeightAt(x, z),
    getRiverWeightAt: (x, z) => wasm.getRiverWeightAt(x, z),
    onInteractPressed: () => {
      if (currentInteractAction) currentInteractAction();
    },
    onMistBarrierHit: () => {
      synth.playInvalidTone();
      overlayRef?.showNotice(
        '前方玉山風口雲霧濃密、石階未顯——請先於合歡山武嶺「觀雲石台」拼出「雲海 (ㄩㄣˊ ㄏㄞˇ)」撥雲見路！',
      );
    },
    onModeChanged: (travel, cam) => {
      overlayRef?.syncModeButtons(travel, cam);
    },
    onSafetyNotice: (message) => {
      overlayRef?.showNotice(message);
    },
    onAlignRequested: () => {
      alignPlayerToTarget();
    },
  });
  scene.add(player.avatar.group);
  player.setInputEnabled(false);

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
    onToggleKeyHints: () => {
      showKeyHints = !showKeyHints;
      return showKeyHints;
    },
    onToggleTravelMode: () => player.toggleTravelMode(),
    onToggleCameraMode: () => player.toggleCameraMode(),
    onRescueToRoad: () => player.rescueToSafeRoad('🛣️ 已一鍵平安返回最近的安全車道／步道。'),
    onAlignHeading: () => alignPlayerToTarget(),
    onInteractClick: () => {
      if (currentInteractAction) currentInteractAction();
    },
    onTouchMove: (fwd, right) => player.setTouchMove(fwd, right),
    onTouchLook: (dx, dy) => player.applyLookDelta(dx, dy),
    onTouchJump: () => player.triggerJump(),
  });
  overlayRef = overlay;

  gameState.subscribe((snap) => {
    const startBanner = document.querySelector<HTMLElement>('#start-banner');
    const started = startBanner ? startBanner.style.display === 'none' : true;
    player.setInputEnabled(started && snap.phase === 'EXPLORING');

    mountain.setCloudStairsRevealed(snap.effects.fogCleared);
    clouds.setFogCleared(snap.effects.fogCleared);
    atmosphere.setFogCleared(snap.effects.fogCleared);
    player.setFogCleared(snap.effects.fogCleared);

    clouds.setSunriseSummoned(snap.effects.sunriseSummoned);
    river.setSunriseSummoned(snap.effects.sunriseSummoned);
    atmosphere.setSunriseSummoned(snap.effects.sunriseSummoned);

    atmosphere.setJadePeakAwakened(snap.effects.jadePeakAwakened);
    if (snap.effects.floraBloomCount > 0) {
      flora.triggerFloraBloom(snap.effects.floraBloomCount);
    }
  });

  // 全域鍵盤監聽：Tab 圖鑑、Esc 返回、Alt+M/B 系統開關、全鍵盤台灣大千注音盲打（山徑收錄 & 石台直打）
  window.addEventListener('keydown', (e) => {
    const startBanner = document.querySelector<HTMLElement>('#start-banner');
    if (startBanner && startBanner.style.display !== 'none') return;

    const snap = gameState.getSnapshot();

    if (e.code === 'Tab') {
      e.preventDefault();
      if (snap.phase === 'LORE_CODEX') {
        gameState.closeOverlay();
      } else {
        gameState.openLoreCodex();
      }
      return;
    }

    if (e.code === 'Escape') {
      if (overlay.closeSurvivalModal()) return;
      if (snap.phase !== 'EXPLORING') {
        gameState.closeOverlay();
      }
      return;
    }

    if (e.altKey) {
      if (e.code === 'KeyM') {
        e.preventDefault();
        synth.unlock();
        const next = !synth.isMuted();
        synth.setMuted(next);
        const btn = document.querySelector('#btn-mute');
        if (btn) btn.textContent = next ? '🔇 [Alt+M] 音效：關' : '🔊 [Alt+M] 音效：開';
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        bloomEnabled = !bloomEnabled;
        const btn = document.querySelector('#btn-bloom');
        if (btn) btn.textContent = bloomEnabled ? '✨ [Alt+B] 輝光：開' : '🌑 [Alt+B] 輝光：關';
      }
      return;
    }

    if (e.ctrlKey || e.metaKey) return;

    // 1. 共鳴石台模式：直接實體大千鍵盤盲打注音 + Backspace 退格 + Enter 凝印共鳴（嚴格尋印制）
    if (snap.phase === 'PEDESTAL_PUZZLE') {
      if (e.code === 'Backspace') {
        e.preventDefault();
        gameState.removeLastSlotSymbol();
        return;
      }
      if (e.code === 'Enter') {
        e.preventDefault();
        handleResonateAttempt();
        return;
      }
      const typedSymbol = codeToBopomofo(e.code);
      if (typedSymbol) {
        e.preventDefault();
        if (gameState.hasRune(typedSymbol)) {
          if (gameState.appendSlotSymbol(typedSymbol)) {
            synth.playRunePickup();
          }
        } else {
          synth.playInvalidTone();
          const fb = document.querySelector('.pedestal-feedback');
          if (fb) {
            fb.textContent = `尚未收錄注音「${typedSymbol}」，請先於山林拾取或登頂玉山 3,952m 觸發全印覺醒！`;
          }
        }
      }
      return;
    }

    // 2. 山林探索模式：靠近發光石印時直接敲出台灣大千注音鍵收錄（免按 E、免切系統輸入法！）
    if (snap.phase === 'EXPLORING' && nearestTargetRuneSymbol) {
      const typedSymbol = codeToBopomofo(e.code);
      if (typedSymbol) {
        e.preventDefault();
        if (typedSymbol === nearestTargetRuneSymbol) {
          if (runeManager.markCollected(nearestTargetRuneSymbol)) {
            gameState.collectRune(nearestTargetRuneSymbol);
            synth.playRunePickup();
            nearestTargetRuneSymbol = null;
          }
        } else {
          synth.playInvalidTone();
          const hintText = showKeyHints
            ? `（鍵位 ${bopomofoToKeyLabel(nearestTargetRuneSymbol)}）`
            : '';
          overlay.showNotice(
            `你剛敲了注音「${typedSymbol}」——這顆發光石印是「${nearestTargetRuneSymbol}」${hintText}，再試一次！`,
          );
        }
      }
    }
  });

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

  (window as unknown as Record<string, unknown>).__SPIRITS_DEBUG__ = {
    evaluateSequence: (tokens: string[]) => wasm.evaluateSequence(tokens),
    getState: () => gameState.getSnapshot(),
    getRegisteredEntryCount: () => wasm.getRegisteredEntryCount(),
    getRuneCount: () => runeManager.getTotalCount(),
    getTravelMode: () => player.getTravelMode(),
    getCameraMode: () => player.getCameraMode(),
  };

  // 6. 主渲染迴圈 (60 FPS)
  const clock = new THREE.Clock();
  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    player.update(dt, elapsed);
    mountain.update(dt, elapsed);
    river.update(dt, elapsed);
    flora.update(dt, elapsed);
    clouds.update(dt, elapsed);
    atmosphere.update(dt, elapsed);
    // 維持大走廊壯闊視野霧氣範圍（未清霧 0.0036 -> 清霧後 0.0014）
    atmosphere.fog.density = Math.min(atmosphere.fog.density, gameState.getSnapshot().effects.fogCleared ? 0.0014 : 0.0036);
    runeManager.update(dt, elapsed);
    pedestalManager.update(dt, elapsed);

    const altMeters = wasm.worldYToAltitudeMeters(player.position.y);
    const region = wasm.getCorridorRegionName(player.position.z);
    const speedMs = player.getCurrentSpeed();
    overlay.updateAltitude(altMeters, region, speedMs * 2.2);

    const navTarget = getActiveNavTarget();
    const targetBearing = computeTargetBearing(
      player.position.x,
      player.position.z,
      navTarget.x,
      navTarget.z,
    );
    overlay.updateCompass(yawToCompassHeading(player.getYaw()), navTarget.label, targetBearing);

    const altRatio = THREE.MathUtils.clamp((altMeters - 600) / (3952 - 600), 0, 1);
    const riverProx = player.position.z > 80 ? THREE.MathUtils.clamp((player.position.z - 80) / 170, 0, 1) : 0;
    synth.update(elapsed, altRatio, riverProx, player.getTravelMode() === 'motorcycle', speedMs);

    if (gameState.getSnapshot().phase === 'EXPLORING') {
      const nearRune = runeManager.findNearestUncollected(player.position, 6.8);
      if (nearRune) {
        nearestTargetRuneSymbol = nearRune.spec.symbol;
        if (isTouchDevice) {
          overlay.setInteractPrompt(`點擊收錄注音石印「${nearRune.spec.symbol}」`);
          currentInteractAction = () => {
            if (runeManager.markCollected(nearRune.spec.symbol)) {
              gameState.collectRune(nearRune.spec.symbol);
              synth.playRunePickup();
              nearestTargetRuneSymbol = null;
            }
          };
        } else {
          const hintSuffix = showKeyHints
            ? ` [鍵位 ${bopomofoToKeyLabel(nearRune.spec.symbol)}]`
            : '';
          overlay.setInteractPrompt(`請直接敲出注音「${nearRune.spec.symbol}」${hintSuffix} 收錄石印`);
          currentInteractAction = null;
        }
      } else {
        nearestTargetRuneSymbol = null;
        const nearPedestal = pedestalManager.findNearbyPedestal(player.position, 8.8);
        if (nearPedestal) {
          overlay.setInteractPrompt(
            isTouchDevice
              ? `點擊開啟「${nearPedestal.title}」`
              : `按 [Enter] 開啟「${nearPedestal.title}」盲打凝印`,
          );
          currentInteractAction = () => {
            gameState.openPedestal(nearPedestal.id);
          };
        } else {
          overlay.setInteractPrompt(null);
          currentInteractAction = null;
        }
      }
    } else {
      nearestTargetRuneSymbol = null;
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
