import type { FC, PropsWithChildren, ReactNode } from 'react';

export type ResizeHandle = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

export type SnapStep = number | { x?: number; y?: number };
export type CompactType = 'vertical' | 'horizontal' | null;

export type LayoutItem<T extends object = PropsWithChildren> = {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
  /** Width / height in cells. During resize the dependent side is rounded. */
  aspectRatio?: number;
  /** Restrict dragging within a grid to this axis. */
  dragAxis?: 'x' | 'y';
  /** Snap movement and resize deltas in cells, overriding the grid's step. */
  snapStep?: SnapStep;
  static?: boolean;
  isDraggable?: boolean;
  isResizable?: boolean;
  isBounded?: boolean;
  resizeHandles?: ResizeHandle[];
  component?: FC<T>;
  payload?: T;
  title?: ReactNode;
  children?: LayoutItem<T>[];
};

export type GridBox = Readonly<
  Pick<
    LayoutItem,
    'i' | 'x' | 'y' | 'w' | 'h' | 'static' | 'isDraggable' | 'isBounded'
  >
>;

type Geometry = 'x' | 'y' | 'w' | 'h';
export type LayoutInput<T extends object = PropsWithChildren> = Omit<
  LayoutItem<T>,
  Geometry
> &
  Partial<Pick<LayoutItem<T>, Geometry>>;
