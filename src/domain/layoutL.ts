import * as polygonClipping from 'polygon-clipping';
import type { MultiPolygon, Polygon as PCPolygon, Ring } from 'polygon-clipping';
import { OCTAGON_PYATACHOK } from './catalog';
import {
  SQRT2,
  clipPolyToRect,
  diamondPoly,
  octagonPoly,
  polygonArea,
  polygonPerimeter,
  ringPolygonPath,
  rotatePoly,
} from './geometry';
import { lEdges, lIsValid, lPolygon } from './lshape';
import type {
  Areas,
  BorderInfo,
  Counts,
  FieldInfo,
  LayoutResult,
  Params,
  Piece,
  Poly,
} from './types';

const ANGLE = Math.PI / 4;
const PENCIL_PIECE_CM = 20;
const MIN_PIECE_AREA = 0.02;

interface Clipper {
  intersection: (
    geom: PCPolygon | MultiPolygon,
    ...geoms: Array<PCPolygon | MultiPolygon>
  ) => MultiPolygon;
}

// У пакета типы объявляют named export, а ESM-сборка отдаёт default-объект.
const clipper: Clipper =
  (polygonClipping as unknown as { default?: Clipper }).default ??
  (polygonClipping as unknown as Clipper);

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function octagonColor(i: number, j: number, params: Params): string {
  const p = params.palette;
  switch (params.colorPattern) {
    case 'solid':
      return p.octagonA;
    case 'checker':
      return mod(i + j, 2) === 0 ? p.octagonA : p.octagonB;
    case 'diagonal':
      return mod(i + j, 4) < 2 ? p.octagonA : p.octagonB;
  }
}

function toGeom(poly: Poly): PCPolygon {
  const ring: Ring = poly.map((p) => [p.x, p.y]);
  return [ring];
}

function fromMulti(mp: MultiPolygon): Poly[] {
  return mp
    .map((polygon) => {
      const ring = polygon[0];
      return ring ? ring.map(([x, y]) => ({ x, y })) : [];
    })
    .filter((ring) => ring.length >= 3);
}

function intersectWith(poly: Poly, clip: Poly): Poly[] {
  try {
    return fromMulti(clipper.intersection(toGeom(poly), toGeom(clip)));
  } catch {
    return [];
  }
}

function polygonMaterialArea(poly: Poly, allowance: number): number {
  if (allowance <= 0) return polygonArea(poly);
  return (
    polygonArea(poly) +
    polygonPerimeter(poly) * allowance +
    Math.PI * allowance * allowance
  );
}

function emptyField(mode: Params['layout']): FieldInfo {
  return {
    mode,
    clipped: true,
    cols: 0,
    rows: 0,
    octagonSide: 0,
    cut: 0,
    pitch: 0,
    fieldWidth: 0,
    fieldHeight: 0,
    octagonsFull: 0,
    octagonsCut: 0,
    pyatachoksFull: 0,
    pyatachoksCut: 0,
  };
}

function emptyBorder(): BorderInfo {
  return {
    enabled: false,
    nominalWidth: 0,
    actualX: 0,
    actualY: 0,
    bandWidthX: 0,
    bandWidthY: 0,
    diamondSideX: 0,
    diamondSideY: 0,
    diamondsFull: 0,
    diamondsCut: 0,
    trianglesFull: 0,
    trianglesCut: 0,
    pencilLinearCm: 0,
    pencilPieces: 0,
    pencilArea: 0,
  };
}

export function computeLShape(params: Params): LayoutResult {
  const warnings: string[] = [];
  const pieces: Piece[] = [];
  const pencilPaths: string[] = [];

  const W = Number(params.width);
  const L = Number(params.length);
  const Wg = params.octagon;
  const gap = Math.max(0, Number(params.gap) || 0);
  const allowance = Math.max(0, Number(params.allowance) || 0);
  const bRaw = Number(params.pyatachok);
  const corner = params.notch.corner;
  const nw = Math.max(0, Number(params.notch.width) || 0);
  const nh = Math.max(0, Number(params.notch.height) || 0);

  const zeroAreas: Areas = {
    carpet: 0,
    allowance: 0,
    material: 0,
    field: 0,
    border: 0,
    pieces: 0,
    seams: 0,
    withWaste: 0,
  };
  const zeroCounts: Counts = {
    octagons: 0,
    pyatachoks: 0,
    borderDiamonds: 0,
    borderTriangles: 0,
    cornerDiamonds: 0,
    pencilPieces: 0,
  };

  const fail = (error: string): LayoutResult => ({
    params,
    outline: [],
    pieces: [],
    pencilPaths: [],
    field: emptyField(params.layout),
    border: emptyBorder(),
    areas: zeroAreas,
    counts: zeroCounts,
    warnings,
    error,
  });

  if (!Number.isFinite(W) || !Number.isFinite(L) || W <= 0 || L <= 0) {
    return fail('Укажите ширину и длину ковра больше нуля.');
  }
  if (!Number.isFinite(bRaw) || bRaw <= 0) {
    return fail('Укажите размер пятачка больше нуля.');
  }
  if (W < Wg || L < Wg) {
    return fail(`Ковёр меньше октагона ${Wg}×${Wg} см.`);
  }
  if (!lIsValid(W, L, nw, nh, 0)) {
    return fail(
      `Вырез ${nw.toFixed(0)}×${nh.toFixed(0)} см не помещается в ковёр ${W}×${L} см.`,
    );
  }

  const b = Math.min(bRaw, Wg * 0.85);
  if (b < bRaw - 1e-6) {
    warnings.push(`Пятачок уменьшен до ${b.toFixed(1)} см: он не может быть больше 85% октагона.`);
  }
  const c = Math.min(b / SQRT2, Wg / 2 - 0.001);
  const octNominal = Wg * Wg - 2 * c * c;
  const pyatNominal = b * b;
  const P = Wg + gap;

  if (Math.abs(b - OCTAGON_PYATACHOK[Wg]) > 0.05) {
    warnings.push(
      `Пятачок ${b.toFixed(1)} см не совпадает с каталожным ${OCTAGON_PYATACHOK[Wg]} см для октагона ${Wg}×${Wg}.`,
    );
  }
  if (Math.abs(b - 3.8) < 0.01 || Math.abs(b - 4.8) < 0.01) {
    warnings.push(
      'Средний пятачок: в первом ответе было 3,8 см, во втором — 4,8 см. Проверьте значение.',
    );
  }
  if (allowance > 0) {
    warnings.push(
      `Припуск ${(allowance * 10).toFixed(1)} мм на контур учтён только в материале.`,
    );
  }
  if (gap <= 0 && allowance <= 0) {
    warnings.push('Зазор и припуск равны нулю: детали стыкуются вплотную.');
  }

  const C = lPolygon(W, L, corner, nw, nh, 0);
  const carpetArea = polygonArea(C);
  if (carpetArea <= 1) {
    return fail('Площадь L-образного ковра слишком мала.');
  }

  const fixedMode = params.border && params.borderMode === 'fixed';
  const wp = params.border ? Math.max(0, Number(params.pencilWidth) || 0) : 0;
  const bdNom = params.border ? Math.max(0.2, Number(params.borderDiamond) || 0.2) : 0;
  const borderNominal = params.border ? 2 * wp + SQRT2 * bdNom : 0;
  let B = 0;
  if (params.border) {
    const rawB = fixedMode ? Math.max(0, Number(params.borderWidth) || 0) : borderNominal;
    B = Math.max(rawB, 2 * wp + 0.5);
    if (B > rawB + 1e-6) {
      warnings.push(
        `Ширина бордюра увеличена до ${B.toFixed(1)} см: она должна быть больше двух карандашей.`,
      );
    }
    if (!lIsValid(W, L, nw, nh, B)) {
      return fail(
        `Бордюр ${B.toFixed(1)} см не помещается в L-образный контур: уменьшите ширину бордюра, карандаш или вырез.`,
      );
    }
    if (!lIsValid(W, L, nw, nh, wp)) {
      return fail('Карандаш не помещается в L-образный контур: уменьшите его ширину.');
    }
  }

  const F = params.border ? lPolygon(W, L, corner, nw, nh, B) : C;
  const band = Math.max(0, B - 2 * wp);
  let pencilArea = 0;
  let bandArea = 0;
  let diamondsFull = 0;
  let diamondsCut = 0;
  let trianglesFull = 0;
  let trianglesCut = 0;
  let pencilLinearCm = 0;
  let bandPath: string | undefined;

  const addBandPiece = (
    kind: 'borderDiamond' | 'borderTriangle',
    clipped: Poly,
    nominalArea: number,
    color: string,
    id: string,
  ) => {
    const area = polygonArea(clipped);
    if (area <= MIN_PIECE_AREA || clipped.length < 3) return;
    const cut = area < nominalArea - 0.05;
    pieces.push({ id, kind, poly: clipped, color, cut, nominalArea });
    bandArea += area;
    if (kind === 'borderDiamond') {
      if (cut) diamondsCut += 1;
      else diamondsFull += 1;
    } else if (cut) {
      trianglesCut += 1;
    } else {
      trianglesFull += 1;
    }
  };

  const addHorizontalBand = (
    x1: number,
    x2: number,
    yc: number,
    bandW: number,
    idPrefix: string,
  ) => {
    const h = bandW / 2;
    if (h <= 0.15) return;
    const rect = { x1, y1: yc - h, x2, y2: yc + h };
    const center = (x1 + x2) / 2;
    const period = 4 * h;
    const kMax = Math.ceil((x2 - x1) / period) + 2;
    for (let k = -kMax; k <= kMax; k++) {
      const dx = center + k * period;
      if (dx < x1 - period || dx > x2 + period) continue;
      addBandPiece(
        'borderDiamond',
        clipPolyToRect(diamondPoly(dx, yc, h), rect.x1, rect.y1, rect.x2, rect.y2),
        2 * h * h,
        params.palette.borderDiamond,
        `${idPrefix}-d${k}`,
      );
      const tx = dx + 2 * h;
      if (tx >= x1 - h && tx <= x2 + h) {
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(
            [
              { x: tx - h, y: yc },
              { x: tx, y: yc - h },
              { x: tx, y: yc + h },
            ],
            rect.x1,
            rect.y1,
            rect.x2,
            rect.y2,
          ),
          h * h,
          params.palette.borderTriangle,
          `${idPrefix}-tl${k}`,
        );
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(
            [
              { x: tx + h, y: yc },
              { x: tx, y: yc - h },
              { x: tx, y: yc + h },
            ],
            rect.x1,
            rect.y1,
            rect.x2,
            rect.y2,
          ),
          h * h,
          params.palette.borderTriangle,
          `${idPrefix}-tr${k}`,
        );
      }
    }
  };

  const addVerticalBand = (
    y1: number,
    y2: number,
    xc: number,
    bandW: number,
    idPrefix: string,
  ) => {
    const h = bandW / 2;
    if (h <= 0.15) return;
    const rect = { x1: xc - h, y1, x2: xc + h, y2 };
    const center = (y1 + y2) / 2;
    const period = 4 * h;
    const kMax = Math.ceil((y2 - y1) / period) + 2;
    for (let k = -kMax; k <= kMax; k++) {
      const dy = center + k * period;
      if (dy < y1 - period || dy > y2 + period) continue;
      addBandPiece(
        'borderDiamond',
        clipPolyToRect(diamondPoly(xc, dy, h), rect.x1, rect.y1, rect.x2, rect.y2),
        2 * h * h,
        params.palette.borderDiamond,
        `${idPrefix}-d${k}`,
      );
      const ty = dy + 2 * h;
      if (ty >= y1 - h && ty <= y2 + h) {
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(
            [
              { x: xc, y: ty - h },
              { x: xc - h, y: ty },
              { x: xc + h, y: ty },
            ],
            rect.x1,
            rect.y1,
            rect.x2,
            rect.y2,
          ),
          h * h,
          params.palette.borderTriangle,
          `${idPrefix}-tt${k}`,
        );
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(
            [
              { x: xc, y: ty + h },
              { x: xc - h, y: ty },
              { x: xc + h, y: ty },
            ],
            rect.x1,
            rect.y1,
            rect.x2,
            rect.y2,
          ),
          h * h,
          params.palette.borderTriangle,
          `${idPrefix}-tb${k}`,
        );
      }
    }
  };

  if (params.border) {
    const Pout = lPolygon(W, L, corner, nw, nh, wp);
    const Pin = lPolygon(W, L, corner, nw, nh, B - wp);
    const areaC = polygonArea(C);
    const areaOut = polygonArea(Pout);
    const areaPin = polygonArea(Pin);
    const areaF = polygonArea(F);
    pencilArea = Math.max(0, areaC - areaOut) + Math.max(0, areaPin - areaF);
    pencilLinearCm = polygonPerimeter(C) + polygonPerimeter(F);
    bandPath = ringPolygonPath(Pout, Pin);
    pencilPaths.push(ringPolygonPath(C, Pout));
    pencilPaths.push(ringPolygonPath(Pin, F));

    if (band > 0.3) {
      lEdges(C).forEach((edge, index) => {
        const mx = (edge.a.x + edge.b.x) / 2;
        const my = (edge.a.y + edge.b.y) / 2;
        const cx = mx + edge.inward.x * (wp + band / 2);
        const cy = my + edge.inward.y * (wp + band / 2);
        if (edge.horizontal) {
          addHorizontalBand(
            Math.min(edge.a.x, edge.b.x),
            Math.max(edge.a.x, edge.b.x),
            cy,
            band,
            `e${index}`,
          );
        } else {
          addVerticalBand(
            Math.min(edge.a.y, edge.b.y),
            Math.max(edge.a.y, edge.b.y),
            cx,
            band,
            `e${index}`,
          );
        }
      });
    } else {
      warnings.push(
        'Бордюр уже, чем два карандаша: уменьшите ширину карандаша или увеличьте бордюр.',
      );
    }
  } else {
    warnings.push(
      'Бордюр выключен: L-образное поле подрезается по контуру, кромка остаётся открытой.',
    );
  }

  const border: BorderInfo = {
    enabled: params.border,
    nominalWidth: B,
    actualX: B,
    actualY: B,
    bandWidthX: band,
    bandWidthY: band,
    diamondSideX: band / SQRT2,
    diamondSideY: band / SQRT2,
    diamondsFull,
    diamondsCut,
    trianglesFull,
    trianglesCut,
    pencilLinearCm,
    pencilPieces: Math.ceil(pencilLinearCm / PENCIL_PIECE_CM),
    pencilArea,
  };

  const xs = F.map((p) => p.x);
  const ys = F.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const fieldW = maxX - minX;
  const fieldH = maxY - minY;

  let octFull = 0;
  let octCut = 0;
  let pyFull = 0;
  let pyCut = 0;
  let fieldArea = 0;
  let cols = 0;
  let rows = 0;

  const addOctagon = (poly: Poly, i: number, j: number) => {
    const parts = intersectWith(poly, F);
    const area = parts.reduce((sum, part) => sum + polygonArea(part), 0);
    if (area <= MIN_PIECE_AREA) return;
    const cut = area < octNominal - 0.05;
    parts.forEach((part, k) => {
      pieces.push({
        id: `o-${i}-${j}-${k}`,
        kind: 'octagon',
        poly: part,
        color: octagonColor(i, j, params),
        cut,
        nominalArea: octNominal,
      });
    });
    if (cut) octCut += 1;
    else octFull += 1;
    fieldArea += area;
  };

  const addPyatachok = (poly: Poly, i: number, j: number) => {
    const parts = intersectWith(poly, F);
    const area = parts.reduce((sum, part) => sum + polygonArea(part), 0);
    if (area <= MIN_PIECE_AREA) return;
    const cut = area < pyatNominal - 0.05;
    parts.forEach((part, k) => {
      pieces.push({
        id: `p-${i}-${j}-${k}`,
        kind: 'pyatachok',
        poly: part,
        color: params.palette.pyatachok,
        cut,
        nominalArea: pyatNominal,
      });
    });
    if (cut) pyCut += 1;
    else pyFull += 1;
    fieldArea += area;
  };

  if (fieldW > 1 && fieldH > 1) {
    if (params.layout === 'straight') {
      const n = Math.max(1, Math.ceil((fieldW + gap) / P));
      const m = Math.max(1, Math.ceil((fieldH + gap) / P));
      const extentW = n * Wg + (n - 1) * gap;
      const extentH = m * Wg + (m - 1) * gap;
      const startX = minX + (fieldW - extentW) / 2;
      const startY = minY + (fieldH - extentH) / 2;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
          const cx = startX + Wg / 2 + i * P;
          const cy = startY + Wg / 2 + j * P;
          addOctagon(octagonPoly(cx, cy, Wg, c), i, j);
        }
      }
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < m - 1; j++) {
          const jx = startX + Wg + i * P + gap / 2;
          const jy = startY + Wg + j * P + gap / 2;
          addPyatachok(diamondPoly(jx, jy, c), i, j);
        }
      }
      cols = n;
      rows = m;
    } else {
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const cos = Math.cos(ANGLE);
      const sin = Math.sin(ANGLE);
      const corners = [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
      ];
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const p of corners) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const u = dx * cos + dy * sin;
        const v = -dx * sin + dy * cos;
        minU = Math.min(minU, u);
        maxU = Math.max(maxU, u);
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
      }
      const i0 = Math.floor(minU / P) - 1;
      const i1 = Math.ceil(maxU / P) + 1;
      const j0 = Math.floor(minV / P) - 1;
      const j1 = Math.ceil(maxV / P) + 1;
      if ((i1 - i0 + 1) * (j1 - j0 + 1) < 400000) {
        const toWorld = (u: number, v: number) => ({
          x: cx + u * cos - v * sin,
          y: cy + u * sin + v * cos,
        });
        for (let i = i0; i <= i1; i++) {
          for (let j = j0; j <= j1; j++) {
            const center = toWorld(i * P, j * P);
            addOctagon(
              rotatePoly(
                octagonPoly(center.x, center.y, Wg, c),
                ANGLE,
                center.x,
                center.y,
              ),
              i,
              j,
            );
          }
        }
        for (let i = i0; i <= i1; i++) {
          for (let j = j0; j <= j1; j++) {
            const center = toWorld((i + 0.5) * P, (j + 0.5) * P);
            addPyatachok(
              rotatePoly(
                diamondPoly(center.x, center.y, c),
                ANGLE,
                center.x,
                center.y,
              ),
              i,
              j,
            );
          }
        }
        cols = 0;
        rows = 0;
      } else {
        warnings.push('Слишком много ячеек для L-образной раскладки.');
      }
    }
  } else {
    warnings.push('Поле не помещается в L-образный контур: увеличьте ковёр или уменьшите вырез.');
  }

  const field: FieldInfo = {
    mode: params.layout,
    clipped: true,
    cols,
    rows,
    octagonSide: Wg - 2 * c,
    cut: c,
    pitch: P,
    fieldWidth: fieldW,
    fieldHeight: fieldH,
    octagonsFull: octFull,
    octagonsCut: octCut,
    pyatachoksFull: pyFull,
    pyatachoksCut: pyCut,
  };

  if (octFull + octCut === 0) {
    return fail('L-образное поле пустое: проверьте вырез и бордюр.');
  }
  warnings.push(
    'L-образная форма: поле и бордюр обрезаются по контуру, краевые детали — подрезные.',
  );

  const piecesArea = fieldArea + pencilArea + bandArea;
  let materialArea = pencilArea + 2 * pencilLinearCm * allowance;
  for (const piece of pieces) {
    materialArea += polygonMaterialArea(piece.poly, allowance);
  }
  const allowanceArea = Math.max(0, materialArea - piecesArea);
  const seams = Math.max(0, carpetArea - piecesArea);
  const withWaste = materialArea * (1 + Math.max(0, params.waste) / 100);

  const areas: Areas = {
    carpet: carpetArea,
    allowance: allowanceArea,
    material: materialArea,
    field: fieldArea,
    border: pencilArea + bandArea,
    pieces: piecesArea,
    seams,
    withWaste,
  };
  const counts: Counts = {
    octagons: octFull + octCut,
    pyatachoks: pyFull + pyCut,
    borderDiamonds: diamondsFull + diamondsCut,
    borderTriangles: trianglesFull + trianglesCut,
    cornerDiamonds: 0,
    pencilPieces: border.pencilPieces,
  };

  return {
    params,
    outline: C,
    bandPath,
    pieces,
    pencilPaths,
    field,
    border,
    areas,
    counts,
    warnings,
  };
}
