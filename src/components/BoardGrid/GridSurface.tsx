import { clsx } from 'clsx';
import { type CSSProperties, useCallback, useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CardFrame } from './CardFrame.js';
import { BoardStyleless, GridCardContext, GridControls } from './context.js';
import { type Surface, useInteraction } from './interaction.js';
import { countRows } from './layout.js';
import type { FrameProps, Presentation } from './props.js';
import css from './style.module.css';
import type { LayoutItem } from './types.js';
import { useKeyboardAnnouncements } from './useKeyboardAnnouncements.js';

export function GridSurface<T extends object>({
  children,
  customHandle,
  getItemLabel,
  getKeyboardAnnouncement,
  group,
  positionStrategy,
  renderResizeHandle,
  renderGroupHeader,
  renderItem,
  rowHeight,
  styleless = false,
  ...grid
}: Surface<T> & Presentation<T>) {
  const { announcement, announce } = useKeyboardAnnouncements(
    getItemLabel,
    getKeyboardAnnouncement,
  );
  const { controls, display, minHeight, ref, reservedRows, placeholder } =
    useInteraction({ ...grid, rowHeight }, customHandle, announce);
  const { cols, rows, gap, path, board } = grid;
  const inherited = useContext(BoardStyleless);
  // Groups follow their card. A BoardGrid mounted inside a widget starts fresh.
  const unstyled = path.length ? inherited : styleless;
  const [columnGap, rowGap] = gap;
  const count = rows ?? reservedRows ?? countRows(display);
  const ChildGrid = GridSurface<T>;

  const renderCard = useCallback(
    function renderCard<U extends object>(
      item: LayoutItem<T>,
      props?: FrameProps,
      local?: LayoutItem<U>,
    ) {
      let content = props?.children;
      if (content === undefined && item.children) {
        content = (
          <ChildGrid
            board={board}
            cols={item.w}
            customHandle={customHandle}
            gap={gap}
            getItemLabel={getItemLabel}
            getKeyboardAnnouncement={getKeyboardAnnouncement}
            group={item.i}
            items={item.children}
            path={[...path, item.i]}
            positionStrategy={positionStrategy}
            renderGroupHeader={renderGroupHeader}
            renderItem={renderItem}
            renderResizeHandle={renderResizeHandle}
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
          renderResizeHandle={renderResizeHandle}
          style={
            typeof positionStrategy === 'function'
              ? { ...positionStrategy(item), ...props?.style }
              : props?.style
          }
        >
          {content}
        </CardFrame>
      );
    },
    [
      board,
      customHandle,
      gap,
      getItemLabel,
      getKeyboardAnnouncement,
      path,
      positionStrategy,
      renderGroupHeader,
      renderItem,
      renderResizeHandle,
      rowHeight,
    ],
  );

  // Preview operations retain each unaffected item by reference. Reuse its
  // React element, including the application's potentially expensive widget.
  const frames = useMemo(
    () => (children ? null : grid.items.map((item) => renderCard(item))),
    [children, grid.items, renderCard],
  );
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
          className={clsx(
            css.boardGrid,
            rows === undefined && css.autoRows,
            columnGap === rowGap && css.uniformGaps,
            !unstyled && css.styled,
          )}
          data-board-grid={group ?? ''}
          data-board-position={
            positionStrategy === 'transform' ? 'transform' : undefined
          }
          data-board-styleless={unstyled ? '' : undefined}
          ref={ref}
          style={
            {
              '--board-columns': cols,
              '--board-gap': `${columnGap}px`,
              '--board-row-gap': `${rowGap}px`,
              '--board-row-height': rowHeight ? `${rowHeight}px` : undefined,
              '--board-rows': count,
              height: path.length ? '100%' : undefined,
            } as CSSProperties
          }
        >
          {placeholder &&
            createPortal(
              <div
                aria-hidden="true"
                className={css.boardCard}
                data-board-placeholder=""
                style={
                  {
                    '--board-card-height': placeholder.item.h,
                    '--board-card-position-x': placeholder.item.x,
                    '--board-card-position-y': placeholder.item.y,
                    '--board-card-width': placeholder.item.w,
                    ...(typeof positionStrategy === 'function' &&
                      positionStrategy(placeholder.item)),
                    pointerEvents: 'none',
                  } as CSSProperties
                }
              />,
              placeholder.element,
            )}
          <BoardStyleless.Provider value={unstyled}>
            <GridCardContext.Provider value={byId ? renderChild : null}>
              {children ||
                display.map((item, index) =>
                  frames && item === grid.items[index]
                    ? frames[index]
                    : renderCard(item),
                )}
            </GridCardContext.Provider>
          </BoardStyleless.Provider>
        </div>
        {controls && (
          <output
            aria-atomic="true"
            aria-live="polite"
            className={css.announcement}
          >
            <span key={announcement.revision}>{announcement.text}</span>
          </output>
        )}
      </div>
    </GridControls.Provider>
  );
}
