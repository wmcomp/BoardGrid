import { useLayoutEffect, useRef, useState } from 'react';

// The header keeps its mode and keyboard focus across preset changes.
export function useDashboardControls(storageKey: string) {
  const [editing, setEditing] = useState(true);
  const presetSelect = useRef<HTMLSelectElement>(null);
  const previous = useRef(storageKey);
  useLayoutEffect(() => {
    if (previous.current !== storageKey) presetSelect.current?.focus();
    previous.current = storageKey;
  }, [storageKey]);
  return {
    editing,
    presetSelect,
    toggleEditing: () => setEditing((value) => !value),
  };
}
