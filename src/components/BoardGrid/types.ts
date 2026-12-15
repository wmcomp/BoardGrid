import type { FC, PropsWithChildren, ReactNode } from 'react';

export type ResizeHandle = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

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

type Geometry = 'x' | 'y' | 'w' | 'h';
export type LayoutInput<T extends object = PropsWithChildren> = Omit<
  LayoutItem<T>,
  Geometry
> &
  Partial<Pick<LayoutItem<T>, Geometry>>;
