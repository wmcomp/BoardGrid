import type { PropsWithChildren } from 'react';
import type {
  BoardGridProps,
  GridOptions,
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

export type ResponsiveLayoutOptions<T extends object = PropsWithChildren> =
  ContainerWidthOptions &
    Pick<GridOptions, 'allowOverlap' | 'itemsPerRow' | 'rows'> & {
      /** Minimum container width in CSS pixels, inclusive. */
      breakpoints?: Breakpoints;
      cols?: Breakpoints;
      layouts?: ResponsiveLayouts<T>;
    };

export type ResponsiveLayoutProps<T extends object = PropsWithChildren> =
  ResponsiveLayoutOptions<T> & {
    onBreakpointChange?: (breakpoint: string, cols: number) => void;
    onWidthChange?: (width: number) => void;
    onChange?: (
      layouts: ResponsiveLayouts<T>,
      breakpoint: string,
      layout: LayoutItem<T>[],
    ) => void;
  };

export type GapMap = Readonly<Partial<Record<string, BoardGridProps['gap']>>>;

export type ResponsiveBoardGridProps<T extends object = PropsWithChildren> =
  Omit<
    BoardGridProps<T>,
    'cols' | 'containerRef' | 'gap' | 'layoutKey' | 'layouts' | 'onChange'
  > &
    ResponsiveLayoutProps<T> & {
      /** A shared gap or per-breakpoint gaps. Missing entries use zero. */
      gap?: BoardGridProps['gap'] | GapMap;
    };
