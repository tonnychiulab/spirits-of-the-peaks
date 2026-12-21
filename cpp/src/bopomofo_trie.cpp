#include "bopomofo_trie.hpp"

#include <algorithm>
#include <array>

namespace spirits {

namespace {

enum class SymbolKind {
    Unknown,
    Initial, // 聲母 ㄅ~ㄙ
    Medial,  // 介音 ㄧ ㄨ ㄩ
    Final,   // 韻母 ㄚ~ㄦ
    Tone,    // 聲調 ˊ ˇ ˋ ˙ ˉ
};

bool isInitial(char32_t cp) {
    return cp >= U'\u3105' && cp <= U'\u3119'; // ㄅ ~ ㄙ
}

bool isMedial(char32_t cp) {
    return cp == U'\u3127' || cp == U'\u3128' || cp == U'\u3129'; // ㄧ ㄨ ㄩ
}

bool isFinal(char32_t cp) {
    return (cp >= U'\u311A' && cp <= U'\u3126'); // ㄚ ~ ㄦ
}

char32_t normalizeToneChar(char32_t cp) {
    switch (cp) {
        case U'\u02C9': // ˉ 陰平
        case U'\u02CA': // ˊ 陽平
        case U'\u02C7': // ˇ 上聲
        case U'\u02CB': // ˋ 去聲
        case U'\u02D9': // ˙ 輕聲
            return cp;
        case U'\u00B4': // ´ 常見鍵盤誤打陽平
            return U'\u02CA';
        case U'`':      // ` 常見鍵盤誤打去聲
            return U'\u02CB';
        default:
            return 0;
    }
}

SymbolKind classifySymbol(char32_t cp) {
    if (isInitial(cp)) return SymbolKind::Initial;
    if (isMedial(cp)) return SymbolKind::Medial;
    if (isFinal(cp)) return SymbolKind::Final;
    if (normalizeToneChar(cp) != 0) return SymbolKind::Tone;
    return SymbolKind::Unknown;
}

bool isWhitespace(char32_t cp) {
    return cp == U' ' || cp == U'\t' || cp == U'\n' || cp == U'\r' || cp == U'\u3000';
}

// 正規化單一音節：將輕聲 ˙ 統一置於尾端以便 Trie 查詢，移除顯式一聲 ˉ
std::u32string canonicalizeSyllable(const std::u32string& raw) {
    std::u32string body;
    char32_t tone = 0;
    for (char32_t cp : raw) {
        if (isWhitespace(cp)) continue;
        const char32_t nt = normalizeToneChar(cp);
        if (nt != 0) {
            if (nt != U'\u02C9') { // 陰平(一聲)在標準注音無調號
                tone = nt;
            }
        } else {
            body.push_back(cp);
        }
    }
    if (tone != 0) {
        body.push_back(tone);
    }
    return body;
}

} // namespace

BopomofoEngine::BopomofoEngine()
    : syllableRoot_(std::make_unique<SyllableTrieNode>()),
      resonanceRoot_(std::make_unique<ResonanceTrieNode>()) {
    buildMandarinSyllableTrie();
    buildCoreMountainEntries();
}

std::u32string BopomofoEngine::utf8ToU32(const std::string& utf8) {
    std::u32string out;
    const std::size_t n = utf8.size();
    std::size_t i = 0;
    while (i < n) {
        const unsigned char c = static_cast<unsigned char>(utf8[i]);
        if (c < 0x80) {
            out.push_back(static_cast<char32_t>(c));
            i += 1;
        } else if ((c & 0xE0) == 0xC0 && i + 1 < n) {
            char32_t cp = (static_cast<char32_t>(c & 0x1F) << 6)
                        | (static_cast<char32_t>(static_cast<unsigned char>(utf8[i + 1]) & 0x3F));
            out.push_back(cp);
            i += 2;
        } else if ((c & 0xF0) == 0xE0 && i + 2 < n) {
            char32_t cp = (static_cast<char32_t>(c & 0x0F) << 12)
                        | (static_cast<char32_t>(static_cast<unsigned char>(utf8[i + 1]) & 0x3F) << 6)
                        | (static_cast<char32_t>(static_cast<unsigned char>(utf8[i + 2]) & 0x3F));
            out.push_back(cp);
            i += 3;
        } else if ((c & 0xF8) == 0xF0 && i + 3 < n) {
            char32_t cp = (static_cast<char32_t>(c & 0x07) << 18)
                        | (static_cast<char32_t>(static_cast<unsigned char>(utf8[i + 1]) & 0x3F) << 12)
                        | (static_cast<char32_t>(static_cast<unsigned char>(utf8[i + 2]) & 0x3F) << 6)
                        | (static_cast<char32_t>(static_cast<unsigned char>(utf8[i + 3]) & 0x3F));
            out.push_back(cp);
            i += 4;
        } else {
            i += 1;
        }
    }
    return out;
}

std::string BopomofoEngine::u32ToUtf8(const std::u32string& u32) {
    std::string out;
    out.reserve(u32.size() * 3);
    for (char32_t cp : u32) {
        if (cp < 0x80) {
            out.push_back(static_cast<char>(cp));
        } else if (cp < 0x800) {
            out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else if (cp < 0x10000) {
            out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else {
            out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
    }
    return out;
}

void BopomofoEngine::insertBaseSyllable(const std::u32string& base) {
    SyllableTrieNode* node = syllableRoot_.get();
    for (char32_t cp : base) {
        auto& next = node->children[cp];
        if (!next) {
            next = std::make_unique<SyllableTrieNode>();
        }
        node = next.get();
    }
    node->isTerminal = true;
}

void BopomofoEngine::buildMandarinSyllableTrie() {
    auto addGroup = [this](const std::u32string& initials, const std::vector<std::u32string>& rimes) {
        for (char32_t init : initials) {
            for (const auto& rime : rimes) {
                std::u32string s;
                if (init != 0) s.push_back(init);
                s += rime;
                insertBaseSyllable(s);
            }
        }
    };

    // 1. 零聲母合法音節（含單韻、單介音與結合韻）
    addGroup(std::u32string(1, 0), {
        U"ㄚ", U"ㄛ", U"ㄜ", U"ㄝ", U"ㄞ", U"ㄟ", U"ㄠ", U"ㄡ", U"ㄢ", U"ㄣ", U"ㄤ", U"ㄥ", U"ㄦ",
        U"ㄧ", U"ㄧㄚ", U"ㄧㄛ", U"ㄧㄝ", U"ㄧㄞ", U"ㄧㄠ", U"ㄧㄡ", U"ㄧㄢ", U"ㄧㄣ", U"ㄧㄤ", U"ㄧㄥ",
        U"ㄨ", U"ㄨㄚ", U"ㄨㄛ", U"ㄨㄞ", U"ㄨㄟ", U"ㄨㄢ", U"ㄨㄣ", U"ㄨㄤ", U"ㄨㄥ",
        U"ㄩ", U"ㄩㄝ", U"ㄩㄢ", U"ㄩㄣ", U"ㄩㄥ"
    });

    // 2. 唇音 ㄅ ㄆ ㄇ（不拼 ㄩ 系，不拼 ㄨㄚ/ㄨㄛ 等合口結合韻）
    addGroup(U"ㄅㄆㄇ", {
        U"ㄚ", U"ㄛ", U"ㄞ", U"ㄟ", U"ㄠ", U"ㄢ", U"ㄣ", U"ㄤ", U"ㄥ",
        U"ㄧ", U"ㄧㄝ", U"ㄧㄠ", U"ㄧㄢ", U"ㄧㄣ", U"ㄧㄥ",
        U"ㄨ"
    });
    addGroup(U"ㄆㄇ", { U"ㄡ" });
    addGroup(U"ㄇ", { U"ㄜ", U"ㄧㄡ" });

    // 3. 唇齒音 ㄈ（不拼 ㄧ/ㄩ 系）
    addGroup(U"ㄈ", {
        U"ㄚ", U"ㄛ", U"ㄟ", U"ㄡ", U"ㄢ", U"ㄣ", U"ㄤ", U"ㄥ", U"ㄨ"
    });

    // 4. 舌尖音 ㄉ ㄊ（不拼 ㄩ 系）
    addGroup(U"ㄉㄊ", {
        U"ㄚ", U"ㄜ", U"ㄞ", U"ㄠ", U"ㄡ", U"ㄢ", U"ㄤ", U"ㄥ",
        U"ㄧ", U"ㄧㄝ", U"ㄧㄠ", U"ㄧㄢ", U"ㄧㄥ",
        U"ㄨ", U"ㄨㄛ", U"ㄨㄟ", U"ㄨㄢ", U"ㄨㄣ", U"ㄨㄥ"
    });
    addGroup(U"ㄉ", { U"ㄟ", U"ㄧㄡ", U"ㄧㄚ" });

    // 5. 舌尖鼻/邊音 ㄋ ㄌ（可拼開口、ㄧ、ㄨ、ㄩ 四系）
    addGroup(U"ㄋㄌ", {
        U"ㄚ", U"ㄜ", U"ㄞ", U"ㄟ", U"ㄠ", U"ㄡ", U"ㄢ", U"ㄤ", U"ㄥ",
        U"ㄧ", U"ㄧㄝ", U"ㄧㄠ", U"ㄧㄡ", U"ㄧㄢ", U"ㄧㄣ", U"ㄧㄤ", U"ㄧㄥ",
        U"ㄨ", U"ㄨㄛ", U"ㄨㄢ", U"ㄨㄣ", U"ㄨㄥ",
        U"ㄩ", U"ㄩㄝ"
    });
    addGroup(U"ㄋ", { U"ㄣ" });
    addGroup(U"ㄌ", { U"ㄛ", U"ㄧㄚ", U"ㄩㄢ" });

    // 6. 舌根音 ㄍ ㄎ ㄏ（僅拼開口與 ㄨ 系，嚴格排除 ㄧ/ㄩ 系）
    addGroup(U"ㄍㄎㄏ", {
        U"ㄚ", U"ㄜ", U"ㄞ", U"ㄟ", U"ㄠ", U"ㄡ", U"ㄢ", U"ㄣ", U"ㄤ", U"ㄥ",
        U"ㄨ", U"ㄨㄚ", U"ㄨㄛ", U"ㄨㄞ", U"ㄨㄟ", U"ㄨㄢ", U"ㄨㄣ", U"ㄨㄤ", U"ㄨㄥ"
    });

    // 7. 舌面音 ㄐ ㄑ ㄒ（僅拼 ㄧ 與 ㄩ 系，嚴格排除開口與 ㄨ 系）
    addGroup(U"ㄐㄑㄒ", {
        U"ㄧ", U"ㄧㄚ", U"ㄧㄝ", U"ㄧㄠ", U"ㄧㄡ", U"ㄧㄢ", U"ㄧㄣ", U"ㄧㄤ", U"ㄧㄥ",
        U"ㄩ", U"ㄩㄝ", U"ㄩㄢ", U"ㄩㄣ", U"ㄩㄥ"
    });

    // 8. 翹舌音 ㄓ ㄔ ㄕ ㄖ（含空韻獨立成音節，僅拼開口與 ㄨ 系）
    addGroup(U"ㄓㄔㄕㄖ", {
        U"", U"ㄜ", U"ㄠ", U"ㄡ", U"ㄢ", U"ㄣ", U"ㄤ", U"ㄥ",
        U"ㄨ", U"ㄨㄛ", U"ㄨㄟ", U"ㄨㄢ", U"ㄨㄣ", U"ㄨㄥ"
    });
    addGroup(U"ㄓㄔㄕ", { U"ㄚ", U"ㄞ", U"ㄨㄚ", U"ㄨㄞ", U"ㄨㄤ" });
    addGroup(U"ㄓㄕ", { U"ㄟ" });

    // 9. 平舌音 ㄗ ㄘ ㄙ（含空韻獨立成音節，僅拼開口與 ㄨ 系）
    addGroup(U"ㄗㄘㄙ", {
        U"", U"ㄚ", U"ㄜ", U"ㄞ", U"ㄠ", U"ㄡ", U"ㄢ", U"ㄣ", U"ㄤ", U"ㄥ",
        U"ㄨ", U"ㄨㄛ", U"ㄨㄟ", U"ㄨㄢ", U"ㄨㄣ", U"ㄨㄥ"
    });
    addGroup(U"ㄗ", { U"ㄟ" });
}

void BopomofoEngine::registerEntry(const std::vector<std::string>& syllables,
                                   const std::string& matchedWord,
                                   const std::string& actionCode,
                                   const std::string& loreText) {
    if (syllables.empty()) return;

    ResonanceTrieNode* node = resonanceRoot_.get();
    for (const auto& rawSyl : syllables) {
        const std::string canonical = u32ToUtf8(canonicalizeSyllable(utf8ToU32(rawSyl)));
        if (canonical.empty()) return;
        auto& next = node->children[canonical];
        if (!next) {
            next = std::make_unique<ResonanceTrieNode>();
        }
        node = next.get();
    }
    if (!node->isEntry) {
        ++entryCount_;
    }
    node->isEntry = true;
    node->entry = ResonanceEntry{ matchedWord, actionCode, loreText };
}

void BopomofoEngine::buildCoreMountainEntries() {
    // 核心主線三大地景共鳴（C++ 內建保證原生測試與最小核心獨立可用；完整 27 組玉山生態誌另由前端資料表動態註冊）
    registerEntry(
        { "ㄩㄣˊ", "ㄏㄞˇ" },
        "雲海",
        "CLEAR_FOG",
        "【山岳地景・玉山雲海】台灣中央山脈與玉山山脈受季風與地形抬升影響，午後常在海拔 2,000 至 3,200 公尺間匯聚壯闊雲瀑。雲霧散開之際，通往主峰的板岩石階便在稜線上緩緩浮現。"
    );
    registerEntry(
        { "ㄖˋ", "ㄔㄨ" },
        "日出",
        "SUMMON_SUNRISE",
        "【山岳地景・中央山脈晨曦】佇立海拔近四千公尺的玉山稜線東望太平洋，第一道金橘色曙光躍過中央山脈，將群峰板岩與滿谷雲海染成溫潤霞光。"
    );
    registerEntry(
        { "ㄩˋ", "ㄕㄢ" },
        "玉山",
        "AWAKEN_JADE_PEAK",
        "【山岳地景・玉山主峰 3,952m】東北亞第一高峰，海拔 3,952 公尺。布農族稱之為 Pattonkan（石英閃耀之山），鄒族稱之為 Tungpu。冬季峰頂積雪如玉，孕育從霧林到高山寒原的完整台灣垂直生態帶。"
    );
    registerEntry(
        { "ㄏㄟ", "ㄒㄩㄥˊ" },
        "台灣黑熊",
        "LORE_FAUNA_BEAR",
        "【山林獸類・台灣黑熊】台灣唯一原生熊類，胸前有著辨識度極高的白色 V 字斑紋。性情謹慎、多活動於中海拔闊葉與針闊混合林，是台灣山林健康生態系的重要指標。"
    );
    registerEntry(
        { "ㄉㄧˋ", "ㄓˋ" },
        "台灣帝雉",
        "LORE_BIRD_MIKADO",
        "【玉山飛羽・台灣帝雉】學名黑長尾雉，台灣特有種，常於海拔 2,000 至 3,200 公尺的迷霧針葉林與玉山箭竹坡優雅漫步，被譽為「迷霧中的王者」，也是新台幣千元鈔票背面的主角。"
    );
    registerEntry(
        { "ㄕㄣˊ", "ㄇㄨˋ" },
        "千年神木",
        "LORE_FLORA_SACRED_TREE",
        "【高山植物・千年紅檜神木】台灣霧林帶孕育的紅檜與台灣扁柏歷經數千年風雨雷擊，枝幹蒼勁挺拔，根系緊緊守護著高山水土，見證島嶼數十個世紀的四季更迭。"
    );
}

bool BopomofoEngine::checkSyllableCodepoints(const std::u32string& codepoints) const {
    const std::u32string canonical = canonicalizeSyllable(codepoints);
    if (canonical.empty()) return false;

    std::u32string base = canonical;
    if (normalizeToneChar(base.back()) != 0) {
        base.pop_back();
    }
    if (base.empty()) return false;

    const SyllableTrieNode* node = syllableRoot_.get();
    for (char32_t cp : base) {
        auto it = node->children.find(cp);
        if (it == node->children.end()) {
            return false;
        }
        node = it->second.get();
    }
    return node->isTerminal;
}

bool BopomofoEngine::isValidMandarinSyllable(const std::string& syllableUtf8) const {
    return checkSyllableCodepoints(utf8ToU32(syllableUtf8));
}

std::vector<std::string> BopomofoEngine::normalizeToSyllables(const std::vector<std::string>& bopomofoTokens) const {
    std::vector<std::string> syllables;
    if (bopomofoTokens.empty()) return syllables;

    // 判斷是否全部為單一注音符號（單符輸入模式，例如 {"ㄩ", "ˋ", "ㄕ", "ㄢ"}）
    // 或混合了多字音節字串（例如 {"ㄩˋ", "ㄕㄢ"}）
    std::vector<std::u32string> cleanedTokens;
    cleanedTokens.reserve(bopomofoTokens.size());
    bool allSingleSymbol = true;

    for (const auto& tok : bopomofoTokens) {
        std::u32string u32 = utf8ToU32(tok);
        std::u32string trimmed;
        for (char32_t cp : u32) {
            if (!isWhitespace(cp)) {
                trimmed.push_back(cp);
            }
        }
        if (trimmed.empty()) continue;
        if (trimmed.size() > 1) {
            allSingleSymbol = false;
        }
        cleanedTokens.push_back(std::move(trimmed));
    }

    if (cleanedTokens.empty()) return syllables;

    // 若呼叫端已明確以音節為單位傳入（例如 {"ㄩˋ", "ㄕㄢ"} 或 {"ㄕㄢ", "ㄐㄧㄠ", "ㄩˊ"}），
    // 直接正規化每個 token（若單一 token 是多個單字黏合則同樣交給 FSA 切分）
    if (!allSingleSymbol) {
        for (const auto& tok : cleanedTokens) {
            const std::u32string canon = canonicalizeSyllable(tok);
            if (!canon.empty()) {
                syllables.push_back(u32ToUtf8(canon));
            }
        }
        return syllables;
    }

    // 單符序列有限狀態機（Phonotactic FSA）自動切分台灣國語音節（陰平一聲自動識別免調號）
    std::u32string cur;
    bool hasInitial = false;
    bool hasMedial = false;
    bool hasFinal = false;

    auto flushCurrent = [&]() {
        if (!cur.empty()) {
            const std::u32string canon = canonicalizeSyllable(cur);
            if (!canon.empty()) {
                syllables.push_back(u32ToUtf8(canon));
            }
            cur.clear();
            hasInitial = false;
            hasMedial = false;
            hasFinal = false;
        }
    };

    for (const auto& tok : cleanedTokens) {
        const char32_t cp = tok[0];
        const SymbolKind kind = classifySymbol(cp);

        if (kind == SymbolKind::Tone) {
            const char32_t nt = normalizeToneChar(cp);
            if (cur.empty()) {
                // 獨立調號或前置輕聲：暫保留讓驗證器偵測或附著
                cur.push_back(nt);
            } else {
                cur.push_back(nt);
                flushCurrent();
            }
            continue;
        }

        if (kind == SymbolKind::Initial) {
            if (!cur.empty()) {
                flushCurrent();
            }
            cur.push_back(cp);
            hasInitial = true;
            continue;
        }

        if (kind == SymbolKind::Medial) {
            // 已有介音或已有韻母時，新介音必為下一個零聲母音節開頭（例如 ㄧ + ㄧㄝˋ、ㄐㄧㄣ + ㄧˋ）
            if (hasMedial || hasFinal) {
                flushCurrent();
            }
            cur.push_back(cp);
            hasMedial = true;
            continue;
        }

        if (kind == SymbolKind::Final) {
            if (hasFinal) {
                flushCurrent();
            }
            cur.push_back(cp);
            hasFinal = true;
            continue;
        }

        // 未知非注音符號：歸入當前音節以讓合法性驗證明確回報 false
        cur.push_back(cp);
    }
    flushCurrent();
    return syllables;
}

ResonanceResult BopomofoEngine::evaluateSequence(const std::vector<std::string>& bopomofoTokens) const {
    ResonanceResult result;
    const std::vector<std::string> syllables = normalizeToSyllables(bopomofoTokens);
    if (syllables.empty()) {
        return result;
    }

    // 1. 先驗證每一個音節皆符合標準台灣國語聲韻拼合規則
    for (const auto& syl : syllables) {
        if (!isValidMandarinSyllable(syl)) {
            result.isValidSyllable = false;
            result.isResonanceTriggered = false;
            return result;
        }
    }
    result.isValidSyllable = true;

    // 2. 查詢第二層山靈印詞庫字典樹 (Trie)
    const ResonanceTrieNode* node = resonanceRoot_.get();
    for (const auto& syl : syllables) {
        auto it = node->children.find(syl);
        if (it == node->children.end()) {
            return result;
        }
        node = it->second.get();
    }

    if (node->isEntry) {
        result.isResonanceTriggered = true;
        result.matchedWord = node->entry.matchedWord;
        result.actionCode = node->entry.actionCode;
        result.loreText = node->entry.loreText;
    }
    return result;
}

} // namespace spirits
