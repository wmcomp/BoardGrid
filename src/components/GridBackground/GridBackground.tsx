import { clsx } from 'clsx';
import { type CSSProperties, type ReactElement, useContext } from 'react';
import { BackgroundRows } from './context.js';
import type { GridBackgroundProps } from './props.js';
import css from './style.module.css';

/** A decorative layer for BoardGrid.background. Uniform rows share a pattern. */
export function GridBackground({
  variant = 'lines',
  color = '#6482b938',
  size = variant === 'dots' ? 4 : 1,
  className,
  style,
}: GridBackgroundProps) {
  const rows = useContext(BackgroundRows);
  if (!Number.isFinite(size) || size <= 0)
    throw new RangeError('Invalid grid background size');

  // A shortened group header changes the origin of all subsequent rows.
  // Restart the pattern there, without creating any nodes per ordinary cell.
  const bands: ReactElement[] = [];
  let start = 0;
  const step = '(var(--board-row-height) + var(--cell-row-gap))';
  function band(end?: number, span = 1) {
    if (end === start) return;
    bands.push(
      <span
        className={css[variant]}
        key={start}
        style={
          {
            top: `calc(${step} * ${start})`,
            height:
              end === undefined
                ? undefined
                : `calc(${step} * ${end - start} - var(--cell-row-gap))`,
            '--background-span': span,
          } as CSSProperties
        }
      />,
    );
  }
  if (rows) {
    const { short, span } = rows;
    for (let i = 0; i < short.length; i++) {
      const header = short[i];
      band(header.offset);
      start = header.offset;
      // Adjacent collapsed groups share a single shorter pattern.
      while (short[i + 1]?.row === short[i].row + 1) i++;
      const end = short[i].offset + span;
      band(end, span);
      start = end;
    }
  }
  band();
  return (
    <div
      aria-hidden="true"
      className={clsx(css.background, className)}
      data-board-background={variant}
      style={
        {
          color,
          '--background-size': `${size}px`,
          ...style,
          pointerEvents: 'none',
        } as CSSProperties
      }
    >
      {bands}
    </div>
  );
}
