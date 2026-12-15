import type { ResizeHandle } from './types.js';

export const defaultColumns = 12;
export const emptyLayouts = [] as const;
export const rootPath: readonly string[] = [];

export const scrollEdge = {
  maxPixels: 48,
  maxRatio: 0.25,
  pixelsPerStep: 3,
} as const;

export const dragHandleRows = [3, 8, 13] as const;
export const clickTolerance = 5;
export const handles: Record<ResizeHandle, string> = {
  e: 'справа',
  n: 'сверху',
  ne: 'сверху справа',
  nw: 'сверху слева',
  s: 'снизу',
  se: 'снизу справа',
  sw: 'снизу слева',
  w: 'слева',
};
export const directions = Object.keys(handles) as ResizeHandle[];

export const arrows: Record<string, [number, number]> = {
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
};
