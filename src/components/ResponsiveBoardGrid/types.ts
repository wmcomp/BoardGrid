import type { PropsWithChildren } from 'react';
import type {
  BoardGridProps,
  GridOptions,
  GridSpacing,
  LayoutInput,
  LayoutItem,
} from '../BoardGrid/index.js';

export type Breakpoints = Readonly<Record<string, number>>;

export type ResponsiveLayouts<T extends object = PropsWithChildren> = Readonly<
  Partial<Record<string, readonly LayoutInput<T>[]>>
>;

export type ContainerWidthOptions = {
  /** Use a fixed width instead of observing the container. */
  width?: number;
  /** Used during SSR and until the first observation. */
  initialWidth?: number;
};

export type SpacingMap = Readonly<Partial<Record<string, GridSpacing>>>;

export type ResponsiveLayoutOptions<T extends object = PropsWithChildren> =
  ContainerWidthOptions &
    Pick<GridOptions, 'allowOverlap' | 'cellSize' | 'itemsPerRow' | 'rows'> & {
      /** Minimum container width in CSS pixels, inclusive. */
      breakpoints?: Breakpoints;
      cols?: Breakpoints;
      layouts?: ResponsiveLayouts<T>;
      /** Shared or per-breakpoint spacing. Missing entries use zero. */
      gap?: GridSpacing | SpacingMap;
      containerPadding?: GridSpacing | SpacingMap;
      collapsedGroupHeight?: number;
      rowHeight?: number;
    };

export type ResponsiveLayoutProps<T extends object = PropsWithChildren> =
  ResponsiveLayoutOptions<T> & {
    /** Pass wrapCompactor to retain automatic input order across breakpoints. */
    compactor?: GridOptions['compactor'];
    onBreakpointChange?: (breakpoint: string, cols: number) => void;
    onWidthChange?: (width: number) => void;
    onChange?: (
      layouts: ResponsiveLayouts<T>,
      breakpoint: string,
      layout: LayoutItem<T>[],
    ) => void;
  };

export type ResponsiveBoardGridProps<T extends object = PropsWithChildren> =
  Omit<
    BoardGridProps<T>,
    | 'cols'
    | 'containerPadding'
    | 'containerRef'
    | 'gap'
    | 'layoutKey'
    | 'layouts'
    | 'onChange'
  > &
    ResponsiveLayoutProps<T>;
