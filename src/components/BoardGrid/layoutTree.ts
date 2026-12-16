import { defaultColumns } from './constant.js';
import type { GridOptions } from './policy.js';
import type { LayoutItem } from './types.js';

export type Path = readonly string[];
export type GridParent<T extends object> = {
  cols: number;
  index: number;
  items: LayoutItem<T>[];
  parent?: GridParent<T>;
  rows?: number;
};

export function samePath(a: Path, b: Path) {
  return (
    a === b || (a.length === b.length && a.every((part, i) => part === b[i]))
  );
}

// Keep the parent indices so edits can rebuild the branch without searching it again.
export function findGrid<T extends object>(
  root: LayoutItem<T>[],
  path: Path,
  size: GridOptions = {},
) {
  let items = root;
  let parent: GridParent<T> | undefined;
  let { cols = defaultColumns, rows } = size;
  for (const id of path) {
    const index = items.findIndex((item) => item.i === id);
    const group = items[index];
    if (!group?.children) return;
    parent = { cols, index, items, parent, rows };
    items = group.children;
    cols = group.w;
    rows = group.h;
  }
  return { cols, items, parent, rows };
}

export function groupAt<T extends object>(root: LayoutItem<T>[], path: Path) {
  const parent = findGrid(root, path)?.parent;
  return parent?.items[parent.index];
}

export function itemAt<T extends object>(
  root: LayoutItem<T>[],
  path: Path,
  id: string,
) {
  return findGrid(root, path)?.items.find((item) => item.i === id);
}

/** Copy only the arrays and group cards on the way back to the root. */
export function rebuildLayout<T extends object>(
  parent: GridParent<T> | undefined,
  children: LayoutItem<T>[],
) {
  while (parent) {
    const { index, items } = parent;
    const next = [...items];
    next[index] = { ...items[index], children };
    children = next;
    parent = parent.parent;
  }
  return children;
}

export function sameGeometry<T extends object>(
  a: LayoutItem<T>[],
  b: LayoutItem<T>[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index];
    if (item === other) return true;
    return (
      item.i === other.i &&
      item.x === other.x &&
      item.y === other.y &&
      item.w === other.w &&
      item.h === other.h &&
      (item.children === other.children ||
        (!!item.children &&
          !!other.children &&
          sameGeometry(item.children, other.children)))
    );
  });
}
