#pragma once

#include <cstdint>
#include <string>

namespace spirits {

struct ResonanceResult {
    bool isValidSyllable = false;      // 是否為合法台灣國語注音拼音
    bool isResonanceTriggered = false; // 是否達成山靈印共鳴
    std::string matchedWord;           // 對應中文字詞 (如 "玉山", "雲海", "日出", "黑熊")
    std::string actionCode;            // 前端景致或生態互動指令碼
    std::string loreText;              // 台灣百岳地理生態與人文解說文本
};

using SpellResult = ResonanceResult;

struct TrailWaypoint {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
    std::string id;
};

} // namespace spirits
