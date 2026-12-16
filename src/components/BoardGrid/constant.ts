import type { ResizeHandle } from './types.js';

export const defaultColumns = 12;
// The core and React entries are bundled separately. They must recognize
// each other's built-in compactors even when function identities differ.
export const compactorDirection = Symbol.for('board-grid.compactorDirection');
export const defaultOverscan = 2;
export const tabBatchSize = 16;
export const tabFrameBudget = 5;
export const emptyLayouts = [] as const;
export const rootPath: readonly string[] = [];
// A managed group renders its own surface directly inside the grid wrapper.
// A custom header can contain independent boards further down the tree.
export const groupGridSelector = ':scope > * > [data-board-grid]';

export const scrollEdge = {
  maxPixels: 48,
  maxRatio: 0.25,
  pixelsPerStep: 3,
} as const;

export const clickTolerance = 5;
export const interactiveSelector =
  'button:not([data-board-drag]), input, textarea, select, option, label, a[href], [role~="button"], [role~="link"], [contenteditable]:not([contenteditable="false"])';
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
