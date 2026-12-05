import { polygonArea } from './geometry';
import type { LayoutResult } from './types';

export interface SpecRow {
  id: string;
  name: string;
  size: string;
  qty: number;
  cutQty: number;
  unit: string;
  areaCm2: number;
  note?: string;
}

export interface EstimateRow {
  id: string;
  name: string;
  qty: number;
  unit: string;
  price: number;
  sum: number;
  note?: string;
}

export interface Summary {
  octagons: number;
  pyatachoks: number;
  borderDiamonds: number;
  borderTriangles: number;
  pencilPieces: number;
  totalPieces: number;
  carpetM2: number;
  piecesM2: number;
  withWasteM2: number;
  totalCost: number;
}

function areaByKind(result: LayoutResult): Record<string, number> {
  const map: Record<string, number> = {
    octagon: 0,
    pyatachok: 0,
    borderDiamond: 0,
    borderTriangle: 0,
  };
  for (const piece of result.pieces) {
    map[piece.kind] = (map[piece.kind] ?? 0) + polygonArea(piece.poly);
  }
  return map;
}

export function specRows(result: LayoutResult): SpecRow[] {
  const { field, border, params, counts } = result;
  const areas = areaByKind(result);
  const allowance = params.allowance;
  const allowanceNote =
    allowance > 0 ? ` · припуск +${(2 * allowance).toFixed(1)} см` : '';
  const fieldNote =
    params.shape === 'L'
      ? `L-образный, вырез ${params.notch.width.toFixed(0)}×${params.notch.height.toFixed(0)} см, подрезка`
      : field.clipped
        ? field.mode === 'straight'
          ? `поле ${field.cols}×${field.rows}, подрезка`
          : 'диагональ 45°, подрезка'
        : field.mode === 'straight'
          ? `поле ${field.cols}×${field.rows}; сторона ${field.octagonSide.toFixed(1)} см`
          : 'диагональ 45°';
  const rows: SpecRow[] = [
    {
      id: 'octagon',
      name: 'Октагон',
      size: `${params.octagon}×${params.octagon} см (габарит)`,
      qty: counts.octagons,
      cutQty: field.octagonsCut,
      unit: 'шт',
      areaCm2: areas.octagon,
      note: `${fieldNote}${allowanceNote}`,
    },
    {
      id: 'pyatachok',
      name: 'Пятачок',
      size: `${params.pyatachok.toFixed(1)} см`,
      qty: counts.pyatachoks,
      cutQty: field.pyatachoksCut,
      unit: 'шт',
      areaCm2: areas.pyatachok,
      note: `вставка в стыке четырёх октагонов${allowanceNote}`,
    },
  ];

  if (border.enabled) {
    rows.push(
      {
        id: 'borderDiamond',
        name: 'Ромб бордюра',
        size: `≈${Math.min(border.diamondSideX, border.diamondSideY).toFixed(1)}–${Math.max(
          border.diamondSideX,
          border.diamondSideY,
        ).toFixed(1)} см`,
        qty: counts.borderDiamonds,
        cutQty: border.diamondsCut,
        unit: 'шт',
        areaCm2: areas.borderDiamond,
        note: `подпилочный камень, 45°${allowanceNote}`,
      },
      {
        id: 'borderTriangle',
        name: 'Треугольник бордюра',
        size: 'подрезной',
        qty: counts.borderTriangles,
        cutQty: border.trianglesCut,
        unit: 'шт',
        areaCm2: areas.borderTriangle,
        note: `два треугольника между ромбами${allowanceNote}`,
      },
      {
        id: 'pencil',
        name: 'Карандаш',
        size: `${params.pencilWidth.toFixed(1)} см`,
        qty: counts.pencilPieces,
        cutQty: 0,
        unit: 'шт',
        areaCm2: border.pencilArea,
        note: `${(border.pencilLinearCm / 100).toFixed(1)} м; плитка по 20 см${allowanceNote}`,
      },
    );
  }

  return rows;
}

export function estimateRows(result: LayoutResult): EstimateRow[] {
  const { params, counts, border } = result;
  const p = params.prices;
  const rows: EstimateRow[] = [
    {
      id: 'octagon',
      name: 'Октагоны',
      qty: counts.octagons,
      unit: 'шт',
      price: p.octagon,
      sum: counts.octagons * p.octagon,
    },
    {
      id: 'pyatachok',
      name: 'Пятачки',
      qty: counts.pyatachoks,
      unit: 'шт',
      price: p.pyatachok,
      sum: counts.pyatachoks * p.pyatachok,
    },
  ];
  if (border.enabled) {
    rows.push(
      {
        id: 'borderDiamond',
        name: 'Ромбы бордюра',
        qty: counts.borderDiamonds,
        unit: 'шт',
        price: p.borderDiamond,
        sum: counts.borderDiamonds * p.borderDiamond,
      },
      {
        id: 'borderTriangle',
        name: 'Треугольники бордюра',
        qty: counts.borderTriangles,
        unit: 'шт',
        price: p.borderTriangle,
        sum: counts.borderTriangles * p.borderTriangle,
      },
      {
        id: 'pencil',
        name: 'Карандаш',
        qty: border.pencilLinearCm / 100,
        unit: 'м',
        price: p.pencilPerM,
        sum: (border.pencilLinearCm / 100) * p.pencilPerM,
        note: `${counts.pencilPieces} шт по 20 см`,
      },
    );
  }
  rows.push({
    id: 'laying',
    name: 'Укладка',
    qty: result.areas.carpet / 10000,
    unit: 'м²',
    price: p.layingPerM2,
    sum: (result.areas.carpet / 10000) * p.layingPerM2,
  });
  return rows;
}

export function summarize(result: LayoutResult): Summary {
  const estimate = estimateRows(result);
  const totalCost = estimate.reduce((acc, row) => acc + (Number.isFinite(row.sum) ? row.sum : 0), 0);
  return {
    octagons: result.counts.octagons,
    pyatachoks: result.counts.pyatachoks,
    borderDiamonds: result.counts.borderDiamonds,
    borderTriangles: result.counts.borderTriangles,
    pencilPieces: result.counts.pencilPieces,
    totalPieces:
      result.counts.octagons +
      result.counts.pyatachoks +
      result.counts.borderDiamonds +
      result.counts.borderTriangles +
      result.counts.pencilPieces,
    carpetM2: result.areas.carpet / 10000,
    piecesM2: result.areas.pieces / 10000,
    withWasteM2: result.areas.withWaste / 10000,
    totalCost,
  };
}
