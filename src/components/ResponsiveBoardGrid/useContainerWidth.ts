import { useCallback, useState } from 'react';
import { defaultBreakpoints } from './constant.js';
import type { ContainerWidthOptions } from './types.js';

/** Attach containerRef to the element whose content width drives the grid. */
export function useContainerWidth({
  initialWidth = defaultBreakpoints.lg,
  width,
}: ContainerWidthOptions = {}) {
  const [measured, setMeasured] = useState<number>();
  const fixed = width !== undefined;
  const containerRef = useCallback(
    (node: HTMLElement | null) => {
      if (!node || fixed) return;
      if (typeof ResizeObserver === 'undefined') {
        const measure = () => setMeasured(node.getBoundingClientRect().width);
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
      }

      const observer = new ResizeObserver(([entry]) => {
        if (entry) setMeasured(entry.contentRect.width);
      });
      observer.observe(node);
      return () => observer.disconnect();
    },
    [fixed],
  );
  const current = width ?? measured ?? initialWidth;
  if (!Number.isFinite(current) || current < 0) {
    throw new RangeError('Invalid container width');
  }
  return {
    containerRef,
    mounted: fixed || measured !== undefined,
    width: current,
  };
}
