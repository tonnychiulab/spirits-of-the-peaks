#include <cassert>
#include <cmath>
#include <iostream>
#include <string>
#include <vector>
#include "bopomofo_trie.hpp"
#include "terrain_gen.hpp"

using namespace spirits;

namespace {

void testTerrainGenerator() {
    constexpr int kGrid = 129;
    constexpr float kWorld = 680.0f;
    constexpr float kMaxH = 148.0f;
    TerrainGenerator gen(kGrid, kWorld, kMaxH, 3952u);
    gen.generate();

    assert(gen.vertices().size() == static_cast<std::size_t>(kGrid * kGrid * 3));
    assert(gen.normals().size() == static_cast<std::size_t>(kGrid * kGrid * 3));
    assert(gen.indices().size() == static_cast<std::size_t>((kGrid - 1) * (kGrid - 1) * 6));
    assert(gen.roadMask().size() == static_cast<std::size_t>(kGrid * kGrid));
    assert(gen.riverMask().size() == static_cast<std::size_t>(kGrid * kGrid));

    // 驗證所有法線皆為合法單位向量且無 NaN
    for (std::size_t i = 0; i < gen.normals().size(); i += 3) {
        const float nx = gen.normals()[i];
        const float ny = gen.normals()[i + 1];
        const float nz = gen.normals()[i + 2];
        const float len = std::sqrt(nx * nx + ny * ny + nz * nz);
        assert(std::isfinite(len) && std::fabs(len - 1.0f) < 1e-3f);
        assert(ny > 0.0f);
    }

    // 驗證四段式台灣山岳大走廊高度單調上升：玉山主峰 > 雪山黑森林 > 合歡山武嶺 > 太魯閣起點 > 立霧溪河床
    const float hRiver = gen.getHeightAt(-24.0f, 240.0f);
    const float hSpawn = gen.getHeightAt(22.0f, 265.0f);
    const float hWuling = gen.getHeightAt(18.0f, -26.0f);
    const float hXueshan = gen.getHeightAt(-20.0f, -72.0f);
    const float hSummit = gen.getHeightAt(0.0f, -205.0f);
    assert(hSpawn > hRiver);
    assert(hWuling > hSpawn);
    assert(hXueshan > hWuling);
    assert(hSummit > hXueshan);
    assert(hSummit > kMaxH * 0.85f);

    // 驗證合歡山公路遮罩與太魯閣溪流遮罩生效
    assert(gen.getRoadWeightAt(10.0f, 58.0f) > 0.5f);
    assert(gen.getRiverWeightAt(-24.0f, 240.0f) > 0.5f);

    // 驗證越界座標安全夾制且無 NaN
    const float hOut = gen.getHeightAt(9999.0f, -9999.0f);
    assert(std::isfinite(hOut) && hOut >= 0.0f && hOut <= kMaxH);

    // 驗證 waypoints
    const auto waypoints = gen.getWaypoints();
    assert(waypoints.size() == 11);
    assert(waypoints.front().id == "spawn");
    assert(waypoints.back().id == "summit_pedestal");

    std::cout << "[PASS] TerrainGenerator Corridor (river=" << hRiver
              << ", spawn=" << hSpawn
              << ", wuling=" << hWuling
              << ", xueshan=" << hXueshan
              << ", summit=" << hSummit << ")\n";
}

void testBopomofoEngine() {
    BopomofoEngine engine;

    // 1. SDD Milestone 1 驗收：音節陣列 {"ㄩˋ", "ㄕㄢ"} -> "玉山"
    {
        auto r = engine.evaluateSequence({ "ㄩˋ", "ㄕㄢ" });
        assert(r.isValidSyllable);
        assert(r.isResonanceTriggered);
        assert(r.matchedWord == "玉山");
        assert(r.actionCode == "AWAKEN_JADE_PEAK");
        assert(!r.loreText.empty());
    }

    // 2. 單符序列相容測試：{"ㄩ", "ˋ", "ㄕ", "ㄢ"} -> "玉山"（一聲免調號）
    {
        auto r = engine.evaluateSequence({ "ㄩ", "ˋ", "ㄕ", "ㄢ" });
        assert(r.isValidSyllable);
        assert(r.isResonanceTriggered);
        assert(r.matchedWord == "玉山");
        assert(r.actionCode == "AWAKEN_JADE_PEAK");
    }

    // 3. 主線「雲海」與「日出」
    {
        auto cloud = engine.evaluateSequence({ "ㄩ", "ㄣ", "ˊ", "ㄏ", "ㄞ", "ˇ" });
        assert(cloud.isValidSyllable && cloud.isResonanceTriggered);
        assert(cloud.matchedWord == "雲海");
        assert(cloud.actionCode == "CLEAR_FOG");

        auto sun = engine.evaluateSequence({ "ㄖ", "ˋ", "ㄔ", "ㄨ" });
        assert(sun.isValidSyllable && sun.isResonanceTriggered);
        assert(sun.matchedWord == "日出");
        assert(sun.actionCode == "SUMMON_SUNRISE");
    }

    // 4. 非法台灣國語音節攔截測試
    {
        assert(!engine.isValidMandarinSyllable("ㄅㄩ"));
        assert(!engine.isValidMandarinSyllable("ㄍㄧ"));
        assert(!engine.isValidMandarinSyllable("ㄒㄨ"));
        assert(engine.isValidMandarinSyllable("ㄖˋ"));
        assert(engine.isValidMandarinSyllable("ㄒㄩㄥˊ"));

        auto bad = engine.evaluateSequence({ "ㄅㄩ", "ㄍㄧ" });
        assert(!bad.isValidSyllable);
        assert(!bad.isResonanceTriggered);
    }

    // 5. 合法國語音節但非詞庫詞彙
    {
        auto validNonSpell = engine.evaluateSequence({ "ㄅㄚ", "ㄇㄚ" });
        assert(validNonSpell.isValidSyllable);
        assert(!validNonSpell.isResonanceTriggered);
    }

    // 6. 動態資料驅動註冊測試（驗證三字詞如台灣山椒魚與百步蛇免重編 Wasm 擴充）
    {
        engine.registerEntry(
            { "ㄕㄢ", "ㄐㄧㄠ", "ㄩˊ" },
            "台灣山椒魚",
            "LORE_AMPHIBIAN_SALAMANDER",
            "冰河孑遺兩棲精靈"
        );
        engine.registerEntry(
            { "ㄅㄞˇ", "ㄅㄨˋ", "ㄕㄜˊ" },
            "百步蛇",
            "LORE_REPTILE_HUNDRED_PACER",
            "台灣山林原生蛇類"
        );

        auto sal = engine.evaluateSequence({ "ㄕ", "ㄢ", "ㄐ", "ㄧ", "ㄠ", "ㄩ", "ˊ" });
        assert(sal.isValidSyllable && sal.isResonanceTriggered);
        assert(sal.matchedWord == "台灣山椒魚");

        auto snake = engine.evaluateSequence({ "ㄅ", "ㄞ", "ˇ", "ㄅ", "ㄨ", "ˋ", "ㄕ", "ㄜ", "ˊ" });
        assert(snake.isValidSyllable && snake.isResonanceTriggered);
        assert(snake.matchedWord == "百步蛇");
    }

    std::cout << "[PASS] BopomofoEngine (entries=" << engine.entryCount() << ")\n";
}

} // namespace

int main() {
    testTerrainGenerator();
    testBopomofoEngine();
    std::cout << "[ALL C++ CORE TESTS PASSED]\n";
    return 0;
}
