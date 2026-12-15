import {
  BoardGrid,
  type BoardGridProps,
  createLayout,
  type LayoutInput,
} from 'board-grid';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import 'board-grid/style.css';

function BenchmarkBoard({ cols, layouts }: BoardGridProps) {
  return (
    <BoardGrid
      cols={cols}
      layouts={layouts}
      onChange={() => {}}
      rowHeight={64}
    />
  );
}

function find(selector: string) {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

// Time the React update through synchronous browser layout, excluding paint.
function measure(action: () => void) {
  const start = performance.now();
  flushSync(action);
  document.body.getBoundingClientRect();
  return performance.now() - start;
}

function step(
  selector: string,
  key: 'ArrowRight' | 'ArrowDown',
  affected: HTMLElement,
) {
  const handle = find(selector);
  const press = (key: string) =>
    handle.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }),
    );
  flushSync(() => handle.click());
  const before = affected.getBoundingClientRect();
  const scroll = window.scrollY;
  const elapsed = measure(() => press(key));
  const after = affected.getBoundingClientRect();
  const top = window.scrollY;
  flushSync(() => press('Escape'));
  if (
    key === 'ArrowRight'
      ? after.x <= before.x
      : Math.abs(after.y + top - before.y - scroll - before.height) > 0.1
  )
    throw new Error(
      `Unexpected geometry after ${key} ${JSON.stringify({ after, before, scroll, top })}`,
    );
  return elapsed;
}

window.benchmarkBoard = (count) => {
  // Ten cards per row with one free column for a collision-free move.
  const cols = 21;
  const layouts = Array.from(
    { length: count },
    (_, i): LayoutInput => ({
      i: String(i),
      resizeHandles: ['s'],
      w: 2,
    }),
  );
  // Batch the fast operation to reduce the effect of timer resolution.
  const batch = 100;
  const start = performance.now();
  let rows = 0;
  for (let i = 0; i < batch; i++) {
    rows += createLayout(layouts, { cols })[count - 1].y + 1;
  }
  const layoutMs = (performance.now() - start) / batch;
  if (rows !== (count / 10) * batch) throw new Error('Unexpected row count');

  const root = createRoot(find('#root'));
  try {
    const mountMs = measure(() => {
      root.render(<BenchmarkBoard cols={cols} layouts={layouts} />);
    });
    const moveMs = step(
      '[data-board-card="9"] [data-board-drag]',
      'ArrowRight',
      find('[data-board-card="9"]'),
    );
    // Growing the first card pushes every card in its column down one row.
    const cascadeMs = step(
      '[data-board-card="0"] [data-resize="s"]',
      'ArrowDown',
      find(`[data-board-card="${count - 10}"]`),
    );
    return { cascadeMs, layoutMs, mountMs, moveMs };
  } finally {
    root.unmount();
  }
};
