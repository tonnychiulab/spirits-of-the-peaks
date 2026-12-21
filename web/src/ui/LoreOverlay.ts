import {
  CATEGORY_LABELS,
  RUNE_PLACEMENTS,
  TAIWAN_ECOLOGY_CATALOG,
  type EcologyCategory,
} from '../data/taiwan_ecology_catalog.ts';
import {
  MAX_PEDESTAL_SLOTS,
  type GameState,
  type GameStateSnapshot,
  type PedestalId,
} from '../core/GameState.ts';
import { bopomofoToKeyLabel } from '../core/BopomofoKeyboard.ts';
import {
  headingToCardinalZh,
  shortestAngleDeltaDeg,
  type TargetBearing,
} from '../core/CompassNav.ts';
import type { WasmBridge } from '../core/WasmBridge.ts';

export interface LoreOverlayCallbacks {
  onStartJourney: () => void;
  onResonateAttempt: () => void;
  onToggleMute: () => boolean;
  onToggleBloom: () => boolean;
  onToggleKeyHints: () => boolean;
  onToggleTravelMode: () => 'motorcycle' | 'walking';
  onToggleCameraMode: () => 'third_person' | 'first_person';
  onRescueToRoad: () => void;
  onAlignHeading: () => void;
  onInteractClick: () => void;
  onTouchMove: (forward: number, right: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchJump: () => void;
}

/**
 * 低干擾探索 HUD、雙石台彈性拼字介面（即時 C++ 音節預覽）、
 * 雙平台觸控搖桿層，以及五大主題《台灣百岳自然人文圖鑑》。
 */
export class LoreOverlay {
  private readonly root: HTMLElement;
  private readonly gameState: GameState;
  private readonly wasm: WasmBridge;
  private readonly callbacks: LoreOverlayCallbacks;

  private altitudeEl!: HTMLElement;
  private regionEl!: HTMLElement;
  private objectiveEl!: HTMLElement;
  private promptEl!: HTMLButtonElement;
  private toastEl!: HTMLElement;
  private compassEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private bloomBtn!: HTMLButtonElement;
  private keyHintBtn!: HTMLButtonElement;
  private travelBtn!: HTMLButtonElement;
  private camBtn!: HTMLButtonElement;
  private startBanner!: HTMLElement;
  private pedestalModal!: HTMLElement;
  private codexModal!: HTMLElement;
  private survivalModal!: HTMLElement;
  private compassTrackEl!: HTMLElement;
  private compassReadoutEl!: HTMLElement;

  private activeCategory: EcologyCategory = 'landscape';
  private showKeyHints = false;

  constructor(
    root: HTMLElement,
    gameState: GameState,
    wasm: WasmBridge,
    callbacks: LoreOverlayCallbacks,
  ) {
    this.root = root;
    this.gameState = gameState;
    this.wasm = wasm;
    this.callbacks = callbacks;

    this.buildShell();
    this.setupTouchControls();
    this.gameState.subscribe((snap) => this.renderState(snap));
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="hud-top-left">
        <div class="hud-title-row">
          <span class="hud-title">山靈印：百岳注音錄</span>
          <span class="hud-altitude" id="hud-altitude">海拔 850m</span>
        </div>
        <div class="hud-objective" id="hud-region" style="color:#7dd3fc;font-weight:600;margin-top:3px;">太魯閣・立霧溪峽谷車道</div>
        <div class="hud-objective" id="hud-objective"></div>
        <div class="hud-actions">
          <button class="hud-chip-btn" id="btn-travel" type="button">🏍️ [Alt+R] 騎車中</button>
          <button class="hud-chip-btn" id="btn-cam" type="button">👁️ [Alt+V] 第三人稱</button>
          <button class="hud-chip-btn" id="btn-align" type="button">🧭 [Alt+N] 對正目標</button>
          <button class="hud-chip-btn" id="btn-rescue" type="button">🛣️ [Alt+H] 回到路面</button>
          <button class="hud-chip-btn" id="btn-keyhints" type="button">⌨️ 鍵位提示：關</button>
          <button class="hud-chip-btn" id="btn-codex" type="button">📖 [Tab] 百岳圖鑑</button>
          <button class="hud-chip-btn" id="btn-survival" type="button">🌿 野外辨位</button>
          <button class="hud-chip-btn" id="btn-mute" type="button">🔊 [Alt+M] 音效：開</button>
          <button class="hud-chip-btn" id="btn-bloom" type="button">✨ [Alt+B] 輝光：開</button>
        </div>
      </div>

      <div class="hud-compass-top">
        <button class="compass-bar-btn" id="btn-compass-align" type="button" title="點擊一鍵平滑對正目標方向 (Alt+N)">
          <div class="compass-center-notch"></div>
          <div class="compass-track" id="compass-track"></div>
          <div class="compass-readout" id="compass-readout">🧭 北 N · 000°</div>
        </button>
      </div>

      <div class="hud-crosshair" aria-hidden="true"></div>
      <button class="hud-interact-prompt" id="hud-interact-prompt" type="button"></button>

      <div class="hud-bottom-bar">
        <div class="hud-toast" id="hud-toast"></div>
        <div class="hud-compass-strip" id="hud-compass"></div>
      </div>

      <div class="touch-controls" id="touch-controls">
        <div class="touch-joystick-zone" id="touch-joystick">
          <div class="touch-joystick-knob" id="touch-knob"></div>
        </div>
        <div class="touch-look-zone" id="touch-look"></div>
        <div class="touch-action-stack">
          <button class="touch-btn" id="touch-rescue" type="button">回路面</button>
          <button class="touch-btn" id="touch-travel" type="button">騎/步</button>
          <button class="touch-btn" id="touch-interact" type="button">互動</button>
          <button class="touch-btn" id="touch-jump" type="button">跳躍</button>
        </div>
      </div>

      <div class="modal-backdrop" id="pedestal-modal" role="dialog" aria-modal="true"></div>
      <div class="modal-backdrop" id="codex-modal" role="dialog" aria-modal="true"></div>
      <div class="modal-backdrop" id="survival-modal" role="dialog" aria-modal="true">
        <div class="modal-panel">
          <div class="modal-header">
            <div>
              <h2>🌿 台灣高山野外自然辨位小抄</h2>
              <div class="modal-subtitle">轉暈時別緊張！隨時可按 🧭 [Alt+N] 或點擊上方指北針自動對正目標方向</div>
            </div>
            <button class="btn-close" id="btn-close-survival" type="button">返回山林 (Esc)</button>
          </div>
          <div class="survival-grid">
            <div class="survival-card">
              <h3>☀️ 看太陽與樹影</h3>
              <p>
                台灣位處北半球，太陽自東方升起（遊戲中即為中央山脈晨曦方向）、正午偏<strong>正南</strong>、傍晚落於西方。<br />
                正午時分直立木棍或樹幹的影子會指向<strong>正北方</strong>；手錶時針對準太陽，時針與 12 點夾角平分線即約略指向正南。
              </p>
            </div>
            <div class="survival-card">
              <h3>🌿 看植物與苔蘚</h3>
              <p>
                在北半球台灣山林裡，山坡與獨立巨木的<strong>南面向陽</strong>、日照充足，樹葉枝枒通常較茂密、切面年輪間距較寬；<br />
                <strong>北面背陰潮濕</strong>，樹皮基部與高山巨石表面常覆蓋較厚實的青苔與地衣。
              </p>
            </div>
            <div class="survival-card">
              <h3>🌙 看月亮與北極星</h3>
              <p>
                經典口訣<strong>「上上上西西、下下下東東」</strong>：上弦月（右半亮）黃昏出現在南方、半夜落西；下弦月（左半亮）半夜東升、清晨在南方。<br />
                晴朗山夜則順著北斗七星勺口兩顆星向外延伸 5 倍距離，即可找到正北方的<strong>北極星</strong>。
              </p>
            </div>
          </div>
        </div>
      </div>

      <div class="start-banner" id="start-banner">
        <div class="start-card">
          <h1>山靈印：百岳注音錄</h1>
          <div class="en-sub">Spirits of the Peaks: Bopomofo Odyssey · 太魯閣 × 合歡山 × 雪山 × 玉山</div>
          <p>
            從鬼斧神工的太魯閣立霧溪峽谷啟程，騎乘山林檔車盤上合歡山台 14 甲武嶺稜線俯瞰雲海，
            穿過雪山冷杉黑森林，最後登頂 3,952m 玉山主峰。沿途拾取發光的立體注音石印，
            於共鳴石台拼出台灣百岳地景與 27 種高山動植物自然圖鑑。
          </p>
          <div class="start-controls-hint">
            桌機：方向鍵 ↑↓←→ 駕駛／徒步 · Shift 加速 · Space 跳躍 · <strong>直接敲台灣大千注音收錄石印＆石台盲打（免切輸入法、免按 E）</strong><br />
            快捷鍵：🏍️ Alt+R 騎步 · 👁️ Alt+V 視角 · 🧭 Alt+N 自動對正防頭暈 · 🛣️ Alt+H 回路面 · 📖 Tab 圖鑑 · 🌿 野外辨位<br />
            手機 / 平板：左側搖桿駕駛／移動 · 右側滑動視角 · 右下角切換騎步、回路面、跳躍與互動
          </div>
          <button class="btn-primary" id="btn-start-journey" type="button">啟程巡山</button>
          <div class="credits-footer">
            致謝開源專案：Three.js · Emscripten (Wasm) · Google Noto Sans TC (SIL OFL) · Vite · Vitest · opentype.js · Cloudflare Pages
          </div>
        </div>
      </div>
    `;

    this.altitudeEl = this.root.querySelector('#hud-altitude')!;
    this.regionEl = this.root.querySelector('#hud-region')!;
    this.objectiveEl = this.root.querySelector('#hud-objective')!;
    this.promptEl = this.root.querySelector('#hud-interact-prompt')!;
    this.toastEl = this.root.querySelector('#hud-toast')!;
    this.compassEl = this.root.querySelector('#hud-compass')!;
    this.muteBtn = this.root.querySelector('#btn-mute')!;
    this.bloomBtn = this.root.querySelector('#btn-bloom')!;
    this.keyHintBtn = this.root.querySelector('#btn-keyhints')!;
    this.travelBtn = this.root.querySelector('#btn-travel')!;
    this.camBtn = this.root.querySelector('#btn-cam')!;
    this.startBanner = this.root.querySelector('#start-banner')!;
    this.pedestalModal = this.root.querySelector('#pedestal-modal')!;
    this.codexModal = this.root.querySelector('#codex-modal')!;
    this.survivalModal = this.root.querySelector('#survival-modal')!;
    this.compassTrackEl = this.root.querySelector('#compass-track')!;
    this.compassReadoutEl = this.root.querySelector('#compass-readout')!;

    this.root.querySelector('#btn-align')!.addEventListener('click', () => {
      this.callbacks.onAlignHeading();
    });
    this.root.querySelector('#btn-compass-align')!.addEventListener('click', () => {
      this.callbacks.onAlignHeading();
    });
    this.root.querySelector('#btn-survival')!.addEventListener('click', () => {
      this.survivalModal.classList.toggle('open');
    });
    this.root.querySelector('#btn-close-survival')!.addEventListener('click', () => {
      this.survivalModal.classList.remove('open');
    });

    this.travelBtn.addEventListener('click', () => {
      const m = this.callbacks.onToggleTravelMode();
      this.syncModeButtons(m, undefined);
    });

    this.camBtn.addEventListener('click', () => {
      const c = this.callbacks.onToggleCameraMode();
      this.syncModeButtons(undefined, c);
    });

    this.root.querySelector('#btn-rescue')!.addEventListener('click', () => {
      this.callbacks.onRescueToRoad();
    });

    this.root.querySelector('#btn-start-journey')!.addEventListener('click', () => {
      this.startBanner.style.display = 'none';
      this.callbacks.onStartJourney();
    });

    this.root.querySelector('#btn-codex')!.addEventListener('click', () => {
      if (this.gameState.getSnapshot().phase === 'LORE_CODEX') {
        this.gameState.closeOverlay();
      } else {
        this.gameState.openLoreCodex();
      }
    });

    this.muteBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? '🔇 [Alt+M] 音效：關' : '🔊 [Alt+M] 音效：開';
    });

    this.bloomBtn.addEventListener('click', () => {
      const enabled = this.callbacks.onToggleBloom();
      this.bloomBtn.textContent = enabled ? '✨ [Alt+B] 輝光：開' : '🌑 [Alt+B] 輝光：關';
    });

    this.keyHintBtn.addEventListener('click', () => {
      this.showKeyHints = this.callbacks.onToggleKeyHints();
      this.keyHintBtn.textContent = this.showKeyHints ? '⌨️ 鍵位提示：開' : '⌨️ 鍵位提示：關';
      this.renderState(this.gameState.getSnapshot());
    });

    this.promptEl.addEventListener('click', () => {
      this.callbacks.onInteractClick();
    });
  }

  private setupTouchControls(): void {
    const isTouch =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;

    const touchLayer = this.root.querySelector('#touch-controls') as HTMLElement;
    if (!isTouch) return;
    touchLayer.classList.add('active');

    const joyZone = this.root.querySelector('#touch-joystick') as HTMLElement;
    const knob = this.root.querySelector('#touch-knob') as HTMLElement;
    const lookZone = this.root.querySelector('#touch-look') as HTMLElement;
    const interactBtn = this.root.querySelector('#touch-interact') as HTMLButtonElement;
    const jumpBtn = this.root.querySelector('#touch-jump') as HTMLButtonElement;

    let joyTouchId: number | null = null;
    const radius = 44;

    const updateJoy = (clientX: number, clientY: number) => {
      const rect = joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) {
        dx = (dx / dist) * radius;
        dy = (dy / dist) * radius;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.callbacks.onTouchMove(-dy / radius, dx / radius);
    };

    joyZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      if (!t) return;
      joyTouchId = t.identifier;
      updateJoy(t.clientX, t.clientY);
    });

    joyZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyTouchId) {
          updateJoy(t.clientX, t.clientY);
        }
      }
    });

    const resetJoy = () => {
      joyTouchId = null;
      knob.style.transform = 'translate(-50%, -50%)';
      this.callbacks.onTouchMove(0, 0);
    };
    joyZone.addEventListener('touchend', resetJoy);
    joyZone.addEventListener('touchcancel', resetJoy);

    let lookTouchId: number | null = null;
    let lastLookX = 0;
    let lastLookY = 0;

    lookZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      if (!t) return;
      lookTouchId = t.identifier;
      lastLookX = t.clientX;
      lastLookY = t.clientY;
    });

    lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === lookTouchId) {
          this.callbacks.onTouchLook(t.clientX - lastLookX, t.clientY - lastLookY);
          lastLookX = t.clientX;
          lastLookY = t.clientY;
        }
      }
    });

    const resetLook = () => {
      lookTouchId = null;
    };
    lookZone.addEventListener('touchend', resetLook);
    lookZone.addEventListener('touchcancel', resetLook);

    interactBtn.addEventListener('click', () => this.callbacks.onInteractClick());
    jumpBtn.addEventListener('click', () => this.callbacks.onTouchJump());
    const travelTouchBtn = this.root.querySelector('#touch-travel') as HTMLButtonElement | null;
    if (travelTouchBtn) {
      travelTouchBtn.addEventListener('click', () => {
        const m = this.callbacks.onToggleTravelMode();
        this.syncModeButtons(m, undefined);
      });
    }
    const rescueTouchBtn = this.root.querySelector('#touch-rescue') as HTMLButtonElement | null;
    if (rescueTouchBtn) {
      rescueTouchBtn.addEventListener('click', () => this.callbacks.onRescueToRoad());
    }
  }

  showNotice(text: string): void {
    this.toastEl.textContent = text;
  }

  syncModeButtons(travel?: 'motorcycle' | 'walking', cam?: 'third_person' | 'first_person'): void {
    if (travel) {
      this.travelBtn.textContent = travel === 'motorcycle' ? '🏍️ [Alt+R] 騎車中' : '🥾 [Alt+R] 徒步中';
    }
    if (cam) {
      this.camBtn.textContent = cam === 'third_person' ? '👁️ [Alt+V] 第三人稱' : '🔭 [Alt+V] 第一人稱';
    }
  }

  closeSurvivalModal(): boolean {
    if (this.survivalModal.classList.contains('open')) {
      this.survivalModal.classList.remove('open');
      return true;
    }
    return false;
  }

  /** 即時更新上方百岳指北針刻度帶（北 N、☀️ 東方太陽與 🎯 目標石台方向距離） */
  updateCompass(headingDeg: number, targetLabel: string, target: TargetBearing): void {
    const cardinal = headingToCardinalZh(headingDeg);
    const degStr = String(Math.round(headingDeg) % 360).padStart(3, '0');
    this.compassReadoutEl.textContent = `🧭 ${cardinal} ${degStr}° · 🎯 ${targetLabel} ${Math.round(target.distanceMeters)}m`;

    const marks: Array<{ deg: number; label: string; cls: string }> = [
      { deg: 0, label: '北 N', cls: 'north' },
      { deg: 45, label: '東北', cls: '' },
      { deg: 90, label: '☀️ 東 E', cls: 'sun' },
      { deg: 135, label: '東南', cls: '' },
      { deg: 180, label: '南 S', cls: '' },
      { deg: 225, label: '西南', cls: '' },
      { deg: 270, label: '西 W', cls: '' },
      { deg: 315, label: '西北', cls: '' },
    ];

    const parts: string[] = [];
    for (const m of marks) {
      const delta = shortestAngleDeltaDeg(headingDeg, m.deg);
      if (Math.abs(delta) <= 78) {
        const leftPct = 50 + (delta / 78) * 46;
        parts.push(`<span class="compass-mark ${m.cls}" style="left:${leftPct.toFixed(1)}%">${m.label}</span>`);
      }
    }

    const tDelta = shortestAngleDeltaDeg(headingDeg, target.bearingDeg);
    const clampedTarget = Math.max(-74, Math.min(74, tDelta));
    const tPct = 50 + (clampedTarget / 78) * 46;
    parts.push(`<span class="compass-mark target" style="left:${tPct.toFixed(1)}%">◆</span>`);

    this.compassTrackEl.innerHTML = parts.join('');
  }

  updateAltitude(meters: number, regionName?: string, speedKmh?: number): void {
    const speedPart = speedKmh && speedKmh > 1 ? ` · ${Math.round(speedKmh)} km/h` : '';
    this.altitudeEl.textContent = `海拔 ${meters.toLocaleString()}m${speedPart}`;
    if (regionName) {
      this.regionEl.textContent = regionName;
    }
  }

  setInteractPrompt(text: string | null): void {
    if (text) {
      this.promptEl.textContent = text;
      this.promptEl.classList.add('visible');
    } else {
      this.promptEl.classList.remove('visible');
    }
  }

  private renderState(snap: Readonly<GameStateSnapshot>): void {
    this.objectiveEl.textContent = this.gameState.getCurrentObjectiveText();
    this.toastEl.textContent = snap.lastFeedback;

    const runeLabel = snap.allRunesAwakened
      ? `全印覺醒（完整 41 符）`
      : `已收錄 ${snap.collectedRunes.length} / ${RUNE_PLACEMENTS.length} 顆石印`;
    this.compassEl.innerHTML = `
      <span>山靈印羅盤：<strong>${runeLabel}</strong></span>
      <span>·</span>
      <span>百岳圖鑑：<strong>${snap.unlockedLoreIds.length} / ${TAIWAN_ECOLOGY_CATALOG.length}</strong></span>
    `;

    if (snap.phase === 'PEDESTAL_PUZZLE') {
      this.pedestalModal.classList.add('open');
      this.codexModal.classList.remove('open');
      this.renderPedestalModal(snap);
    } else if (snap.phase === 'LORE_CODEX') {
      this.codexModal.classList.add('open');
      this.pedestalModal.classList.remove('open');
      this.renderCodexModal(snap);
    } else {
      this.pedestalModal.classList.remove('open');
      this.codexModal.classList.remove('open');
    }
  }

  private renderPedestalModal(snap: Readonly<GameStateSnapshot>): void {
    const pedestalTitleMap: Record<PedestalId, { title: string; sub: string }> = {
      overlook: {
        title: '風口・觀雲石台',
        sub: '點選已收錄的注音石印依序排入石槽（不消耗、一聲免填調號），與玉山雲海或百岳物種共鳴。',
      },
      summit: {
        title: '玉山主峰・3,952m 主峰印台',
        sub: '佇立東北亞第一高峰石碑旁，排列注音凝印共鳴（支援 2～4 字詞彙，上限 12 符）。',
      },
    };
    const info = pedestalTitleMap[snap.activePedestal ?? 'overlook'];
    const previewSyllables = this.wasm.normalizeToSyllables(snap.pedestalSlots);

    const previewHtml =
      previewSyllables.length === 0
        ? `<span>即時音節預覽：請點選下方注音石印排列組合（例如 ㄩ ㄣ ˊ ㄏ ㄞ ˇ）</span>`
        : `<span>即時音節預覽：</span>` +
          previewSyllables
            .map((syl) => {
              const ok = this.wasm.isValidMandarinSyllable(syl);
              return `<span class="syllable-pill ${ok ? 'valid' : 'invalid'}">${syl}</span>`;
            })
            .join('');

    const slotHtml =
      snap.pedestalSlots.length === 0
        ? `<span style="color:#64748b;font-size:13px;">石槽空置中（上限 ${MAX_PEDESTAL_SLOTS} 符，點擊已填入符號可單獨移除）</span>`
        : snap.pedestalSlots
            .map(
              (tok, i) =>
                `<button class="slot-token" data-slot-idx="${i}" type="button" title="點擊移除">${tok}</button>`,
            )
            .join('');

    const toneSet = new Set(['ˊ', 'ˇ', 'ˋ', '˙']);
    const paletteHtml =
      snap.collectedRunes.length === 0
        ? `<span style="color:#94a3b8;font-size:13px;">尚未拾取任何注音石印，請先沿山徑敲擊注音收錄發光石印。</span>`
        : snap.collectedRunes
            .map((sym) => {
              const hintTag = this.showKeyHints
                ? `<span style="font-size:10px;opacity:0.65;margin-left:2px;">${bopomofoToKeyLabel(sym)}</span>`
                : '';
              return `<button class="rune-key-btn ${toneSet.has(sym) ? 'tone' : ''}" data-rune-sym="${sym}" type="button">${sym}${hintTag}</button>`;
            })
            .join('');

    this.pedestalModal.innerHTML = `
      <div class="modal-panel">
        <div class="modal-header">
          <div>
            <h2>${info.title}</h2>
            <div class="modal-subtitle">${info.sub}</div>
          </div>
          <button class="btn-close" id="btn-close-pedestal" type="button">返回山林 (Esc)</button>
        </div>

        <div class="slot-strip">${slotHtml}</div>
        <div class="syllable-preview-row">${previewHtml}</div>

        <div class="pedestal-controls">
          <button class="btn-primary" id="btn-resonate" type="button">凝印共鳴 (Enter)</button>
          <button class="btn-secondary" id="btn-backspace" type="button">退格 (Backspace)</button>
          <button class="btn-secondary" id="btn-clear-slots" type="button">清空石槽</button>
          <button class="btn-secondary" id="btn-open-codex-from-pedestal" type="button">查閱百岳線索</button>
        </div>

        <div class="rune-palette-grid">${paletteHtml}</div>
        <div class="pedestal-feedback">${snap.lastFeedback}</div>
      </div>
    `;

    this.pedestalModal.querySelector('#btn-close-pedestal')!.addEventListener('click', () => {
      this.gameState.closeOverlay();
    });
    this.pedestalModal.querySelector('#btn-resonate')!.addEventListener('click', () => {
      this.callbacks.onResonateAttempt();
    });
    this.pedestalModal.querySelector('#btn-backspace')!.addEventListener('click', () => {
      this.gameState.removeLastSlotSymbol();
    });
    this.pedestalModal.querySelector('#btn-clear-slots')!.addEventListener('click', () => {
      this.gameState.clearSlots();
    });
    this.pedestalModal
      .querySelector('#btn-open-codex-from-pedestal')!
      .addEventListener('click', () => {
        this.gameState.openLoreCodex();
      });

    this.pedestalModal.querySelectorAll<HTMLButtonElement>('[data-rune-sym]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.dataset.runeSym;
        if (sym) this.gameState.appendSlotSymbol(sym);
      });
    });

    this.pedestalModal.querySelectorAll<HTMLButtonElement>('[data-slot-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.slotIdx);
        if (!Number.isNaN(idx)) this.gameState.removeSlotAt(idx);
      });
    });
  }

  private renderCodexModal(snap: Readonly<GameStateSnapshot>): void {
    const unlockedSet = new Set(snap.unlockedLoreIds);
    const categories = Object.keys(CATEGORY_LABELS) as EcologyCategory[];

    const tabsHtml = categories
      .map((cat) => {
        const entries = TAIWAN_ECOLOGY_CATALOG.filter((e) => e.category === cat);
        const count = entries.filter((e) => unlockedSet.has(e.id)).length;
        return `<button class="codex-tab ${cat === this.activeCategory ? 'active' : ''}" data-cat="${cat}" type="button">${CATEGORY_LABELS[cat]} (${count}/${entries.length})</button>`;
      })
      .join('');

    const listEntries = TAIWAN_ECOLOGY_CATALOG.filter((e) => e.category === this.activeCategory);
    const cardsHtml = listEntries
      .map((entry) => {
        const isUnlocked = unlockedSet.has(entry.id);
        return `
          <div class="codex-card ${isUnlocked ? 'unlocked' : ''}">
            <div class="codex-card-head">
              <span class="codex-card-title">${isUnlocked ? entry.name : '未收錄山林印記'}</span>
              <span class="codex-card-alt">${entry.altitudeBand}</span>
            </div>
            <div class="codex-card-bopomofo">
              ${isUnlocked ? `注音：${entry.bopomofoDisplay}` : '於共鳴石台拼出對應注音即可收錄'}
            </div>
            <div class="codex-card-body">
              ${isUnlocked ? entry.loreText : `線索：${entry.hint}`}
            </div>
          </div>
        `;
      })
      .join('');

    this.codexModal.innerHTML = `
      <div class="modal-panel">
        <div class="modal-header">
          <div>
            <h2>台灣百岳自然人文圖鑑 — 第一章：玉山主峰篇</h2>
            <div class="modal-subtitle">
              已收錄 ${snap.unlockedLoreIds.length} / ${TAIWAN_ECOLOGY_CATALOG.length} 篇（登頂玉山主峰完成「ㄩˋ ㄕㄢ」共鳴後，將解鎖完整 41 符全印覺醒）
            </div>
          </div>
          <button class="btn-close" id="btn-close-codex" type="button">返回山林 (Esc)</button>
        </div>
        <div class="codex-tabs">${tabsHtml}</div>
        <div class="codex-list">${cardsHtml}</div>
        <div class="codex-credits">
          <strong>開源致謝</strong>：
          <a href="https://threejs.org/" target="_blank" rel="noopener noreferrer">Three.js</a> ·
          <a href="https://emscripten.org/" target="_blank" rel="noopener noreferrer">Emscripten</a> ·
          <a href="https://fonts.google.com/noto/specimen/Noto+Sans+TC" target="_blank" rel="noopener noreferrer">Noto Sans TC (SIL OFL)</a> ·
          <a href="https://vite.dev/" target="_blank" rel="noopener noreferrer">Vite</a> ·
          <a href="https://vitest.dev/" target="_blank" rel="noopener noreferrer">Vitest</a> ·
          <a href="https://opentype.js.org/" target="_blank" rel="noopener noreferrer">opentype.js</a> ·
          <a href="https://pages.cloudflare.com/" target="_blank" rel="noopener noreferrer">Cloudflare Pages</a>
        </div>
      </div>
    `;

    this.codexModal.querySelector('#btn-close-codex')!.addEventListener('click', () => {
      this.gameState.closeOverlay();
    });

    this.codexModal.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.cat as EcologyCategory;
        this.renderCodexModal(this.gameState.getSnapshot());
      });
    });
  }
}
