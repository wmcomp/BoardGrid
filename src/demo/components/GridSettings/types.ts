import type { RefObject } from 'react';
import type { GridSettings } from '../../model/grid';

export type GridSettingsProps = {
  ref: RefObject<HTMLElement | null>;
  resetCount: number;
  grid: GridSettings;
  editing: boolean;
  canGroup: boolean;
  onChange: (grid: GridSettings) => void;
  onEdit: (editing: boolean) => void;
  onGroup: () => void;
  onAdd: (groups: number, size: number) => void;
  onReset: () => void;
  close: (keyboard: boolean) => void;
};
