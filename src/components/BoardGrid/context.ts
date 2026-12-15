import {
  createContext,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { FrameProps, HandleTarget } from './props.js';
import type { LayoutItem, ResizeHandle } from './types.js';

export type Interaction = {
  handle?: ResizeHandle;
  id: string;
  mode: 'keyboard' | 'pointer';
};

export type Controls = {
  active?: Interaction;
  customHandle?: boolean;
  showResizeHandles: boolean;
  start: (event: ReactPointerEvent, id: string, handle?: ResizeHandle) => void;
  step: (event: KeyboardEvent) => void;
  toggle: (
    event: MouseEvent<HTMLButtonElement>,
    id: string,
    handle?: ResizeHandle,
  ) => void;
};

export const GridControls = createContext<Controls | null>(null);
export const DraggableCard = createContext<HandleTarget | null>(null);

type RenderCard = <T extends object>(
  layout: LayoutItem<T>,
  props: FrameProps,
) => ReactElement | null;

// Only explicit children may claim a card from the enclosing grid by id.
export const GridCardContext = createContext<
  { id?: string; ownsTitle: boolean } | RenderCard | null
>(null);

export const BoardStyleless = createContext(false);
