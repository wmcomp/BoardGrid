export const defaultGrid = {
  autoGrowGroups: false,
  autoGrowGroupsOnResize: false,
  autoPlaceOnDrop: true,
  background: false,
  collision: 'push' as 'push' | 'prevent' | 'overlap',
  contained: false,
  dragHeading: false,
  overscan: 2,
  packing: 'none' as 'none' | 'vertical' | 'horizontal' | 'wrap',
  resizable: true,
  showCatalog: false,
  showStats: false,
  styleless: false,
  transform: false,
  virtualize: false,
};

export type GridSettings = typeof defaultGrid;
export const gridKeys = Object.keys(defaultGrid) as (keyof GridSettings)[];
