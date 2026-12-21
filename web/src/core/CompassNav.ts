/**
 * 百岳指北針與目標方位純數學模組（北半球台灣座標系：-Z 為正北 0°、+X 為正東 90°）。
 */

export function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** 將 PlayerController 的 yaw（0 面向 -Z 正北）轉換為順時針羅盤方位角 0°~359° */
export function yawToCompassHeading(yawRad: number): number {
  return normalizeDegrees((-yawRad * 180) / Math.PI);
}

/** 計算兩個方位角之間的最短有號夾角 [-180, +180]（正值代表目標在右側） */
export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  let diff = normalizeDegrees(toDeg) - normalizeDegrees(fromDeg);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
}

/** 將 0°~360° 方位角轉為台灣登山常用 8 方位名稱 */
export function headingToCardinalZh(deg: number): string {
  const dirs = ['北 N', '東北 NE', '東 E', '東南 SE', '南 S', '西南 SW', '西 W', '西北 NW'];
  const idx = Math.round(normalizeDegrees(deg) / 45) % 8;
  return dirs[idx];
}

export interface TargetBearing {
  bearingDeg: number;
  distanceMeters: number;
  targetYawRad: number;
}

/** 計算由 (fromX, fromZ) 指向 (toX, toZ) 的羅盤方位角、水平距離與對應的平滑對正 yaw */
export function computeTargetBearing(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): TargetBearing {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const distanceMeters = Math.hypot(dx, dz);
  // forward = (-sin(yaw), 0, -cos(yaw)) => yaw = atan2(-dx, -dz)
  const targetYawRad = Math.atan2(-dx, -dz);
  const bearingDeg = yawToCompassHeading(targetYawRad);
  return { bearingDeg, distanceMeters, targetYawRad };
}
