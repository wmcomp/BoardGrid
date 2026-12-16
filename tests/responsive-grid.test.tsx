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
import { createLayout, wrapCompactor } from '../src/components/BoardGrid';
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

test('reserves a clamped pin displaced by another pin before placing movable cards', () => {
  const fixed = { ...card, i: 'fixed', static: true, x: 1 };
  const moved = { ...card, i: 'moved', isDraggable: false, x: 5 };
  for (const x of [0, 3]) {
    const desktop = [{ ...card, x }, moved, fixed];
    const { layout } = createResponsiveLayout({
      ...sizes,
      layouts: { desktop },
      width: 300,
    });
    expect(layout).toEqual([{ ...card, y: 1 }, { ...moved, x: 0 }, fixed]);
  }
});

test('displaced pins start at their own row unless a row limit requires a full search', () => {
  const movable = { ...card, y: 2 };
  const moved = { ...card, i: 'moved', isDraggable: false, x: 5, y: 2 };
  const fixed = { ...card, i: 'fixed', static: true, x: 1, y: 2 };
  const options = {
    ...sizes,
    layouts: { desktop: [movable, moved, fixed] },
    width: 300,
  };
  expect(createResponsiveLayout(options).layout).toEqual([
    { ...movable, y: 3 },
    { ...moved, x: 0 },
    fixed,
  ]);
  expect(createResponsiveLayout({ ...options, rows: 3 }).layout).toEqual([
    movable,
    { ...moved, x: 0, y: 0 },
    fixed,
  ]);
});

test('keeps a fitting pin when a full-width row leaves room for the other pin below it', () => {
  const moved = { ...card, h: 2, i: 'moved', static: true, x: 4, y: 1 };
  const pin = { ...moved, i: 'pin', x: 1 };
  const bar = { ...card, w: 4 };
  const { layout } = createResponsiveLayout({
    ...sizes,
    cols: { desktop: 5, mobile: 2 },
    layouts: { desktop: [moved, pin, bar] },
    rows: 3,
    width: 300,
  });
  expect(layout).toEqual([{ ...moved, x: 0 }, pin, { ...bar, w: 2 }]);
});

test('reserves a movable card when placing a displaced pin first splits the remaining space', () => {
  const tall = { ...card, h: 3, i: 'tall', static: true, x: 5, y: 1 };
  const movable = { ...card, h: 2, w: 2 };
  const short = { ...card, i: 'short', static: true, w: 2, x: 3, y: 3 };
  const pin = { ...movable, i: 'pin', static: true, y: 2 };
  const { layout } = createResponsiveLayout({
    ...sizes,
    cols: { desktop: 6, mobile: 3 },
    layouts: { desktop: [tall, movable, short, pin] },
    rows: 4,
    width: 300,
  });
  expect(layout).toEqual([
    { ...tall, x: 2 },
    { ...movable, w: 1 },
    { ...short, x: 1, y: 0 },
    pin,
  ]);
});

test('keeps a pin in place when a pinned group above it grows after reflow', () => {
  const child = { ...card, minW: 2, w: 3 };
  const group = {
    ...card,
    children: [child, { ...child, i: 'second', x: 3 }],
    i: 'group',
    static: true,
    w: 6,
  };
  const pin = { ...card, static: true, y: 1 };
  const options = {
    ...sizes,
    layouts: { desktop: [group, pin] },
    width: 300,
  };
  const { layout } = createResponsiveLayout(options);
  expect(layout).toMatchObject([{ h: 2, i: 'group', w: 2, y: 2 }, pin]);
  expect(createResponsiveLayout({ ...options, rows: 3 }).layout).toMatchObject([
    { h: 2, i: 'group', w: 2, y: 0 },
    { ...pin, y: 2 },
  ]);
});

test('reflows clamped pins when reserving the middle of a fixed grid splits the free rows', () => {
  const a = { ...card, h: 2, i: 'a', static: true, x: 3, y: 1 };
  const b = { ...card, h: 2, i: 'b', static: true, w: 3, y: 2 };
  for (const xs of [
    [a, b],
    [b, a],
  ]) {
    const { layout } = createResponsiveLayout({
      layouts: { xs },
      rows: 4,
      width: 320,
    });
    expect(layout).toEqual(
      xs.map((item) => (item === a ? { ...a, x: 0, y: 0 } : { ...b, w: 2 })),
    );
  }
});

test('leaves a full column for tall cards when short pins would fill the first row', () => {
  const sm = [
    { ...card, i: 'a', static: true, x: 2 },
    { ...card, i: 'b', static: true, x: 3 },
    { ...card, h: 2, i: 'c', static: true, x: 4 },
  ];
  const options = { layouts: { sm }, rows: 2, width: 320 };
  expect(createResponsiveLayout(options).layout).toEqual([
    { ...sm[0], x: 1 },
    { ...sm[1], x: 1, y: 1 },
    { ...sm[2], x: 0 },
  ]);
  const full = [...sm, { ...card, i: 'extra', x: 5 }];
  expect(() =>
    createResponsiveLayout({ ...options, layouts: { sm: full } }),
  ).toThrow(RangeError);
});

test('backtracks to fit interlocking cards without releasing a fitting pin', () => {
  const desktop = [
    { ...card, i: 'a', w: 2 },
    { ...card, i: 'b', w: 2, y: 1 },
    { ...card, h: 2, i: 'c', x: 2 },
    { ...card, h: 2, i: 'd', x: 3, y: 1 },
  ];
  for (const pin of [false, true]) {
    const source = pin
      ? [
          desktop[0],
          { ...desktop[1], y: 2 },
          desktop[2],
          desktop[3],
          { ...card, i: 'pin', static: true, x: 1, y: 1 },
        ]
      : desktop;
    const options = {
      ...sizes,
      cols: { desktop: 4, mobile: 3 },
      layouts: { desktop: source },
      rows: 3,
    };
    const { layout } = createResponsiveLayout({ ...options, width: 320 });
    const sizesAndOrder = ({ i, w, h }: typeof card) => [i, w, h];
    expect(layout.map(sizesAndOrder)).toEqual(source.map(sizesAndOrder));
    expect(createLayout(layout, { cols: 3, rows: 3 })).toEqual(layout);
    if (pin) expect(layout[4]).toEqual(source[4]);
    const page = render(<ResponsiveBoardGrid {...options} width={1200} />);
    page.rerender(<ResponsiveBoardGrid {...options} width={320} />);
    expect(page.container.querySelectorAll('[data-board-card]')).toHaveLength(
      source.length,
    );
    page.unmount();
  }
});

test('reflows movable cards into the remaining fixed rows and keeps unrelated pins', () => {
  const small = { ...card, i: 'small', y: 1 };
  const tall = { ...card, h: 2, i: 'tall', x: 1, y: 1 };
  const pin = { ...card, i: 'pin', isDraggable: false, y: 3 };
  for (const desktop of [
    [small, tall],
    [small, tall, pin],
  ]) {
    const { layout } = createResponsiveLayout({
      ...sizes,
      cols: { desktop: 2, mobile: 1 },
      layouts: { desktop },
      rows: desktop.length + 1,
      width: 320,
    });
    expect(layout).toEqual(
      desktop.map((item) =>
        item === small ? { ...small, y: 0 } : { ...item, x: 0 },
      ),
    );
  }
});

test('stops a wider projection at the last width allowed by a height limit and ratio', () => {
  const chart = { ...card, aspectRatio: 1, h: 2, w: 2 };
  for (const allowOverlap of [false, true]) {
    for (const rows of [3, undefined]) {
      const mobile = [rows ? chart : { ...chart, maxH: 3 }];
      const { layout } = createResponsiveLayout({
        ...sizes,
        allowOverlap,
        layouts: { mobile },
        rows,
        width: 1000,
      });
      expect(layout).toEqual([{ ...mobile[0], h: 3, w: 3 }]);
    }
  }
});

test('keeps taller projections inside fixed rows before reserving positions', () => {
  const chart = { ...card, aspectRatio: 2, w: 2, y: 1 };
  const options = {
    breakpoints: sizes.breakpoints,
    cols: { desktop: 4, mobile: 2 },
    rows: 2,
    width: 1000,
  };
  for (const allowOverlap of [false, true]) {
    const { layout } = createResponsiveLayout({
      ...options,
      allowOverlap,
      layouts: { mobile: [chart] },
    });
    expect(layout).toEqual([{ ...chart, h: 2, w: 4, y: 0 }]);
    const group = { children: [chart], h: 2, i: 'group', w: 2 };
    const nested = createResponsiveLayout({
      ...options,
      allowOverlap,
      layouts: { mobile: [group] },
    });
    expect(nested.layout[0].children).toEqual(layout);
  }
  expect(chart.y).toBe(1);
});

test('moves a group up when stacking its children would exceed fixed rows', () => {
  const first = { ...card, minW: 2, w: 3 };
  const children = [first, { ...first, i: 'second', x: 3 }];
  const group = { children, h: 1, i: 'group', w: 6, x: 0, y: 1 };
  const { layout } = createResponsiveLayout({
    ...sizes,
    layouts: { desktop: [group] },
    rows: 2,
    width: 300,
  });
  expect(layout).toMatchObject([
    { children: [{ y: 0 }, { y: 1 }], h: 2, w: 2, y: 0 },
  ]);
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

test('returning to automatic sizing waits for the new container measurement', () => {
  const watchers = observeContainers();
  const onBreakpointChange = rs.fn();
  const onWidthChange = rs.fn();
  const board = (width?: number) => (
    <ResponsiveBoardGrid
      {...sizes}
      onBreakpointChange={onBreakpointChange}
      onWidthChange={onWidthChange}
      width={width}
    />
  );
  const page = render(board());
  const container = page.container.firstElementChild;
  if (!container) throw new Error('Missing container');
  act(() => watchers.get(container)?.(350));
  page.rerender(board(1200));
  expect(watchers.size).toBe(0);
  page.rerender(board());
  expect(watchers.size).toBe(1);
  expect(onWidthChange.mock.calls).toEqual([[350], [1200]]);
  act(() => watchers.get(container)?.(1200));
  act(() => watchers.get(container)?.(1100));
  expect(onWidthChange.mock.calls).toEqual([[350], [1200], [1100]]);
  expect(onBreakpointChange.mock.calls).toEqual([
    ['mobile', 2],
    ['desktop', 6],
  ]);
});

test('the resize fallback measures content width without padding, borders or transforms', () => {
  Reflect.deleteProperty(globalThis, 'ResizeObserver');
  const { container } = render(<div />);
  container.style.padding = '0 8px';
  container.style.border = '2px solid';
  container.style.transform = 'scale(2)';
  let width = 904;
  Object.defineProperty(container, 'clientWidth', { get: () => width });
  rs.spyOn(container, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, (width + 4) * 2, 100),
  );
  const hook = renderHook(() => useContainerWidth());
  const { containerRef } = hook.result.current;
  let disconnect: (() => void) | undefined;
  act(() => {
    disconnect = containerRef(container);
  });
  expect(hook.result.current.width).toBe(888);
  width = 916;
  fireEvent.resize(window);
  expect(hook.result.current.width).toBe(900);
  act(() => disconnect?.());
  fireEvent.resize(window);
  expect(hook.result.current.mounted).toBe(false);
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

test('projected groups survive equivalent renders and cancel on new child data', () => {
  const onChange = rs.fn();
  const onDragStop = rs.fn();
  const children = [{ ...card, i: 'child' }];
  function board(nested: typeof children) {
    return (
      <ResponsiveBoardGrid
        layouts={{
          lg: [
            { ...card, children: nested, i: 'group', w: 12 },
            { ...card, w: 6, y: 1 },
          ],
        }}
        onChange={onChange}
        onDragStop={onDragStop}
        width={320}
      />
    );
  }
  const page = render(board(children));
  const handle = screen.getByRole('button', { name: 'Переместить card' });
  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  page.rerender(board(children));
  fireEvent.keyDown(handle, { key: 'Enter' });
  expect(onDragStop).toHaveBeenCalledWith(
    expect.objectContaining({ cancelled: false }),
  );
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.calls[0][2][1]).toMatchObject({ x: 1 });

  fireEvent.click(handle);
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  page.rerender(board([...children]));
  expect(onDragStop).toHaveBeenLastCalledWith(
    expect.objectContaining({ cancelled: true }),
  );
  expect(onChange).toHaveBeenCalledTimes(1);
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

test('missing entries in a gap map ignore inherited properties', () => {
  const page = render(
    <ResponsiveBoardGrid
      breakpoints={{ toString: 0, wide: 900 }}
      cols={{ toString: 2, wide: 6 }}
      gap={{ wide: 12 }}
      width={400}
    />,
  );
  expect(page.container.querySelector('[data-board-grid]')).toHaveStyle({
    '--board-gap': '0px',
    '--board-row-gap': '0px',
  });
});

test('responsive wrapping preserves authored order when a smaller card could fill a hole', () => {
  const { container } = render(
    <ResponsiveBoardGrid
      breakpoints={{ desktop: 0 }}
      cols={{ desktop: 4 }}
      compactor={wrapCompactor}
      layouts={{ desktop: [{ i: 'a', w: 3 }, { i: 'b', w: 2 }, { i: 'c' }] }}
      width={400}
    />,
  );
  expect(container.querySelector('[data-board-card="c"]')).toHaveStyle({
    '--board-card-position-x': '2',
    '--board-card-position-y': '1',
  });
});

test('projected automatic widths wrap in input order even across a breakpoint', () => {
  const options = {
    breakpoints: { small: 0, wide: 600 },
    cols: { small: 4, wide: 8 },
    layouts: {
      wide: [
        { i: 'a', w: 6 },
        { i: 'b', w: 4 },
        { i: 'c', w: 2 },
      ],
    },
  };
  const board = (width: number) => (
    <ResponsiveBoardGrid {...options} compactor={wrapCompactor} width={width} />
  );
  const page = render(board(800));
  const last = page.container.querySelector('[data-board-card="c"]');
  expect(last).toHaveStyle({
    '--board-card-position-x': '4',
    '--board-card-position-y': '1',
  });
  page.rerender(board(400));
  expect(last).toHaveStyle({
    '--board-card-position-x': '2',
    '--board-card-position-y': '1',
    '--board-card-width': '1',
  });
  const { result } = renderHook(() =>
    useResponsiveLayout({ ...options, compactor: wrapCompactor, width: 400 }),
  );
  expect(
    createLayout(result.current.boardInput, {
      cols: 4,
      compactor: wrapCompactor,
    }),
  ).toMatchObject([
    { i: 'a', w: 3, x: 0, y: 0 },
    { i: 'b', w: 2, x: 0, y: 1 },
    { i: 'c', w: 1, x: 2, y: 1 },
  ]);
  page.rerender(<ResponsiveBoardGrid {...options} width={400} />);
  expect(last).toHaveStyle({
    '--board-card-position-x': '3',
    '--board-card-position-y': '0',
  });
});

test('responsive wrapping keeps projected pins and respects explicitly positioned reading order', () => {
  const options = {
    breakpoints: { small: 0, wide: 600 },
    cols: { small: 4, wide: 8 },
    compactor: wrapCompactor,
    width: 400,
  };
  const pin = { ...card, i: 'pin', static: true, x: 3 };
  const first = { i: 'a', w: 4 };
  const second = { i: 'b', w: 4 };
  const last = { i: 'c', w: 2 };
  const page = render(
    <ResponsiveBoardGrid
      {...options}
      layouts={{ wide: [first, second, last, pin] }}
    />,
  );
  const tile = (id: string) =>
    page.container.querySelector(`[data-board-card="${id}"]`);
  expect(tile('pin')).toHaveStyle({ '--board-card-position-x': '3' });
  expect(tile('c')).toHaveStyle({
    '--board-card-position-x': '2',
    '--board-card-position-y': '1',
  });
  page.rerender(
    <ResponsiveBoardGrid
      {...options}
      layouts={{
        wide: [{ ...first, x: 0, y: 1 }, { ...second, x: 0, y: 0 }, last],
      }}
    />,
  );
  expect(tile('b')).toHaveStyle({ '--board-card-position-y': '0' });
  expect(tile('a')).toHaveStyle({ '--board-card-position-y': '1' });
});

test('responsive wrapping applies the row limit after wrapping at both authored and projected widths', () => {
  const board = (scale: number) => (
    <ResponsiveBoardGrid
      breakpoints={{ small: 0, wide: 600 }}
      cols={{ small: 3, wide: 3 * scale }}
      compactor={wrapCompactor}
      layouts={{
        wide: [
          { h: 2, i: 'a', w: scale },
          { h: 1, i: 'b', w: 2 * scale },
          { h: 2, i: 'c', w: scale },
          { h: 2, i: 'd', w: 2 * scale },
        ],
      }}
      rows={4}
      width={400}
    />
  );
  const page = render(board(1));
  for (const scale of [1, 2]) {
    page.rerender(board(scale));
    expect(page.container.querySelector('[data-board-card="d"]')).toHaveStyle({
      '--board-card-position-x': '1',
      '--board-card-position-y': '2',
    });
  }
});

test('a projected pixel group still contains its children at unchanged width', () => {
  const child = { ...card, h: 2 };
  const group = {
    aspectRatio: { pixels: 2 },
    children: [child],
    i: 'g',
    w: 1,
    x: 0,
    y: 0,
  };
  const options = {
    breakpoints: { small: 0, wide: 600 },
    cols: { small: 4, wide: 8 },
    layouts: { wide: [group] },
    rowHeight: 100,
  };
  for (const width of [800, 400]) {
    const { layout } = createResponsiveLayout({ ...options, width });
    expect(layout).toEqual([{ ...group, h: 2 }]);
  }
  expect(group).not.toHaveProperty('h');
});

test('a measured pixel side respects the next positioned card from SSR through later resizes', () => {
  const watchers = observeContainers();
  const video = { aspectRatio: { pixels: 1 }, i: 'video', w: 2, x: 0, y: 0 };
  const caption = { ...card, i: 'caption', w: 2, y: 4 };
  const options = {
    breakpoints: { normal: 0 },
    cols: { normal: 4 },
    layouts: { normal: [video, caption] },
    rowHeight: 50,
  };
  const board = <ResponsiveBoardGrid {...options} />;
  expect(renderToStaticMarkup(board)).toContain('data-board-card="video"');
  const { container } = render(board);
  const root = container.firstElementChild;
  if (!root) throw new Error('Missing responsive board');
  const resize = watchers.get(root);
  if (!resize) throw new Error('Missing observer');
  const frame = container.querySelector('[data-board-card="video"]');
  const label = container.querySelector('[data-board-card="caption"]');
  for (const width of [400, 500, 300]) {
    act(() => resize(width));
    expect(frame).toHaveStyle({
      '--board-card-height': width === 300 ? '3' : '4',
    });
    expect(label).toHaveStyle({ '--board-card-position-y': '4' });
  }
  expect(video).not.toHaveProperty('h');
  expect(() =>
    createResponsiveLayout({
      ...options,
      layouts: { normal: [{ ...video, h: 5 }, caption] },
    }),
  ).toThrow('Overlapping layout positions');
});

test('an estimate that exhausts rows does not prevent the first automatic measurement', () => {
  const watchers = observeContainers();
  const options = {
    breakpoints: { normal: 0 },
    cols: { normal: 4 },
    layouts: {
      normal: [
        { aspectRatio: { pixels: 1 }, i: 'video', w: 4 },
        { h: 1, i: 'footer', w: 4 },
      ],
    },
    rowHeight: 200,
    rows: 3,
  };
  const board = <ResponsiveBoardGrid {...options} />;
  expect(renderToStaticMarkup(board)).toContain('data-board-card="footer"');
  const { container } = render(board);
  const root = container.firstElementChild;
  if (!root) throw new Error('Missing responsive board');
  const footer = container.querySelector('[data-board-card="footer"]');
  expect(footer).toHaveStyle({ '--board-card-position-y': '1' });
  act(() => watchers.get(root)?.(400));
  expect(footer).toHaveStyle({ '--board-card-position-y': '2' });
  // A fixed or measured width is authoritative.
  expect(() =>
    renderToStaticMarkup(<ResponsiveBoardGrid {...options} width={1200} />),
  ).toThrow(/No room/);
});

test('a projected pixel card derives its missing side only once alongside positioned cards', () => {
  const result = createResponsiveLayout({
    breakpoints: { narrow: 0, wide: 600 },
    cols: { narrow: 4, wide: 8 },
    layouts: {
      wide: [
        { aspectRatio: { pixels: 2 }, h: 3, i: 'clip', x: 0, y: 0 },
        { i: 'caption', w: 2, x: 6, y: 0 },
      ],
    },
    rowHeight: 40,
    width: 320,
  });
  expect(result.layout[0]).toMatchObject({ h: 3, w: 3 });
  expect(result.layout[1]).toMatchObject({ x: 3, y: 0 });
});

test('pixel ratios follow the current width, padding and gap before and after breakpoint projection', () => {
  const watchers = observeContainers();
  const options = {
    breakpoints: { full: 700, small: 0 },
    cols: { full: 8, small: 4 },
    containerPadding: { full: 30, small: [20, 12] },
    gap: { full: [10, 0], small: [20, 10] },
    layouts: { full: [{ aspectRatio: { pixels: 16 / 9 }, i: 'video', w: 8 }] },
    rowHeight: 40,
  } as const;
  const page = render(<ResponsiveBoardGrid {...options} width={500} />);
  const grid = page.container.querySelector('[data-board-grid]');
  const video = page.container.querySelector('[data-board-card="video"]');
  expect(watchers.size).toBe(0);
  expect(grid?.parentElement).toHaveStyle({ padding: '12px 20px' });
  expect(video).toHaveStyle({
    '--board-card-height': '5',
    '--board-card-width': '4',
  });
  page.rerender(<ResponsiveBoardGrid {...options} width={600} />);
  expect(video).toHaveStyle({ '--board-card-height': '7' });
  page.rerender(<ResponsiveBoardGrid {...options} width={860} />);
  expect(grid?.parentElement).toHaveStyle({ padding: '30px 30px' });
  expect(video).toHaveStyle({
    '--board-card-height': '11',
    '--board-card-width': '8',
  });
  expect(
    createResponsiveLayout({ ...options, width: 500 }).layout[0],
  ).toMatchObject({
    h: 5,
    w: 4,
  });
  expect(
    createResponsiveLayout({
      ...options,
      cellSize: { height: 40, width: 40 },
      width: 500,
    }).layout[0],
  ).toMatchObject({ h: 2, w: 4 });
});

test('pixel sizes fit an initial estimate and recompute with the measured width', () => {
  const watchers = observeContainers();
  const video = { aspectRatio: { pixels: 2 }, i: 'video', w: 8, x: 0, y: 1 };
  const options = {
    breakpoints: { full: 700, small: 0 },
    cols: { full: 8, small: 4 },
    initialWidth: 1200,
    layouts: { full: [video] },
    rowHeight: 40,
    rows: 6,
  };
  const page = render(<ResponsiveBoardGrid {...options} />);
  const frame = page.container.querySelector('[data-board-card="video"]');
  expect(frame).toHaveStyle({
    '--board-card-height': '5',
    '--board-card-width': '8',
  });
  const container = page.container.firstElementChild;
  if (!container) throw new Error('Missing container');
  act(() => watchers.get(container)?.(320));
  expect(frame).toHaveStyle({
    '--board-card-height': '4',
    '--board-card-width': '4',
  });
  expect(video).not.toHaveProperty('h');

  const chart = { aspectRatio: { pixels: 2 }, h: 3, i: 'chart' };
  expect(
    createResponsiveLayout({
      ...options,
      layouts: { full: [chart] },
      width: 320,
    }).layout[0],
  ).toMatchObject({ h: 3, w: 3 });
  expect(
    createResponsiveLayout({
      ...options,
      layouts: { small: [{ ...chart, x: 2 }] },
      width: 320,
    }).layout[0],
  ).toMatchObject({ h: 3, w: 2, x: 2 });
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
  const layouts = { lg: [{ aspectRatio: 2, h: 2, i: 'chart' }] };
  const page = render(<ResponsiveBoardGrid layouts={layouts} width={1200} />);
  const chart = page.container.querySelector('[data-board-card="chart"]');
  expect(chart).toHaveStyle({
    '--board-card-height': '2',
    '--board-card-width': '4',
  });
  page.rerender(<ResponsiveBoardGrid layouts={layouts} width={320} />);
  expect(chart).toHaveStyle({
    '--board-card-height': '1',
    '--board-card-width': '1',
  });
  expect(createResponsiveLayout({ layouts, width: 320 }).layout).toEqual(
    createResponsiveLayout({
      layouts: { lg: [{ ...layouts.lg[0], w: 4 }] },
      width: 320,
    }).layout,
  );
  page.rerender(<ResponsiveBoardGrid layouts={layouts} width={1200} />);
  expect(chart).toHaveStyle({
    '--board-card-height': '2',
    '--board-card-width': '4',
  });
});

test('reserves taller projections around pins below their top and preserves touching edges', () => {
  const desktop = [
    { ...card, h: 3, i: 'tall', w: 3, x: 3 },
    { ...card, i: 'pin', static: true, x: 1, y: 2 },
    { ...card, i: 'flush', static: true, x: 0, y: 3 },
  ];
  expect(
    createResponsiveLayout({ ...sizes, layouts: { desktop }, width: 300 })
      .layout,
  ).toMatchObject([
    { h: 3, i: 'tall', w: 1, x: 0, y: 0 },
    desktop[1],
    desktop[2],
  ]);
});

test('projects large sparse boards without indexing individual columns or rows', () => {
  const desktop = Array.from({ length: 10000 }, (_, index) => ({
    ...card,
    i: String(index),
    static: index % 2 === 0,
    x: 5,
    y: 100000 * index,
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
