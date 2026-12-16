import type { FC, PropsWithChildren, ReactNode } from 'react';

export type ResizeHandle = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

export type SnapStep = number | { x?: number; y?: number };
export type CompactType = 'vertical' | 'horizontal' | null;

type Geometry = {
  x: number;
  y: number;
  w: number;
  h: number;
};

// Without a payload the grid renders the component with empty props.
type Widget<T extends object> =
  Record<never, never> extends T
    ? { component?: FC<T>; payload?: T }
    :
        | { component?: FC<T>; payload: T }
        | { component?: FC<Partial<T>>; payload?: undefined }
        | { component?: undefined; payload?: T };

type Card<T extends object> = {
  i: string;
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
  title?: ReactNode;
  children?: LayoutItem<T>[];
};

export type LayoutItem<T extends object = PropsWithChildren> = Geometry &
  Card<T> &
  Widget<T>;
export type LayoutInput<T extends object = PropsWithChildren> =
  Partial<Geometry> & Card<T> & Widget<T>;

export type GridBox = Readonly<Geometry> &
  Readonly<Pick<Card<object>, 'i' | 'static' | 'isDraggable' | 'isBounded'>>;
