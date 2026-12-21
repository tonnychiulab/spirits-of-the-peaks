import {
  ALL_BOPOMOFO_SYMBOLS,
  TAIWAN_ECOLOGY_CATALOG,
  type EcologyEntry,
} from '../data/taiwan_ecology_catalog.ts';
import type { ResonanceResult } from './WasmBridge.ts';

export type GamePhase = 'EXPLORING' | 'PEDESTAL_PUZZLE' | 'LORE_CODEX';
export type PedestalId = 'overlook' | 'summit';

export interface WorldEffectsState {
  fogCleared: boolean;       // 雲海共鳴：迷霧散開、雲霧石階顯現
  sunriseSummoned: boolean;  // 日出共鳴：中央山脈晨曦金光
  jadePeakAwakened: boolean; // 玉山共鳴：星芒雲豹意象 + 全印覺醒（41 符全開）
  floraBloomCount: number;   // 高山植物共鳴次數：驅動杜鵑花海與生機微粒綻放
}

export type GameStateListener = (state: Readonly<GameStateSnapshot>) => void;

export interface GameStateSnapshot {
  phase: GamePhase;
  activePedestal: PedestalId | null;
  collectedRunes: string[];
  allRunesAwakened: boolean;
  pedestalSlots: string[];
  unlockedLoreIds: string[];
  effects: WorldEffectsState;
  lastFeedback: string;
}

export const MAX_PEDESTAL_SLOTS = 12;

/**
 * 純粹的遊戲模擬狀態機（與 Three.js 渲染層完全解耦，易於自動化回歸測試）。
 */
export class GameState {
  private phase: GamePhase = 'EXPLORING';
  private activePedestal: PedestalId | null = null;
  private collectedRunes: Set<string> = new Set();
  private allRunesAwakened = false;
  private pedestalSlots: string[] = [];
  private unlockedLoreIds: Set<string> = new Set();
  private effects: WorldEffectsState = {
    fogCleared: false,
    sunriseSummoned: false,
    jadePeakAwakened: false,
    floraBloomCount: 0,
  };
  private lastFeedback = '沿著玉山主稜步道前行，拾取發光的注音石印。';
  private listeners: Set<GameStateListener> = new Set();

  subscribe(listener: GameStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): Readonly<GameStateSnapshot> {
    return {
      phase: this.phase,
      activePedestal: this.activePedestal,
      collectedRunes: Array.from(this.collectedRunes),
      allRunesAwakened: this.allRunesAwakened,
      pedestalSlots: [...this.pedestalSlots],
      unlockedLoreIds: Array.from(this.unlockedLoreIds),
      effects: { ...this.effects },
      lastFeedback: this.lastFeedback,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  collectRune(symbol: string): boolean {
    if (this.collectedRunes.has(symbol)) {
      return false;
    }
    this.collectedRunes.add(symbol);
    this.lastFeedback = `已收錄注音石印「${symbol}」至山靈印羅盤（可重複組合）。`;
    this.emit();
    return true;
  }

  hasRune(symbol: string): boolean {
    return this.allRunesAwakened || this.collectedRunes.has(symbol);
  }

  openPedestal(pedestal: PedestalId): void {
    this.phase = 'PEDESTAL_PUZZLE';
    this.activePedestal = pedestal;
    this.emit();
  }

  openLoreCodex(): void {
    this.phase = 'LORE_CODEX';
    this.emit();
  }

  closeOverlay(): void {
    this.phase = 'EXPLORING';
    this.activePedestal = null;
    this.emit();
  }

  appendSlotSymbol(symbol: string): boolean {
    if (!this.hasRune(symbol)) return false;
    if (this.pedestalSlots.length >= MAX_PEDESTAL_SLOTS) return false;
    this.pedestalSlots.push(symbol);
    this.emit();
    return true;
  }

  removeLastSlotSymbol(): void {
    if (this.pedestalSlots.length === 0) return;
    this.pedestalSlots.pop();
    this.emit();
  }

  removeSlotAt(index: number): void {
    if (index < 0 || index >= this.pedestalSlots.length) return;
    this.pedestalSlots.splice(index, 1);
    this.emit();
  }

  clearSlots(): void {
    if (this.pedestalSlots.length === 0) return;
    this.pedestalSlots = [];
    this.emit();
  }

  /**
   * 套用 C++ BopomofoEngine 的凝印共鳴判定結果，更新山林景致與百岳圖鑑狀態。
   */
  applyResonanceResult(result: ResonanceResult): {
    status: 'invalid_syllable' | 'valid_no_match' | 'resonated';
    entry?: EcologyEntry;
    newlyUnlocked?: boolean;
  } {
    if (!result.isValidSyllable) {
      this.lastFeedback = '音韻未合：所排注音不符合台灣國語標準拼音規則，請調整順序或聲調。';
      this.emit();
      return { status: 'invalid_syllable' };
    }

    if (!result.isResonanceTriggered) {
      this.lastFeedback = '清音合韻，但山石未起共鳴——試試玉山主峰的自然地景或百岳動植物名稱吧！';
      this.emit();
      return { status: 'valid_no_match' };
    }

    const matchedEntry = TAIWAN_ECOLOGY_CATALOG.find(
      (e) => e.actionCode === result.actionCode || e.name === result.matchedWord,
    );

    let newlyUnlocked = false;
    if (matchedEntry && !this.unlockedLoreIds.has(matchedEntry.id)) {
      this.unlockedLoreIds.add(matchedEntry.id);
      newlyUnlocked = true;
    }

    switch (result.actionCode) {
      case 'CLEAR_FOG':
        this.effects.fogCleared = true;
        this.lastFeedback = '【玉山雲海共鳴】山谷雲瀑翻湧散開迷霧，通往玉山主峰的板岩石階已清晰浮現！';
        break;
      case 'SUMMON_SUNRISE':
        this.effects.sunriseSummoned = true;
        this.lastFeedback = '【中央山脈日出共鳴】第一道晨曦躍過東側稜線，群峰與雲海染上金橘霞光！';
        break;
      case 'AWAKEN_JADE_PEAK':
        this.effects.jadePeakAwakened = true;
        this.allRunesAwakened = true;
        for (const sym of ALL_BOPOMOFO_SYMBOLS) {
          this.collectedRunes.add(sym);
        }
        this.lastFeedback =
          '【玉山 3,952m 共鳴達成】台灣雲豹星芒意象凌空綻放！羅盤「全印覺醒」，已解鎖全部 37 注音與 4 聲調，自由探索 27 組台灣百岳自然圖鑑！';
        break;
      default:
        if (result.actionCode.startsWith('FLORA_') || result.actionCode === 'LORE_FLORA_SACRED_TREE') {
          this.effects.floraBloomCount += 1;
          this.lastFeedback = `【高山植物共鳴・${result.matchedWord}】微風拂過林間，玉山杜鵑花海與群木泛起翠綠生機！`;
        } else {
          this.lastFeedback = `【百岳生態共鳴・${result.matchedWord}】已收錄至《台灣百岳自然人文圖鑑》！`;
        }
        break;
    }

    // 共鳴成功後清空石台插槽，保留所有已收錄石印供下次自由組合
    this.pedestalSlots = [];
    this.emit();
    return { status: 'resonated', entry: matchedEntry, newlyUnlocked };
  }

  getCurrentObjectiveText(): string {
    if (!this.effects.fogCleared) {
      return '目標一：沿山徑拾取注音石印，於風口「觀雲石台」拼出「雲海 (ㄩㄣˊ ㄏㄞˇ)」撥雲見路';
    }
    if (!this.effects.sunriseSummoned) {
      return '目標二：沿雲霧石階攀登至玉山主峰，拼出「日出 (ㄖˋ ㄔㄨ)」迎接中央山脈晨曦';
    }
    if (!this.effects.jadePeakAwakened) {
      return '目標三：於 3,952m 玉山「主峰印台」拼出「玉山 (ㄩˋ ㄕㄢ)」完成山靈共鳴與全印覺醒';
    }
    return `自由探索：已收錄 ${this.unlockedLoreIds.size} / ${TAIWAN_ECOLOGY_CATALOG.length} 篇玉山百岳動植物圖鑑（按 Tab 查閱線索）`;
  }
}
