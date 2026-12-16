import type { FC, PropsWithChildren, ReactNode } from 'react';

export type ResizeHandle = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

export type SnapStep = number | { x?: number; y?: number };
export type CompactType = 'vertical' | 'horizontal' | null;

export type GridCellSize = Readonly<{
  /** Width and height of one cell, excluding gaps, in CSS pixels. */
  width: number;
  height: number;
  gapX?: number;
  gapY?: number;
}>;

export type AspectRatio = number | Readonly<{ pixels: number }>;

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
  /** Width / height in cells, or in CSS pixels including interior gaps.
   * Pixel ratios apply once cellSize is supplied or the grid is measured.
   * The derived side is rounded to cells and clamped to available space.
   * Before measurement a missing side uses its minimum size. */
  aspectRatio?: AspectRatio;
  /** Run after the grid's rules in array order. Returning null vetoes the edit. */
  constraints?: readonly ItemConstraint[];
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

export type ConstraintContext = {
  cols: number;
  rows?: number;
  item: GridBox;
  items: readonly GridBox[];
  handle?: ResizeHandle;
};
type Position = Pick<GridBox, 'x' | 'y'>;
type Size = Pick<GridBox, 'w' | 'h'>;
export type PositionConstraint = (
  position: Position,
  context: ConstraintContext,
) => Position | null;
export type SizeConstraint = (
  size: Size,
  context: ConstraintContext,
) => Size | null;

export type ItemConstraint =
  | { constrainPosition: PositionConstraint; constrainSize?: SizeConstraint }
  | { constrainPosition?: PositionConstraint; constrainSize: SizeConstraint };
