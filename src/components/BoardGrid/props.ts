import type {
  ComponentProps,
  CSSProperties,
  PropsWithChildren,
  ReactNode,
  Ref,
} from 'react';
import type { GridSpacing } from './coordinates.js';
import type {
  BoardDropEvent,
  BoardEvents,
  BoardInteractionEvent,
  DropConfig,
} from './events.js';
import type { GridOptions, LayoutPolicy } from './layout.js';
import type { LayoutInput, LayoutItem, ResizeHandle } from './types.js';

export type PositionStrategy<T extends object = PropsWithChildren> =
  'absolute' | 'transform' | ((item: LayoutItem<T>) => CSSProperties);

export type GroupHeaderControls = {
  collapsible: boolean;
  collapsed: boolean;
  toggle: () => void;
};

export type Presentation<T extends object> = PropsWithChildren<{
  /** Decorative layer rendered under the cards, e.g. <GridBackground />. */
  background?: ReactNode;
  customHandle?: boolean;
  /** Accessible item name for move and resize buttons. Blank names fall back to the ID. */
  getItemLabel?: (item: LayoutItem<T>) => string;
  /** Localize keyboard feedback, including blocked steps and cancellation. */
  getKeyboardAnnouncement?: (
    event: BoardInteractionEvent<T>,
    phase: 'start' | 'update' | 'unchanged' | 'stop',
  ) => string;
  group?: string;
  positionStrategy?: PositionStrategy<T>;
  renderResizeHandle?: (handle: ResizeHandle, item: LayoutItem<T>) => ReactNode;
  renderGroupHeader?: (
    item: LayoutItem<T>,
    controls: GroupHeaderControls,
  ) => ReactNode;
  renderItem?: (item: LayoutItem<T>) => ReactNode;
  rowHeight?: number;
  styleless?: boolean;
  /** Mount visible rows plus an optional buffer on each side (default 2 rows). */
  virtualize?:
    | boolean
    | {
        overscan?: number;
        /** Return false to skip probing an offscreen widget for Tab stops.
         * Built-in editing controls remain reachable. */
        isItemFocusable?: (item: LayoutItem<T>) => boolean;
      };
}>;

export type BoardGridProps<T extends object = PropsWithChildren> =
  Presentation<T> &
    BoardEvents<T> &
    GridOptions & {
      /** Expand groups vertically when moving a child needs additional rows. */
      autoGrowGroups?: boolean;
      /** Allow a child resize to grow the group and displace neighboring rows. */
      autoGrowGroupsOnResize?: boolean;
      autoPlaceOnDrop?: boolean;
      /** Validate the receiving board before showing or committing a transfer. */
      canDrop?: (next: LayoutItem<T>[]) => boolean;
      /** Allow group headers to hide their contents without editing the layout. */
      collapsibleGroups?: boolean;
      /** Cap collapsed root groups in pixels when rowHeight is set. */
      collapsedGroupHeight?: number;
      /** Controlled IDs of collapsed groups on the root grid. */
      collapsedGroups?: readonly string[];
      onCollapsedGroupsChange?: (ids: string[]) => void;
      className?: string;
      /** Insets of the root grid in CSS pixels, independent of card gaps. */
      containerPadding?: GridSpacing;
      containerRef?: Ref<HTMLDivElement>;
      /** CSS selector for a card's pointer drag area, including descendants. */
      dragHandle?: string;
      /** Veto pointer drags here. Used alone, the rest of the card is draggable. */
      dragCancel?: string;
      /** Start a move after more than this distance in CSS pixels (default 5). */
      dragThreshold?: number;
      dropConfig?: DropConfig<T>;
      gap?: GridSpacing;
      onDrop?: (event: BoardDropEvent<T>) => void;
      /** Scale applied by an ancestor's CSS transform. */
      transformScale?: number;
      /** Changing the key cancels an active edit while retaining widget state. */
      layoutKey?: string;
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
    gridOptions?: LayoutPolicy;
    onChangeLayout?: (layout: LayoutItem<T>) => void;
    styleless?: boolean;
    verticalCompact?: boolean;
  };

export type CardFrameProps<
  T extends object,
  U extends object,
> = CardProps<T> & {
  groupControls?: GroupHeaderControls;
  itemLabel?: string;
  position?: LayoutItem<T>;
  renderResizeHandle?: Presentation<T>['renderResizeHandle'];
  local?: LayoutItem<U>;
};

export type HandleTarget = { cardId: string; cardLabel: string };
export type HandleButtonProps = ComponentProps<'button'> &
  HandleTarget & { handle?: ResizeHandle };
