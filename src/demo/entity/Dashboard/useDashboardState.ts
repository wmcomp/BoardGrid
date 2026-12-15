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
  saveCompact,
  saveDesktop,
  writeDashboard,
} from '../../model/dashboard';
import { compactGap, desktopGap } from './constant';
import { useCompactViewport } from './useCompactViewport';

export type DashboardConfig = {
  storageKey: string;
  initial: Dashboard;
  alternate: { href: string; icon: 'board' | 'folder'; label: string };
};

type Dialog = 'catalog' | 'group' | 'settings' | { cardId: string };

export function useDashboardState(config: DashboardConfig) {
  const { initial, storageKey } = config;
  const [loaded] = useState(() => readDashboard(storageKey, initial));
  const [{ past, current, future }, change] = useReducer(history, {
    current: loaded.dashboard,
    future: [],
    past: [],
  });
  const { items } = current;
  const compact = useCompactViewport();
  const layouts = useMemo(
    () => (compact ? compactLayout(items) : items),
    [compact, items],
  );
  const [editing, setEditing] = useState(true);
  const [dialog, openDialog] = useState<Dialog>();
  const [needsReset, setNeedsReset] = useState(loaded.status === 'error');
  const [saveFailed, setSaveFailed] = useState(false);
  const lastSaved = useRef(
    loaded.status === 'restored' ? loaded.dashboard : undefined,
  );
  const scrollTarget = useRef<string | undefined>(undefined);

  const save = useCallback(() => {
    if (lastSaved.current !== current && !writeDashboard(current, storageKey)) {
      setSaveFailed(true);
      return false;
    }
    lastSaved.current = current;
    setSaveFailed(false);
    setNeedsReset(false);
    return true;
  }, [current, storageKey]);

  useEffect(() => {
    // Only an explicit, successful replacement unlocks a failed restore.
    if (!needsReset) save();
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
  }, [needsReset, save]);

  function closeDialog() {
    openDialog(undefined);
  }

  function commit(next: Dashboard, scrollTo?: string) {
    scrollTarget.current = scrollTo;
    change(next);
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
    dialog,
    editing,
    gap: compact ? compactGap : desktopGap,
    layouts,
    needsReset,
    openDialog,
    redo: () => change('redo'),
    save,
    saveFailed,
    setPeriod: (days: Period) => change({ ...current, days }),
    toggleEditing: () => setEditing((value) => !value),
    undo: () => change('undo'),
  };
}
