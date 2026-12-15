import { afterEach, expect, rs, test } from '@rstest/core';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { StrictMode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createLayout } from '../src/components/BoardGrid';
import {
  createResponsiveLayout,
  ResponsiveBoardGrid,
  type ResponsiveLayoutOptions,
  type ResponsiveLayouts,
  useContainerWidth,
  useResponsiveLayout,
} from '../src/components/ResponsiveBoardGrid';

const sizes = {
  breakpoints: { desktop: 900, mobile: 0 },
  cols: { desktop: 6, mobile: 2 },
};
const card = { h: 1, i: 'card', w: 1, x: 0, y: 0 };
const initialObserver = Object.getOwnPropertyDescriptor(
  globalThis,
  'ResizeObserver',
);

afterEach(() => {
  rs.restoreAllMocks();
  if (initialObserver)
    Object.defineProperty(globalThis, 'ResizeObserver', initialObserver);
  else Reflect.deleteProperty(globalThis, 'ResizeObserver');
});

function observeContainers() {
  const watchers = new Map<Element, (width: number) => void>();
  class Observer {
    private readonly notify: (entries: { contentRect: DOMRect }[]) => void;
    constructor(notify: Observer['notify']) {
      this.notify = notify;
    }
    element?: Element;
    observe(element: Element) {
      this.element = element;
      watchers.set(element, (width) =>
        this.notify([{ contentRect: new DOMRect(0, 0, width, 100) }]),
      );
    }
    disconnect() {
      if (this.element) watchers.delete(this.element);
    }
  }
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: Observer,
  });
  return watchers;
}

test('selects inclusive thresholds in any order and respects empty variants', () => {
  const layouts = { desktop: [card], mobile: [] };
  for (const [width, breakpoint, cols] of [
    [0, 'xxs', 2],
    [480, 'xs', 4],
    [767.99, 'xs', 4],
    [768, 'sm', 6],
    [996, 'md', 10],
    [1200, 'lg', 12],
  ] as const) {
    expect(createResponsiveLayout({ width })).toEqual({
      breakpoint,
      cols,
      layout: [],
    });
  }
  expect(
    createResponsiveLayout({
      ...sizes,
      breakpoints: { desktop: 900, mobile: 300 },
      layouts,
      width: 200,
    }),
  ).toEqual({ breakpoint: 'mobile', cols: 2, layout: [] });
  expect(
    createResponsiveLayout({ ...sizes, layouts, width: 900 }).layout,
  ).toEqual([card]);
});

test('projects from the next wider variant before falling back to narrower ones', () => {
  const options = {
    breakpoints: { large: 800, medium: 600, small: 0, wide: 1000 },
    cols: { large: 8, medium: 4, small: 2, wide: 16 },
    layouts: {
      large: [{ ...card, aspectRatio: 2, h: 2, maxW: 6, w: 4, x: 4 }],
      small: [{ i: 'other' }],
    },
  };
  expect(
    createResponsiveLayout({ ...options, width: 600 }).layout,
  ).toMatchObject([{ h: 1, i: 'card', w: 2, x: 2 }]);
  expect(
    createResponsiveLayout({ ...options, width: 1000 }).layout,
  ).toMatchObject([{ h: 3, i: 'card', w: 6, x: 8 }]);
  expect(options.layouts.large[0]).toMatchObject({ h: 2, w: 4, x: 4 });
});

test('reserves pinned geometry before placing movable cards and honors allowOverlap', () => {
  const fixed = { ...card, i: 'fixed', static: true, x: 1 };
  const desktop = [{ ...card, minW: 2, w: 4, x: 2 }, fixed];
  const options = { ...sizes, layouts: { desktop }, width: 300 };
  expect(createResponsiveLayout(options).layout).toEqual([
    { ...card, minW: 2, w: 2, y: 1 },
    fixed,
  ]);
  expect(
    createResponsiveLayout({ ...options, allowOverlap: true }).layout,
  ).toEqual([{ ...card, minW: 2, w: 2 }, fixed]);
  expect(() => createResponsiveLayout({ ...options, rows: 1 })).toThrow(
    RangeError,
  );
  const outside = { ...card, static: true, x: 5 };
  expect(
    createResponsiveLayout({
      ...options,
      layouts: { desktop: [outside, fixed] },
    }).layout,
  ).toEqual([{ ...outside, x: 0 }, fixed]);
});

test('fits nested groups around stacked children without modifying the source tree', () => {
  const payload = { text: 'value' };
  const item = { ...card, minW: 2, payload, w: 3 };
  const children = [item, { ...item, i: 'other', static: true, x: 3 }];
  const inner = { ...card, children, i: 'inner', w: 6 };
  const outer = { ...card, children: [inner], i: 'outer', w: 6 };
  const options = { ...sizes, layouts: { desktop: [outer] }, width: 500 };
  const { layout } = createResponsiveLayout(options);
  const group = layout[0].children?.[0];
  expect(layout[0]).toMatchObject({ h: 2, w: 2 });
  expect(group).toMatchObject({
    children: [
      { i: 'card', w: 2, x: 0, y: 1 },
      { i: 'other', static: true, w: 2, x: 0, y: 0 },
    ],
    h: 2,
    w: 2,
  });
  expect(group?.children?.[0].payload).toBe(payload);
  expect(createLayout(layout, { cols: 2 })).toEqual(layout);
  expect(children[1]).toMatchObject({ w: 3, x: 3 });
  expect(() =>
    createResponsiveLayout({
      ...options,
      layouts: { desktop: [{ ...outer, maxH: 1 }] },
    }),
  ).toThrow(RangeError);
  expect(() =>
    createResponsiveLayout({
      ...options,
      cols: { desktop: 6, mobile: 1 },
    }),
  ).toThrow(RangeError);
});

test('rejects invalid dimensions and ambiguous breakpoints', () => {
  const cases: ResponsiveLayoutOptions[] = [
    { breakpoints: {} },
    { breakpoints: { desktop: 0, mobile: 0 } },
    { breakpoints: { desktop: NaN } },
    { breakpoints: { desktop: -1 } },
    { cols: { desktop: 2 } },
    { cols: { desktop: 6, mobile: 2.5 } },
    { width: -1 },
    { width: Infinity },
  ];
  for (const invalid of cases) {
    expect(() => createResponsiveLayout({ ...sizes, ...invalid })).toThrow(
      RangeError,
    );
  }
});

test('reflows automatic rows in order when itemsPerRow exceeds available columns', () => {
  const items = [{ i: 'a' }, { i: 'b' }, { i: 'c' }];
  for (const layouts of [{ desktop: items }, { mobile: items }]) {
    const { layout } = createResponsiveLayout({
      ...sizes,
      itemsPerRow: 5,
      layouts,
      width: 400,
    });
    expect(layout.map(({ x, y, w }) => [x, y, w])).toEqual([
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
    ]);
  }
});

test('honors child minimum widths and aspect ratios when resizing a group', () => {
  const chart = { ...card, aspectRatio: 2, h: 2, minW: 2, w: 4 };
  const group = { children: [chart], h: 2, i: 'group', w: 4 };
  const { layout } = createResponsiveLayout({
    ...sizes,
    layouts: { desktop: [group] },
    width: 320,
  });
  expect(layout[0]).toMatchObject({
    children: [{ h: 1, minW: 2, w: 2 }],
    w: 2,
  });
});

test('uses initialWidth on the server and a fixed width without observing', () => {
  const watchers = observeContainers();
  const layouts = {
    desktop: [{ ...card, title: 'Wide' }],
    mobile: [{ ...card, title: 'Narrow' }],
  };
  const markup = renderToStaticMarkup(
    <ResponsiveBoardGrid {...sizes} initialWidth={240} layouts={layouts} />,
  );
  expect(markup).toContain('Narrow');
  render(<ResponsiveBoardGrid {...sizes} layouts={layouts} width={900} />);
  expect(screen.getByText('Wide')).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  expect(watchers.size).toBe(0);
});

test('observes the container, reports distinct widths and thresholds, and disconnects', () => {
  const watchers = observeContainers();
  const onWidthChange = rs.fn();
  const onBreakpointChange = rs.fn();
  const onChange = rs.fn();
  const page = render(
    <StrictMode>
      <ResponsiveBoardGrid
        {...sizes}
        className="responsive"
        layouts={{ desktop: [card] }}
        onBreakpointChange={onBreakpointChange}
        onChange={onChange}
        onWidthChange={onWidthChange}
      />
    </StrictMode>,
  );
  function resize(width: number) {
    expect(watchers.size).toBe(1);
    const element = page.container.querySelector('.responsive');
    const listener = element && watchers.get(element);
    if (!listener) throw new Error('Expected a container observer');
    act(() => listener(width));
  }
  expect(onWidthChange).not.toHaveBeenCalled();
  for (const width of [400, 400, 899.5, 900, 1100, 200]) resize(width);
  expect(onWidthChange.mock.calls).toEqual([
    [400],
    [899.5],
    [900],
    [1100],
    [200],
  ]);
  expect(onBreakpointChange.mock.calls).toEqual([
    ['mobile', 2],
    ['desktop', 6],
    ['mobile', 2],
  ]);
  expect(onChange).not.toHaveBeenCalled();
  page.unmount();
  expect(watchers.size).toBe(0);
});

test('publishes independent edits and restores each controlled variant', () => {
  const desktop = [{ ...card, w: 3 }];
  const onChange = rs.fn();
  function board(width: number, layouts: ResponsiveLayouts) {
    return (
      <ResponsiveBoardGrid
        {...sizes}
        layouts={layouts}
        onChange={onChange}
        width={width}
      />
    );
  }
  const page = render(board(320, { desktop }));
  function move(key: string) {
    const handle = screen.getByRole('button', { name: 'Переместить card' });
    fireEvent.click(handle);
    fireEvent.keyDown(handle, { key });
    fireEvent.keyDown(handle, { key: 'Enter' });
  }
  move('ArrowRight');
  const mobile = [{ ...card, x: 1 }];
  expect(onChange).toHaveBeenCalledWith({ desktop, mobile }, 'mobile', mobile);
  expect(onChange.mock.calls[0][0].desktop).toBe(desktop);
  page.rerender(board(960, onChange.mock.calls[0][0]));
  move('ArrowDown');
  const nextDesktop = [{ ...desktop[0], y: 1 }];
  expect(onChange).toHaveBeenCalledWith(
    { desktop: nextDesktop, mobile },
    'desktop',
    nextDesktop,
  );
  page.rerender(board(400, onChange.mock.calls[1][0]));
  expect(document.querySelector('[data-board-card]')).toHaveStyle({
    '--board-card-position-x': '1',
    '--board-card-position-y': '0',
  });
  expect(onChange).toHaveBeenCalledTimes(2);
});

test('retains a gesture on equivalent renders but cancels it across equal-column breakpoints', () => {
  const onChange = rs.fn();
  function board(width: number) {
    return (
      <ResponsiveBoardGrid
        breakpoints={{ desktop: 900, mobile: 0 }}
        cols={{ desktop: 6, mobile: 6 }}
        gap={[4, 8]}
        layouts={{ desktop: [{ ...card }], mobile: [{ ...card }] }}
        onChange={onChange}
        width={width}
      />
    );
  }
  const page = render(board(650));
  const grid = document.querySelector('[data-board-grid]');
  if (!grid) throw new Error('Missing grid');
  rs.spyOn(grid, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 600, 100),
  );
  const handle = screen.getByRole('button', { name: 'Переместить card' });
  const point = {
    button: 0,
    clientX: 50,
    clientY: 50,
    isPrimary: true,
    pointerId: 1,
  };
  fireEvent.pointerDown(handle, point);
  fireEvent.pointerMove(window, { ...point, clientX: 150 });
  page.rerender(board(800));
  expect(document.querySelector('[data-board-card]')).toHaveStyle({
    '--board-card-position-x': '1',
  });
  page.rerender(board(901));
  fireEvent.pointerUp(window, { ...point, clientX: 150 });
  expect(onChange).not.toHaveBeenCalled();
  expect(document.querySelector('[data-board-card]')).toHaveStyle({
    '--board-card-position-x': '0',
  });
});

test('passes presentation, compaction, and editing constraints to the active board', () => {
  const onChange = rs.fn();
  render(
    <ResponsiveBoardGrid
      {...sizes}
      compactType="horizontal"
      constrainPosition={() => null}
      gap={[4, 8]}
      layouts={{ desktop: [{ ...card, x: 4 }] }}
      onChange={onChange}
      renderItem={(item) => `Rendered ${item.i}`}
      styleless
      width={900}
    />,
  );
  const grid = document.querySelector('[data-board-grid]');
  expect(grid).toHaveStyle({ '--board-gap': '4px', '--board-row-gap': '8px' });
  expect(grid).toHaveAttribute('data-board-styleless');
  expect(screen.getByText('Rendered card')).toHaveStyle({
    '--board-card-position-x': '0',
  });
  const handle = screen.getByRole('button', { name: 'Переместить card' });
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowDown' });
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onChange).not.toHaveBeenCalled();
});

test('selects per-breakpoint gaps and defaults missing entries to zero', () => {
  function board(width: number, mobile?: number) {
    return (
      <ResponsiveBoardGrid
        {...sizes}
        gap={{ desktop: [12, 8], mobile }}
        width={width}
      />
    );
  }
  const page = render(board(900, 4));
  function expectGap(x: number, y: number) {
    expect(document.querySelector('[data-board-grid]')).toHaveStyle({
      '--board-gap': `${x}px`,
      '--board-row-gap': `${y}px`,
    });
  }
  expectGap(12, 8);
  page.rerender(board(600, 4));
  expectGap(4, 4);
  page.rerender(board(600));
  expectGap(0, 0);
});

test('hooks retain projected group identities across widths in the same range', () => {
  const desktop = [{ ...card, children: [card], i: 'group', w: 6 }];
  const changed = rs.fn();
  const hook = renderHook(
    (width: number) =>
      useResponsiveLayout({
        ...sizes,
        layouts: { desktop },
        onBreakpointChange: (...args) => changed(...args),
        width,
      }),
    { initialProps: 300 },
  );
  const first = hook.result.current.layout;
  hook.rerender(750);
  expect(hook.result.current.layout).toBe(first);
  expect(changed).toHaveBeenCalledTimes(1);
  const container = renderHook(() => useContainerWidth({ initialWidth: 456 }));
  expect(container.result.current).toMatchObject({
    mounted: false,
    width: 456,
  });
});

test('switching variants preserves an uncontrolled field of the same widget', () => {
  const layouts = { desktop: [card], mobile: [card] };
  function board(width: number) {
    return (
      <ResponsiveBoardGrid
        {...sizes}
        layouts={layouts}
        renderItem={() => <input aria-label="Draft" defaultValue="" />}
        width={width}
      />
    );
  }
  const page = render(board(970));
  const draft = screen.getByLabelText('Draft');
  fireEvent.change(draft, { target: { value: 'unsaved' } });
  page.rerender(board(350));
  expect(screen.getByLabelText('Draft')).toBe(draft);
  expect(draft).toHaveValue('unsaved');
});

test('materializes widths implied by aspectRatio before switching to a narrow board', () => {
  const layouts = { lg: [{ i: 'chart', h: 2, aspectRatio: 2 }] };
  const page = render(<ResponsiveBoardGrid layouts={layouts} width={1200} />);
  const chart = page.container.querySelector('[data-board-card="chart"]');
  expect(chart).toHaveStyle({
    '--board-card-width': '4',
    '--board-card-height': '2',
  });
  page.rerender(<ResponsiveBoardGrid layouts={layouts} width={320} />);
  expect(chart).toHaveStyle({
    '--board-card-width': '1',
    '--board-card-height': '1',
  });
  expect(createResponsiveLayout({ layouts, width: 320 }).layout).toEqual(
    createResponsiveLayout({
      layouts: { lg: [{ ...layouts.lg[0], w: 4 }] },
      width: 320,
    }).layout,
  );
  page.rerender(<ResponsiveBoardGrid layouts={layouts} width={1200} />);
  expect(chart).toHaveStyle({
    '--board-card-width': '4',
    '--board-card-height': '2',
  });
});

test('reserves taller projections around pins below their top and preserves touching edges', () => {
  const desktop = [
    { ...card, i: 'tall', h: 3, w: 3, x: 3 },
    { ...card, i: 'pin', static: true, x: 1, y: 2 },
    { ...card, i: 'flush', static: true, x: 0, y: 3 },
  ];
  expect(
    createResponsiveLayout({ ...sizes, layouts: { desktop }, width: 300 })
      .layout,
  ).toMatchObject([
    { i: 'tall', x: 0, y: 0, w: 1, h: 3 },
    desktop[1],
    desktop[2],
  ]);
});

test('projects large sparse boards without indexing individual columns or rows', () => {
  const desktop = Array.from({ length: 10000 }, (_, index) => ({
    ...card,
    i: String(index),
    x: 5,
    y: 100000 * index,
    static: index % 2 === 0,
  }));
  const { layout } = createResponsiveLayout({
    ...sizes,
    layouts: { desktop },
    width: 300,
  });
  expect(
    layout.every((item, index) => item.x === 1 && item.y === desktop[index].y),
  ).toBe(true);
});
