import { type PropsWithChildren, useMemo, useState } from 'react';
import { clickTolerance, emptyLayouts, rootPath } from './constant.js';
import { spacing } from './coordinates.js';
import { GridSurface } from './GridSurface.js';
import { createLayout } from './layout.js';
import type { BoardGridProps } from './props.js';
import type { GroupPreview } from './surface.js';
import { useGridOptions } from './useGridOptions.js';
import { useGroupCollapse } from './useGroupCollapse.js';
import { useRootCellSize } from './useRootCellSize.js';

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
    dragCancel,
    dragHandle,
    dragThreshold = clickTolerance,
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
  const intervals = spacing(gap);
  const padding = spacing(props.containerPadding);
  if (
    [rowHeight, collapsedGroupHeight].some(
      (value) => value !== undefined && (!Number.isFinite(value) || value <= 0),
    )
  ) {
    throw new RangeError('Invalid grid gap or row height');
  }
  if (!Number.isFinite(transformScale) || transformScale <= 0)
    throw new RangeError('Invalid grid transformScale');
  if (!Number.isFinite(dragThreshold) || dragThreshold < 0)
    throw new RangeError('Invalid grid dragThreshold');

  const collapse = useGroupCollapse(props);
  const { ref, size } = useRootCellSize(
    props,
    padding[0],
    !collapse || collapse.span === 1,
  );
  const options = useGridOptions({ ...props, cellSize: size });
  const items = useMemo(
    () => createLayout(layouts, options),
    [layouts, options],
  );
  const [growth, setGrowth] = useState<GroupPreview<T>>();
  const board = {
    autoGrowGroups,
    autoGrowGroupsOnResize,
    autoPlaceOnDrop,
    canDrop,
    collapse,
    dragCancel,
    dragHandle,
    dragThreshold,
    dropConfig,
    events: props,
    growth,
    items,
    layoutKey: props.layoutKey,
    layouts,
    onChange: readOnly ? undefined : onChange,
    onDrop,
    options,
    padding,
    setGrowth,
    showResizeHandles,
    transferGroup,
    transformScale,
  };
  return (
    <div className={className} ref={containerRef}>
      <GridSurface
        background={props.background}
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
        rootRef={ref}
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
