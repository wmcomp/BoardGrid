import { useState } from 'react';
import type { DashboardDraft } from './useDashboardState';

// This hook lives above the keyed provider, for the lifetime of the page.
export function useDashboardControls() {
  const [drafts] = useState(() => new Map<string, DashboardDraft>());
  const [editing, setEditing] = useState(true);
  return {
    drafts,
    editing,
    toggleEditing: () => setEditing((value) => !value),
  };
}
