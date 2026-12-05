export type OctagonSize = 10 | 12 | 14;
export type ShapeMode = 'rect' | 'L';
export type NotchCorner = 'tl' | 'tr' | 'bl' | 'br';
export type LayoutMode = 'straight' | 'diagonal';
export type ColorPattern = 'solid' | 'checker' | 'diagonal';

export type PieceKind =
  | 'octagon'
  | 'pyatachok'
  | 'borderDiamond'
  | 'borderTriangle';

export interface Pt {
  x: number;
  y: number;
}

export type Poly = Pt[];

export interface Palette {
  octagonA: string;
  octagonB: string;
  pyatachok: string;
  pencil: string;
  borderDiamond: string;
  borderTriangle: string;
  grout: string;
  background: string;
}

export interface Prices {
  octagon: number;
  pyatachok: number;
  borderDiamond: number;
  borderTriangle: number;
  pencilPerM: number;
  layingPerM2: number;
}

export interface Params {
  /** Ширина ковра, см */
  width: number;
  /** Длина ковра, см */
  length: number;
  /** Прямоугольник или L-образный с вырезом в углу */
  shape: ShapeMode;
  /** Параметры выреза для L-образного ковра */
  notch: {
    corner: NotchCorner;
    width: number;
    height: number;
  };
  /** Номинальный габарит октагона, см */
  octagon: OctagonSize;
  /** Сторона пятачка, см */
  pyatachok: number;
  /** Видимый шов/зазор между деталями, см */
  gap: number;
  /** Припуск на контур каждой детали, см */
  allowance: number;
  /** Геометрия поля */
  layout: LayoutMode;
  /** Рисунок цвета октагонов */
  colorPattern: ColorPattern;
  /** Нужен ли узорный бордюр */
  border: boolean;
  /** Авто — бордюр подстраивается под целое поле; fixed — ширина задаётся */
  borderMode: 'auto' | 'fixed';
  /** Фиксированная ширина бордюра, см (режим fixed) */
  borderWidth: number;
  /** Ширина плитки-карандаша, см */
  pencilWidth: number;
  /** Номинальная сторона ромба-подпилочного камня, см */
  borderDiamond: number;
  /** Запас на подрезку, % */
  waste: number;
  palette: Palette;
  prices: Prices;
  currency: string;
}

export interface Piece {
  id: string;
  kind: PieceKind;
  poly: Poly;
  color: string;
  /** Деталь обрезана границей поля (только диагональная раскладка) */
  cut: boolean;
  nominalArea: number;
}

export interface FieldInfo {
  mode: LayoutMode;
  /** Поле подрезано границей (диагональ или фиксированный бордюр) */
  clipped: boolean;
  cols: number;
  rows: number;
  /** Длина стороны октагона (между срезами), см */
  octagonSide: number;
  /** Катет среза угла, см */
  cut: number;
  /** Шаг сетки, см */
  pitch: number;
  fieldWidth: number;
  fieldHeight: number;
  octagonsFull: number;
  octagonsCut: number;
  pyatachoksFull: number;
  pyatachoksCut: number;
}

export interface BorderInfo {
  enabled: boolean;
  nominalWidth: number;
  actualX: number;
  actualY: number;
  bandWidthX: number;
  bandWidthY: number;
  diamondSideX: number;
  diamondSideY: number;
  diamondsFull: number;
  diamondsCut: number;
  trianglesFull: number;
  trianglesCut: number;
  pencilLinearCm: number;
  pencilPieces: number;
  pencilArea: number;
}

export interface Areas {
  /** Габарит ковра, см² */
  carpet: number;
  /** Площадь припуска на контур, см² */
  allowance: number;
  /** Материал с припуском, см² */
  material: number;
  /** Видимая площадь поля, см² */
  field: number;
  /** Видимая площадь бордюра (карандаш + детали), см² */
  border: number;
  /** Чистая площадь всех деталей, см² */
  pieces: number;
  /** Швы и зазоры, см² */
  seams: number;
  /** Площадь с запасом на подрезку, см² */
  withWaste: number;
}

export interface Counts {
  octagons: number;
  pyatachoks: number;
  borderDiamonds: number;
  borderTriangles: number;
  cornerDiamonds: number;
  pencilPieces: number;
}

export interface LayoutResult {
  params: Params;
  /** Внешний контур ковра (прямоугольник или L) */
  outline: Poly;
  /** Заливка полосы бордюра (для невыпуклого контура) */
  bandPath?: string;
  pieces: Piece[];
  pencilPaths: string[];
  field: FieldInfo;
  border: BorderInfo;
  areas: Areas;
  counts: Counts;
  warnings: string[];
  error?: string;
}
