import { clsx } from 'clsx';
import { type CSSProperties, useCallback, useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CardFrame } from './CardFrame.js';
import { BoardStyleless, GridCardContext, GridControls } from './context.js';
import { GridItem } from './GridItem.js';
import { type Surface, useInteraction } from './interaction.js';
import { countRows } from './layout.js';
import type { FrameProps, Presentation } from './props.js';
import css from './style.module.css';
import type { LayoutItem } from './types.js';
import { useKeyboardAnnouncements } from './useKeyboardAnnouncements.js';
import { useVirtualRows } from './useVirtualRows.js';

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
  virtualize,
  ...grid
}: Surface<T> & Presentation<T>) {
  const { announcement, announce } = useKeyboardAnnouncements(
    getItemLabel,
    getKeyboardAnnouncement,
  );
  const {
    activeControls,
    controls,
    display,
    minHeight,
    ref,
    reservedRows,
    placeholder,
  } = useInteraction({ ...grid, rowHeight }, customHandle, announce);
  const { cols, rows, gap, path, board } = grid;
  const inherited = useContext(BoardStyleless);
  // Groups follow their card. A BoardGrid mounted inside a widget starts fresh.
  const unstyled = path.length ? inherited : styleless;
  const [columnGap, rowGap] = gap;
  const count = rows ?? reservedRows ?? countRows(display);
  const isItemFocusable =
    typeof virtualize === 'object' ? virtualize.isItemFocusable : undefined;
  const customWidgets = !!children || !!renderItem;
  const canTab = useCallback(
    (item: LayoutItem<T>) => {
      // A static parent does not disable its children's editing controls.
      if (controls && item.children) return true;
      if (
        controls &&
        !item.static &&
        ((!controls.customHandle && item.isDraggable !== false) ||
          (controls.showResizeHandles &&
            item.isResizable !== false &&
            item.resizeHandles?.length !== 0))
      )
        return true;
      if (isItemFocusable) return isItemFocusable(item);
      // Plain data with only text cannot contribute a Tab stop. Treat
      // arbitrary React nodes and groups as unknown until mounted.
      const content = (item.payload as { children?: unknown })?.children;
      return (
        customWidgets ||
        !!item.component ||
        !!item.children ||
        (item.title != null && typeof item.title === 'object') ||
        (content != null && typeof content === 'object')
      );
    },
    [controls, customWidgets, isItemFocusable],
  );
  // Virtualize groups as a unit. Only the root can toggle windowing.
  const { edges, visible } = useVirtualRows(path.length ? null : ref, {
    activeId: activeControls?.active.id ?? board.growth?.path[path.length],
    canTab,
    gap: rowGap,
    items: display,
    rows: count,
    scale: board.transformScale,
    virtualize,
  });

  // A gesture can re-render the owner of useBoardGrid. Only nested grids
  // need the new board object and its event handlers on every such render.
  const renderCard = useCallback(
    function renderCard<U extends object>(
      item: LayoutItem<T>,
      props?: FrameProps,
      local?: LayoutItem<U>,
    ) {
      const content =
        props?.children === undefined && !item.children
          ? renderItem?.(item)
          : props?.children;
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
      getItemLabel,
      positionStrategy,
      renderGroupHeader,
      renderItem,
      renderResizeHandle,
    ],
  );

  const ChildGrid = GridSurface<T>;
  const renderGroup = useCallback(
    function renderGroup<U extends object>(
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
      }
      return renderCard(item, { ...props, children: content }, local);
    },
    [
      board,
      customHandle,
      gap,
      getItemLabel,
      getKeyboardAnnouncement,
      path,
      positionStrategy,
      renderCard,
      renderGroupHeader,
      renderItem,
      renderResizeHandle,
      rowHeight,
    ],
  );

  // Full grids reuse the inactive elements during previews. Virtual grids
  // create elements only for the current window and keep the original keys.
  const windowed = !!visible;
  const frames = useMemo(() => {
    if (children || windowed) return null;
    return grid.items.map((item) => (
      <GridItem
        controls={controls}
        item={item}
        key={`card-${item.i}`}
        renderCard={item.children ? renderGroup : renderCard}
      />
    ));
  }, [children, controls, grid.items, renderCard, renderGroup, windowed]);
  const byId = children
    ? new Map(display.map((item, index) => [item.i, index]))
    : null;
  function renderChild<U extends object>(
    layout: LayoutItem<U>,
    props: FrameProps,
  ) {
    const index = byId?.get(layout.i);
    if (index === undefined) return null;
    const item = display[index];
    // A matched, hidden card must not fall back to a standalone BoardCard.
    if (visible && !visible(item))
      return <template data-board-end={index + 1} data-board-start={index} />;
    return (
      <GridControls.Provider value={controlsFor(item)}>
        {item.children
          ? renderGroup(item, props, layout)
          : renderCard(item, props, layout)}
      </GridControls.Provider>
    );
  }
  function controlsFor(item: LayoutItem<T>) {
    return activeControls?.active.id === item.i ? activeControls : controls;
  }

  function renderItems() {
    const nodes = [];
    for (let i = 0; i < display.length; i++) {
      const item = display[i];
      if (visible && !visible(item)) {
        const start = i;
        while (i + 1 < display.length && !visible(display[i + 1])) i++;
        nodes.push(
          <template
            data-board-end={i + 1}
            data-board-start={start}
            key={`gap-${start}`}
          />,
        );
        continue;
      }
      const value = controlsFor(item);
      nodes.push(
        frames && item === grid.items[i] && value === controls ? (
          frames[i]
        ) : (
          <GridItem
            controls={value}
            item={item}
            key={`card-${item.i}`}
            renderCard={item.children ? renderGroup : renderCard}
          />
        ),
      );
    }
    return nodes;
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
              {children || renderItems()}
            </GridCardContext.Provider>
          </BoardStyleless.Provider>
          {edges &&
            Object.entries(edges).map(([key, row]) => (
              <span
                aria-hidden="true"
                className={css.virtualEdge}
                data-board-edge=""
                key={key}
                style={{ top: `calc(var(--step-y) * ${row})` }}
              />
            ))}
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
