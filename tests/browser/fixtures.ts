import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRsbuild } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { BoardGrid, type BoardGridProps } from '@vauweb/board-grid';
import {
  type Browser,
  type BrowserContextOptions,
  chromium,
  firefox,
  type Locator,
  type Page,
  webkit,
} from 'playwright-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { storageKey } from './constant.ts';

let browser: Browser;
export const fixture = mkdtempSync(join(tmpdir(), 'board-grid-browser-'));

function launchBrowser() {
  const name = process.env.BOARD_GRID_BROWSER ?? 'chrome';
  if (name === 'firefox') return firefox.launch();
  if (name === 'webkit') return webkit.launch();
  if (name !== 'chrome') throw new Error(`Unknown BOARD_GRID_BROWSER: ${name}`);
  return chromium.launch({
    ignoreDefaultArgs: ['--hide-scrollbars'],
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' }),
  });
}

before(async () => {
  const app = await createRsbuild({
    rsbuildConfig: {
      output: { cleanDistPath: false, distPath: { root: fixture } },
      plugins: [pluginReact()],
      source: { entry: { index: './tests/BrowserBoard.tsx' } },
    },
  });
  await app.build();
  browser = await launchBrowser();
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

export async function openGrid(
  t: TestContext,
  props: BoardGridProps,
  width = 900,
) {
  const page = await openPage(t);
  const html = renderToStaticMarkup(
    createElement(BoardGrid, { onChange() {}, ...props }),
  );
  await page.setContent(
    `<!doctype html><body style="margin:0"><main style="width:${width}px">${html}</main>`,
  );
  await page.addStyleTag({
    path: fileURLToPath(import.meta.resolve('@vauweb/board-grid/style.css')),
  });
  return page;
}

export async function checkTargets(page: Page, count: number) {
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
export async function drag(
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

export async function afterPaint(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

export function tabToButton(page: Page, backwards = false) {
  // WebKit on macOS uses Option+Tab to include buttons in keyboard navigation.
  const option =
    process.platform === 'darwin' &&
    process.env.BOARD_GRID_BROWSER === 'webkit';
  return page.keyboard.press(
    `${option ? 'Alt+' : ''}${backwards ? 'Shift+' : ''}Tab`,
  );
}

export async function cardGeometry(tile: Locator) {
  return tile.evaluate((element) =>
    ['position-x', 'position-y', 'width', 'height'].map((key) =>
      Number(element.style.getPropertyValue(`--board-card-${key}`)),
    ),
  );
}

export async function openApp(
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
    const file =
      pathname.slice(url.pathname.length) +
      (pathname.endsWith('/') ? 'index.html' : '');
    return route.fulfill({ path: join(directory, file) });
  });
  await page.goto(url.href);
  return page;
}

export async function openDemo(
  t: TestContext,
  options?: BrowserContextOptions,
) {
  const page = await openApp(t, 'dist', '/', options);
  await page.locator('output.save-state').waitFor({ state: 'attached' });
  return page;
}

export async function openGridSettings(page: Page) {
  const name = 'Настройки сетки';
  const toggle = page.getByRole('button', { exact: true, name });
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.click();
  const panel = page.getByRole('complementary', { name });
  await panel.waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  return panel;
}

export async function closeGridSettings(page: Page) {
  const panel = page.getByRole('complementary', { name: 'Настройки сетки' });
  await panel.getByRole('button', { name: 'Свернуть настройки сетки' }).click();
  await panel.waitFor({ state: 'hidden' });
  await afterPaint(page);
}

export async function openGroupedDemo(
  t: TestContext,
  options?: BrowserContextOptions,
) {
  const page = await openDemo(t, options);
  const panel = await openGridSettings(page);
  await panel.getByRole('button', { name: 'Сгруппировать виджеты' }).click();
  await page.waitForFunction(
    (key) => localStorage.getItem(key) !== null,
    storageKey,
  );
  // Open the saved layout with clean history for gesture and undo tests.
  await page.reload();
  await closeGridSettings(page);
  await page.locator('[data-board-group="finance"]').waitFor();
  return page;
}

// Inspect the viewport before Playwright can scroll an offscreen control into view.
export async function checkDemoTarget(target: Locator) {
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
