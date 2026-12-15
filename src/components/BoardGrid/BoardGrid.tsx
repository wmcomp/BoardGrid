import { type PropsWithChildren, useMemo } from 'react';
import { emptyLayouts, rootPath } from './constant.js';
import { GridSurface } from './GridSurface.js';
import { createLayout } from './layout.js';
import type { BoardGridProps } from './props.js';
import { useGridOptions } from './useGridOptions.js';

export function BoardGrid<T extends object = PropsWithChildren>(
  props: BoardGridProps<T>,
) {
  const {
    autoPlaceOnDrop = false,
    canDrop,
    className,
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
    dropConfig,
    onDrop,
  } = props;
  const intervals = typeof gap === 'number' ? ([gap, gap] as const) : gap;
  if (
    intervals.length !== 2 ||
    intervals.some((value) => !Number.isFinite(value) || value < 0) ||
    (rowHeight !== undefined && (!Number.isFinite(rowHeight) || rowHeight <= 0))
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
  const board = {
    autoPlaceOnDrop,
    canDrop,
    dropConfig,
    events: props,
    items,
    layoutKey: props.layoutKey,
    layouts,
    onChange: readOnly ? undefined : onChange,
    onDrop,
    options,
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
      >
        {children}
      </GridSurface>
    </div>
  );
}
