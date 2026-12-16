import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useContainerWidth } from '../../../components/ResponsiveBoardGrid';
import {
  addWidget,
  applyPolicy,
  type Card,
  compactCols,
  compactLayout,
  createDropCheck,
  createGroup,
  type Dashboard,
  desktopCols,
  example,
  groupWidgets,
  history,
  type Kind,
  newId,
  type Period,
  readDashboard,
  removeDashboard,
  saveCompact,
  saveDesktop,
  writeDashboard,
} from '../../model/dashboard';
import { compactGap, desktopGap, minDesktopWidth } from './constant';
import { useCardFocus } from './useCardFocus';
import { useCompactViewport } from './useCompactViewport';

type Dialog = 'catalog' | 'reset' | 'group' | 'settings' | { cardId: string };

export type CatalogFeedback = {
  keyboard: boolean;
  text: string;
  detail?: string;
};

export function useDashboardState() {
  const feedback = useRef<((value: CatalogFeedback) => void) | null>(null);
  const [editing, setEditing] = useState(true);
  const [loaded] = useState(() => readDashboard());
  const [{ past, current, future }, change] = useReducer(history, {
    current: loaded.dashboard,
    future: [],
    past: [],
  });
  const { items, grid } = current;
  const { containerRef, width } = useContainerWidth();
  const compact =
    useCompactViewport() || (width > 0 && width < minDesktopWidth);
  const layouts = useMemo(
    () => (compact ? compactLayout(items, grid) : items),
    [compact, items, grid],
  );
  const [dialog, openDialog] = useState<Dialog>();
  const [resetCount, setResetCount] = useState(0);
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
  const [saveFailed, setSaveFailed] = useState(false);
  const baseline = useRef(loaded.dashboard);
  const save = useCallback(() => {
    if (!writeDashboard(current)) {
      setSaveFailed(true);
      return false;
    }
    baseline.current = current;
    setStorageStatus('restored');
    setSaveFailed(false);
    return true;
  }, [current]);

  useEffect(() => {
    // Never overwrite an unreadable record until the user chooses to replace it.
    if (current === baseline.current) setSaveFailed(false);
    else if (!needsReset) save();
  }, [current, needsReset, save]);

  function closeDialog() {
    openDialog(undefined);
  }

  function resetDashboard() {
    if (!removeDashboard()) return false;
    baseline.current = example;
    setStorageStatus('missing');
    setSaveFailed(false);
    setCollapsedGroups([]);
    setResetCount((count) => count + 1);
    change({ reset: example });
    closeDialog();
    return true;
  }

  function commit(next: Dashboard, scrollTo?: string) {
    scrollTarget.current = scrollTo;
    const updateLayout =
      next.items !== items ||
      next.grid.packing !== grid.packing ||
      next.grid.collision !== grid.collision;
    change(
      updateLayout
        ? { ...next, items: applyPolicy(next.items, next.grid, grid) }
        : next,
    );
    closeDialog();
  }

  const saveLayout = compact ? saveCompact : saveDesktop;
  const canDrop = useMemo(
    () => createDropCheck(items, compact, grid),
    [items, compact, grid],
  );

  function commitLayout(next: Card[], scrollTo?: string) {
    const updated = saveLayout(items, next, grid);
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
    const next = addWidget(items, id, kind, original, grid, compact);
    commit({ ...current, items: next }, id);
  }

  function addGroup(title: string, selected: ReadonlySet<string>) {
    const id = newId();
    const next = createGroup(items, id, title, selected, grid);
    commit({ ...current, items: saveDesktop(items, next, grid) }, id);
  }

  function groupExisting() {
    // A new topic can reuse the ID of a group removed by ungrouping or undo.
    // Keep existing groups collapsed, but always reveal newly grouped widgets.
    if (collapsedGroups.length) {
      const existing = new Set(items.map((item) => item.i));
      setCollapsedGroups(collapsedGroups.filter((id) => existing.has(id)));
    }
    commit({ ...current, items: groupWidgets(items, grid) });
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
    containerRef,
    current,
    dialog,
    editing,
    feedback,
    gap,
    groupExisting,
    hasSave: storageStatus === 'restored',
    layouts,
    needsReset,
    openDialog,
    redo: () => change('redo'),
    resetCount,
    resetDashboard,
    save,
    saveFailed,
    setCollapsedGroups,
    setEditing,
    setPeriod: (days: Period) => change({ ...current, days }),
    undo: () => change('undo'),
    width,
  };
}
