import {
  BoardGrid,
  type BoardGridProps,
  createLayout,
  type LayoutInput,
  type LayoutItem,
} from '@vauweb/board-grid';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import '@vauweb/board-grid/style.css';
import { BenchmarkHookBoard } from './BenchmarkHookBoard';

function BenchmarkBoard(props: BoardGridProps) {
  return <BoardGrid {...props} onChange={() => {}} />;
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
  readRenders?: () => number,
) {
  const handle = find(selector);
  const press = (key: string) =>
    handle.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }),
    );
  function checkHandle(pressed: boolean) {
    if (
      document.activeElement !== handle ||
      handle.getAttribute('aria-pressed') !== String(pressed)
    )
      throw new Error(
        `Expected focused ${selector} with aria-pressed=${pressed}`,
      );
  }
  function geometry() {
    const { x, y, width, height } = affected.getBoundingClientRect();
    return { height, width, x: x + window.scrollX, y: y + window.scrollY };
  }
  const before = geometry();
  const startMs = measure(() => handle.click());
  checkHandle(true);
  const initialRenders = readRenders?.() ?? 0;
  const stepMs = measure(() => press(key));
  const renders = (readRenders?.() ?? 0) - initialRenders;
  checkHandle(true);
  const after = geometry();
  const cancelMs = measure(() => press('Escape'));
  checkHandle(false);
  const restored = geometry();
  if (
    key === 'ArrowRight'
      ? after.x <= before.x
      : Math.abs(after.y - before.y - before.height) > 0.1
  )
    throw new Error(
      `Unexpected geometry after ${key} ${JSON.stringify({ after, before })}`,
    );
  if (
    Math.abs(restored.x - before.x) > 0.1 ||
    Math.abs(restored.y - before.y) > 0.1 ||
    restored.width !== before.width ||
    restored.height !== before.height
  )
    throw new Error(`Escape did not restore geometry after ${key}`);
  return { cancelMs, renders, startMs, stepMs };
}

window.benchmarkBoard = (count, mode) => {
  const virtualize = mode === 'virtual';
  const Board = mode === 'hook' ? BenchmarkHookBoard : BenchmarkBoard;
  // Ten cards per row with one free column for a collision-free move.
  const cols = 21;
  const rowHeight = 64;
  const rowCount = count / 10;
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
  if (rows !== rowCount * batch) throw new Error('Unexpected row count');

  const root = createRoot(find('#root'));
  try {
    let preview: LayoutItem[] = [];
    let cancelled = false;
    let renders = 0;
    const mountMs = measure(() => {
      root.render(
        <Board
          cols={cols}
          layouts={layouts}
          onResize={(event) => {
            preview = event.layouts;
          }}
          onResizeStop={(event) => {
            cancelled = event.cancelled;
          }}
          renderItem={() => {
            renders++;
            return null;
          }}
          rowHeight={rowHeight}
          virtualize={virtualize}
        />,
      );
    });
    const grid = find('[data-board-grid]');
    const domCards = grid.querySelectorAll('[data-board-card]').length;
    const bounds = grid.getBoundingClientRect();
    if (bounds.height !== rowCount * rowHeight)
      throw new Error(`Unexpected board height ${bounds.height}`);
    const visibleRows = Math.ceil(
      (window.innerHeight - bounds.top) / rowHeight,
    );
    const clipped = virtualize && rowCount > visibleRows + 2;
    if (
      domCards < Math.min(count, visibleRows * 10) ||
      (clipped ? domCards >= count : domCards !== count)
    )
      throw new Error(`Unexpected DOM card count ${domCards} of ${count}`);
    const { renders: moveRenders, stepMs: moveMs } = step(
      '[data-board-card="9"] [data-board-drag]',
      'ArrowRight',
      find('[data-board-card="9"]'),
      () => renders,
    );
    if (moveRenders !== 1)
      throw new Error(`Move rendered ${moveRenders} widgets`);
    // Check a visible neighbour in the DOM and the end of the column in the
    // full preview, without scrolling the last card into the virtual window.
    const resize = step(
      '[data-board-card="0"] [data-resize="s"]',
      'ArrowDown',
      find('[data-board-card="10"]'),
    );
    const last = preview[count - 10];
    if (
      preview.length !== count ||
      last?.i !== String(count - 10) ||
      last.x !== 0 ||
      last.y !== rowCount
    )
      throw new Error('Resize cascade did not reach the last row');
    if (!cancelled || grid.getBoundingClientRect().height !== bounds.height)
      throw new Error('Resize cancellation failed');
    return {
      domCards,
      layoutMs,
      mountMs,
      moveMs,
      moveRenders,
      resizeCancelMs: resize.cancelMs,
      resizeCascadeMs: resize.stepMs,
      resizeStartMs: resize.startMs,
    };
  } finally {
    root.unmount();
  }
};

// Measure native scrolling separately from the synchronous editing benchmark.
// The chart widgets contain no controls, so Tab should never mount hidden rows.
window.benchmarkNavigation = async (count) => {
  const root = createRoot(find('#root'));
  const cols = 5;
  const rowHeight = 96;
  const frame = () =>
    new Promise<number>((resolve) => requestAnimationFrame(resolve));
  let renders = 0;
  try {
    const layouts = Array.from({ length: count }, (_, i) => ({ i: String(i) }));
    flushSync(() =>
      root.render(
        <>
          <section
            aria-label="Reports"
            data-port=""
            style={{ height: 576, overflowY: 'auto' }}
            tabIndex={-1}
          >
            <BoardGrid
              cols={cols}
              layouts={layouts}
              readOnly
              renderItem={({ i }) => {
                renders++;
                return (
                  <article>
                    <header>Revenue {i}</header>
                    <strong>{Number(i) * 125} ₽</strong>
                    <svg aria-hidden="true" height="40" viewBox="0 0 140 40">
                      <path
                        d="M0 34L20 19L40 28L60 15L80 22L100 12L120 17L140 4"
                        fill="none"
                        stroke="blue"
                      />
                    </svg>
                  </article>
                );
              }}
              rowHeight={rowHeight}
              virtualize={{ isItemFocusable: () => false }}
            />
          </section>
          <button type="button">After</button>
        </>,
      ),
    );
    const port = find('[data-port]');
    port.focus();
    await frame();
    const initial = renders;
    const tabMs = measure(() => {
      port.dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles: true,
          cancelable: true,
          key: 'Tab',
        }),
      );
    });
    const tabRenders = renders - initial;
    if (tabRenders)
      throw new Error(`Tab rendered ${tabRenders} static widgets`);
    const intervals: number[] = [];
    let previous = await frame();
    for (let row = 1; row <= 32; row++) {
      port.scrollTop = row * rowHeight;
      const now = await frame();
      if (row > 2) intervals.push(now - previous);
      previous = now;
    }
    await frame();
    find(`[data-board-card="${32 * cols}"]`);
    if (renders === initial || renders >= count)
      throw new Error(`Unexpected number of scrolled widgets: ${renders}`);
    intervals.sort((a, b) => a - b);
    return {
      cards: count,
      frameP95Ms: Number(
        intervals[Math.ceil(intervals.length * 0.95) - 1].toFixed(2),
      ),
      tabMs: Number(tabMs.toFixed(3)),
      tabRenders,
    };
  } finally {
    root.unmount();
  }
};
