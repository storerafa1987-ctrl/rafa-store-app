export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Critically damped spring matching maath easing.damp
 */
export function damp(current: number, target: number, smoothTime: number, dt: number): number {
  if (smoothTime <= 0.0001) return target;
  const omega = 2 / smoothTime;
  const x = omega * Math.min(dt, 0.05);
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  return lerp(target, current, exp);
}

export function cellHash(i: number, j: number, seed = 17): number {
  const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function computeLatticeDimensions(count: number): { cols: number; rows: number } {
  const n = Math.max(1, count);
  const cols = Math.max(1, Math.round(Math.sqrt(1.25 * n)));
  const rows = Math.ceil(n / cols);
  return { cols, rows };
}

export interface LensCellPose {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  width: number;
  heightFactor: number;
  opacity: number;
}

export function computeLensCellPose(
  u: number,
  v: number,
  Rs: number,
  cy: number,
): LensCellPose {
  const s0 = 0.3 * Rs;
  const ax = u * s0;
  const ay = v * s0 * 0.78;
  const d = Math.hypot(ax, ay);
  const theta = d / Rs;
  if (theta > 1.6) {
    return { visible: false, x: 0, y: 0, z: 0, width: 0, heightFactor: 1, opacity: 0 };
  }

  const s = theta < 1e-4 ? 1 : Math.sin(theta) / theta;
  const x = ax * s;
  const y = cy - ay * s;
  const k = Math.max(0, Math.cos(theta)) / s;
  const ux = d < 1e-4 ? 0 : ax / d;
  const uy = d < 1e-4 ? 0 : ay / d;
  const width = 0.86 * s0 * s * (1 - (1 - k) * ux * ux);
  const heightFactor = s * (1 - (1 - k) * uy * uy);
  const opacity = clamp((1.5 - theta) / 0.32, 0, 1);
  const z = Math.cos(Math.min(theta, 1.57)) * Rs;

  return {
    visible: opacity > 0.003,
    x,
    y,
    z,
    width,
    heightFactor,
    opacity,
  };
}

export function computeGridSpacing(vw: number, vh: number): {
  sp: number;
  rowSp: number;
  slotWidth: number;
} {
  const sp = vw < 700 ? vw / 2.25 : vw < 1100 ? vw / 3.4 : vw / 4.3;
  const rowSp = Math.max(0.28 * vh, 0.72 * sp);
  const slotWidth = 0.78 * sp;
  return { sp, rowSp, slotWidth };
}
