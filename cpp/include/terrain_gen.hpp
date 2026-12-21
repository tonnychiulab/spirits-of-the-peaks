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
    // Zero-Copy 視圖：長度為 gridSize * gridSize * 3 的頂點陣列 (x, y, z)
    emscripten::val getVerticesView();
    // Zero-Copy 視圖：法線陣列 (nx, ny, nz)
    emscripten::val getNormalsView();
    // Zero-Copy 視圖：三角形索引陣列 (Uint32Array)
    emscripten::val getIndicesView();
    // Zero-Copy 視圖：登山步道權重遮罩 (0.0 ~ 1.0)
    emscripten::val getTrailMaskView();
#endif

    // O(1) 網格三角形精確插值查詢任意世界座標 (x, z) 的海拔高度 y
    float getHeightAt(float worldX, float worldZ) const;

    // 查詢某點距離玉山主稜步道的權重 (0.0 = 原生山林, 1.0 = 步道中心)
    float getTrailWeightAt(float worldX, float worldZ) const;

    // 取得玉山登山步道關鍵座標點（出生點、風口觀雲石台、雲霧石階、3952m 主峰印台）
    std::vector<TrailWaypoint> getWaypoints() const;

    int gridSize() const noexcept { return gridSize_; }
    float worldSize() const noexcept { return worldSize_; }
    float maxHeight() const noexcept { return maxHeight_; }

    const std::vector<float>& vertices() const noexcept { return vertices_; }
    const std::vector<float>& normals() const noexcept { return normals_; }
    const std::vector<uint32_t>& indices() const noexcept { return indices_; }
    const std::vector<float>& trailMask() const noexcept { return trailMask_; }

private:
    int gridSize_;
    float worldSize_;
    float maxHeight_;
    uint32_t seed_;

    std::vector<int> perm_;
    std::vector<float> heights_;
    std::vector<float> trailMask_;
    std::vector<float> vertices_;
    std::vector<float> normals_;
    std::vector<uint32_t> indices_;

    void initPermutation(uint32_t seed);
    float gradNoise2D(float x, float y) const;
    float fbm2D(float x, float y, int octaves, float lacunarity, float gain) const;
    float ridgedMultifractal2D(float x, float y, int octaves, float lacunarity, float gain) const;

    struct TrailSample {
        float distance;
        float targetHeight;
        float t;
    };
    TrailSample sampleMainTrail(float worldX, float worldZ) const;
    float computeRawElevation(float worldX, float worldZ, float& outTrailMask) const;
    void applyThermalSmoothing();
    void buildMeshBuffers();
};

} // namespace spirits
