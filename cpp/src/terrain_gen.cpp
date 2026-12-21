#include "terrain_gen.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <numeric>
#include <random>

namespace spirits {

namespace {

struct ControlPoint {
    float x;
    float z;
    float heightRatio; // relative to maxHeight
};

// v2.0 台灣山岳大走廊（680m 四段式連續中央山脈）：
// 0~3: 太魯閣立霧溪峽谷盤山車道 -> 4~6: 合歡山武嶺稜線公路 (台14甲致敬)
// -> 7~8: 雪山冷杉黑森林步道 -> 9~10: 玉山風口碎石坡與 3,952m 主峰印台
constexpr std::array<ControlPoint, 11> kCorridorControls = {{
    {  22.0f,  265.0f, 0.16f }, // 0: 太魯閣峽谷起點車道 (spawn)
    {  18.0f,  208.0f, 0.21f }, // 1: 太魯閣大理石峭壁彎道
    { -12.0f,  156.0f, 0.29f }, // 2: 立霧溪大橋上坡
    { -44.0f,  106.0f, 0.39f }, // 3: 衝出峽谷・合歡山公路入口
    {  10.0f,   58.0f, 0.49f }, // 4: 合歡山台14甲雲海大彎
    {  46.0f,   12.0f, 0.58f }, // 5: 箭竹草坡稜線直道
    {  18.0f,  -26.0f, 0.66f }, // 6: 合歡山武嶺 3,275m・觀雲石台 (overlook_pedestal)
    { -20.0f,  -72.0f, 0.72f }, // 7: 雪山冷杉黑森林入口 (cloud_stairs_start)
    { -34.0f, -124.0f, 0.79f }, // 8: 雪山黑森林幽徑穿出
    { -12.0f, -166.0f, 0.87f }, // 9: 玉山風口碎石折返 (scree_switchback)
    {   0.0f, -205.0f, 0.94f }, // 10: 玉山主峰 3,952m・主峰印台 (summit_pedestal)
}};

// 太魯閣立霧溪峽谷河道中心線（於南段深切峭壁谷底奔騰）
constexpr std::array<ControlPoint, 6> kRiverControls = {{
    { -26.0f,  320.0f, 0.055f },
    { -22.0f,  245.0f, 0.065f },
    { -34.0f,  182.0f, 0.080f },
    { -10.0f,  132.0f, 0.095f },
    {  34.0f,   95.0f, 0.110f },
    {  95.0f,   72.0f, 0.125f },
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

template <std::size_t N>
void samplePolyline(const std::array<ControlPoint, N>& pts,
                    float worldX,
                    float worldZ,
                    float maxHeight,
                    float& outDist,
                    float& outTargetH,
                    float& outT) {
    float bestDistSq = 1e30f;
    float bestH = maxHeight * pts[0].heightRatio;
    float bestT = 0.0f;

    const std::size_t segCount = N - 1;
    for (std::size_t i = 0; i < segCount; ++i) {
        const auto& a = pts[i];
        const auto& b = pts[i + 1];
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
            bestH = lerp(a.heightRatio, b.heightRatio, u) * maxHeight;
            bestT = (static_cast<float>(i) + u) / static_cast<float>(segCount);
        }
    }
    outDist = std::sqrt(bestDistSq);
    outTargetH = bestH;
    outT = bestT;
}

} // namespace

TerrainGenerator::TerrainGenerator(int gridSize, float worldSize, float maxHeight, uint32_t seed)
    : gridSize_(std::max(16, gridSize)),
      worldSize_(std::max(64.0f, worldSize)),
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
        weight = std::clamp(n * 1.85f, 0.25f, 1.0f);
        sum += n * amp;
        norm += amp;
        freq *= lacunarity;
        amp *= gain;
    }
    return norm > 0.0f ? (sum / norm) : 0.0f;
}

TerrainGenerator::PathSample TerrainGenerator::sampleCorridor(float worldX, float worldZ) const {
    PathSample s{};
    samplePolyline(kCorridorControls, worldX, worldZ, maxHeight_, s.distance, s.targetHeight, s.t);
    return s;
}

TerrainGenerator::PathSample TerrainGenerator::sampleTarokoRiver(float worldX, float worldZ) const {
    PathSample s{};
    samplePolyline(kRiverControls, worldX, worldZ, maxHeight_, s.distance, s.targetHeight, s.t);
    return s;
}

float TerrainGenerator::computeRawElevation(float worldX,
                                            float worldZ,
                                            float& outTrailMask,
                                            float& outRoadMask,
                                            float& outRiverMask) const {
    const float half = worldSize_ * 0.5f;
    const float nx = worldX / half;
    const float nz = worldZ / half;

    // 1. 台灣中央山脈與百岳四大宏偉山塊包絡
    // 玉山主峰巨嶺 (0, -205)
    const float dYushan = std::hypot((worldX - 0.0f) / 145.0f, (worldZ + 205.0f) / 145.0f);
    const float yushanMass = std::exp(-dYushan * dYushan * 1.05f);

    // 玉山東峰與北峰遠景群峰
    const float dEastPeak = std::hypot((worldX - 185.0f) / 115.0f, (worldZ + 170.0f) / 110.0f);
    const float eastPeak = 0.78f * std::exp(-dEastPeak * dEastPeak * 1.25f);

    const float dWestPeak = std::hypot((worldX + 195.0f) / 115.0f, (worldZ + 145.0f) / 120.0f);
    const float westPeak = 0.74f * std::exp(-dWestPeak * dWestPeak * 1.25f);

    // 雪山冷杉黑森林高地 (-28, -95)
    const float dXueshan = std::hypot((worldX + 30.0f) / 130.0f, (worldZ + 95.0f) / 115.0f);
    const float xueshanMass = 0.80f * std::exp(-dXueshan * dXueshan * 1.15f);

    // 合歡山稜線主脊 (15, 20)
    const float dHehuan = std::hypot((worldX - 18.0f) / 125.0f, (worldZ - 15.0f) / 115.0f);
    const float hehuanMass = 0.68f * std::exp(-dHehuan * dHehuan * 1.15f);

    // 太魯閣鬼斧神工高聳峽谷雙壁（南段東西兩側拔地而起的雄偉山壁）
    const float tarokoZone = smoothstep(75.0f, 160.0f, worldZ);
    const float gorgeWallWest = tarokoZone * 0.62f * std::exp(-std::pow((worldX + 95.0f) / 72.0f, 2.0f));
    const float gorgeWallEast = tarokoZone * 0.64f * std::exp(-std::pow((worldX - 102.0f) / 76.0f, 2.0f));

    // 2. 多八度 fBm + Ridged Multifractal 雕刻峭壁稜線與大理石峽谷岩紋
    const float baseFbm = fbm2D(worldX * 0.0065f + 3.1f, worldZ * 0.0065f - 1.7f, 6, 2.05f, 0.5f);
    const float ridges = ridgedMultifractal2D(worldX * 0.0095f - 2.3f, worldZ * 0.0095f + 4.7f, 4, 2.15f, 0.48f);
    const float detail = fbm2D(worldX * 0.038f, worldZ * 0.038f, 3, 2.1f, 0.45f);

    const float envelope = std::max({
        yushanMass, eastPeak, westPeak, xueshanMass, hehuanMass, gorgeWallWest, gorgeWallEast
    });
    const float radial = std::hypot(nx, nz);
    const float edgeFalloff = 1.0f - smoothstep(0.84f, 1.14f, radial);

    float h = maxHeight_ * (
        0.07f
        + envelope * (0.58f + 0.34f * ridges + 0.14f * baseFbm)
        + 0.035f * detail
    ) * (0.38f + 0.62f * edgeFalloff);

    // 3. 雕刻太魯閣立霧溪鬼斧神工深切峽谷（V/U 型河谷）
    const PathSample river = sampleTarokoRiver(worldX, worldZ);
    const float riverBed = 1.0f - smoothstep(10.0f, 26.0f, river.distance);
    const float canyonCut = 1.0f - smoothstep(16.0f, 52.0f, river.distance);
    outRiverMask = riverBed;
    h = lerp(h, river.targetHeight, canyonCut * 0.88f);
    h = lerp(h, river.targetHeight * 0.72f, riverBed * 0.95f);

    // 4. 雕刻四段式台灣山岳大走廊（前段為寬敞高山柏油公路，後段為雪山黑森林與玉山碎石步道）
    const PathSample corridor = sampleCorridor(worldX, worldZ);
    // t <= 0.62 為「太魯閣峽谷車道 -> 合歡山武嶺公路」（寬敞柏油雙線車道）
    const float isHighwaySection = 1.0f - smoothstep(0.58f, 0.64f, corridor.t);
    const float roadHalfWidth = lerp(3.4f, 5.4f, isHighwaySection);
    const float roadShoulder = lerp(11.0f, 15.5f, isHighwaySection);

    const float corridorCore = 1.0f - smoothstep(roadHalfWidth, roadShoulder, corridor.distance);
    h = lerp(h, corridor.targetHeight, corridorCore * 0.94f);

    outRoadMask = isHighwaySection * (1.0f - smoothstep(3.6f, 5.6f, corridor.distance));
    outTrailMask = (1.0f - isHighwaySection) * (1.0f - smoothstep(2.2f, 4.6f, corridor.distance));

    // 5. 整平「合歡山武嶺 3,275m・觀雲石台」(18, -26)
    const float dOverlook = std::hypot(worldX - 18.0f, worldZ + 26.0f);
    const float overlookFlat = 1.0f - smoothstep(6.5f, 14.0f, dOverlook);
    h = lerp(h, maxHeight_ * 0.66f, overlookFlat * 0.96f);
    outRoadMask = std::max(outRoadMask, 1.0f - smoothstep(5.0f, 9.0f, dOverlook));

    // 6. 整平「玉山主峰 3,952m・主峰印台」(0, -205)
    const float dSummit = std::hypot(worldX - 0.0f, worldZ + 205.0f);
    const float summitFlat = 1.0f - smoothstep(7.0f, 16.0f, dSummit);
    h = lerp(h, maxHeight_ * 0.94f, summitFlat * 0.98f);
    outTrailMask = std::max(outTrailMask, 1.0f - smoothstep(5.5f, 9.5f, dSummit));

    return std::clamp(h, 1.0f, maxHeight_);
}

void TerrainGenerator::applyThermalSmoothing() {
    std::vector<float> next = heights_;
    const float talus = (worldSize_ / static_cast<float>(gridSize_ - 1)) * 1.25f;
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
                next[idx] = h - diffSum * 0.13f;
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
    roadMask_.resize(vertCount);
    riverMask_.resize(vertCount);

    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);

    for (int z = 0; z < gridSize_; ++z) {
        for (int x = 0; x < gridSize_; ++x) {
            const float wx = -half + static_cast<float>(x) * step;
            const float wz = -half + static_cast<float>(z) * step;
            float tMask = 0.0f;
            float rMask = 0.0f;
            float wMask = 0.0f;
            const std::size_t idx = static_cast<std::size_t>(z) * gridSize_ + x;
            heights_[idx] = computeRawElevation(wx, wz, tMask, rMask, wMask);
            trailMask_[idx] = tMask;
            roadMask_[idx] = rMask;
            riverMask_[idx] = wMask;
        }
    }

    applyThermalSmoothing();
    buildMeshBuffers();
}

float TerrainGenerator::getHeightAt(float worldX, float worldZ) const {
    if (heights_.empty()) return 0.0f;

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

    if (fx + fz <= 1.0f) {
        return h00 + fx * (h10 - h00) + fz * (h01 - h00);
    }
    return h11 + (1.0f - fx) * (h01 - h11) + (1.0f - fz) * (h10 - h11);
}

float TerrainGenerator::getTrailWeightAt(float worldX, float worldZ) const {
    if (trailMask_.empty()) return 0.0f;
    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);
    const int x = std::clamp(static_cast<int>(std::round((worldX + half) / step)), 0, gridSize_ - 1);
    const int z = std::clamp(static_cast<int>(std::round((worldZ + half) / step)), 0, gridSize_ - 1);
    return trailMask_[z * gridSize_ + x];
}

float TerrainGenerator::getRoadWeightAt(float worldX, float worldZ) const {
    if (roadMask_.empty()) return 0.0f;
    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);
    const int x = std::clamp(static_cast<int>(std::round((worldX + half) / step)), 0, gridSize_ - 1);
    const int z = std::clamp(static_cast<int>(std::round((worldZ + half) / step)), 0, gridSize_ - 1);
    return roadMask_[z * gridSize_ + x];
}

float TerrainGenerator::getRiverWeightAt(float worldX, float worldZ) const {
    if (riverMask_.empty()) return 0.0f;
    const float half = worldSize_ * 0.5f;
    const float step = worldSize_ / static_cast<float>(gridSize_ - 1);
    const int x = std::clamp(static_cast<int>(std::round((worldX + half) / step)), 0, gridSize_ - 1);
    const int z = std::clamp(static_cast<int>(std::round((worldZ + half) / step)), 0, gridSize_ - 1);
    return riverMask_[z * gridSize_ + x];
}

std::vector<TrailWaypoint> TerrainGenerator::getWaypoints() const {
    auto makePoint = [this](float x, float z, const char* id) -> TrailWaypoint {
        return TrailWaypoint{ x, getHeightAt(x, z), z, id };
    };
    return {
        makePoint( 22.0f,  265.0f, "spawn"),
        makePoint( 18.0f,  208.0f, "taroko_gorge"),
        makePoint(-12.0f,  156.0f, "liwu_river_bend"),
        makePoint(-44.0f,  106.0f, "hehuan_highway_entry"),
        makePoint( 10.0f,   58.0f, "hehuan_cloud_curve"),
        makePoint( 46.0f,   12.0f, "hehuan_bamboo_ridge"),
        makePoint( 18.0f,  -26.0f, "overlook_pedestal"),
        makePoint(-20.0f,  -72.0f, "xueshan_black_forest"),
        makePoint(-34.0f, -124.0f, "cloud_stairs_start"),
        makePoint(-12.0f, -166.0f, "scree_switchback"),
        makePoint(  0.0f, -205.0f, "summit_pedestal"),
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

emscripten::val TerrainGenerator::getRoadMaskView() {
    return emscripten::val(emscripten::typed_memory_view(roadMask_.size(), roadMask_.data()));
}

emscripten::val TerrainGenerator::getRiverMaskView() {
    return emscripten::val(emscripten::typed_memory_view(riverMask_.size(), riverMask_.data()));
}
#endif

} // namespace spirits
