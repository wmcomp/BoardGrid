import { type PropsWithChildren, useMemo, useState } from 'react';
import { emptyLayouts, rootPath } from './constant.js';
import { GridSurface } from './GridSurface.js';
import { createLayout } from './layout.js';
import type { BoardGridProps } from './props.js';
import type { GroupPreview } from './surface.js';
import { useGridOptions } from './useGridOptions.js';
import { useGroupCollapse } from './useGroupCollapse.js';

export function BoardGrid<T extends object = PropsWithChildren>(
  props: BoardGridProps<T>,
) {
  const {
    autoGrowGroups = false,
    autoGrowGroupsOnResize = false,
    autoPlaceOnDrop = false,
    canDrop,
    className,
    collapsedGroupHeight,
    containerRef,
    layouts = emptyLayouts,
    gap = 0,
    onChange,
    readOnly,
    showResizeHandles = true,
    transferGroup,
    transformScale = 1,
    children,
    customHandle,
    getItemLabel,
    getKeyboardAnnouncement,
    group,
    renderGroupHeader,
    positionStrategy,
    renderResizeHandle,
    renderItem,
    rowHeight,
    styleless,
    virtualize,
    dropConfig,
    onDrop,
  } = props;
  const intervals = typeof gap === 'number' ? ([gap, gap] as const) : gap;
  if (
    intervals.length !== 2 ||
    intervals.some((value) => !Number.isFinite(value) || value < 0) ||
    [rowHeight, collapsedGroupHeight].some(
      (value) => value !== undefined && (!Number.isFinite(value) || value <= 0),
    )
  ) {
    throw new RangeError('Invalid grid gap or row height');
  }
  if (!Number.isFinite(transformScale) || transformScale <= 0)
    throw new RangeError('Invalid grid transformScale');

  const options = useGridOptions(props);
  const items = useMemo(
    () => createLayout(layouts, options),
    [layouts, options],
  );
  const [growth, setGrowth] = useState<GroupPreview<T>>();
  const collapse = useGroupCollapse(props);
  const board = {
    autoGrowGroups,
    autoGrowGroupsOnResize,
    autoPlaceOnDrop,
    canDrop,
    collapse,
    dropConfig,
    events: props,
    growth,
    items,
    layoutKey: props.layoutKey,
    layouts,
    onChange: readOnly ? undefined : onChange,
    onDrop,
    options,
    setGrowth,
    showResizeHandles,
    transferGroup,
    transformScale,
  };
  return (
    <div className={className} ref={containerRef}>
      <GridSurface
        board={board}
        cols={options.cols}
        customHandle={customHandle}
        gap={intervals}
        getItemLabel={getItemLabel}
        getKeyboardAnnouncement={getKeyboardAnnouncement}
        group={group}
        items={items}
        path={rootPath}
        positionStrategy={positionStrategy}
        renderGroupHeader={renderGroupHeader}
        renderItem={renderItem}
        renderResizeHandle={renderResizeHandle}
        rowHeight={rowHeight}
        rows={options.rows}
        styleless={styleless}
        virtualize={virtualize}
      >
        {children}
      </GridSurface>
    </div>
  );
}
