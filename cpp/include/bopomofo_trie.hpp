#pragma once

#include <memory>
#include <string>
#include <unordered_map>
#include <vector>
#include "shared_types.hpp"

namespace spirits {

class BopomofoEngine {
public:
    BopomofoEngine();

    // 輸入注音符號序列 (同時支援音節陣列如 {"ㄩˋ", "ㄕㄢ"} 與單符陣列如 {"ㄩ", "ˋ", "ㄕ", "ㄢ"})
    ResonanceResult evaluateSequence(const std::vector<std::string>& bopomofoTokens) const;

    // 動態註冊新的台灣百岳生態詞條（供前端資料表匯入，擴充物種免重編 Wasm）
    void registerEntry(const std::vector<std::string>& syllables,
                       const std::string& matchedWord,
                       const std::string& actionCode,
                       const std::string& loreText);

    // 驗證單一音節字串是否符合台灣國語標準拼音規則
    bool isValidMandarinSyllable(const std::string& syllableUtf8) const;

    // 將單符或混合輸入正規化切分為標準音節陣列（供石台介面即時預覽音節）
    std::vector<std::string> normalizeToSyllables(const std::vector<std::string>& bopomofoTokens) const;

    // 回傳目前詞庫已註冊詞條總數
    std::size_t entryCount() const noexcept { return entryCount_; }

private:
    struct SyllableTrieNode {
        std::unordered_map<char32_t, std::unique_ptr<SyllableTrieNode>> children;
        bool isTerminal = false;
    };

    struct ResonanceEntry {
        std::string matchedWord;
        std::string actionCode;
        std::string loreText;
    };

    struct ResonanceTrieNode {
        std::unordered_map<std::string, std::unique_ptr<ResonanceTrieNode>> children;
        bool isEntry = false;
        ResonanceEntry entry;
    };

    std::unique_ptr<SyllableTrieNode> syllableRoot_;
    std::unique_ptr<ResonanceTrieNode> resonanceRoot_;
    std::size_t entryCount_ = 0;

    void buildMandarinSyllableTrie();
    void insertBaseSyllable(const std::u32string& base);
    void buildCoreMountainEntries();

    bool checkSyllableCodepoints(const std::u32string& codepoints) const;
    static std::u32string utf8ToU32(const std::string& utf8);
    static std::string u32ToUtf8(const std::u32string& u32);
};

} // namespace spirits
