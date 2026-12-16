import { type ComponentProps, memo, useContext } from 'react';
import { DraggableCard } from './context.js';
import { HandleButton } from './HandleButton.js';

/** Place this inside a widget when using customHandle on BoardGrid. */
export const BoardDragHandle = memo(function BoardDragHandle({
  children,
  ...props
}: ComponentProps<'button'>) {
  const target = useContext(DraggableCard);
  if (!target) return null;
  return (
    <HandleButton
      title="Перетащите мышью или нажмите для перемещения стрелками"
      {...props}
      {...target}
    >
      {children ?? (
        <svg
          aria-hidden="true"
          fill="currentColor"
          height="16"
          viewBox="0 0 12 16"
          width="12"
        >
          <path
            d="M2 3a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z M7 3a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z
               M2 8a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z M7 8a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z
               M2 13a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z M7 13a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z"
          />
        </svg>
      )}
    </HandleButton>
  );
});
