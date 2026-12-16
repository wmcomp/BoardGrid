import { clsx } from 'clsx';
import {
  type CSSProperties,
  type Ref,
  useCallback,
  useContext,
  useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import { BackgroundRows } from '../GridBackground/index.js';
import { CardFrame } from './CardFrame.js';
import { BoardStyleless, GridCardContext, GridControls } from './context.js';
import { projectRows } from './displayRows.js';
import { GridItem } from './GridItem.js';
import { useInteraction } from './interaction.js';
import { countRows } from './layout.js';
import type { FrameProps, Presentation } from './props.js';
import css from './style.module.css';
import type { Surface } from './surface.js';
import type { LayoutItem } from './types.js';
import { useKeyboardAnnouncements } from './useKeyboardAnnouncements.js';
import { useVirtualRows } from './useVirtualRows.js';

export function GridSurface<T extends object>({
  background,
  children,
  customHandle,
  getItemLabel,
  getKeyboardAnnouncement,
  group,
  positionStrategy,
  renderResizeHandle,
  renderGroupHeader,
  renderItem,
  rootRef,
  rowHeight,
  styleless = false,
  virtualize,
  ...grid
}: Surface<T> & Presentation<T> & { rootRef?: Ref<HTMLDivElement> }) {
  const { announcement, announce } = useKeyboardAnnouncements(
    getItemLabel,
    getKeyboardAnnouncement,
  );
  const { cols, rows, gap, path, board } = grid;
  const { collapse, padding } = board;
  const collapsed = collapse?.groups(path);
  const span = path.length ? 1 : (collapse?.span ?? 1);
  const original = useMemo(
    () => projectRows(grid.items, collapsed, span),
    [grid.items, collapsed, span],
  );
  const {
    activeControls,
    controls,
    display,
    dragEvents,
    minHeight,
    ref,
    reservedRows,
    placeholder,
  } = useInteraction(
    { ...grid, projection: original, rowHeight },
    customHandle,
    announce,
  );
  const projection = useMemo(
    () =>
      display === grid.items ? original : projectRows(display, collapsed, span),
    [display, grid.items, original, collapsed, span],
  );
  const inherited = useContext(BoardStyleless);
  // Groups follow their card. A BoardGrid mounted inside a widget starts fresh.
  const unstyled = path.length ? inherited : styleless;
  const [columnGap, rowGap] = gap;
  const total = rows ?? reservedRows ?? countRows(display);
  const count = projection?.displayRow(total) ?? total;
  const isItemFocusable =
    typeof virtualize === 'object' ? virtualize.isItemFocusable : undefined;
  const customWidgets = !!children || !!renderItem;
  const canTab = useCallback(
    (item: LayoutItem<T>) => {
      // A static parent does not disable its children's editing controls.
      if ((controls || collapse) && item.children) return true;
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
    [collapse, controls, customWidgets, isItemFocusable],
  );
  // Virtualize groups as a unit. Only the root can toggle windowing.
  const { edges, visible } = useVirtualRows(path.length ? null : ref, {
    activeId: activeControls?.active.id ?? board.growth?.path[path.length],
    canTab,
    gap: rowGap,
    items: display,
    projection,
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
      const position = projection?.position(item) ?? item;
      const groupControls = item.children
        ? {
            collapsed: !!collapsed?.has(item.i),
            collapsible:
              !!collapse && (!!path.length || collapse.canToggleRoot),
            toggle: () => collapse?.toggle(path, item.i),
          }
        : undefined;
      return (
        <CardFrame
          {...props}
          groupControls={groupControls}
          groupHeader={
            props?.groupHeader ??
            (groupControls && renderGroupHeader?.(item, groupControls))
          }
          itemLabel={getItemLabel?.(item)}
          key={item.i}
          layout={item}
          local={local}
          position={position}
          renderResizeHandle={renderResizeHandle}
          style={
            typeof positionStrategy === 'function'
              ? { ...positionStrategy(position), ...props?.style }
              : props?.style
          }
        >
          {content}
        </CardFrame>
      );
    },
    [
      collapse,
      collapsed,
      getItemLabel,
      path,
      positionStrategy,
      projection,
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
      <div
        className={css.boardGridOuter}
        ref={rootRef}
        style={{
          minHeight,
          ...(!path.length &&
            (padding[0] || padding[1]) && {
              boxSizing: 'content-box',
              padding: `${padding[1]}px ${padding[0]}px`,
            }),
        }}
      >
        <div
          className={clsx(
            css.boardGrid,
            rows === undefined && css.autoRows,
            columnGap === rowGap && span === 1 && css.uniformGaps,
            !unstyled && css.styled,
          )}
          data-board-grid={group ?? ''}
          data-board-position={
            positionStrategy === 'transform' ? 'transform' : undefined
          }
          data-board-styleless={unstyled ? '' : undefined}
          {...dragEvents}
          ref={ref}
          style={
            {
              '--board-columns': cols,
              '--board-gap': `${columnGap}px`,
              '--board-parent-rows': path.length ? total : undefined,
              '--board-row-gap': `${rowGap}px`,
              '--board-row-height': rowHeight ? `${rowHeight}px` : undefined,
              '--board-rows': projection?.offset(count) ?? count,
            } as CSSProperties
          }
        >
          {background && (
            <BackgroundRows.Provider value={projection}>
              {background}
            </BackgroundRows.Provider>
          )}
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
                style={{
                  top: `calc(var(--step-y) * ${projection?.offset(row) ?? row})`,
                }}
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
