#include "terrain_gen.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <numeric>
#include <random>

namespace spirits {

namespace {

constexpr float kPi = 3.14159265358979323846f;

struct ControlPoint {
    float x;
    float z;
    float heightRatio; // relative to maxHeight
};

// 玉山主稜登山步道控制點（南側登山口 -> 鐵杉霧林 -> 圓柏箭竹坡 -> 風口觀雲石台 -> 雲霧石階 -> 3,952m 玉山主峰印台）
constexpr std::array<ControlPoint, 8> kTrailControls = {{
    {  0.0f,  112.0f, 0.34f }, // 0: 登山口稜線 (spawn)
    {-16.0f,   82.0f, 0.42f }, // 1: 鐵杉霧林帶
    { -8.0f,   48.0f, 0.51f }, // 2: 千年紅檜轉折
    { 20.0f,   20.0f, 0.60f }, // 3: 玉山箭竹草坡
    { 10.0f,   -4.0f, 0.68f }, // 4: 風口「觀雲石台」(overlook pedestal)
    { -6.0f,  -22.0f, 0.77f }, // 5: 雲霧步道石階起點
    {-12.0f,  -40.0f, 0.86f }, // 6: 碎石坡峭壁折返
    {  0.0f,  -56.0f, 0.94f }, // 7: 3,952m 玉山「主峰印台」(summit pedestal)
}};

inline float fade(float t) {
    return t * t * t * (t * (t * 6.0f - 15.0f) + 10.0f);
}

inline float lerp(float a, float b, float t) {
    return a + t * (b - a);
}

inline float smoothstep(float edge0, float edge1, float x) {
    const float t = std::clamp((x - edge0) / (edge1 - edge0), 0.0f, 1.0f);
    return t * t * (3.0f - 2.0f * t);
}

inline float grad2(int hash, float x, float y) {
    switch (hash & 7) {
        case 0: return  x + y;
        case 1: return -x + y;
        case 2: return  x - y;
        case 3: return -x - y;
        case 4: return  x;
        case 5: return -x;
        case 6: return  y;
        default: return -y;
    }
}

} // namespace

TerrainGenerator::TerrainGenerator(int gridSize, float worldSize, float maxHeight, uint32_t seed)
    : gridSize_(std::max(16, gridSize)),
      worldSize_(std::max(32.0f, worldSize)),
      maxHeight_(std::max(10.0f, maxHeight)),
      seed_(seed) {
    initPermutation(seed_);
}

void TerrainGenerator::initPermutation(uint32_t seed) {
    std::array<int, 256> p{};
    std::iota(p.begin(), p.end(), 0);
    std::mt19937 rng(seed);
    std::shuffle(p.begin(), p.end(), rng);
    perm_.resize(512);
    for (int i = 0; i < 512; ++i) {
        perm_[i] = p[i & 255];
    }
}

float TerrainGenerator::gradNoise2D(float x, float y) const {
    const int xi = static_cast<int>(std::floor(x)) & 255;
    const int yi = static_cast<int>(std::floor(y)) & 255;
    const float xf = x - std::floor(x);
    const float yf = y - std::floor(y);
    const float u = fade(xf);
    const float v = fade(yf);

    const int aa = perm_[perm_[xi] + yi];
    const int ab = perm_[perm_[xi] + yi + 1];
    const int ba = perm_[perm_[xi + 1] + yi];
    const int bb = perm_[perm_[xi + 1] + yi + 1];

    const float x1 = lerp(grad2(aa, xf, yf), grad2(ba, xf - 1.0f, yf), u);
    const float x2 = lerp(grad2(ab, xf, yf - 1.0f), grad2(bb, xf - 1.0f, yf - 1.0f), u);
    return lerp(x1, x2, v);
}

float TerrainGenerator::fbm2D(float x, float y, int octaves, float lacunarity, float gain) const {
    float sum = 0.0f;
    float amp = 0.5f;
    float freq = 1.0f;
    float norm = 0.0f;
    for (int i = 0; i < octaves; ++i) {
        sum += amp * gradNoise2D(x * freq, y * freq);
        norm += amp;
        freq *= lacunarity;
        amp *= gain;
    }
    return norm > 0.0f ? (sum / norm) : 0.0f;
}

float TerrainGenerator::ridgedMultifractal2D(float x, float y, int octaves, float lacunarity, float gain) const {
    float sum = 0.0f;
    float amp = 0.55f;
    float freq = 1.0f;
    float weight = 1.0f;
    float norm = 0.0f;
    for (int i = 0; i < octaves; ++i) {
        float n = 1.0f - std::fabs(gradNoise2D(x * freq, y * freq));
        n = std::clamp(n, 0.0f, 1.0f);
        n = n * n * weight;
        weight = std::clamp(n * 1.8f, 0.25f, 1.0f);
        sum += n * amp;
        norm += amp;
        freq *= lacunarity;
        amp *= gain;
    }
    return norm > 0.0f ? (sum / norm) : 0.0f;
}

TerrainGenerator::TrailSample TerrainGenerator::sampleMainTrail(float worldX, float worldZ) const {
    float bestDistSq = 1e30f;
    float bestH = maxHeight_ * 0.35f;
    float bestT = 0.0f;

    const std::size_t segCount = kTrailControls.size() - 1;
    for (std::size_t i = 0; i < segCount; ++i) {
        const auto& a = kTrailControls[i];
        const auto& b = kTrailControls[i + 1];
        const float vx = b.x - a.x;
        const float vz = b.z - a.z;
        const float lenSq = vx * vx + vz * vz;
        float u = 0.0f;
        if (lenSq > 1e-5f) {
            u = ((worldX - a.x) * vx + (worldZ - a.z) * vz) / lenSq;
            u = std::clamp(u, 0.0f, 1.0f);
        }
        const float px = a.x + vx * u;
        const float pz = a.z + vz * u;
        const float dx = worldX - px;
        const float dz = worldZ - pz;
        const float distSq = dx * dx + dz * dz;
        if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestH = lerp(a.heightRatio, b.heightRatio, u) * maxHeight_;
            bestT = (static_cast<float>(i) + u) / static_cast<float>(segCount);
        }
    }
    return { std::sqrt(bestDistSq), bestH, bestT };
}

float TerrainGenerator::computeRawElevation(float worldX, float worldZ, float& outTrailMask) const {
    const float half = worldSize_ * 0.5f;
    const float nx = worldX / half; // [-1, 1]
    const float nz = worldZ / half; // [-1, 1]

    // 主峰玉山核心位於 (0, -56)，北偏中；東西兩側深谷下切以承載壯觀雲海
    const float peakX = 0.0f;
    const float peakZ = -56.0f;
    const float dPeak = std::hypot((worldX - peakX) / 96.0f, (worldZ - peakZ) / 115.0f);
    const float mainMass = std::exp(-dPeak * dPeak * 1.15f);

    // 副峰：玉山東峰與北峰遠景稜線
    const float dEast = std::hypot((worldX - 88.0f) / 68.0f, (worldZ + 68.0f) / 62.0f);
    const float eastPeak = 0.72f * std::exp(-dEast * dEast * 1.45f);

    const float dWest = std::hypot((worldX + 94.0f) / 66.0f, (worldZ + 44.0f) / 65.0f);
    const float westPeak = 0.65f * std::exp(-dWest * dWest * 1.4f);

    // 南側延伸主稜線，支撐登山步道由低海拔緩升至高海拔
    const float ridgeAxis = std::exp(-std::pow((worldX - std::sin(worldZ * 0.025f) * 14.0f) / 48.0f, 2.0f));
    const float southSlope = smoothstep(1.05f, -0.35f, nz) * 0.52f * ridgeAxis;

    // 結合 fBm + Ridged Multifractal 雕刻板岩稜線與碎石坡
    const float baseFbm = fbm2D(worldX * 0.011f + 3.1f, worldZ * 0.011f - 1.7f, 6, 2.05f, 0.5f);
    const float ridges = ridgedMultifractal2D(worldX * 0.015f - 2.3f, worldZ * 0.015f + 4.7f, 4, 2.15f, 0.48f);
    const float detail = fbm2D(worldX * 0.055f, worldZ * 0.055f, 3, 2.1f, 0.45f);

    float envelope = std::max({ mainMass, eastPeak, westPeak, southSlope });
    // 外緣平滑沉降，讓四周被雲海環繞
    const float radial = std::hypot(nx, nz);
    const float edgeFalloff = 1.0f - smoothstep(0.82f, 1.12f, radial);

    float h = maxHeight_ * (
        0.08f
        + envelope * (0.58f + 0.34f * ridges + 0.14f * baseFbm)
        + 0.045f * detail
    ) * (0.35f + 0.65f * edgeFalloff);

    // 雕刻玉山主稜登山步道，確保全程自然可攀登
    const TrailSample trail = sampleMainTrail(worldX, worldZ);
    const float trailCore = 1.0f - smoothstep(2.6f, 9.5f, trail.distance);
    const float trailVisual = 1.0f - smoothstep(1.6f, 4.2f, trail.distance);
    outTrailMask = trailVisual;
    h = lerp(h, trail.targetHeight, trailCore * 0.92f);

    // 整平「風口觀雲石台」(10, -4)
    const float dOverlook = std::hypot(worldX - 10.0f, worldZ + 4.0f);
    const float overlookFlat = 1.0f - smoothstep(4.5f, 10.5f, dOverlook);
    h = lerp(h, maxHeight_ * 0.68f, overlookFlat * 0.96f);
    outTrailMask = std::max(outTrailMask, 1.0f - smoothstep(3.5f, 6.5f, dOverlook));

    // 整平「3,952m 玉山主峰印台」(0, -56)
    const float dSummit = std::hypot(worldX - 0.0f, worldZ + 56.0f);
    const float summitFlat = 1.0f - smoothstep(5.5f, 12.5f, dSummit);
    h = lerp(h, maxHeight_ * 0.94f, summitFlat * 0.98f);
    outTrailMask = std::max(outTrailMask, 1.0f - smoothstep(4.5f, 8.0f, dSummit));

    return std::clamp(h, 1.0f, maxHeight_);
}

void TerrainGenerator::applyThermalSmoothing() {
    // 兩次輕量熱力斜率鬆弛，柔化不自然尖刺同時保留中央山脈峭壁稜線
    std::vector<float> next = heights_;
    const float talus = (worldSize_ / static_cast<float>(gridSize_ - 1)) * 1.15f;
    for (int iter = 0; iter < 2; ++iter) {
        for (int z = 1; z < gridSize_ - 1; ++z) {
            for (int x = 1; x < gridSize_ - 1; ++x) {
                const int idx = z * gridSize_ + x;
                const float h = heights_[idx];
                const float neighbors[4] = {
                    heights_[idx - 1],
                    heights_[idx + 1],
                    heights_[idx - gridSize_],
                    heights_[idx + gridSize_]
                };
                float diffSum = 0.0f;
                for (float nh : neighbors) {
                    const float d = h - nh;
                    if (std::fabs(d) > talus) {
                        diffSum += (d > 0.0f ? (d - talus) : (d + talus));
                    }
                }
                next[idx] = h - diffSum * 0.14f;
            }
        }
        heights_.swap(next);
    }
}

void TerrainGenerator::buildMeshBuffers() {
    const std::size_t vertCount = static_cast<std::size_t>(gridSize_) * static_cast<std::size_t>(gridSize_);
    vertices_.resize(vertCount * 3);
    normals_.resize(vertCount * 3);

    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);

    for (int z = 0; z < gridSize_; ++z) {
        for (int x = 0; x < gridSize_; ++x) {
            const std::size_t idx = static_cast<std::size_t>(z) * gridSize_ + x;
            const float wx = -half + static_cast<float>(x) * step;
            const float wz = -half + static_cast<float>(z) * step;
            vertices_[idx * 3 + 0] = wx;
            vertices_[idx * 3 + 1] = heights_[idx];
            vertices_[idx * 3 + 2] = wz;
        }
    }

    // 中心差分計算法線向量
    for (int z = 0; z < gridSize_; ++z) {
        for (int x = 0; x < gridSize_; ++x) {
            const int xm = std::max(0, x - 1);
            const int xp = std::min(gridSize_ - 1, x + 1);
            const int zm = std::max(0, z - 1);
            const int zp = std::min(gridSize_ - 1, z + 1);

            const float hL = heights_[z * gridSize_ + xm];
            const float hR = heights_[z * gridSize_ + xp];
            const float hD = heights_[zm * gridSize_ + x];
            const float hU = heights_[zp * gridSize_ + x];

            const float dx = static_cast<float>(xp - xm) * step;
            const float dz = static_cast<float>(zp - zm) * step;

            float nx = -(hR - hL) / dx;
            float ny = 1.0f;
            float nz = -(hU - hD) / dz;
            const float len = std::sqrt(nx * nx + ny * ny + nz * nz);
            if (len > 1e-6f) {
                nx /= len;
                ny /= len;
                nz /= len;
            }

            const std::size_t idx = static_cast<std::size_t>(z) * gridSize_ + x;
            normals_[idx * 3 + 0] = nx;
            normals_[idx * 3 + 1] = ny;
            normals_[idx * 3 + 2] = nz;
        }
    }

    // 建構逆時針 (CCW) 三角形索引（與 Three.js 正面朝上一致）
    const std::size_t quadCount = static_cast<std::size_t>(gridSize_ - 1) * static_cast<std::size_t>(gridSize_ - 1);
    indices_.clear();
    indices_.reserve(quadCount * 6);
    for (int z = 0; z < gridSize_ - 1; ++z) {
        for (int x = 0; x < gridSize_ - 1; ++x) {
            const uint32_t v00 = static_cast<uint32_t>(z * gridSize_ + x);
            const uint32_t v10 = static_cast<uint32_t>(z * gridSize_ + x + 1);
            const uint32_t v01 = static_cast<uint32_t>((z + 1) * gridSize_ + x);
            const uint32_t v11 = static_cast<uint32_t>((z + 1) * gridSize_ + x + 1);

            indices_.push_back(v00);
            indices_.push_back(v01);
            indices_.push_back(v10);

            indices_.push_back(v10);
            indices_.push_back(v01);
            indices_.push_back(v11);
        }
    }
}

void TerrainGenerator::generate() {
    const std::size_t vertCount = static_cast<std::size_t>(gridSize_) * static_cast<std::size_t>(gridSize_);
    heights_.resize(vertCount);
    trailMask_.resize(vertCount);

    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);

    for (int z = 0; z < gridSize_; ++z) {
        for (int x = 0; x < gridSize_; ++x) {
            const float wx = -half + static_cast<float>(x) * step;
            const float wz = -half + static_cast<float>(z) * step;
            float mask = 0.0f;
            const std::size_t idx = static_cast<std::size_t>(z) * gridSize_ + x;
            heights_[idx] = computeRawElevation(wx, wz, mask);
            trailMask_[idx] = mask;
        }
    }

    applyThermalSmoothing();
    buildMeshBuffers();
}

float TerrainGenerator::getHeightAt(float worldX, float worldZ) const {
    if (heights_.empty()) {
        return 0.0f;
    }
    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);

    const float gx = std::clamp((worldX + half) / step, 0.0f, static_cast<float>(gridSize_ - 1));
    const float gz = std::clamp((worldZ + half) / step, 0.0f, static_cast<float>(gridSize_ - 1));

    const int x0 = std::min(static_cast<int>(std::floor(gx)), gridSize_ - 2);
    const int z0 = std::min(static_cast<int>(std::floor(gz)), gridSize_ - 2);
    const float fx = gx - static_cast<float>(x0);
    const float fz = gz - static_cast<float>(z0);

    const float h00 = heights_[z0 * gridSize_ + x0];
    const float h10 = heights_[z0 * gridSize_ + x0 + 1];
    const float h01 = heights_[(z0 + 1) * gridSize_ + x0];
    const float h11 = heights_[(z0 + 1) * gridSize_ + x0 + 1];

    // 與 buildMeshBuffers 的三角形切分對角線 (v10 - v01) 完全吻合的重心座標內插
    if (fx + fz <= 1.0f) {
        return h00 + fx * (h10 - h00) + fz * (h01 - h00);
    }
    return h11 + (1.0f - fx) * (h01 - h11) + (1.0f - fz) * (h10 - h11);
}

float TerrainGenerator::getTrailWeightAt(float worldX, float worldZ) const {
    if (trailMask_.empty()) {
        return 0.0f;
    }
    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);
    const int x = std::clamp(static_cast<int>(std::round((worldX + half) / step)), 0, gridSize_ - 1);
    const int z = std::clamp(static_cast<int>(std::round((worldZ + half) / step)), 0, gridSize_ - 1);
    return trailMask_[z * gridSize_ + x];
}

std::vector<TrailWaypoint> TerrainGenerator::getWaypoints() const {
    auto makePoint = [this](float x, float z, const char* id) -> TrailWaypoint {
        return TrailWaypoint{ x, getHeightAt(x, z), z, id };
    };
    return {
        makePoint(  0.0f, 112.0f, "spawn"),
        makePoint(-16.0f,  82.0f, "hemlock_forest"),
        makePoint( -8.0f,  48.0f, "cypress_bend"),
        makePoint( 20.0f,  20.0f, "bamboo_slope"),
        makePoint( 10.0f,  -4.0f, "overlook_pedestal"),
        makePoint( -6.0f, -22.0f, "cloud_stairs_start"),
        makePoint(-12.0f, -40.0f, "scree_switchback"),
        makePoint(  0.0f, -56.0f, "summit_pedestal"),
    };
}

#ifdef __EMSCRIPTEN__
emscripten::val TerrainGenerator::getVerticesView() {
    return emscripten::val(emscripten::typed_memory_view(vertices_.size(), vertices_.data()));
}

emscripten::val TerrainGenerator::getNormalsView() {
    return emscripten::val(emscripten::typed_memory_view(normals_.size(), normals_.data()));
}

emscripten::val TerrainGenerator::getIndicesView() {
    return emscripten::val(emscripten::typed_memory_view(indices_.size(), indices_.data()));
}

emscripten::val TerrainGenerator::getTrailMaskView() {
    return emscripten::val(emscripten::typed_memory_view(trailMask_.size(), trailMask_.data()));
}
#endif

} // namespace spirits
