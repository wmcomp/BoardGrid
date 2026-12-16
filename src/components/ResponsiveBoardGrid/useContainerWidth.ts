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
      const view = node.ownerDocument.defaultView ?? window;
      if (typeof view.ResizeObserver === 'undefined') {
        const measure = () => {
          // ResizeObserver reports the unscaled content box. clientWidth
          // excludes borders and scrollbars, but includes both paddings.
          const style = view.getComputedStyle(node);
          const left = Number.parseFloat(style.paddingLeft) || 0;
          const right = Number.parseFloat(style.paddingRight) || 0;
          setMeasured(Math.max(0, node.clientWidth - left - right));
        };
        measure();
        view.addEventListener('resize', measure);
        return () => {
          view.removeEventListener('resize', measure);
          setMeasured(undefined);
        };
      }

      const observer = new view.ResizeObserver(([entry]) => {
        if (entry) setMeasured(entry.contentRect.width);
      });
      observer.observe(node);
      return () => {
        observer.disconnect();
        // A replacement node or a return from fixed width needs a fresh reading.
        setMeasured(undefined);
      };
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
