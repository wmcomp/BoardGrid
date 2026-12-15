import { type ComponentProps, useContext } from 'react';
import { dragHandleRows } from './constant.js';
import { DraggableCard } from './context.js';
import { HandleButton } from './HandleButton.js';

/** Place this inside a widget when using customHandle on BoardGrid. */
export function BoardDragHandle({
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
          {dragHandleRows.map((y) => (
            <g key={y}>
              <circle cx="3.5" cy={y} r="1.5" />
              <circle cx="8.5" cy={y} r="1.5" />
            </g>
          ))}
        </svg>
      )}
    </HandleButton>
  );
}
