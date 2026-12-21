import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WasmBridge } from '../src/core/WasmBridge.ts';
import { GameState } from '../src/core/GameState.ts';
import {
  bopomofoToKeyLabel,
  codeToBopomofo,
  DAQIAN_CODE_MAP,
} from '../src/core/BopomofoKeyboard.ts';
import {
  computeTargetBearing,
  headingToCardinalZh,
  shortestAngleDeltaDeg,
  yawToCompassHeading,
} from '../src/core/CompassNav.ts';
import {
  ALL_BOPOMOFO_SYMBOLS,
  RUNE_PLACEMENTS,
  TAIWAN_ECOLOGY_CATALOG,
} from '../src/data/taiwan_ecology_catalog.ts';

describe('Spirits of the Peaks — C++20 Wasm Core & Taiwan Ecology Integration', () => {
  const bridge = new WasmBridge();

  beforeAll(async () => {
    await bridge.init();
  });

  afterAll(() => {
    bridge.dispose();
  });

  it('generates valid 680m Taiwan Mountain Corridor terrain buffers with zero NaNs and monotonic elevation', () => {
    const buffers = bridge.initTerrain({
      gridSize: 97,
      worldSize: 680,
      maxHeight: 148,
      seed: 3952,
    });

    expect(buffers.vertices.length).toBe(97 * 97 * 3);
    expect(buffers.normals.length).toBe(97 * 97 * 3);
    expect(buffers.indices.length).toBe(96 * 96 * 6);
    expect(buffers.trailMask.length).toBe(97 * 97);
    expect(buffers.roadMask.length).toBe(97 * 97);
    expect(buffers.riverMask.length).toBe(97 * 97);

    for (let i = 0; i < 300; i += 1) {
      expect(Number.isFinite(buffers.vertices[i])).toBe(true);
      expect(Number.isFinite(buffers.normals[i])).toBe(true);
    }

    const hSpawn = bridge.getHeightAt(22, 265);
    const hWuling = bridge.getHeightAt(18, -26);
    const hSummit = bridge.getHeightAt(0, -205);
    expect(hSummit).toBeGreaterThan(hWuling);
    expect(hWuling).toBeGreaterThan(hSpawn);
    expect(bridge.worldYToAltitudeMeters(hSummit)).toBeGreaterThanOrEqual(3900);
    expect(bridge.getRoadWeightAt(10, 58)).toBeGreaterThan(0.5);
    expect(bridge.getRoadWeightAt(22, 265)).toBeGreaterThan(0.35);
    expect(bridge.getRiverWeightAt(-24, 240)).toBeGreaterThan(0.48);
    expect(bridge.getHeightAt(-24, 240)).toBeLessThan(18);
    expect(bridge.getCorridorRegionName(240)).toContain('太魯閣');
    expect(bridge.getCorridorRegionName(20)).toContain('合歡山');
    expect(bridge.getCorridorRegionName(-80)).toContain('雪山');
    expect(bridge.getCorridorRegionName(-200)).toContain('玉山');
  });

  it('satisfies Milestone 1 check: evaluates ["ㄩˋ", "ㄕㄢ"] and single-symbol ["ㄩ", "ˋ", "ㄕ", "ㄢ"]', () => {
    const bySyllable = bridge.evaluateSequence(['ㄩˋ', 'ㄕㄢ']);
    expect(bySyllable.isValidSyllable).toBe(true);
    expect(bySyllable.isResonanceTriggered).toBe(true);
    expect(bySyllable.isSpellTriggered).toBe(true);
    expect(bySyllable.matchedWord).toContain('玉山');
    expect(bySyllable.actionCode).toBe('AWAKEN_JADE_PEAK');

    const bySymbol = bridge.evaluateSequence(['ㄩ', 'ˋ', 'ㄕ', 'ㄢ']);
    expect(bySymbol.isValidSyllable).toBe(true);
    expect(bySymbol.isResonanceTriggered).toBe(true);
    expect(bySymbol.actionCode).toBe('AWAKEN_JADE_PEAK');
  });

  it('validates all 27 curated Yushan ecology catalog entries (including flora, frogs, salamander/dollfish科普, and native snakes)', () => {
    expect(TAIWAN_ECOLOGY_CATALOG.length).toBe(27);
    expect(bridge.getRegisteredEntryCount()).toBeGreaterThanOrEqual(27);

    for (const entry of TAIWAN_ECOLOGY_CATALOG) {
      for (const trigger of entry.triggers) {
        // 測試音節陣列模式
        const resSyllable = bridge.evaluateSequence(trigger);
        expect(resSyllable.isValidSyllable, `Invalid syllable for ${entry.name}: ${trigger.join(' ')}`).toBe(true);
        expect(resSyllable.isResonanceTriggered, `Not triggered for ${entry.name}`).toBe(true);
        expect(resSyllable.actionCode).toBe(entry.actionCode);

        // 測試單符拆解模式（模擬玩家於石台逐顆點選注音符號）
        const flatSymbols = Array.from(trigger.join(''));
        const resSymbols = bridge.evaluateSequence(flatSymbols);
        expect(resSymbols.isValidSyllable, `Single-symbol failed for ${entry.name}: ${flatSymbols.join(',')}`).toBe(true);
        expect(resSymbols.isResonanceTriggered, `Single-symbol not matched for ${entry.name}`).toBe(true);
        expect(resSymbols.actionCode).toBe(entry.actionCode);
      }
    }

    // 明確驗證「娃娃魚」溫馨科普別名能導向台灣山椒魚
    const dollfish = bridge.evaluateSequence(['ㄨ', 'ㄚ', 'ˊ', 'ㄨ', 'ㄚ', 'ˊ', 'ㄩ', 'ˊ']);
    expect(dollfish.isResonanceTriggered).toBe(true);
    expect(dollfish.matchedWord).toBe('台灣山椒魚');
    expect(dollfish.loreText).toContain('冰河');

    // 明確驗證台灣原生蛇類與高山植物
    const viper = bridge.evaluateSequence(['ㄍ', 'ㄨ', 'ㄟ', 'ㄎ', 'ㄜ', 'ˊ', 'ㄏ', 'ㄨ', 'ㄚ']);
    expect(viper.isResonanceTriggered).toBe(true);
    expect(viper.matchedWord).toBe('菊池氏龜殼花');

    const azalea = bridge.evaluateSequence(['ㄉ', 'ㄨ', 'ˋ', 'ㄐ', 'ㄩ', 'ㄢ']);
    expect(azalea.isResonanceTriggered).toBe(true);
    expect(azalea.matchedWord).toBe('玉山杜鵑');
  });

  it('rejects invalid Mandarin bopomofo combinations', () => {
    expect(bridge.isValidMandarinSyllable('ㄅㄩ')).toBe(false);
    expect(bridge.isValidMandarinSyllable('ㄍㄧ')).toBe(false);
    expect(bridge.isValidMandarinSyllable('ㄒㄨ')).toBe(false);

    const invalid = bridge.evaluateSequence(['ㄅ', 'ㄩ', 'ㄍ', 'ㄧ']);
    expect(invalid.isValidSyllable).toBe(false);
    expect(invalid.isResonanceTriggered).toBe(false);
  });

  it('drives GameState progression: 24 trail runes -> Cloud Sea -> Sunrise -> Jade Peak & 41-symbol Awakening', () => {
    expect(RUNE_PLACEMENTS.length).toBe(24);
    const state = new GameState();

    // 1. 拾取前段石印並於風口觀雲石台拼出「雲海」
    for (const sym of ['ㄩ', 'ㄣ', 'ˊ', 'ㄏ', 'ㄞ', 'ˇ']) {
      expect(state.collectRune(sym)).toBe(true);
      state.appendSlotSymbol(sym);
    }
    const cloudRes = bridge.evaluateSequence(state.getSnapshot().pedestalSlots);
    const cloudOut = state.applyResonanceResult(cloudRes);
    expect(cloudOut.status).toBe('resonated');
    expect(state.getSnapshot().effects.fogCleared).toBe(true);

    // 2. 拾取後段石印拼出「日出」與「玉山」
    for (const sym of ['ㄖ', 'ˋ', 'ㄔ', 'ㄨ', 'ㄕ', 'ㄢ']) {
      state.collectRune(sym);
    }

    for (const sym of ['ㄖ', 'ˋ', 'ㄔ', 'ㄨ']) state.appendSlotSymbol(sym);
    state.applyResonanceResult(bridge.evaluateSequence(state.getSnapshot().pedestalSlots));
    expect(state.getSnapshot().effects.sunriseSummoned).toBe(true);

    for (const sym of ['ㄩ', 'ˋ', 'ㄕ', 'ㄢ']) state.appendSlotSymbol(sym);
    state.applyResonanceResult(bridge.evaluateSequence(state.getSnapshot().pedestalSlots));

    const finalSnap = state.getSnapshot();
    expect(finalSnap.effects.jadePeakAwakened).toBe(true);
    expect(finalSnap.allRunesAwakened).toBe(true);
    expect(finalSnap.collectedRunes.length).toBe(ALL_BOPOMOFO_SYMBOLS.length);
    expect(finalSnap.unlockedLoreIds).toContain('cloud_sea');
    expect(finalSnap.unlockedLoreIds).toContain('sunrise');
    expect(finalSnap.unlockedLoreIds).toContain('jade_peak');
  });

  it('maps all 41 Taiwan Daqian bopomofo hardware keys accurately without arrow-key collision', () => {
    expect(Object.keys(DAQIAN_CODE_MAP).length).toBe(ALL_BOPOMOFO_SYMBOLS.length);

    // 確認所有 41 個注音與聲調皆有對應的大千鍵位標籤
    for (const sym of ALL_BOPOMOFO_SYMBOLS) {
      expect(bopomofoToKeyLabel(sym), `Missing Daqian key for ${sym}`).not.toBe('');
    }

    // 確認方向鍵與 Enter/Space 絕不會被誤判為注音鍵
    expect(codeToBopomofo('ArrowUp')).toBeNull();
    expect(codeToBopomofo('ArrowDown')).toBeNull();
    expect(codeToBopomofo('ArrowLeft')).toBeNull();
    expect(codeToBopomofo('ArrowRight')).toBeNull();
    expect(codeToBopomofo('Enter')).toBeNull();
    expect(codeToBopomofo('Space')).toBeNull();

    // 模擬玩家在石台純用實體大千鍵盤盲打「玉山」(M 4 G 0) 與「雲海」(M P 6 C 9 3)
    const yushanKeys = ['KeyM', 'Digit4', 'KeyG', 'Digit0'].map((c) => codeToBopomofo(c)!);
    const yushanRes = bridge.evaluateSequence(yushanKeys);
    expect(yushanRes.isResonanceTriggered).toBe(true);
    expect(yushanRes.actionCode).toBe('AWAKEN_JADE_PEAK');

    const cloudKeys = ['KeyM', 'KeyP', 'Digit6', 'KeyC', 'Digit9', 'Digit3'].map(
      (c) => codeToBopomofo(c)!,
    );
    const cloudRes = bridge.evaluateSequence(cloudKeys);
    expect(cloudRes.isResonanceTriggered).toBe(true);
    expect(cloudRes.actionCode).toBe('CLEAR_FOG');
  });

  it('computes accurate compass headings, cardinal directions & anti-dizziness target alignment', () => {
    expect(Math.round(yawToCompassHeading(0))).toBe(0);
    expect(Math.round(yawToCompassHeading(-Math.PI / 2))).toBe(90);
    expect(Math.round(yawToCompassHeading(Math.PI))).toBe(180);
    expect(Math.round(yawToCompassHeading(Math.PI / 2))).toBe(270);

    expect(headingToCardinalZh(0)).toBe('北 N');
    expect(headingToCardinalZh(90)).toBe('東 E');
    expect(headingToCardinalZh(180)).toBe('南 S');
    expect(headingToCardinalZh(270)).toBe('西 W');

    expect(shortestAngleDeltaDeg(350, 10)).toBe(20);
    expect(shortestAngleDeltaDeg(10, 350)).toBe(-20);

    // 目標在正北方 (0, -200) -> 方位角 0°、targetYaw 0
    const northTarget = computeTargetBearing(0, 0, 0, -200);
    expect(Math.round(northTarget.bearingDeg)).toBe(0);
    expect(Math.round(northTarget.distanceMeters)).toBe(200);
    expect(Math.abs(northTarget.targetYawRad)).toBeLessThan(1e-6);

    // 目標在正東方 (100, 0) -> 方位角 90°
    const eastTarget = computeTargetBearing(0, 0, 100, 0);
    expect(Math.round(eastTarget.bearingDeg)).toBe(90);
    expect(Math.round(eastTarget.distanceMeters)).toBe(100);
  });
});
