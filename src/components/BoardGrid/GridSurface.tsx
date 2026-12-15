import type { CSSProperties } from 'react';
import { CardFrame } from './CardFrame.js';
import { GridCardContext, GridControls } from './context.js';
import { type Surface, useInteraction } from './interaction.js';
import { countRows } from './layout.js';
import type { FrameProps, Presentation } from './props.js';
import css from './style.module.css';
import type { LayoutItem } from './types.js';

export function GridSurface<T extends object>({
  children,
  customHandle,
  getItemLabel,
  group,
  renderGroupHeader,
  renderItem,
  rowHeight,
  ...grid
}: Surface<T> & Presentation<T>) {
  const { controls, display, minHeight, ref, reservedRows } = useInteraction(
    { ...grid, rowHeight },
    customHandle,
  );
  const { cols, rows, gap, path, board } = grid;
  const count = rows ?? reservedRows ?? countRows(display);

  function renderCard<U extends object>(
    item: LayoutItem<T>,
    props?: FrameProps,
    local?: LayoutItem<U>,
  ) {
    let content = props?.children;
    if (content === undefined && item.children) {
      content = (
        <GridSurface
          board={board}
          cols={item.w}
          customHandle={customHandle}
          gap={gap}
          getItemLabel={getItemLabel}
          group={item.i}
          items={item.children}
          path={[...path, item.i]}
          renderGroupHeader={renderGroupHeader}
          renderItem={renderItem}
          rowHeight={rowHeight}
          rows={item.h}
        />
      );
    } else if (content === undefined) {
      content = renderItem?.(item);
    }
    return (
      <CardFrame
        {...props}
        groupHeader={
          props?.groupHeader ?? (item.children && renderGroupHeader?.(item))
        }
        itemLabel={getItemLabel?.(item)}
        key={item.i}
        layout={item}
        local={local}
      >
        {content}
      </CardFrame>
    );
  }

  const byId = children ? new Map(display.map((item) => [item.i, item])) : null;
  function renderChild<U extends object>(
    layout: LayoutItem<U>,
    props: FrameProps,
  ) {
    const item = byId?.get(layout.i);
    return item ? renderCard(item, props, layout) : null;
  }

  return (
    <GridControls.Provider value={controls}>
      <div className={css.boardGridOuter} style={{ minHeight }}>
        <div
          className={css.boardGrid}
          data-board-grid={group ?? ''}
          ref={ref}
          style={
            {
              '--board-columns': cols,
              '--board-gap': `${gap}px`,
              '--board-row-height': rowHeight ? `${rowHeight}px` : undefined,
              '--board-rows': count,
              height: path.length ? '100%' : undefined,
            } as CSSProperties
          }
        >
          <GridCardContext.Provider value={byId ? renderChild : null}>
            {children || display.map((item) => renderCard(item))}
          </GridCardContext.Provider>
        </div>
      </div>
    </GridControls.Provider>
  );
}
