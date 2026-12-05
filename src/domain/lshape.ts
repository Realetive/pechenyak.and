import { pointInPolygon } from './geometry';
import type { NotchCorner, Poly, Pt } from './types';

/**
 * Контур L-образного ковра: прямоугольник W×L с прямоугольным вырезом
 * в одном углу. d — внутренний отступ (для поля/карандаша/полосы).
 */
export function lPolygon(
  W: number,
  L: number,
  corner: NotchCorner,
  nw: number,
  nh: number,
  d = 0,
): Poly {
  switch (corner) {
    case 'br':
      return [
        { x: d, y: d },
        { x: W - d, y: d },
        { x: W - d, y: L - nh - d },
        { x: W - nw - d, y: L - nh - d },
        { x: W - nw - d, y: L - d },
        { x: d, y: L - d },
      ];
    case 'tr':
      return [
        { x: d, y: d },
        { x: W - nw - d, y: d },
        { x: W - nw - d, y: nh + d },
        { x: W - d, y: nh + d },
        { x: W - d, y: L - d },
        { x: d, y: L - d },
      ];
    case 'bl':
      return [
        { x: d, y: d },
        { x: W - d, y: d },
        { x: W - d, y: L - d },
        { x: nw + d, y: L - d },
        { x: nw + d, y: L - nh - d },
        { x: d, y: L - nh - d },
      ];
    case 'tl':
      return [
        { x: nw + d, y: d },
        { x: W - d, y: d },
        { x: W - d, y: L - d },
        { x: d, y: L - d },
        { x: d, y: nh + d },
        { x: nw + d, y: nh + d },
      ];
  }
}

export function lIsValid(
  W: number,
  L: number,
  nw: number,
  nh: number,
  d: number,
): boolean {
  if (!(W > 0 && L > 0 && nw > 0 && nh > 0)) return false;
  if (d < 0) return false;
  if (W - 2 * d <= 0 || L - 2 * d <= 0) return false;
  return nw < W - 2 * d - 1e-6 && nh < L - 2 * d - 1e-6;
}

export interface LEdge {
  a: Pt;
  b: Pt;
  horizontal: boolean;
  inward: Pt;
}

/** Рёбра контура с внутренней нормалью (для полос бордюра). */
export function lEdges(poly: Poly): LEdge[] {
  const edges: LEdge[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const candidates = [
      { x: -dy / len, y: dx / len },
      { x: dy / len, y: -dx / len },
    ];
    const inward =
      candidates.find((n) =>
        pointInPolygon({ x: mid.x + n.x * 0.5, y: mid.y + n.y * 0.5 }, poly),
      ) ?? candidates[0];
    edges.push({ a, b, horizontal: Math.abs(dy) < 1e-6, inward });
  }
  return edges;
}
