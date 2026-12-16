import { clsx } from 'clsx';
import { type CSSProperties, type ReactNode, useContext, useMemo } from 'react';
import { BoardDragHandle } from './BoardDragHandle.js';
import { directions } from './constant.js';
import {
  BoardStyleless,
  DraggableCard,
  GridCardContext,
  GridControls,
} from './context.js';
import { HandleButton } from './HandleButton.js';
import type { CardFrameProps } from './props.js';
import css from './style.module.css';
import type { LayoutItem } from './types.js';

export function CardFrame<T extends object, U extends object>({
  layout,
  position = layout,
  local,
  itemLabel,
  renderResizeHandle,
  groupControls,
  groupHeader,
  children,
  className,
  style,
  ...props
}: CardFrameProps<T, U>) {
  const controls = useContext(GridControls);
  const styleless = useContext(BoardStyleless);
  const parent = useContext(GridCardContext);
  const nested = parent !== null && typeof parent !== 'function';
  const { x = 0, y = 0, w = 1, h = 1 } = position ?? {};
  const collapsed = groupControls?.collapsed;
  const name = local?.title ?? layout?.title;
  const title = name ?? (layout?.children ? 'Группа' : undefined);
  const groupName =
    (typeof name === 'string' && name.trim()) || itemLabel || layout?.i;
  // A local title (including an explicit false) takes precedence over the
  // board's title even if renderItem creates a new React element for it.
  const inheritedTitle = nested && parent.id === layout?.i && parent.ownsTitle;
  const ownsTitle = inheritedTitle || groupHeader != null || title != null;
  const cardId = controls && !layout?.static ? layout?.i : undefined;
  const target = useMemo(
    () =>
      cardId === undefined
        ? null
        : { cardId, cardLabel: itemLabel?.trim() || cardId },
    [cardId, itemLabel],
  );
  const draggable = layout?.isDraggable === false ? null : target;
  const resizable =
    !collapsed && controls?.showResizeHandles && layout?.isResizable !== false
      ? target
      : null;
  const active =
    controls?.active?.id === layout?.i ? controls?.active : undefined;

  function widget<V extends object>(source?: LayoutItem<V>) {
    const { component: Component, payload } = source ?? {};
    if (Component) return <Component {...(payload ?? ({} as V))} />;
    return (payload as { children?: ReactNode } | undefined)?.children;
  }

  // The explicit card and board may use different component prop types.
  let content = children;
  if (content === undefined)
    content =
      local?.component || local?.payload ? widget(local) : widget(layout);

  return (
    <div
      {...props}
      className={clsx(
        nested ? css.contentCard : css.boardCard,
        !styleless && css.styled,
        active && css.active,
        active?.mode === 'pointer' && css.pointer,
        className,
      )}
      data-board-active={active?.mode}
      data-board-card={nested ? undefined : layout?.i}
      data-board-collapsed={collapsed ? '' : undefined}
      data-board-group={!nested && layout?.children ? layout.i : undefined}
      data-board-styleless={styleless ? '' : undefined}
      style={
        nested
          ? style
          : ({
              '--board-card-height': h,
              '--board-card-position-x': x,
              '--board-card-position-y': y,
              '--board-card-width': w,
              ...style,
            } as CSSProperties)
      }
    >
      <DraggableCard.Provider value={draggable}>
        {(!controls?.customHandle ||
          (layout?.children && groupHeader == null)) && (
          <BoardDragHandle className={css.defaultHandle} />
        )}
        <GridCardContext.Provider value={{ id: layout?.i, ownsTitle }}>
          {groupControls?.collapsible && groupHeader == null && (
            <button
              aria-expanded={!collapsed}
              aria-label={`${collapsed ? 'Развернуть' : 'Свернуть'} группу «${groupName}»`}
              className={css.groupToggle}
              onClick={groupControls.toggle}
              type="button"
            />
          )}
          {groupHeader ??
            (!inheritedTitle && title != null && typeof title !== 'boolean' && (
              <div className={css.title} data-board-title="">
                {title}
              </div>
            ))}
          {!collapsed && content}
        </GridCardContext.Provider>
      </DraggableCard.Provider>
      {resizable &&
        (layout?.resizeHandles ?? directions).map((handle) => (
          <HandleButton
            {...resizable}
            data-board-custom-resize={renderResizeHandle ? '' : undefined}
            handle={handle}
            key={handle}
            title="Потяните мышью или нажмите для изменения размера стрелками"
          >
            {layout && renderResizeHandle?.(handle, layout)}
          </HandleButton>
        ))}
    </div>
  );
}
