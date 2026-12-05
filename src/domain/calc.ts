import { OCTAGON_PYATACHOK } from './catalog';
import {
  SQRT2,
  clipPolyToRect,
  diamondPoly,
  octagonPoly,
  polygonArea,
  polygonPerimeter,
  rectPoly,
  ringPath,
  rotatePoly,
} from './geometry';
import { computeLShape } from './layoutL';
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

function polygonMaterialArea(poly: Poly, allowance: number): number {
  if (allowance <= 0) return polygonArea(poly);
  return (
    polygonArea(poly) +
    polygonPerimeter(poly) * allowance +
    Math.PI * allowance * allowance
  );
}

function emptyField(mode: Params['layout'], clipped = false): FieldInfo {
  return {
    mode,
    clipped,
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

function emptyBorder(enabled: boolean, nominalWidth: number): BorderInfo {
  return {
    enabled,
    nominalWidth,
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

export function computeLayout(params: Params): LayoutResult {
  if (params.shape === 'L') return computeLShape(params);

  const warnings: string[] = [];
  const pieces: Piece[] = [];
  const pencilPaths: string[] = [];

  const W = Number(params.width);
  const L = Number(params.length);
  const Wg = params.octagon;
  const gap = Math.max(0, Number(params.gap) || 0);
  const allowance = Math.max(0, Number(params.allowance) || 0);
  const bRaw = Number(params.pyatachok);

  const defaultBorder = emptyBorder(params.border, 0);
  const defaultField = emptyField(params.layout);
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
    field: defaultField,
    border: defaultBorder,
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
    return fail(`Ковёр меньше октагона ${Wg}×${Wg} см — уменьшите октагон или увеличьте ковёр.`);
  }

  const b = Math.min(bRaw, Wg * 0.85);
  if (b < bRaw - 1e-6) {
    warnings.push(`Пятачок уменьшен до ${b.toFixed(1)} см: он не может быть больше 85% октагона.`);
  }
  const c = Math.min(b / SQRT2, Wg / 2 - 0.001);
  const octSide = Wg - 2 * c;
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
      `Припуск ${(allowance * 10).toFixed(1)} мм на контур учтён только в материале: геометрия раскладки считается по номиналу.`,
    );
  }
  if (gap <= 0 && allowance <= 0) {
    warnings.push('Зазор и припуск равны нулю: детали стыкуются вплотную.');
  }

  const fixedMode = params.border && params.borderMode === 'fixed';
  const wp = params.border ? Math.max(0, Number(params.pencilWidth) || 0) : 0;
  const bdNom = params.border ? Math.max(0.2, Number(params.borderDiamond) || 0.2) : 0;
  const borderNominal = params.border ? 2 * wp + SQRT2 * bdNom : 0;
  const maxBorder = Math.max(0, (Math.min(W, L) - Wg) / 2);
  const B0 = Math.max(0, Math.min(borderNominal, maxBorder));
  if (params.border && !fixedMode && borderNominal - B0 > 1e-6) {
    warnings.push(
      `Бордюр ужат с ${borderNominal.toFixed(1)} до ${B0.toFixed(1)} см: ковёр слишком мал для выбранной модели.`,
    );
  }
  let fixedBorder = 0;
  if (fixedMode) {
    const minBorder = Math.max(2 * wp + 0.3, 0.5);
    const maxFixed = Math.max(minBorder, Math.min(W, L) / 2 - 1);
    fixedBorder = Math.min(Math.max(0, Number(params.borderWidth) || 0), maxFixed);
    fixedBorder = Math.max(fixedBorder, minBorder);
    if (Math.abs(fixedBorder - (Number(params.borderWidth) || 0)) > 1e-6) {
      warnings.push(
        `Ширина бордюра скорректирована до ${fixedBorder.toFixed(1)} см (должна быть от ${minBorder.toFixed(1)} до ${maxFixed.toFixed(1)} см).`,
      );
    }
    if (fixedBorder < 2 * wp + 0.3) {
      warnings.push('Фиксированный бордюр уже двух карандашей — уменьшите карандаш или увеличьте ширину.');
    }
  }

  let fieldW = 0;
  let fieldH = 0;
  let x0 = 0;
  let y0 = 0;
  let cols = 0;
  let rows = 0;
  let octFull = 0;
  let octCut = 0;
  let pyFull = 0;
  let pyCut = 0;
  let fieldArea = 0;
  let fieldClipped = false;

  const addOctagon = (poly: Poly, i: number, j: number, clipped: boolean) => {
    const area = polygonArea(poly);
    if (area <= MIN_PIECE_AREA || poly.length < 3) return;
    pieces.push({
      id: `o-${i}-${j}`,
      kind: 'octagon',
      poly,
      color: octagonColor(i, j, params),
      cut: clipped,
      nominalArea: octNominal,
    });
    if (clipped) octCut += 1;
    else octFull += 1;
    fieldArea += area;
  };

  const addPyatachok = (poly: Poly, i: number, j: number, clipped: boolean) => {
    const area = polygonArea(poly);
    if (area <= MIN_PIECE_AREA || poly.length < 3) return;
    pieces.push({
      id: `p-${i}-${j}`,
      kind: 'pyatachok',
      poly,
      color: params.palette.pyatachok,
      cut: clipped,
      nominalArea: pyatNominal,
    });
    if (clipped) pyCut += 1;
    else pyFull += 1;
    fieldArea += area;
  };

  const generateClipped = (angle: number, rect: { x1: number; y1: number; x2: number; y2: number }) => {
    const rectW = rect.x2 - rect.x1;
    const rectH = rect.y2 - rect.y1;
    if (rectW < 1 || rectH < 1) {
      warnings.push('Поле не помещается в ковёр: увеличьте размеры ковра.');
      return;
    }
    if (angle === 0) {
      const n = Math.max(1, Math.ceil((rectW + gap) / P));
      const m = Math.max(1, Math.ceil((rectH + gap) / P));
      const extentW = n * Wg + (n - 1) * gap;
      const extentH = m * Wg + (m - 1) * gap;
      const startX = rect.x1 + (rectW - extentW) / 2;
      const startY = rect.y1 + (rectH - extentH) / 2;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
          const cx = startX + Wg / 2 + i * P;
          const cy = startY + Wg / 2 + j * P;
          const poly = octagonPoly(cx, cy, Wg, c);
          const clippedPoly = clipPolyToRect(poly, rect.x1, rect.y1, rect.x2, rect.y2);
          const area = polygonArea(clippedPoly);
          addOctagon(clippedPoly, i, j, area < octNominal - 0.05);
        }
      }
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < m - 1; j++) {
          const jx = startX + Wg + i * P + gap / 2;
          const jy = startY + Wg + j * P + gap / 2;
          const poly = diamondPoly(jx, jy, c);
          const clippedPoly = clipPolyToRect(poly, rect.x1, rect.y1, rect.x2, rect.y2);
          const area = polygonArea(clippedPoly);
          addPyatachok(clippedPoly, i, j, area < pyatNominal - 0.05);
        }
      }
      cols = n;
      rows = m;
      fieldW = rectW;
      fieldH = rectH;
      return;
    }

    const cx = (rect.x1 + rect.x2) / 2;
    const cy = (rect.y1 + rect.y2) / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const corners = [
      { x: rect.x1, y: rect.y1 },
      { x: rect.x2, y: rect.y1 },
      { x: rect.x2, y: rect.y2 },
      { x: rect.x1, y: rect.y2 },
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
    const cells = (i1 - i0 + 1) * (j1 - j0 + 1);
    if (cells > 400000) {
      warnings.push('Слишком много ячеек для раскладки — уменьшите размеры ковра.');
      return;
    }
    const toWorld = (u: number, v: number) => ({
      x: cx + u * cos - v * sin,
      y: cy + u * sin + v * cos,
    });
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const center = toWorld(i * P, j * P);
        const poly = rotatePoly(octagonPoly(center.x, center.y, Wg, c), angle, center.x, center.y);
        const clippedPoly = clipPolyToRect(poly, rect.x1, rect.y1, rect.x2, rect.y2);
        const area = polygonArea(clippedPoly);
        addOctagon(clippedPoly, i, j, area < octNominal - 0.05);
      }
    }
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const center = toWorld((i + 0.5) * P, (j + 0.5) * P);
        const poly = rotatePoly(diamondPoly(center.x, center.y, c), angle, center.x, center.y);
        const clippedPoly = clipPolyToRect(poly, rect.x1, rect.y1, rect.x2, rect.y2);
        const area = polygonArea(clippedPoly);
        addPyatachok(clippedPoly, i, j, area < pyatNominal - 0.05);
      }
    }
    cols = 0;
    rows = 0;
    fieldW = rectW;
    fieldH = rectH;
  };

  if (fixedMode) {
    fieldClipped = true;
    x0 = fixedBorder;
    y0 = fixedBorder;
    generateClipped(
      params.layout === 'diagonal' ? ANGLE : 0,
      { x1: fixedBorder, y1: fixedBorder, x2: W - fixedBorder, y2: L - fixedBorder },
    );
    warnings.push('Фиксированный бордюр: краевые детали поля подрезаются.');
  } else if (params.layout === 'diagonal') {
    fieldClipped = true;
    x0 = B0;
    y0 = B0;
    generateClipped(ANGLE, { x1: B0, y1: B0, x2: W - B0, y2: L - B0 });
    warnings.push(
      'Диагональная раскладка требует подрезки краевых деталей: в спецификации они отмечены как подрезные.',
    );
  } else {
    const innerW = Math.max(0, W - 2 * B0);
    const innerH = Math.max(0, L - 2 * B0);
    cols = Math.max(1, Math.floor((innerW + gap) / P));
    rows = Math.max(1, Math.floor((innerH + gap) / P));
    fieldW = cols * Wg + (cols - 1) * gap;
    fieldH = rows * Wg + (rows - 1) * gap;
    while (cols > 1 && fieldW > W - 2 * B0 + 1e-6) {
      cols -= 1;
      fieldW = cols * Wg + (cols - 1) * gap;
    }
    while (rows > 1 && fieldH > L - 2 * B0 + 1e-6) {
      rows -= 1;
      fieldH = rows * Wg + (rows - 1) * gap;
    }
    if (cols > 0 && rows > 0 && fieldW <= W + 1e-6 && fieldH <= L + 1e-6) {
      x0 = (W - fieldW) / 2;
      y0 = (L - fieldH) / 2;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const cx = x0 + Wg / 2 + i * P;
          const cy = y0 + Wg / 2 + j * P;
          addOctagon(octagonPoly(cx, cy, Wg, c), i, j, false);
        }
      }
      for (let i = 0; i < cols - 1; i++) {
        for (let j = 0; j < rows - 1; j++) {
          const jx = x0 + Wg + i * P + gap / 2;
          const jy = y0 + Wg + j * P + gap / 2;
          addPyatachok(diamondPoly(jx, jy, c), i, j, false);
        }
      }
    } else {
      warnings.push('Поле не помещается в ковёр: увеличьте размеры ковра.');
    }
  }

  const field: FieldInfo = {
    mode: params.layout,
    clipped: fieldClipped,
    cols,
    rows,
    octagonSide: octSide,
    cut: c,
    pitch: P,
    fieldWidth: fieldW,
    fieldHeight: fieldH,
    octagonsFull: octFull,
    octagonsCut: octCut,
    pyatachoksFull: pyFull,
    pyatachoksCut: pyCut,
  };

  const border: BorderInfo = emptyBorder(params.border, fixedMode ? fixedBorder : borderNominal);
  border.actualX = x0;
  border.actualY = y0;

  let pencilArea = 0;
  let bandArea = 0;
  let diamondsFull = 0;
  let diamondsCut = 0;
  let trianglesFull = 0;
  let trianglesCut = 0;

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
      const d = diamondPoly(dx, yc, h);
      addBandPiece(
        'borderDiamond',
        clipPolyToRect(d, rect.x1, rect.y1, rect.x2, rect.y2),
        2 * h * h,
        params.palette.borderDiamond,
        `${idPrefix}-d${k}`,
      );
      const tx = dx + 2 * h;
      if (tx >= x1 - h && tx <= x2 + h) {
        const left = [
          { x: tx - h, y: yc },
          { x: tx, y: yc - h },
          { x: tx, y: yc + h },
        ];
        const right = [
          { x: tx + h, y: yc },
          { x: tx, y: yc - h },
          { x: tx, y: yc + h },
        ];
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(left, rect.x1, rect.y1, rect.x2, rect.y2),
          h * h,
          params.palette.borderTriangle,
          `${idPrefix}-tl${k}`,
        );
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(right, rect.x1, rect.y1, rect.x2, rect.y2),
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
      const d = diamondPoly(xc, dy, h);
      addBandPiece(
        'borderDiamond',
        clipPolyToRect(d, rect.x1, rect.y1, rect.x2, rect.y2),
        2 * h * h,
        params.palette.borderDiamond,
        `${idPrefix}-d${k}`,
      );
      const ty = dy + 2 * h;
      if (ty >= y1 - h && ty <= y2 + h) {
        const top = [
          { x: xc, y: ty - h },
          { x: xc - h, y: ty },
          { x: xc + h, y: ty },
        ];
        const bottom = [
          { x: xc, y: ty + h },
          { x: xc - h, y: ty },
          { x: xc + h, y: ty },
        ];
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(top, rect.x1, rect.y1, rect.x2, rect.y2),
          h * h,
          params.palette.borderTriangle,
          `${idPrefix}-tt${k}`,
        );
        addBandPiece(
          'borderTriangle',
          clipPolyToRect(bottom, rect.x1, rect.y1, rect.x2, rect.y2),
          h * h,
          params.palette.borderTriangle,
          `${idPrefix}-tb${k}`,
        );
      }
    }
  };

  if (params.border && (fixedMode ? fixedBorder : B0) > 0.5 && wp > 0.05 && fieldW > 0 && fieldH > 0) {
    const bx = x0;
    const by = y0;
    const wbX = bx - 2 * wp;
    const wbY = by - 2 * wp;

    if (wbX <= 0.3 || wbY <= 0.3) {
      warnings.push(
        'Бордюр уже, чем два карандаша: уменьшите ширину карандаша или увеличьте размер ромба.',
      );
    }

    pencilPaths.push(ringPath(0, 0, W, L, wp, wp, W - 2 * wp, L - 2 * wp));
    pencilPaths.push(
      ringPath(
        bx - wp,
        by - wp,
        fieldW + 2 * wp,
        fieldH + 2 * wp,
        bx,
        by,
        fieldW,
        fieldH,
      ),
    );

    const outerRingArea = W * L - (W - 2 * wp) * (L - 2 * wp);
    const innerRingArea =
      (fieldW + 2 * wp) * (fieldH + 2 * wp) - fieldW * fieldH;
    pencilArea = Math.max(0, outerRingArea) + Math.max(0, innerRingArea);

    const outerPerimeter = 2 * (W - wp + L - wp);
    const innerPerimeter = 2 * (fieldW + wp + fieldH + wp);
    const pencilLinearCm = outerPerimeter + innerPerimeter;

    border.enabled = true;
    border.actualX = bx;
    border.actualY = by;
    border.bandWidthX = Math.max(0, wbX);
    border.bandWidthY = Math.max(0, wbY);
    border.diamondSideX = Math.max(0, wbX) / SQRT2;
    border.diamondSideY = Math.max(0, wbY) / SQRT2;
    border.pencilLinearCm = pencilLinearCm;
    border.pencilPieces = Math.ceil(pencilLinearCm / PENCIL_PIECE_CM);
    border.pencilArea = pencilArea;

    if (wbY > 0.3) {
      addHorizontalBand(wp, W - wp, by / 2, wbY, 'bt');
      addHorizontalBand(wp, W - wp, L - by / 2, wbY, 'bb');
    }
    if (wbX > 0.3) {
      addVerticalBand(by - wp, by + fieldH + wp, bx / 2, wbX, 'bl');
      addVerticalBand(by - wp, by + fieldH + wp, W - bx / 2, wbX, 'br');
    }

    border.diamondsFull = diamondsFull;
    border.diamondsCut = diamondsCut;
    border.trianglesFull = trianglesFull;
    border.trianglesCut = trianglesCut;
  } else if (params.border) {
    warnings.push('Бордюр не построен: не хватает места или задана нулевая ширина.');
  }

  if (!params.border) {
    warnings.push('Бордюр выключен: у краёв ковра останутся незакрытые участки поля.');
  }

  const piecesArea = fieldArea + pencilArea + bandArea;
  let materialArea = pencilArea + 2 * border.pencilLinearCm * allowance;
  for (const piece of pieces) {
    materialArea += polygonMaterialArea(piece.poly, allowance);
  }
  const allowanceArea = Math.max(0, materialArea - piecesArea);
  const carpet = W * L;
  const seams = Math.max(0, carpet - piecesArea);
  const withWaste = materialArea * (1 + Math.max(0, params.waste) / 100);

  const areas: Areas = {
    carpet,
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
    outline: rectPoly(0, 0, W, L),
    pieces,
    pencilPaths,
    field,
    border,
    areas,
    counts,
    warnings,
  };
}
