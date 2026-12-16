import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  addWidget,
  type Card,
  collapseRows,
  compactCols,
  compactLayout,
  createDropCheck,
  createGroup,
  type Dashboard,
  desktopCols,
  history,
  type Kind,
  newId,
  type Period,
  readDashboard,
  removeDashboards,
  saveCompact,
  saveDesktop,
  writeDashboard,
} from '../../model/dashboard';
import { compactGap, desktopGap } from './constant';
import { useCardFocus } from './useCardFocus';
import { useCompactViewport } from './useCompactViewport';

export type DashboardConfig = {
  storageKey: string;
  initial: Dashboard;
  presets: readonly { storageKey: string; label: string }[];
};

type Dialog = 'catalog' | 'grid' | 'group' | 'settings' | { cardId: string };

export type DashboardDraft = ReturnType<typeof readDashboard> & {
  baseline: Dashboard;
  saveFailed: boolean;
};

export function useDashboardState(
  config: DashboardConfig,
  drafts: Map<string, DashboardDraft>,
) {
  const { initial, storageKey } = config;
  const [loaded] = useState(() => {
    const draft = drafts.get(storageKey);
    if (draft) return draft;
    const saved = readDashboard(storageKey, initial);
    return { ...saved, baseline: saved.dashboard, saveFailed: false };
  });
  const [{ past, current, future }, change] = useReducer(history, {
    current: loaded.dashboard,
    future: [],
    past: [],
  });
  const { items, grid } = current;
  const compact = useCompactViewport();
  const layouts = useMemo(
    () => (compact ? compactLayout(items) : items),
    [compact, items],
  );
  const [dialog, openDialog] = useState<Dialog>();
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const gap = compact ? compactGap : desktopGap;
  const { canvas, scrollTarget } = useCardFocus(
    layouts,
    collapsedGroups,
    gap,
    grid.virtualize,
    typeof dialog === 'object' ? dialog.cardId : undefined,
  );
  const [storageStatus, setStorageStatus] = useState(loaded.status);
  const needsReset = storageStatus === 'error';
  const [saveFailed, setSaveFailed] = useState(loaded.saveFailed);
  // An untouched preset should not create a save, even after deletion.
  const baseline = useRef(loaded.baseline);

  const keepDraft = useCallback(
    (failed: boolean) => {
      drafts.set(storageKey, {
        baseline: baseline.current,
        dashboard: current,
        saveFailed: failed,
        status: storageStatus,
      });
    },
    [current, drafts, storageKey, storageStatus],
  );

  const save = useCallback(() => {
    if (!writeDashboard(current, storageKey)) {
      keepDraft(true);
      setSaveFailed(true);
      return false;
    }
    drafts.delete(storageKey);
    baseline.current = current;
    setStorageStatus('restored');
    setSaveFailed(false);
    return true;
  }, [current, drafts, keepDraft, storageKey]);

  useEffect(() => {
    // Returning to a draft must neither retry a write nor replace unreadable data.
    if (drafts.get(storageKey)?.dashboard === current) return;
    if (current === baseline.current) {
      drafts.delete(storageKey);
      setSaveFailed(false);
    } else if (needsReset) keepDraft(saveFailed);
    else save();
  }, [current, drafts, keepDraft, needsReset, save, saveFailed, storageKey]);

  function closeDialog() {
    openDialog(undefined);
  }

  function deleteSaves(all: boolean): 'success' | 'partial' | 'error' {
    // Delete the visible preset last so a failed deletion leaves it usable.
    const others = all
      ? config.presets
          .map((preset) => preset.storageKey)
          .filter((key) => key !== storageKey)
      : [];
    const removed = removeDashboards([...others, storageKey]);
    for (const key of removed) drafts.delete(key);
    if (!removed.includes(storageKey))
      return removed.length ? 'partial' : 'error';
    baseline.current = initial;
    setStorageStatus('missing');
    setSaveFailed(false);
    setCollapsedGroups([]);
    change({ reset: initial });
    closeDialog();
    return 'success';
  }

  function commit(next: Dashboard, scrollTo?: string) {
    scrollTarget.current = scrollTo;
    const pack =
      next.grid.verticalCompact &&
      (!grid.verticalCompact || next.items !== items);
    change(pack ? { ...next, items: collapseRows(next.items) } : next);
    closeDialog();
  }

  const saveLayout = compact ? saveCompact : saveDesktop;
  const canDrop = useMemo(
    () => createDropCheck(items, compact),
    [items, compact],
  );

  function commitLayout(next: Card[], scrollTo?: string) {
    const updated = saveLayout(items, next);
    if (updated === items) return;
    // A menu transfer should reveal the moved widget before restoring focus.
    if (scrollTo && collapsedGroups.length) {
      const target = next.find((item) =>
        item.children?.some((child) => child.i === scrollTo),
      );
      if (target && collapsedGroups.includes(target.i))
        setCollapsedGroups(collapsedGroups.filter((id) => id !== target.i));
    }
    commit({ ...current, items: updated }, scrollTo);
  }

  function add(kind: Kind, original?: Card) {
    const id = newId();
    const next = addWidget(
      items,
      id,
      kind,
      original,
      grid.preventCollision,
      compact,
    );
    commit({ ...current, items: next }, id);
  }

  function addGroup(title: string, selected: ReadonlySet<string>) {
    const id = newId();
    const next = createGroup(items, id, title, selected);
    commit({ ...current, items: saveDesktop(items, next) }, id);
  }

  return {
    add,
    addGroup,
    canDrop,
    canRedo: future.length > 0,
    canUndo: past.length > 0,
    canvas,
    closeDialog,
    collapsedGroups,
    cols: compact ? compactCols : desktopCols,
    commit,
    commitLayout,
    config,
    current,
    deleteSaves,
    dialog,
    gap,
    hasSave: storageStatus === 'restored',
    layouts,
    needsReset,
    openDialog,
    redo: () => change('redo'),
    save,
    saveFailed,
    setCollapsedGroups,
    setPeriod: (days: Period) => change({ ...current, days }),
    undo: () => change('undo'),
  };
}
