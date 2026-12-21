#include <emscripten/bind.h>
#include "bopomofo_trie.hpp"
#include "shared_types.hpp"
#include "terrain_gen.hpp"

using namespace emscripten;
using namespace spirits;

EMSCRIPTEN_BINDINGS(spirits_core) {
    register_vector<std::string>("StringList");
    register_vector<TrailWaypoint>("WaypointList");

    value_object<TrailWaypoint>("TrailWaypoint")
        .field("x", &TrailWaypoint::x)
        .field("y", &TrailWaypoint::y)
        .field("z", &TrailWaypoint::z)
        .field("id", &TrailWaypoint::id);

    // 同時暴露正名欄位 isResonanceTriggered 與原規格相容欄位 isSpellTriggered
    value_object<ResonanceResult>("ResonanceResult")
        .field("isValidSyllable", &ResonanceResult::isValidSyllable)
        .field("isResonanceTriggered", &ResonanceResult::isResonanceTriggered)
        .field("isSpellTriggered", &ResonanceResult::isResonanceTriggered)
        .field("matchedWord", &ResonanceResult::matchedWord)
        .field("actionCode", &ResonanceResult::actionCode)
        .field("loreText", &ResonanceResult::loreText);

    class_<TerrainGenerator>("TerrainGenerator")
        .constructor<int, float, float, uint32_t>()
        .function("generate", &TerrainGenerator::generate)
        .function("getVerticesView", &TerrainGenerator::getVerticesView)
        .function("getNormalsView", &TerrainGenerator::getNormalsView)
        .function("getIndicesView", &TerrainGenerator::getIndicesView)
        .function("getTrailMaskView", &TerrainGenerator::getTrailMaskView)
        .function("getHeightAt", &TerrainGenerator::getHeightAt)
        .function("getTrailWeightAt", &TerrainGenerator::getTrailWeightAt)
        .function("getWaypoints", &TerrainGenerator::getWaypoints);

    class_<BopomofoEngine>("BopomofoEngine")
        .constructor<>()
        .function("evaluateSequence", &BopomofoEngine::evaluateSequence)
        .function("registerEntry", &BopomofoEngine::registerEntry)
        .function("isValidMandarinSyllable", &BopomofoEngine::isValidMandarinSyllable)
        .function("normalizeToSyllables", &BopomofoEngine::normalizeToSyllables)
        .function("entryCount", &BopomofoEngine::entryCount);
}
