import type { ColorPattern, LayoutMode, Palette } from './types';

export interface Recognition {
  octagon: number;
  pyatachok: number;
  layout: LayoutMode;
  border: boolean;
  colorPattern: ColorPattern;
  colors: Partial<Palette>;
  confidence: number;
  notes: string;
}
