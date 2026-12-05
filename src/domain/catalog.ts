import type { OctagonSize, Params, Palette } from './types';

/** Каталожные пары «октагон → пятачок», см. */
export const OCTAGON_PYATACHOK: Record<OctagonSize, number> = {
  10: 3.2,
  12: 4.8,
  14: 5.2,
};

/** Варианты, которые встречались в переписке (3,8 — из первого ответа). */
export const PYATACHOK_OPTIONS = [3.2, 3.8, 4.8, 5.2];

export const DEFAULT_PALETTE: Palette = {
  octagonA: '#efe8da',
  octagonB: '#b9c3a7',
  pyatachok: '#c8a13b',
  pencil: '#3f3d3a',
  borderDiamond: '#4f7f9e',
  borderTriangle: '#f4efe4',
  grout: '#25241f',
  background: '#e9e2d4',
};

export const DEFAULT_PARAMS: Params = {
  width: 300,
  length: 400,
  shape: 'rect',
  notch: { corner: 'br', width: 60, height: 60 },
  octagon: 10,
  pyatachok: OCTAGON_PYATACHOK[10],
  gap: 0.25,
  allowance: 0,
  layout: 'straight',
  colorPattern: 'checker',
  border: true,
  borderMode: 'auto',
  borderWidth: 8.5,
  pencilWidth: 2,
  borderDiamond: 3.2,
  waste: 5,
  palette: DEFAULT_PALETTE,
  prices: {
    octagon: 0,
    pyatachok: 0,
    borderDiamond: 0,
    borderTriangle: 0,
    pencilPerM: 0,
    layingPerM2: 0,
  },
  currency: '₽',
};

export function cloneParams(p: Params): Params {
  return {
    ...p,
    notch: { ...p.notch },
    palette: { ...p.palette },
    prices: { ...p.prices },
  };
}
