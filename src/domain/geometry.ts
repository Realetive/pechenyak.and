import type { Poly, Pt } from './types';

export const SQRT2 = Math.SQRT2;
const EPS = 1e-9;

export function polygonArea(poly: Poly): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonPerimeter(poly: Poly): number {
  if (poly.length < 2) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
}

export function rectPoly(x: number, y: number, w: number, h: number): Poly {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

/** Квадрат size×size со срезанными углами. cut — катет среза. */
export function octagonPoly(cx: number, cy: number, size: number, cut: number): Poly {
  const h = size / 2;
  const c = Math.max(0, Math.min(cut, h - 0.001));
  return [
    { x: cx - h + c, y: cy - h },
    { x: cx + h - c, y: cy - h },
    { x: cx + h, y: cy - h + c },
    { x: cx + h, y: cy + h - c },
    { x: cx + h - c, y: cy + h },
    { x: cx - h + c, y: cy + h },
    { x: cx - h, y: cy + h - c },
    { x: cx - h, y: cy - h + c },
  ];
}

/** Квадрат, повёрнутый на 45°; half — половина диагонали. */
export function diamondPoly(cx: number, cy: number, half: number): Poly {
  return [
    { x: cx - half, y: cy },
    { x: cx, y: cy - half },
    { x: cx + half, y: cy },
    { x: cx, y: cy + half },
  ];
}

export function rotatePoly(poly: Poly, angle: number, cx: number, cy: number): Poly {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return poly.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  });
}

interface HalfPlane {
  inside: (p: Pt) => boolean;
  intersect: (a: Pt, b: Pt) => Pt;
}

function clipHalfPlane(poly: Poly, hp: HalfPlane): Poly {
  if (poly.length === 0) return poly;
  const out: Poly = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = hp.inside(cur);
    const prevIn = hp.inside(prev);
    if (curIn) {
      if (!prevIn) out.push(hp.intersect(prev, cur));
      out.push(cur);
    } else if (prevIn) {
      out.push(hp.intersect(prev, cur));
    }
  }
  return out;
}

function intersectX(a: Pt, b: Pt, x: number): Pt {
  const dx = b.x - a.x;
  if (Math.abs(dx) < EPS) return { x, y: a.y };
  const t = (x - a.x) / dx;
  return { x, y: a.y + (b.y - a.y) * t };
}

function intersectY(a: Pt, b: Pt, y: number): Pt {
  const dy = b.y - a.y;
  if (Math.abs(dy) < EPS) return { x: a.x, y };
  const t = (y - a.y) / dy;
  return { x: a.x + (b.x - a.x) * t, y };
}

/** Отсечение выпуклого многоугольника прямоугольником. */
export function clipPolyToRect(
  poly: Poly,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Poly {
  if (x2 <= x1 || y2 <= y1) return [];
  let out = poly;
  out = clipHalfPlane(out, {
    inside: (p) => p.x >= x1 - EPS,
    intersect: (a, b) => intersectX(a, b, x1),
  });
  out = clipHalfPlane(out, {
    inside: (p) => p.x <= x2 + EPS,
    intersect: (a, b) => intersectX(a, b, x2),
  });
  out = clipHalfPlane(out, {
    inside: (p) => p.y >= y1 - EPS,
    intersect: (a, b) => intersectY(a, b, y1),
  });
  out = clipHalfPlane(out, {
    inside: (p) => p.y <= y2 + EPS,
    intersect: (a, b) => intersectY(a, b, y2),
  });
  return out;
}

export function polyToPoints(poly: Poly): string {
  return poly.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
}

export function rectPath(x: number, y: number, w: number, h: number): string {
  return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
}

export function polygonPath(poly: Poly): string {
  if (poly.length === 0) return '';
  const parts = poly.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`);
  return `${parts.join(' ')} Z`;
}

export function ringPolygonPath(outer: Poly, inner: Poly): string {
  return `${polygonPath(outer)} ${polygonPath(inner)}`;
}

export function pointInPolygon(p: Pt, poly: Poly): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const pi = poly[i];
    const pj = poly[j];
    const crosses =
      pi.y > p.y !== pj.y > p.y &&
      p.x < ((pj.x - pi.x) * (p.y - pi.y)) / (pj.y - pi.y || 1e-12) + pi.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

export function ringPath(
  ox: number,
  oy: number,
  ow: number,
  oh: number,
  ix: number,
  iy: number,
  iw: number,
  ih: number,
): string {
  return `${rectPath(ox, oy, ow, oh)} ${rectPath(ix, iy, iw, ih)}`;
}
