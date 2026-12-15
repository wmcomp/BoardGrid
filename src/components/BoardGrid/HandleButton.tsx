import { clsx } from 'clsx';
import { useContext } from 'react';
import { handles } from './constant.js';
import { BoardStyleless, GridControls } from './context.js';
import type { HandleButtonProps } from './props.js';
import css from './style.module.css';

export function HandleButton({
  cardId,
  cardLabel,
  handle,
  children,
  className,
  onClick,
  onKeyDown,
  onPointerDown,
  title,
  ...props
}: HandleButtonProps) {
  const controls = useContext(GridControls);
  const styleless = useContext(BoardStyleless);
  if (!controls) return null;
  const active = controls.active;
  const selected = active?.id === cardId && active.handle === handle;
  const pressed = selected && active.mode === 'keyboard';
  const action = handle ? 'Изменяйте размер' : 'Перемещайте';
  return (
    <button
      aria-label={
        handle
          ? `Изменить размер ${cardLabel} ${handles[handle]}`
          : `Переместить ${cardLabel}`
      }
      className={clsx(
        css.handle,
        !styleless && css.styled,
        handle && css.resize,
        className,
      )}
      {...props}
      aria-pressed={pressed}
      data-board-drag={handle ? undefined : ''}
      data-board-styleless={styleless ? '' : undefined}
      data-resize={handle}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) controls.toggle(event, cardId, handle);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) event.currentTarget.click();
        } else if (pressed) {
          controls.step(event);
        }
      }}
      onPointerDown={(event) => {
        // Pointer events can reach disabled buttons, including inside a fieldset.
        if (event.currentTarget.matches(':disabled')) return;
        onPointerDown?.(event);
        if (event.defaultPrevented) return;
        // A blur here could restore the layout and move the button before click.
        if (active?.mode === 'keyboard') event.preventDefault();
        else controls.start(event, cardId, handle);
      }}
      title={
        pressed
          ? `${action} стрелками. Нажмите ещё раз или Enter для подтверждения, Escape для отмены`
          : title
      }
      type="button"
    >
      {pressed || (selected && !handle) ? (
        <svg
          aria-hidden="true"
          fill="none"
          height="20"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={pressed ? 1.75 : 2}
          viewBox="0 0 20 20"
          width="20"
        >
          {pressed ? (
            <>
              {handle !== 'e' && handle !== 'w' && (
                <path d="M7.5 4 10 1.5 12.5 4M7.5 16 10 18.5 12.5 16" />
              )}
              {handle !== 'n' && handle !== 's' && (
                <path d="M4 7.5 1.5 10 4 12.5M16 7.5 18.5 10 16 12.5" />
              )}
            </>
          ) : (
            <path d="m5 10 3.5 3.5L15 6.5" />
          )}
        </svg>
      ) : (
        children
      )}
    </button>
  );
}
