#pragma once

#include <cstdint>
#include <vector>
#include "shared_types.hpp"

#ifdef __EMSCRIPTEN__
#include <emscripten/val.h>
#endif

namespace spirits {

class TerrainGenerator {
public:
    TerrainGenerator(int gridSize, float worldSize, float maxHeight, uint32_t seed);

    void generate();

#ifdef __EMSCRIPTEN__
    // Zero-Copy 視圖：頂點 (x, y, z)、法線 (nx, ny, nz)、索引、步道/公路/溪谷遮罩
    emscripten::val getVerticesView();
    emscripten::val getNormalsView();
    emscripten::val getIndicesView();
    emscripten::val getTrailMaskView();
    emscripten::val getRoadMaskView();
    emscripten::val getRiverMaskView();
#endif

    // O(1) 網格三角形精確插值查詢任意世界座標 (x, z) 的海拔高度 y
    float getHeightAt(float worldX, float worldZ) const;

    // 查詢某點距離步道、高山車道或太魯閣溪谷的權重 (0.0 ~ 1.0)
    float getTrailWeightAt(float worldX, float worldZ) const;
    float getRoadWeightAt(float worldX, float worldZ) const;
    float getRiverWeightAt(float worldX, float worldZ) const;

    // 取得台灣山岳大走廊關鍵座標點（太魯閣峽谷、合歡山武嶺、雪山黑森林、玉山主峰）
    std::vector<TrailWaypoint> getWaypoints() const;

    int gridSize() const noexcept { return gridSize_; }
    float worldSize() const noexcept { return worldSize_; }
    float maxHeight() const noexcept { return maxHeight_; }

    const std::vector<float>& vertices() const noexcept { return vertices_; }
    const std::vector<float>& normals() const noexcept { return normals_; }
    const std::vector<uint32_t>& indices() const noexcept { return indices_; }
    const std::vector<float>& trailMask() const noexcept { return trailMask_; }
    const std::vector<float>& roadMask() const noexcept { return roadMask_; }
    const std::vector<float>& riverMask() const noexcept { return riverMask_; }

private:
    int gridSize_;
    float worldSize_;
    float maxHeight_;
    uint32_t seed_;

    std::vector<int> perm_;
    std::vector<float> heights_;
    std::vector<float> trailMask_;
    std::vector<float> roadMask_;
    std::vector<float> riverMask_;
    std::vector<float> vertices_;
    std::vector<float> normals_;
    std::vector<uint32_t> indices_;

    void initPermutation(uint32_t seed);
    float gradNoise2D(float x, float y) const;
    float fbm2D(float x, float y, int octaves, float lacunarity, float gain) const;
    float ridgedMultifractal2D(float x, float y, int octaves, float lacunarity, float gain) const;

    struct PathSample {
        float distance;
        float targetHeight;
        float t;
    };
    PathSample sampleCorridor(float worldX, float worldZ) const;
    PathSample sampleTarokoRiver(float worldX, float worldZ) const;
    float computeRawElevation(float worldX, float worldZ,
                              float& outTrailMask,
                              float& outRoadMask,
                              float& outRiverMask) const;
    void applyThermalSmoothing();
    void buildMeshBuffers();
};

} // namespace spirits
