import type { CSSProperties } from 'react';

export type GridBackgroundProps = {
  variant?: 'lines' | 'dots' | 'cells';
  /** Any CSS color, including translucent colors. */
  color?: string;
  /** Line thickness or dot diameter in CSS pixels. */
  size?: number;
  className?: string;
  style?: CSSProperties;
};
