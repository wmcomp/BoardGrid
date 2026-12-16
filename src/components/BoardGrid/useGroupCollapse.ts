import { useMemo, useState } from 'react';
import { collapsedSpan } from './displayRows.js';
import type { BoardGridProps } from './props.js';

// Store nested sets above the virtual window. Identical IDs in different
// child grids can be toggled independently, even after remounting a parent.
function key(path: readonly string[]) {
  return path.length ? JSON.stringify(path) : '';
}

export function useGroupCollapse<T extends object>({
  collapsedGroups,
  collapsedGroupHeight,
  collapsibleGroups = collapsedGroups !== undefined,
  rowHeight,
  gap,
  onCollapsedGroupsChange,
}: BoardGridProps<T>) {
  const [local, setLocal] = useState(
    () => new Map<string, ReadonlySet<string>>(),
  );
  const span = collapsedSpan({ collapsedGroupHeight, gap, rowHeight });
  return useMemo(() => {
    if (!collapsibleGroups) return;
    const root = collapsedGroups ? new Set(collapsedGroups) : local.get('');
    function groups(path: readonly string[]) {
      return path.length ? local.get(key(path)) : root;
    }
    function toggle(path: readonly string[], id: string) {
      const next = new Set(groups(path));
      if (!next.delete(id)) next.add(id);
      if (path.length || !collapsedGroups)
        setLocal((previous) => new Map(previous).set(key(path), next));
      if (!path.length) onCollapsedGroupsChange?.([...next]);
    }
    const canToggleRoot = !collapsedGroups || !!onCollapsedGroupsChange;
    return { canToggleRoot, groups, local, root, span, toggle };
  }, [
    collapsibleGroups,
    collapsedGroups,
    local,
    onCollapsedGroupsChange,
    span,
  ]);
}

export type GroupCollapse = ReturnType<typeof useGroupCollapse>;

export function sameCollapse(a: GroupCollapse, b: GroupCollapse) {
  if (a?.local !== b?.local || a?.span !== b?.span) return false;
  return (
    a?.root === b?.root ||
    (a?.root?.size === b?.root?.size &&
      !!a?.root &&
      Array.from(a.root).every((id) => b?.root?.has(id)))
  );
}
