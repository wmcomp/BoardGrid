import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRsbuild } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { BoardCard, BoardGrid, type BoardGridProps } from 'board-grid';
import {
  type Browser,
  type BrowserContextOptions,
  chromium,
  type Locator,
  type Page,
} from 'playwright-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let browser: Browser;
const fixture = mkdtempSync(join(tmpdir(), 'board-grid-browser-'));
before(async () => {
  const app = await createRsbuild({
    rsbuildConfig: {
      output: { cleanDistPath: false, distPath: { root: fixture } },
      plugins: [pluginReact()],
      source: { entry: { index: './tests/BrowserBoard.tsx' } },
    },
  });
  await app.build();
  browser = await chromium.launch({
    ignoreDefaultArgs: ['--hide-scrollbars'],
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' }),
  });
});
after(async () => {
  rmSync(fixture, { force: true, recursive: true });
  await browser?.close();
});

async function openPage(t: TestContext, options?: BrowserContextOptions) {
  const page = await browser.newPage({
    viewport: { height: 840, width: 900 },
    ...options,
  });
  page.setDefaultTimeout(5000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  return page;
}

async function openGrid(t: TestContext, props: BoardGridProps, width = 900) {
  const page = await openPage(t);
  const html = renderToStaticMarkup(
    createElement(BoardGrid, { onChange() {}, ...props }),
  );
  await page.setContent(
    `<!doctype html><body style="margin:0"><main style="width:${width}px">${html}</main>`,
  );
  await page.addStyleTag({
    path: fileURLToPath(import.meta.resolve('board-grid/style.css')),
  });
  return page;
}

async function checkTargets(page: Page, count: number) {
  const buttons = page.locator('button');
  assert.equal(await buttons.count(), count);
  const blocked = await buttons.evaluateAll((nodes) =>
    nodes.flatMap((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      return hit?.closest('button') === button ? [] : [button.ariaLabel];
    }),
  );
  assert.deepEqual(blocked, []);
}

// Use the actual hit target, including overlaps and disabled form controls.
async function drag(
  page: Page,
  handle: Locator,
  dx: number,
  dy: number,
  steps = 1,
) {
  const box = await handle.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps });
}

async function afterPaint(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function cardGeometry(tile: Locator) {
  return tile.evaluate((element) =>
    ['position-x', 'position-y', 'width', 'height'].map((key) =>
      Number(element.style.getPropertyValue(`--board-card-${key}`)),
    ),
  );
}

for (const steps of [1, 20]) {
  test(`a stacked receiver stays under the pointer during a ${steps}-step drag`, async (t) => {
    const page = await openApp(t, fixture, '?case=stack');
    const target = page.locator('[data-board-grid="target"]');
    const before = await target.boundingBox();
    assert.ok(before);
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      0,
      126,
      steps,
    );
    await afterPaint(page);
    assert.deepEqual(await target.boundingBox(), before);
    assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await target.locator('[data-board-card="a"]').count(), 1);
    assert.equal(await page.locator('[data-board-card="a"]').count(), 1);
    assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
    assert.equal(await page.locator('main').getAttribute('data-received'), '1');
    assert.equal(await target.getAttribute('data-board-drop'), null);
  });
}

test('a blocked stacked receiver leaves both boards unchanged', async (t) => {
  const page = await openApp(t, fixture, '?case=stack&blocked');
  const target = page.locator('[data-board-grid="target"]');
  await drag(
    page,
    page.getByRole('button', { name: 'Переместить a' }),
    0,
    126,
    20,
  );
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), 'blocked');
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await page.locator('main').getAttribute('data-sent'), '0');
  assert.equal(await page.locator('main').getAttribute('data-received'), '0');
  assert.deepEqual(
    await cardGeometry(page.locator('[data-board-card="a"]')),
    [0, 0, 1, 1],
  );
  assert.equal(await target.getAttribute('data-board-drop'), null);
});

test('a stacked receiver accepts a drop after reversing past both boards', async (t) => {
  const page = await openApp(t, fixture, '?case=stack');
  await page.addStyleTag({
    content:
      'main{height:200px;overflow:auto}main::-webkit-scrollbar{width:17px}',
  });
  const source = page.locator('[data-board-grid="source"]');
  const target = page.locator('[data-board-grid="target"]');
  const before = await source.boundingBox();
  assert.ok(before);
  await drag(page, page.getByRole('button', { name: 'Переместить a' }), 0, 210);
  await afterPaint(page);
  const after = await source.boundingBox();
  assert.ok(after && after.width < before.width);
  await page.mouse.move(before.x + 70, before.y + 145);
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await target.locator('[data-board-card="a"]').count(), 1);
  assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
  assert.equal(await page.locator('main').getAttribute('data-received'), '1');
});

for (const steps of [1, 20]) {
  test(`a compacted group stays under the pointer on a ${steps}-step return`, async (t) => {
    const page = await openApp(t, fixture, '?case=compact-drop');
    const group = page.locator('[data-board-group="g"]');
    const target = group.locator('[data-board-grid="g"]');
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      200,
      32,
      16,
    );
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(group), [0, 0, 2, 1]);
    const box = await target.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, {
      steps,
    });
    await afterPaint(page);
    assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
    assert.deepEqual(await target.boundingBox(), box);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await target.locator('[data-board-card="a"]').count(), 1);
    assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
    assert.equal(await target.getAttribute('data-board-drop'), null);
  });
}

for (const [layout, css, dx, dy, x] of [
  [
    'centered',
    'main{width:410px!important}main>section{max-width:400px;margin-inline:auto}',
    47,
    65,
    0,
  ],
  ['RTL', 'main{direction:rtl}', 55, 65, 1],
  ['vertically centered', 'main{display:grid;align-content:center}', 0, 100, 0],
] as const) {
  test(`${layout} grids commit the visible cell after scrollbar reflow`, async (t) => {
    const page = await openApp(t, fixture, '?case=reflow');
    await page.addStyleTag({
      content: `main::-webkit-scrollbar{width:17px}${css}`,
    });
    const tile = page.locator('[data-board-card="a"]');
    const grid = page.locator('[data-board-grid]');
    const before = await grid.boundingBox();
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      dx,
      dy,
    );
    await afterPaint(page);
    const after = await grid.boundingBox();
    assert.ok(before && after && before.width > after.width);
    assert.ok(before.x !== after.x || before.y !== after.y);
    const preview = await cardGeometry(tile);
    assert.deepEqual(preview, [x, 1, 1, 1]);
    await page.mouse.up();
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), preview);
    assert.equal(await page.locator('main').getAttribute('data-sent'), '1');
  });
}

for (const change of ['border', 'resize']) {
  test(`an external ${change} cancels a growing preview`, async (t) => {
    const page = await openApp(t, fixture, '?case=reflow');
    await page.addStyleTag({ content: 'main::-webkit-scrollbar{width:17px}' });
    const port = page.locator('main');
    if (change === 'border')
      await port.evaluate((node) => {
        node.style.height = '400px';
      });
    const tile = page.locator('[data-board-card="a"]');
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      0,
      65,
    );
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [0, 1, 1, 1]);
    assert.equal(
      await port.evaluate((node) => node.scrollHeight > node.clientHeight),
      change === 'resize',
    );
    await port.evaluate((node, action) => {
      if (action === 'border') node.style.borderLeft = '10px solid';
      else node.style.width = '410px';
    }, change);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await port.getAttribute('data-sent'), '0');
    assert.deepEqual(await cardGeometry(tile), [0, 0, 1, 1]);
  });
}

for (const allowed of [false, true]) {
  test(`scrolling an independent receiver updates the drop to ${allowed ? 'allowed' : 'blocked'}`, async (t) => {
    const page = await openApp(t, fixture, '?case=wheel-drop');
    const source = page.locator('main > section:first-child');
    const receiver = page.locator('main > section:last-child');
    const grid = receiver.locator('[data-board-grid]');
    const tile = '[data-board-card="a"]';
    if (allowed)
      await receiver.evaluate((port) => {
        port.scrollTop = 200;
      });
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      400,
      105,
    );
    await afterPaint(page);
    assert.equal(
      await grid.getAttribute('data-board-drop'),
      allowed ? 'blocked' : 'allowed',
    );
    await page.mouse.wheel(0, allowed ? -200 : 200);
    await page.waitForFunction(
      (y) =>
        document.querySelector('main > section:last-child')?.scrollTop === y,
      allowed ? 0 : 200,
    );
    await afterPaint(page);
    assert.equal(
      await grid.getAttribute('data-board-drop'),
      allowed ? 'allowed' : 'blocked',
    );
    await page.mouse.up();
    await afterPaint(page);
    const main = page.locator('main');
    assert.equal(await main.getAttribute('data-sent'), allowed ? '1' : '0');
    assert.equal(await main.getAttribute('data-received'), allowed ? '1' : '0');
    assert.equal(await source.locator(tile).count(), allowed ? 0 : 1);
    assert.equal(await receiver.locator(tile).count(), allowed ? 1 : 0);
    if (allowed)
      assert.deepEqual(
        await cardGeometry(receiver.locator(tile)),
        [0, 1, 1, 1],
      );
  });
}

test('a returned BoardCard fills the widget without applying its layout twice', async (t) => {
  const item = {
    h: 1,
    i: 'a',
    payload: {
      children: createElement(
        'article',
        { style: { height: '100%', overflow: 'hidden', width: '100%' } },
        'Metric',
      ),
    },
    w: 1,
    x: 4,
    y: 0,
  };
  for (const explicit of [true, false]) {
    for (const gap of [16, 0]) {
      const page = await openGrid(t, {
        children: explicit
          ? createElement(BoardCard, { layout: item })
          : undefined,
        gap,
        layouts: [item],
        renderItem: (current) => createElement(BoardCard, { layout: current }),
      });
      const frame = page.locator('[data-board-card="a"]');
      const content = page.getByRole('article');
      assert.ok(await content.isVisible());
      assert.equal(await frame.count(), 1);
      assert.deepEqual(await content.boundingBox(), await frame.boundingBox());
      await checkTargets(page, 9);
    }
  }
});

test('local titles leave space for a BoardCard returned by renderItem', async (t) => {
  const item = {
    h: 1,
    i: 'a',
    payload: {
      children: createElement(
        'article',
        { style: { height: '100%', overflow: 'hidden', width: '100%' } },
        'Продажи',
      ),
    },
    title: createElement('span', null, 'Отчёт'),
    w: 12,
    x: 0,
    y: 0,
  };
  for (const [title, width] of [
    ['Свой', 900],
    [createElement('span', null, 'Отчёт'), 900],
    ['Свой', 375],
  ] as const) {
    const page = await openGrid(
      t,
      {
        children: createElement(BoardCard, { layout: { ...item, title } }),
        gap: 16,
        layouts: [item],
        renderItem: (current) => createElement(BoardCard, { layout: current }),
      },
      width,
    );
    const box = await page.getByRole('article').boundingBox();
    assert.ok(
      box && box.height > (width === 900 ? 28 : 6) && box.width === width,
    );
    assert.equal(
      await page.getByText('Отчёт').count(),
      title === 'Свой' ? 0 : 1,
    );
  }
});

test('a false local title never reserves space, including with renderItem', async (t) => {
  const item = {
    h: 1,
    i: 'a',
    payload: {
      children: createElement('article', {
        style: { height: '100%', overflow: 'hidden', width: '100%' },
      }),
    },
    w: 6,
    x: 0,
    y: 0,
  };
  for (const returned of [false, true]) {
    const page = await openGrid(
      t,
      {
        children: createElement(BoardCard, {
          layout: { ...item, title: false },
        }),
        layouts: [item],
        renderItem: returned
          ? (current) => createElement(BoardCard, { layout: current })
          : undefined,
      },
      375,
    );
    const frame = await page.locator('[data-board-card="a"]').boundingBox();
    assert.ok(frame && frame.height > 31);
    assert.deepEqual(await page.getByRole('article').boundingBox(), frame);
  }
});

test('a returned group fits the widget and leaves the next row clickable', async (t) => {
  const a = { h: 1, i: 'a', w: 2, x: 0, y: 0 };
  const c = { ...a, i: 'c', y: 1 };
  const style = { height: '100%', width: '100%' };
  const child = {
    ...a,
    i: 'b',
    payload: { children: createElement('article', { style }, 'Данные') },
    w: 1,
  };
  const group = { ...a, children: [child], i: 'inner', w: 1 };
  // Paint the upper widget last so any overflow can intercept the click.
  for (const [explicit, width] of [
    [true, 900],
    [false, 900],
    [true, 375],
  ] as const) {
    const layouts = [c, a];
    const page = await openGrid(
      t,
      {
        children: explicit
          ? layouts.map((layout) =>
              createElement(BoardCard, { key: layout.i, layout }),
            )
          : undefined,
        layouts,
        readOnly: true,
        renderItem: (current) =>
          current.i === 'a'
            ? createElement(BoardCard, { layout: group })
            : createElement('button', { style, type: 'button' }, 'Открыть'),
      },
      width,
    );
    const frame = await page.locator('[data-board-card="a"]').boundingBox();
    const inner = await page.getByRole('article').boundingBox();
    assert.ok(
      frame && inner && inner.height > 0 && inner.width === frame.width,
    );
    assert.ok(
      inner.y > frame.y && inner.y + inner.height <= frame.y + frame.height,
    );
    const button = page.getByRole('button', { name: 'Открыть' });
    await button.evaluate((el) =>
      el.addEventListener('click', () => el.setAttribute('data-hit', 'yes')),
    );
    const target = await button.boundingBox();
    assert.ok(target);
    await page.mouse.click(
      target.x + target.width / 2,
      target.y + target.height / 2,
    );
    assert.equal(await button.getAttribute('data-hit'), 'yes');
  }
});

test('independent boards inside widgets have their own row height', async (t) => {
  for (const rowHeight of [undefined, 40]) {
    const page = await openGrid(t, {
      layouts: [{ h: 1, i: 'a', w: 2 }],
      renderItem: () =>
        createElement(BoardGrid, {
          cols: 2,
          layouts: [{ i: 'b' }],
          rowHeight,
        }),
      rowHeight: 120,
    });
    const cell = await page.locator('[data-board-card="b"]').boundingBox();
    assert.ok(cell && cell.width > 74);
    assert.ok(Math.abs(cell.height - (rowHeight ?? cell.width)) < 0.1);
  }
});

for (const [indent, step] of [
  [24, 60],
  [40, 75],
]) {
  test(`a ${indent}px header inset keeps move, north and north-west usable`, async (t) => {
    const page = await openApp(t, fixture, `?case=custom&indent=${indent}`);
    await page.locator('main').waitFor();
    await checkTargets(page, 9);
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      step,
      0,
    );
    await page.mouse.up();
    await page.locator('main[data-x="2"]').waitFor();
    assert.equal(await page.locator('main').getAttribute('data-w'), '2');
    await checkTargets(page, 9);
  });
}

for (const width of [375, 600]) {
  test(`the inner south-west corner keeps its own click at ${width}px`, async (t) => {
    const page = await openApp(t, fixture, `?case=edge&width=${width}&side=2`);
    const sw = page.locator('[data-board-card="a"] > [data-resize="sw"]');
    await sw.waitFor();
    await checkTargets(page, 27);
    await drag(page, sw, 0, 0);
    await page.mouse.up();
    assert.equal(await sw.getAttribute('aria-pressed'), 'true');
    await checkTargets(page, 27);
  });
}

for (const [width, side] of [
  [375, 2],
  [320, 1],
]) {
  test(`Tab, Enter and Escape select each handle in a nested ${side}×${side} group`, async (t) => {
    const page = await openApp(
      t,
      fixture,
      `?case=edge&width=${width}&side=${side}`,
    );
    const tile = page.locator('[data-board-card="a"]');
    await tile.waitFor();
    const bounds = await tile.boundingBox();
    assert.ok(bounds && bounds.width > 0 && bounds.height > 0);
    if (side === 1) assert.ok(bounds.width < 8 && bounds.height < 8);
    const handles = await tile.locator(':scope > button').all();
    assert.equal(handles.length, 9);
    // The two group move buttons precede the child's controls in tab order.
    await page
      .getByRole('button', { exact: true, name: 'Переместить inner' })
      .focus();
    for (const handle of handles) {
      await page.keyboard.press('Tab');
      const focus = await handle.evaluate((button) => {
        const style = getComputedStyle(button);
        return (
          button === document.activeElement &&
          button.matches(':focus-visible') &&
          style.outlineStyle === 'solid' &&
          Number.parseFloat(style.outlineWidth) >= 2
        );
      });
      assert.ok(focus, (await handle.getAttribute('aria-label')) ?? '');
      await page.keyboard.press('Enter');
      assert.equal(await handle.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[aria-pressed="true"]').count(), 1);
      await page.keyboard.press('Escape');
      assert.equal(await handle.getAttribute('aria-pressed'), 'false');
      assert.deepEqual(await tile.boundingBox(), bounds);
      if (side === 2) await checkTargets(page, 27);
    }
  });
}

test('a small nested east handle cannot resize vertically', async (t) => {
  const page = await openApp(t, fixture, '?case=edge&width=375&side=3');
  const tile = page.locator('[data-board-card="a"]');
  const east = tile.locator('[data-resize="e"]');
  await east.waitFor();
  await checkTargets(page, 27);
  await drag(page, east, 0, 6);
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await page.locator('main').getAttribute('data-h'), '1');
  await drag(page, tile.locator('[data-resize="se"]'), 0, 6);
  await page.mouse.up();
  await page.locator('main[data-h="2"]').waitFor();
});

test('a custom header leaves both move and corner controls usable', async (t) => {
  for (const suffix of ['', '&padding', '&narrow']) {
    const page = await openApp(t, fixture, `?case=custom${suffix}`);
    await page.locator('main').waitFor();
    await checkTargets(page, 9);
    await drag(
      page,
      page.getByRole('button', { name: 'Переместить a' }),
      suffix === '&narrow' ? 32 : 75,
      0,
    );
    await page.mouse.up();
    await page.locator('main[data-x="2"][data-w="2"]').waitFor();
  }
});

for (const disabled of ['button', 'fieldset']) {
  test(`disabling the ${disabled} during a drag cancels it before release`, async (t) => {
    const page = await openApp(t, fixture, `?case=custom&${disabled}`);
    const handle = page.getByRole('button', { name: 'Переместить a' });
    const tile = page.locator('[data-board-card="a"]');
    await drag(page, handle, 75, 0);
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [2, 1, 2, 2]);
    const control = disabled === 'fieldset' ? page.locator('fieldset') : handle;
    await control.evaluate((node) => node.setAttribute('disabled', ''));
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [1, 1, 2, 2]);
    // Re-enabling the control before pointerup must not resume the old drag.
    await control.evaluate((node) => node.removeAttribute('disabled'));
    await page.mouse.move(420, 120);
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(await page.locator('main').getAttribute('data-x'), '1');
    assert.equal(await handle.getAttribute('aria-pressed'), 'false');
    await drag(page, handle, 75, 0);
    await page.mouse.up();
    await page.locator('main[data-x="2"]').waitFor();
  });

  test(`disabling a custom handle via ${disabled} blocks pointer gestures`, async (t) => {
    const page = await openApp(t, fixture, `?case=custom&disabled=${disabled}`);
    const handle = page.getByRole('button', { name: 'Переместить a' });
    const tile = page.locator('[data-board-card="a"]');
    assert.ok(await handle.isDisabled());
    const initial = await tile.boundingBox();
    await drag(page, handle, 75, 0);
    await afterPaint(page);
    assert.deepEqual(await tile.boundingBox(), initial);
    await page.mouse.up();
    assert.equal(await page.locator('main').getAttribute('data-x'), '1');
    await page.getByRole('button', { name: 'Enable' }).click();
    await drag(page, handle, 75, 0);
    await page.mouse.up();
    await page.locator('main[data-x="2"]').waitFor();
  });
}

test('disabling a handle clears a pending transfer and its highlight', async (t) => {
  const page = await openApp(t, fixture, '?case=stack');
  const handle = page.getByRole('button', { name: 'Переместить a' });
  const target = page.locator('[data-board-grid="target"]');
  await drag(page, handle, 0, 126);
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), 'allowed');
  await handle.evaluate((node) => node.setAttribute('disabled', ''));
  await afterPaint(page);
  assert.equal(await target.getAttribute('data-board-drop'), null);
  await page.mouse.up();
  assert.equal(await page.locator('main').getAttribute('data-sent'), '0');
  assert.equal(await page.locator('main').getAttribute('data-received'), '0');
});

for (const fixed of [false, true]) {
  test(`root gaps shrink and recover with ${fixed ? 'fixed' : 'square'} rows`, async (t) => {
    const page = await openApp(
      t,
      fixture,
      `?case=root-gap${fixed ? '&fixed' : ''}`,
    );
    const port = page.locator('main');
    const grid = page.locator('[data-board-grid]');
    const tile = page.locator('[data-board-card="a"]');
    const move = page.getByRole('button', { name: 'Переместить a' });
    const gap = () =>
      grid.evaluate((el) => Number.parseFloat(getComputedStyle(el).columnGap));
    const before = await tile.boundingBox();
    assert.ok(before && before.width > 0);
    assert.ok(Math.abs(before.height - (fixed ? 60 : before.width)) < 0.1);
    await checkTargets(page, 9);
    const used = await gap();
    assert.ok(used >= 0 && used < 32);
    await drag(
      page,
      move,
      3 * (before.width + used),
      0.6 * (before.height + used),
    );
    await page.mouse.up();
    await afterPaint(page);
    assert.deepEqual(await cardGeometry(tile), [3, 1, 1, 1]);
    const after = await tile.boundingBox();
    assert.ok(
      after && Math.abs(after.y - before.y - before.height - used) < 0.1,
    );
    await port.evaluate((el) => {
      el.style.width = '800px';
    });
    assert.equal(await gap(), 32);
    const wide = await tile.boundingBox();
    assert.ok(wide && Math.abs(wide.width - (800 - 11 * 32) / 12) < 0.1);
    await port.evaluate((el) => {
      el.style.width = '320px';
    });
    assert.deepEqual(await tile.boundingBox(), after);
  });
}

test('nested gaps leave usable cells and pointer steps match their actual width', async (t) => {
  const page = await openApp(t, fixture, '?case=gap');
  const tile = page.locator('[data-board-card="a"]');
  const initial = await tile.boundingBox();
  assert.ok(initial && initial.width > 0 && initial.height > 0);
  await checkTargets(page, 18);
  const move = page.getByRole('button', { name: 'Переместить a' });
  // Cross half of the actual step, but not half of the original, unclamped step.
  await drag(page, move, 11, 0);
  await page.mouse.up();
  await page.locator('main[data-x="1"]').waitFor();
  const final = await tile.boundingBox();
  assert.ok(final && Math.abs(final.x - initial.x - initial.width) < 0.1);
});

test('gaps adapt independently at each level of a small nested group', async (t) => {
  const tile = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  const inner = { ...tile, children: [tile], h: 2, i: 'inner', w: 2 };
  const page = await openGrid(
    t,
    { gap: 16, layouts: [{ ...inner, children: [inner], i: 'outer' }] },
    600,
  );
  const box = await page.locator('[data-board-card="a"]').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0);
  await checkTargets(page, 27);
  await page
    .getByRole('button', { name: 'Переместить a' })
    .click({ trial: true });
});

test('an external change to the height of a nested grid cancels its drag', async (t) => {
  const page = await openApp(t, fixture, '?case=header');
  const tile = page.locator('[data-board-card="a"]');
  const initial = await tile.boundingBox();
  await drag(page, page.getByRole('button', { name: 'Переместить a' }), 0, 6);
  await page.getByRole('button', { name: 'Shrink' }).dispatchEvent('click');
  await afterPaint(page);
  const changed = await tile.boundingBox();
  assert.ok(initial && changed && changed.height > initial.height);
  await page.mouse.up();
  await afterPaint(page);
  assert.equal(await page.locator('main').getAttribute('data-y'), '0');
  assert.deepEqual(await tile.boundingBox(), changed);
});

for (const mode of ['move', 'resize']) {
  const resizing = mode === 'resize';
  const field = resizing ? 'h' : 'y';
  const variable = resizing ? '--board-card-height' : '--board-card-position-y';
  async function start(page: Page, dy: number) {
    await page.addStyleTag({ content: 'main::-webkit-scrollbar{width:16px}' });
    const handle = resizing
      ? page.locator('[data-resize="s"]')
      : page.getByRole('button', { name: 'Переместить a' });
    await drag(page, handle, 0, dy);
  }
  test(`a scrollbar appearing during ${mode} preserves the preview on release`, async (t) => {
    for (const suffix of ['', '&stable']) {
      const page = await openApp(t, fixture, `?case=scroll${suffix}`);
      await start(page, 65);
      await afterPaint(page);
      const main = page.locator('main');
      assert.ok(
        await main.evaluate(
          (el) =>
            el.scrollHeight > el.clientHeight &&
            el.clientWidth < el.getBoundingClientRect().width,
        ),
      );
      await page.mouse.up();
      await afterPaint(page);
      assert.equal(
        await main.getAttribute(`data-${field}`),
        resizing ? '2' : '1',
      );
    }
  });
  test(`wheel scrolling during ${mode} previews the committed geometry before release`, async (t) => {
    const page = await openApp(t, fixture, '?case=wheel');
    const tile = page.locator('[data-board-card="a"]');
    const preview = () =>
      tile.evaluate((el, prop) => el.style.getPropertyValue(prop), variable);
    await start(page, 100);
    await afterPaint(page);
    assert.equal(await preview(), resizing ? '2' : '1');
    await page.mouse.wheel(0, 200);
    await page.waitForFunction(
      () => document.querySelector('main')?.scrollTop === 200,
    );
    await afterPaint(page);
    const shown = await preview();
    assert.equal(shown, resizing ? '4' : '3');
    await page.mouse.up();
    await afterPaint(page);
    assert.equal(
      await page.locator('main').getAttribute(`data-${field}`),
      shown,
    );
  });
}

test('the package renders explicit widgets through renderItem during SSR', async (t) => {
  const item = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  const page = await openGrid(t, {
    children: createElement(BoardCard, { layout: item }),
    layouts: [item],
    renderItem: (current) =>
      createElement('strong', null, `Metric ${current.i}`),
  });
  assert.equal(
    await page.locator('[data-board-card="a"]').textContent(),
    'Metric a',
  );
});

test('a standalone group sizes itself from its content with or without a width', async (t) => {
  const page = await openApp(t, fixture, '?case=single');
  // Keep the whole square grid and its title in view for elementFromPoint.
  await page.setViewportSize({ height: 840, width: 600 });
  const group = page.locator('[data-board-group]');
  const child = page.locator('[data-board-card="a"]');
  for (const width of ['', '200px']) {
    await group.evaluate((element, value) => {
      element.style.width = value;
    }, width);
    const outer = await group.boundingBox();
    const inner = await child.boundingBox();
    assert.ok(outer && inner && inner.width > 0 && inner.height > 0);
    if (width) assert.equal(outer.width, 200);
    assert.ok(inner.x + inner.width <= outer.x + outer.width);
    assert.ok(inner.y + inner.height <= outer.y + outer.height);
    await checkTargets(page, 9);
  }
});

test('a headerless standalone group uses the available width', async (t) => {
  const page = await openApp(t, fixture, '?case=headerless');
  const parent = await page.locator('main').boundingBox();
  const group = await page.locator('[data-board-group]').boundingBox();
  const child = await page.locator('[data-board-card="a"]').boundingBox();
  assert.ok(parent && group && child);
  assert.equal(group.width, parent.width);
  assert.equal(group.height, parent.height);
  assert.ok(child.width > 0 && child.height > 0);
  await checkTargets(page, 9);
});

test('a standalone group commits a child move through onChangeLayout', async (t) => {
  const page = await openApp(t, fixture, '?case=standalone');
  const child = page.locator('[data-board-card="a"]');
  const move = page.getByRole('button', { name: 'Переместить a' });
  await move.hover();
  const button = await move.boundingBox();
  const box = await child.boundingBox();
  assert.ok(button && box);
  await page.mouse.down();
  await page.mouse.move(
    button.x + button.width / 2 + box.width,
    button.y + button.height / 2,
    { steps: 4 },
  );
  await page.mouse.up();
  await page.locator('[data-board-group][data-child-x="1"]').waitFor();
  assert.equal((await child.boundingBox())?.x, box.x + box.width);
});

test('a nested drag stops when the parent changes its column count', async (t) => {
  const page = await openApp(t, fixture, '?case=nested');
  const child = page.locator('[data-board-card="a"]');
  const move = page.getByRole('button', { name: 'Переместить a' });
  await move.hover();
  const button = await move.boundingBox();
  const initial = await child.boundingBox();
  assert.ok(button && initial);
  await page.mouse.down();
  const x = button.x + button.width / 2;
  const y = button.y + button.height / 2;
  await page.mouse.move(x + 120, y, { steps: 4 });
  assert.equal((await child.boundingBox())?.x, initial.x + initial.width);
  await page.getByRole('button', { name: '4' }).dispatchEvent('click');
  await page.getByRole('button', { name: '2' }).waitFor();
  await page.mouse.move(x + 121, y);
  await page.mouse.up();
  const final = await child.boundingBox();
  assert.ok(final && final.width > initial.width);
  assert.equal(final.x, initial.x);
});

test('an active corner cannot intercept switching from resize to move', async (t) => {
  const page = await openApp(t, fixture, '?case=corner');
  const corner = page.locator('[data-resize="ne"]');
  await corner.press('Enter');
  await checkTargets(page, 2);
  await corner.press('ArrowUp');
  assert.equal(await corner.getAttribute('aria-pressed'), 'true');
  await checkTargets(page, 2);
  const move = page.getByRole('button', { name: 'Переместить a' });
  await move.click();
  assert.equal(await corner.getAttribute('aria-pressed'), 'false');
  assert.equal(await move.getAttribute('aria-pressed'), 'true');
});

test('the default move handle stays reachable in a single narrow column', async (t) => {
  const page = await openGrid(t, { layouts: [{ i: 'a' }] });
  await checkTargets(page, 9);
});

test('small resize indicators paint visible pixels inside their buttons', async (t) => {
  const child = { h: 1, i: 'a', w: 1, x: 0, y: 0 };
  const group = { children: [child], i: 'group' };
  for (const [card, width] of [
    [child, 375],
    [group, 600],
  ] as const) {
    const page = await openGrid(t, { layouts: [card] }, width);
    await checkTargets(page, card === child ? 9 : 18);
    const buttons = page.locator('[data-board-card="a"] > [data-resize]');
    assert.equal(await buttons.count(), 8);
    // Compare the same small region with and without each indicator. A
    // transparent button can receive a click even if its icon is clipped.
    const capture = () =>
      page.screenshot({ clip: { height: 60, width: 60, x: 0, y: 0 } });
    const visible = await capture();
    for (const button of await buttons.all()) {
      await button.evaluate((el) => {
        el.style.visibility = 'hidden';
      });
      const hidden = await capture();
      await button.evaluate((el) => el.style.removeProperty('visibility'));
      assert.ok(
        !visible.equals(hidden),
        `Invisible ${await button.getAttribute('data-resize')} at ${width}px`,
      );
    }
  }
});

test('removing the group title keeps all nested pointer targets distinct', async (t) => {
  const child = { h: 2, i: 'child', w: 2, x: 0, y: 0 };
  const page = await openGrid(t, {
    cols: 4,
    layouts: [{ children: [child], h: 2, i: 'group', w: 2 }],
    renderGroupHeader: () => false,
  });
  await checkTargets(page, 18);
});

for (const [mode, buttons] of [
  ['editable', 18],
  ['static', 9],
  ['readOnly', 0],
] as const) {
  test(`a 50px ${mode} group leaves room for its child`, async (t) => {
    const child = { h: 1, i: 'child', w: 1, x: 0, y: 0 };
    const page = await openGrid(
      t,
      {
        layouts: [{ children: [child], i: 'group', static: mode === 'static' }],
        readOnly: mode === 'readOnly',
      },
      600,
    );
    const box = await page.locator('[data-board-card="child"]').boundingBox();
    assert.ok(box && box.height > 0 && box.width > 0);
    await checkTargets(page, buttons);
  });
}

test('the packaged stylesheet gives nested resize buttons distinct pointer targets', async (t) => {
  const tile = { h: 2, resizeHandles: ['se' as const], w: 2, x: 0, y: 0 };
  const child = { ...tile, i: 'child' };
  const group = { ...tile, children: [child], i: 'group' };
  const page = await openGrid(t, { cols: 4, layouts: [group] });
  for (const id of ['child', 'group']) {
    const button = page.locator(
      `[data-board-card="${id}"] > [data-resize="se"]`,
    );
    // Playwright checks that a click reaches this button, including hit testing.
    await button.click({ trial: true });
  }
});

const storageKey = 'board-grid.dashboard.v1';
async function openApp(
  t: TestContext,
  directory: string,
  path = '/',
  options?: BrowserContextOptions,
) {
  const page = await openPage(t, options);
  const url = new URL(path, 'http://boardgrid.test/');
  // Use an isolated origin with the actual production assets, without a server.
  await page.route(`${url.origin}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (!pathname.startsWith(url.pathname)) {
      return route.fulfill({ status: 404 });
    }
    const file = pathname.slice(url.pathname.length) || 'index.html';
    return route.fulfill({ path: join(directory, file) });
  });
  await page.goto(url.href);
  return page;
}

async function openDemo(t: TestContext, options?: BrowserContextOptions) {
  const page = await openApp(t, 'dist', '/', options);
  await page.locator('output.save-state').waitFor({ state: 'attached' });
  return page;
}

test('the demo loads and switches examples under the GitHub Pages project path', async (t) => {
  const page = await openApp(t, 'dist', '/BoardGrid/');
  const dashboard = page.url();
  const preset = page.getByRole('banner').getByLabel('Пресет');
  const finance = page.getByRole('heading', { name: 'Финансы' });
  assert.ok(await page.evaluate(() => document.styleSheets.length > 0));
  await preset.selectOption({ label: 'С группами' });
  await page.waitForURL(`${dashboard}?example=groups`);
  await page.reload();
  await finance.waitFor();
  await preset.selectOption({ label: 'Стандартный' });
  await page.waitForURL(dashboard);
  await finance.waitFor({ state: 'detached' });
  await page.goBack();
  await finance.waitFor();
  await page.goForward();
  await finance.waitFor({ state: 'detached' });
  assert.equal(await preset.inputValue(), storageKey);
});

test('the auto-placement setting controls drops onto an occupied group', async (t) => {
  const page = await openApp(t, 'dist', '/?example=groups', {
    viewport: { height: 900, width: 1360 },
  });
  const target = page.locator('[data-board-grid="finance"]');
  const orders = page.getByRole('button', { name: 'Переместить «Заказы»' });
  const toggle = async () => {
    await page.getByRole('button', { name: 'Настройки сетки' }).click();
    await page.getByLabel('Авторазмещение при переносе').click();
    await page.getByRole('button', { name: 'Применить' }).click();
  };
  await toggle();
  await page.reload();
  await orders.dragTo(target);
  assert.equal(await target.locator('[data-board-card="orders"]').count(), 0);
  await toggle();
  await orders.dragTo(target);
  await target.locator('[data-board-card="orders"]').waitFor();
});

test('a wide chart fits the same group from either layout with resize handles hidden', async (t) => {
  const page = await openDemo(t, { viewport: { height: 900, width: 1360 } });
  const button = (name: string) =>
    page.getByRole('button', { exact: true, name });
  await button('Создать группу').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Создать группу' })
    .click();
  await button('Настройки сетки').click();
  await page.getByLabel('Изменение размера').uncheck();
  await button('Применить').click();

  const chart = page.locator('[data-board-card="dynamic"]');
  const grouped = page.locator(
    '[data-board-group] [data-board-card="dynamic"]',
  );
  for (const width of [1360, 900]) {
    await page.setViewportSize({ height: 900, width });
    await afterPaint(page);
    assert.equal((await cardGeometry(chart))[2], width === 1360 ? 7 : 2);
    await button('Настроить «Динамика выручки»').click();
    await button('В группу «Группа 1»').click();
    await grouped.waitFor();
    await page.setViewportSize({ height: 900, width: 1360 });
    await afterPaint(page);
    assert.equal((await cardGeometry(grouped))[2], 6);
    assert.equal(await page.locator('[data-resize]').count(), 0);
    await button('Отменить').click();
    await grouped.waitFor({ state: 'detached' });
  }
});

test('the header fits narrow screens and keyboard deletion returns to grid settings', async (t) => {
  const page = await openDemo(t);
  const settings = page.getByRole('button', { name: 'Настройки сетки' });
  for (const width of [1101, 761, 375, 320]) {
    await page.setViewportSize({ height: 660, width });
    await checkDemoTarget(page.getByLabel('Пресет'));
    await checkDemoTarget(settings);
    await checkDemoTarget(page.getByRole('button', { name: 'Просмотр' }));
  }
  await page.getByLabel('Период').selectOption('7');
  await settings.press('Enter');
  const clear = page.getByRole('button', { name: 'Удалить сохранения' });
  await clear.press('Enter');
  await page.keyboard.press('Escape');
  assert.ok(
    await clear.evaluate((button) => button === document.activeElement),
  );
  await clear.press('Enter');
  await page
    .getByRole('button', { exact: true, name: 'Удалить' })
    .press('Enter');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.ok(
    await settings.evaluate((button) => button === document.activeElement),
  );
  assert.equal(await page.getByLabel('Период').inputValue(), '30');
  await page.reload();
  await settings.waitFor();
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), storageKey),
    null,
  );
});

test('touch keeps the selected revenue value visible until the next selection or blur', async (t) => {
  const page = await openDemo(t, {
    hasTouch: true,
    isMobile: true,
    viewport: { height: 660, width: 375 },
  });
  const plot = page.getByRole('slider', { name: 'Выручка по датам' });
  const tip = page.locator('.revenue-tip');
  const box = await plot.boundingBox();
  assert.ok(box);
  const last = Number(await plot.inputValue());
  let previous = -1;
  for (const fraction of [0.15, 0.5, 0.75]) {
    await plot.tap({
      position: { x: box.width * fraction, y: box.height / 2 },
    });
    await afterPaint(page);
    const selected = Number(await plot.inputValue());
    assert.ok(selected > previous && selected < last);
    assert.ok(await tip.isVisible());
    const value = await tip.locator('strong').innerText();
    assert.ok((await plot.getAttribute('aria-valuetext'))?.includes(value));
    previous = selected;
  }
  await page.getByRole('heading', { name: 'Динамика выручки' }).tap();
  await tip.waitFor({ state: 'hidden' });
  assert.equal(Number(await plot.inputValue()), last);
});

test('metric changes include their direction in the accessibility tree', async (t) => {
  const page = await openDemo(t);
  assert.match(
    await page.locator('[data-kind="revenue"]').ariaSnapshot(),
    /Рост на.*12,4%/s,
  );
  assert.match(
    await page.locator('[data-kind="conversion"]').ariaSnapshot(),
    /Снижение на.*1,6%/s,
  );
});

for (const [trigger, action] of [
  ['Настроить «Заказы»', 'Дублировать'],
  ['Добавить виджет', 'Заказы'],
  ['Создать группу', 'Создать группу'],
]) {
  test(`${trigger} → ${action} focuses the new visible card and keeps Tab there`, async (t) => {
    const page = await openDemo(t);
    await page.setViewportSize({ height: 670, width: 375 });
    const ids = await page
      .locator('[data-board-card]')
      .evaluateAll((nodes) =>
        nodes.map((el) => el.getAttribute('data-board-card')),
      );
    await page
      .getByRole('button', { exact: true, name: trigger })
      .press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('button', { exact: true, name: action })
      .press('Enter');
    await dialog.waitFor({ state: 'detached' });
    await afterPaint(page);
    const current = () =>
      page.evaluate(() => {
        const button = document.activeElement;
        const rect = button?.getBoundingClientRect();
        return {
          id: button
            ?.closest('[data-board-card]')
            ?.getAttribute('data-board-card'),
          visible: !!rect && rect.top >= 0 && rect.bottom <= innerHeight,
        };
      });
    const focused = await current();
    assert.ok(focused.visible && focused.id && !ids.includes(focused.id));
    await page.keyboard.press('Tab');
    assert.deepEqual(await current(), focused);
  });
}

test('closing settings restores keyboard focus to the widget trigger', async (t) => {
  const page = await openDemo(t);
  const trigger = page.getByRole('button', { name: 'Настроить «Заказы»' });
  for (const action of ['Escape', 'Закрыть', 'Закрепить']) {
    await trigger.press('Enter');
    await page.getByRole('dialog').waitFor();
    if (action === 'Escape') await page.keyboard.press(action);
    else
      await page
        .getByRole('button', { exact: true, name: action })
        .press('Enter');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.locator('[data-board-card="orders"] button:focus').waitFor();
    assert.ok(
      await trigger.evaluate((button) => button === document.activeElement),
    );
    await page.keyboard.press('Tab');
    const next =
      action === 'Закрепить'
        ? page.getByRole('button', { name: 'Переместить «Средний чек»' })
        : page.locator('[data-board-card="orders"] > [data-resize="se"]');
    assert.ok(
      await next.evaluate((button) => button === document.activeElement),
    );
  }
});

test('failed restore keeps the saved board until explicit replacement', async (t) => {
  const page = await openDemo(t);
  await page.getByLabel('Период').selectOption('90');
  const original = await page.evaluate((key) => {
    const board = JSON.parse(localStorage.getItem(key) ?? 'null');
    board.items[0].payload.kind = 'retired';
    const raw = JSON.stringify(board);
    localStorage.setItem(key, raw);
    return raw;
  }, storageKey);
  await page.reload();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('Период').selectOption('7');
  const read = () =>
    page.evaluate((key) => localStorage.getItem(key), storageKey);
  assert.equal(await read(), original);
  await page.getByRole('button', { name: 'Сбросить данные' }).click();
  await page
    .getByRole('button', { name: 'Заменить текущим дашбордом' })
    .click();
  await page.getByRole('alert').waitFor({ state: 'hidden' });
  assert.equal(JSON.parse((await read()) ?? 'null').days, 7);
});

async function failNextSave(page: Page) {
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      Storage.prototype.setItem = write;
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
  });
}

test('back and forward keep a failed save available for explicit retry', async (t) => {
  const page = await openDemo(t);
  const period = page.getByLabel('Период');
  const preset = page.getByLabel('Пресет');
  const retry = page.getByRole('button', { name: 'Повторить сохранение' });
  const savedPeriod = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null').days,
      storageKey,
    );
  await period.selectOption('7');
  await failNextSave(page);
  await period.selectOption('90');
  await retry.waitFor();
  await preset.selectOption({ label: 'С группами' });
  await retry.waitFor({ state: 'hidden' });
  assert.equal(await period.inputValue(), '30');
  await page.goBack();
  await retry.waitFor();
  assert.equal(await period.inputValue(), '90');
  assert.equal(await savedPeriod(), 7);
  assert.ok(await page.getByRole('button', { name: 'Отменить' }).isDisabled());
  await page.goForward();
  await retry.waitFor({ state: 'hidden' });
  await preset.selectOption({ label: 'Стандартный' });
  await retry.click();
  await retry.waitFor({ state: 'hidden' });
  assert.equal(await savedPeriod(), 90);
  await page.reload();
  assert.equal(await period.inputValue(), '90');
  assert.equal(await retry.count(), 0);
});

test('a write failure is visible at compact widths and a retry persists the edit', async (t) => {
  const page = await openDemo(t);
  await failNextSave(page);
  await page.getByLabel('Период').selectOption('7');
  const warning = page.getByRole('alert');
  await warning.waitFor();
  assert.match(await warning.innerText(), /Не удалось сохранить/);
  await page.setViewportSize({ height: 800, width: 375 });
  assert.ok(await warning.isVisible());
  const retry = page.getByRole('button', { name: 'Повторить сохранение' });
  await failNextSave(page);
  await retry.press('Enter');
  assert.ok(
    await retry.evaluate((button) => button === document.activeElement),
  );
  await page.keyboard.press('Enter');
  await warning.waitFor({ state: 'hidden' });
  const mode = page.getByRole('button', { name: 'Просмотр' });
  assert.ok(await mode.evaluate((button) => button === document.activeElement));
  await checkDemoTarget(mode);
  await page.reload();
  assert.equal(await page.getByLabel('Период').inputValue(), '7');
});

test('pointer cancellation, keyboard move and undo preserve a pinned neighbor', async (t) => {
  const page = await openDemo(t);
  const revenue = page.getByRole('button', { name: 'Переместить «Выручка»' });
  const undo = page.getByRole('button', { name: 'Отменить' });
  await revenue.hover();
  const box = await revenue.boundingBox();
  assert.ok(box);
  await page.mouse.down();
  await page.mouse.move(box.x, box.y + 95, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.ok(await undo.isDisabled());
  await revenue.press('Enter');
  await revenue.press('ArrowDown');
  await revenue.press('Enter');
  await undo.click();
  await page.getByRole('button', { name: 'Настроить «Заказы»' }).click();
  await page.getByRole('button', { name: 'Закрепить' }).click();
  const orders = page.locator('[data-board-card="orders"]');
  const original = await orders.boundingBox();
  await page.getByRole('button', { name: 'Настроить «Выручка»' }).click();
  await page.getByRole('button', { name: 'Удалить виджет' }).click();
  assert.deepEqual(await orders.boundingBox(), original);
  await page.reload();
  assert.deepEqual(await orders.boundingBox(), original);
});

// Inspect the viewport before Playwright can scroll an offscreen control into view.
async function checkDemoTarget(target: Locator) {
  const visible = await target.evaluate((el) => {
    const { top, left, bottom, right, width, height } =
      el.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    return (
      top >= 0 &&
      left >= 0 &&
      bottom <= innerHeight &&
      right <= innerWidth &&
      el.contains(hit)
    );
  });
  assert.ok(visible, `Hidden or obstructed control: ${target}`);
}

for (const width of [375, 1200]) {
  test(`save failure and the new widget stay visible at ${width}px`, async (t) => {
    const page = await openDemo(t);
    await page.setViewportSize({ height: 670, width });
    await page.getByLabel('Период').selectOption('90');
    await failNextSave(page);
    await page.getByRole('button', { name: 'Добавить виджет' }).press('Enter');
    await page
      .getByRole('button', { exact: true, name: 'Заказы' })
      .press('Enter');
    const alert = page.getByRole('alert');
    await alert.waitFor();
    await afterPaint(page);
    const retry = page.getByRole('button', { name: 'Повторить сохранение' });
    await checkDemoTarget(alert);
    await checkDemoTarget(retry);
    const orders = page
      .getByRole('button', { name: 'Настроить «Заказы»' })
      .last();
    assert.ok(await orders.evaluate((el) => document.activeElement === el));
    await checkDemoTarget(orders);
    const savedCount = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? 'null').items.length,
        storageKey,
      );
    assert.equal(await savedCount(), 8);
    // A dialog may restore focus beneath the warning after the page scrolled.
    const first = page.getByRole('button', { name: 'Настроить «Выручка»' });
    await first.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await afterPaint(page);
    assert.ok(await first.evaluate((el) => document.activeElement === el));
    await checkDemoTarget(first);
    await retry.click();
    await alert.waitFor({ state: 'hidden' });
    assert.equal(await savedCount(), 9);
    await page.reload();
    await orders.waitFor();
    assert.equal(await page.locator('[data-board-card]').count(), 9);
  });
}

for (const action of ['Escape', 'Закрепить']) {
  test(`${action} reveals the focused opener after a width change`, async (t) => {
    const page = await openDemo(t);
    await page.setViewportSize({ height: 840, width: 1300 });
    const opener = page.getByRole('button', {
      name: 'Настроить «Последние заказы»',
    });
    await opener.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.setViewportSize({ height: 670, width: 375 });
    await afterPaint(page);
    if (action === 'Escape') await page.keyboard.press(action);
    else await dialog.getByRole('button', { name: action }).press('Enter');
    await dialog.waitFor({ state: 'detached' });
    await afterPaint(page);
    assert.ok(await opener.evaluate((el) => document.activeElement === el));
    await checkDemoTarget(opener);
  });
}
