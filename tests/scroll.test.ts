import { afterEach, expect, onTestFinished, rs, test } from '@rstest/core';
import { autoScroll } from '../src/components/BoardGrid/autoScroll';

afterEach(() => {
  rs.restoreAllMocks();
  document.documentElement.scrollTop = 0;
});

function setup(scrollHeight = 230, parent = document.body) {
  const container = document.createElement('div');
  container.style.overflowY = 'auto';
  const board = document.createElement('div');
  container.append(board);
  parent.append(container);
  onTestFinished(() => container.remove());
  Object.defineProperties(container, {
    clientHeight: { value: 200 },
    clientWidth: { configurable: true, value: 400 },
    offsetWidth: { configurable: true, value: 400 },
    scrollHeight: { configurable: true, value: scrollHeight },
  });
  rs.spyOn(container, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 100, 300, 200),
  );
  let pending: FrameRequestCallback | undefined;
  const request = rs
    .spyOn(window, 'requestAnimationFrame')
    .mockImplementation((callback) => {
      pending = callback;
      return 1;
    });
  const cancel = rs
    .spyOn(window, 'cancelAnimationFrame')
    .mockImplementation(() => {
      pending = undefined;
    });
  function tick() {
    const callback = pending;
    pending = undefined;
    callback?.(0);
  }
  const controller = new AbortController();
  onTestFinished(() => controller.abort());
  const onScroll = rs.fn();
  const { consumeGutter, update } = autoScroll(
    board,
    onScroll,
    controller.signal,
  );
  const move = (clientY: number) =>
    update(new PointerEvent('pointermove', { clientX: 20, clientY }));
  return {
    cancel,
    consumeGutter,
    container,
    controller,
    move,
    onScroll,
    request,
    tick,
  };
}

test('only new overflow in an unchanged scrollport can explain a narrower grid', () => {
  const { container, consumeGutter } = setup(200);
  Object.defineProperty(container, 'clientWidth', { value: 390 });
  expect(consumeGutter(10)).toBe(false);

  Object.defineProperty(container, 'scrollHeight', { value: 230 });
  container.style.borderLeft = '10px solid';
  expect(consumeGutter(10)).toBe(false);

  container.style.borderLeft = '';
  Object.defineProperties(container, {
    clientWidth: { value: 393 },
    offsetWidth: { value: 410 },
  });
  expect(consumeGutter(7)).toBe(false);

  Object.defineProperties(container, {
    clientWidth: { value: 383 },
    offsetWidth: { value: 400 },
  });
  expect(consumeGutter(7)).toBe(true);
  expect(consumeGutter(1)).toBe(false);
  expect(consumeGutter(-7)).toBe(false);
  Object.defineProperties(container, {
    clientWidth: { value: 400 },
    scrollHeight: { value: 200 },
  });
  expect(consumeGutter(-7)).toBe(true);
  expect(consumeGutter(-7)).toBe(false);
});

test('refreshes a separate drop target only when its scrollport contains the pointer', () => {
  const { move, onScroll } = setup();
  const receiver = document.createElement('div');
  document.body.append(receiver);
  onTestFinished(() => receiver.remove());
  rs.spyOn(receiver, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 150, 100, 100),
  );
  move(100);
  receiver.dispatchEvent(new Event('scroll'));
  expect(onScroll).not.toHaveBeenCalled();
  move(200);
  receiver.dispatchEvent(new Event('scroll'));
  expect(onScroll).toHaveBeenCalledTimes(1);
  expect(onScroll).toHaveBeenCalledWith(
    expect.objectContaining({ clientY: 200 }),
  );
});

test('refreshes under a stationary pointer on ancestor and viewport scroll only during a drag', () => {
  const { container, controller, move, onScroll, tick } = setup();
  container.dispatchEvent(new Event('scroll'));
  expect(onScroll).not.toHaveBeenCalled();
  move(190);
  move(200);
  tick();
  container.dispatchEvent(new Event('scroll'));
  document.body.dispatchEvent(new Event('scroll'));
  document.dispatchEvent(new Event('scroll'));
  window.dispatchEvent(new Event('scroll'));
  expect(onScroll).toHaveBeenCalledTimes(4);
  expect(onScroll).toHaveBeenLastCalledWith(
    expect.objectContaining({ clientY: 200 }),
  );
  controller.abort();
  container.dispatchEvent(new Event('scroll'));
  window.dispatchEvent(new Event('scroll'));
  expect(onScroll).toHaveBeenCalledTimes(4);
});

test('scrolls the nearest container until its original limit, then stops', () => {
  const { container, move, onScroll, request, tick } = setup();
  move(200);
  move(300);
  expect(request).toHaveBeenCalledTimes(1);
  tick();
  expect(container.scrollTop).toBeGreaterThan(0);
  Object.defineProperty(container, 'scrollHeight', { value: 800 });
  for (let i = 0; i < 6; i++) tick();
  expect(container.scrollTop).toBe(30);
  expect(onScroll).toHaveBeenCalledTimes(2);
  expect(onScroll).toHaveBeenLastCalledWith(
    expect.objectContaining({ clientY: 300 }),
  );
  move(100);
  tick();
  expect(container.scrollTop).toBeLessThan(30);
  move(200);
  tick();
  expect(onScroll).toHaveBeenCalledTimes(3);
});

test('hands edge scrolling to the next scrollable ancestor at the inner limit', () => {
  const outer = document.createElement('div');
  outer.style.overflowY = 'auto';
  document.body.append(outer);
  onTestFinished(() => outer.remove());
  Object.defineProperties(outer, {
    clientHeight: { value: 300 },
    scrollHeight: { value: 500 },
  });
  rs.spyOn(outer, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 300, 300),
  );
  const { container, move, tick } = setup(215, outer);
  move(300);
  tick();
  expect(container.scrollTop).toBe(15);
  expect(outer.scrollTop).toBe(0);
  tick();
  expect(container.scrollTop).toBe(15);
  expect(outer.scrollTop).toBeGreaterThan(0);
});

test('does not snap back after scrolling past the original bottom during a drag', () => {
  const { container, move, onScroll, tick } = setup();
  Object.defineProperty(container, 'scrollHeight', { value: 800 });
  container.scrollTop = 90;
  move(300);
  tick();
  expect(container.scrollTop).toBe(90);
  expect(onScroll).not.toHaveBeenCalled();
  move(100);
  tick();
  expect(container.scrollTop).toBeLessThan(90);
  expect(container.scrollTop).toBeGreaterThan(30);
  expect(onScroll).toHaveBeenCalledTimes(1);
});

test('scrolls the viewport outside the container and cancels a pending update on abort', () => {
  const root = document.scrollingElement ?? document.documentElement;
  rs.spyOn(root, 'scrollHeight', 'get').mockReturnValue(
    window.innerHeight + 100,
  );
  const { cancel, container, controller, move, onScroll, tick } = setup();
  move(window.innerHeight - 1);
  tick();
  expect(root.scrollTop).toBeGreaterThan(0);
  expect(container.scrollTop).toBe(0);
  controller.abort();
  expect(cancel).toHaveBeenCalledTimes(1);
  move(100);
  tick();
  expect(onScroll).toHaveBeenCalledTimes(1);
});
