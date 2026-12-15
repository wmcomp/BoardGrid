import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import type { GridOptions } from './layout.js';
import type { LayoutInput, LayoutItem, ResizeHandle } from './types.js';

export type Presentation<T extends object> = PropsWithChildren<{
  customHandle?: boolean;
  /** Accessible item name for move and resize buttons. Blank names fall back to the ID. */
  getItemLabel?: (item: LayoutItem<T>) => string;
  group?: string;
  renderGroupHeader?: (item: LayoutItem<T>) => ReactNode;
  renderItem?: (item: LayoutItem<T>) => ReactNode;
  rowHeight?: number;
}>;

export type BoardGridProps<T extends object = PropsWithChildren> =
  Presentation<T> &
    GridOptions & {
      autoPlaceOnDrop?: boolean;
      /** Validate the receiving board before showing or committing a transfer. */
      canDrop?: (next: LayoutItem<T>[]) => boolean;
      className?: string;
      gap?: number;
      layouts?: readonly LayoutInput<T>[];
      onChange?: (layouts: LayoutItem<T>[]) => void;
      readOnly?: boolean;
      /** Show resize controls throughout the board without changing automatic placement rules. */
      showResizeHandles?: boolean;
      transferGroup?: string;
    };

export type FrameProps = ComponentProps<'div'> & { groupHeader?: ReactNode };

type CardProps<T extends object> = FrameProps & { layout?: LayoutItem<T> };

export type BoardCardProps<T extends object = PropsWithChildren> =
  CardProps<T> & {
    onChangeLayout?: (layout: LayoutItem<T>) => void;
    verticalCompact?: boolean;
  };

export type CardFrameProps<
  T extends object,
  U extends object,
> = CardProps<T> & {
  itemLabel?: string;
  local?: LayoutItem<U>;
};

export type HandleTarget = { cardId: string; cardLabel: string };
export type HandleButtonProps = ComponentProps<'button'> &
  HandleTarget & { handle?: ResizeHandle };
