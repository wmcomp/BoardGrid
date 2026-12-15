import { useLayoutEffect, useRef, useState } from 'react';
import type { DashboardDraft } from './useDashboardState';

// This hook lives above the keyed provider, for the lifetime of the page.
export function useDashboardControls(storageKey: string) {
  const [drafts] = useState(() => new Map<string, DashboardDraft>());
  const [editing, setEditing] = useState(true);
  const presetSelect = useRef<HTMLSelectElement>(null);
  const previous = useRef(storageKey);
  useLayoutEffect(() => {
    if (previous.current !== storageKey) presetSelect.current?.focus();
    previous.current = storageKey;
  }, [storageKey]);
  return {
    drafts,
    editing,
    presetSelect,
    toggleEditing: () => setEditing((value) => !value),
  };
}
