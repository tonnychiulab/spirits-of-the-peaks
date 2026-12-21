/**
 * 台灣標準大千注音鍵盤（Daqian Layout）完整 41 鍵硬體鍵位 (KeyboardEvent.code) 映射。
 * 採用硬體鍵位映射，玩家無論系統處於英文或中文輸入法皆可直接盲打注音，完全免切換 IME！
 */
export interface DaqianKeyInfo {
  symbol: string;
  keyLabel: string;
}

export const DAQIAN_CODE_MAP: Readonly<Record<string, DaqianKeyInfo>> = {
  // 數字列
  Digit1: { symbol: 'ㄅ', keyLabel: '1' },
  Digit2: { symbol: 'ㄉ', keyLabel: '2' },
  Digit3: { symbol: 'ˇ', keyLabel: '3' },
  Digit4: { symbol: 'ˋ', keyLabel: '4' },
  Digit5: { symbol: 'ㄓ', keyLabel: '5' },
  Digit6: { symbol: 'ˊ', keyLabel: '6' },
  Digit7: { symbol: '˙', keyLabel: '7' },
  Digit8: { symbol: 'ㄚ', keyLabel: '8' },
  Digit9: { symbol: 'ㄞ', keyLabel: '9' },
  Digit0: { symbol: 'ㄢ', keyLabel: '0' },
  Minus: { symbol: 'ㄦ', keyLabel: '-' },

  // 上排 QWERTY
  KeyQ: { symbol: 'ㄆ', keyLabel: 'Q' },
  KeyW: { symbol: 'ㄊ', keyLabel: 'W' },
  KeyE: { symbol: 'ㄍ', keyLabel: 'E' },
  KeyR: { symbol: 'ㄐ', keyLabel: 'R' },
  KeyT: { symbol: 'ㄔ', keyLabel: 'T' },
  KeyY: { symbol: 'ㄗ', keyLabel: 'Y' },
  KeyU: { symbol: 'ㄧ', keyLabel: 'U' },
  KeyI: { symbol: 'ㄛ', keyLabel: 'I' },
  KeyO: { symbol: 'ㄟ', keyLabel: 'O' },
  KeyP: { symbol: 'ㄣ', keyLabel: 'P' },

  // 中排 ASDF
  KeyA: { symbol: 'ㄇ', keyLabel: 'A' },
  KeyS: { symbol: 'ㄋ', keyLabel: 'S' },
  KeyD: { symbol: 'ㄎ', keyLabel: 'D' },
  KeyF: { symbol: 'ㄑ', keyLabel: 'F' },
  KeyG: { symbol: 'ㄕ', keyLabel: 'G' },
  KeyH: { symbol: 'ㄘ', keyLabel: 'H' },
  KeyJ: { symbol: 'ㄨ', keyLabel: 'J' },
  KeyK: { symbol: 'ㄜ', keyLabel: 'K' },
  KeyL: { symbol: 'ㄠ', keyLabel: 'L' },
  Semicolon: { symbol: 'ㄤ', keyLabel: ';' },

  // 下排 ZXCV
  KeyZ: { symbol: 'ㄈ', keyLabel: 'Z' },
  KeyX: { symbol: 'ㄌ', keyLabel: 'X' },
  KeyC: { symbol: 'ㄏ', keyLabel: 'C' },
  KeyV: { symbol: 'ㄒ', keyLabel: 'V' },
  KeyB: { symbol: 'ㄖ', keyLabel: 'B' },
  KeyN: { symbol: 'ㄙ', keyLabel: 'N' },
  KeyM: { symbol: 'ㄩ', keyLabel: 'M' },
  Comma: { symbol: 'ㄝ', keyLabel: ',' },
  Period: { symbol: 'ㄡ', keyLabel: '.' },
  Slash: { symbol: 'ㄥ', keyLabel: '/' },
};

const SYMBOL_TO_KEY_LABEL: Map<string, string> = new Map(
  Object.values(DAQIAN_CODE_MAP).map((info) => [info.symbol, info.keyLabel]),
);

/** 將硬體鍵位代碼 (e.code) 轉換為台灣注音符號，非大千注音鍵回傳 null */
export function codeToBopomofo(code: string): string | null {
  return DAQIAN_CODE_MAP[code]?.symbol ?? null;
}

/** 取得某個注音符號對應的標準大千鍵盤按鍵提示（供「鍵位提示開關」開啟時顯示） */
export function bopomofoToKeyLabel(symbol: string): string {
  return SYMBOL_TO_KEY_LABEL.get(symbol) ?? '';
}
