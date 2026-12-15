import { useMemo, useSyncExternalStore } from 'react';
import { compactQuery } from './constant';

export function useCompactViewport() {
  const media = useMemo(() => {
    const query = window.matchMedia?.(compactQuery);
    return {
      matches: () => !!query?.matches,
      subscribe(listener: () => void) {
        query?.addEventListener('change', listener);
        return () => query?.removeEventListener('change', listener);
      },
    };
  }, []);

  return useSyncExternalStore(media.subscribe, media.matches);
}
