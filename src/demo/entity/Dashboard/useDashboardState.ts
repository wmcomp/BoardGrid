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
  withoutResizing,
  writeDashboard,
} from '../../model/dashboard';
import { compactGap, desktopGap } from './constant';
import { useCompactViewport } from './useCompactViewport';

export type DashboardConfig = {
  storageKey: string;
  initial: Dashboard;
  presets: readonly { storageKey: string; label: string }[];
  selectPreset: (key: string) => void;
};

type Dialog = 'catalog' | 'grid' | 'group' | 'settings' | { cardId: string };

export function useDashboardState(config: DashboardConfig) {
  const { initial, storageKey } = config;
  const [loaded] = useState(() => readDashboard(storageKey, initial));
  const [{ past, current, future }, change] = useReducer(history, {
    current: loaded.dashboard,
    future: [],
    past: [],
  });
  const { items, grid } = current;
  const compact = useCompactViewport();
  const layouts = useMemo(() => {
    const cards = compact ? compactLayout(items) : items;
    return grid.resizable ? cards : withoutResizing(cards);
  }, [compact, grid.resizable, items]);
  const [dialog, openDialog] = useState<Dialog>();
  const [storageStatus, setStorageStatus] = useState(loaded.status);
  const needsReset = storageStatus === 'error';
  const [saveFailed, setSaveFailed] = useState(false);
  // An untouched preset should not create a save, even after deletion.
  const baseline = useRef(loaded.dashboard);
  const scrollTarget = useRef<string | undefined>(undefined);

  const save = useCallback(() => {
    if (!writeDashboard(current, storageKey)) {
      setSaveFailed(true);
      return false;
    }
    baseline.current = current;
    setStorageStatus('restored');
    setSaveFailed(false);
    return true;
  }, [current, storageKey]);

  useEffect(() => {
    // Only an explicit, successful replacement unlocks a failed restore.
    if (!needsReset) {
      if (current !== baseline.current) save();
      else setSaveFailed(false);
    }
    const id = scrollTarget.current;
    if (id) {
      scrollTarget.current = undefined;
      const actions =
        document.querySelectorAll<HTMLButtonElement>('[data-card-action]');
      const target = Array.from(actions).find(
        (button) => button.dataset.cardAction === id,
      );
      target
        ?.closest('[data-board-card]')
        ?.scrollIntoView?.({ block: 'nearest' });
      // The card can be taller than the viewport. Keep its controls in view.
      target?.focus();
    }
  }, [current, needsReset, save]);

  function closeDialog() {
    openDialog(undefined);
  }

  function deleteSaves(all: boolean) {
    // Delete the visible preset last so a failed deletion leaves it usable.
    const others = all
      ? config.presets
          .map((preset) => preset.storageKey)
          .filter((key) => key !== storageKey)
      : [];
    if (!removeDashboards([...others, storageKey])) return false;
    baseline.current = initial;
    setStorageStatus('missing');
    setSaveFailed(false);
    change({ reset: initial });
    closeDialog();
    return true;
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

  function canDrop(next: Card[]) {
    return (
      !items.some((item) => item.static && item.children) ||
      saveLayout(items, next) !== items
    );
  }

  function commitLayout(next: Card[], scrollTo?: string) {
    const updated = saveLayout(items, next);
    if (updated !== items) commit({ ...current, items: updated }, scrollTo);
  }

  function add(kind: Kind, original?: Card) {
    const id = newId();
    commit({ ...current, items: addWidget(items, id, kind, original) }, id);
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
    closeDialog,
    cols: compact ? compactCols : desktopCols,
    commit,
    commitLayout,
    config,
    current,
    deleteSaves,
    dialog,
    gap: compact ? compactGap : desktopGap,
    hasSave: storageStatus === 'restored',
    layouts,
    needsReset,
    openDialog,
    redo: () => change('redo'),
    save,
    saveFailed,
    setPeriod: (days: Period) => change({ ...current, days }),
    undo: () => change('undo'),
  };
}
