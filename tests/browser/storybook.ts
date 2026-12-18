import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cardGeometry, openApp } from './fixtures.ts';

test('Storybook on GitHub Pages renders the grid and its source code', async (t) => {
  const page = await openApp(t, 'dist', '/BoardGrid/');
  await page.getByRole('link', { name: 'Примеры кода в Storybook' }).click();
  assert.equal(new URL(page.url()).pathname, '/BoardGrid/storybook/');

  const docs = page.frameLocator('#storybook-preview-iframe');
  const card = docs.locator('[data-board-card="orders"]');
  await card.waitFor({ timeout: 15000 });
  assert.equal(
    await card.evaluate((el) => getComputedStyle(el).position),
    'absolute',
  );

  const source = docs
    .locator('pre')
    .filter({ hasText: 'export function Metrics' });
  await source.waitFor();
  const code = await source.innerText();
  assert.match(code, /from ['"]@vauweb\/board-grid['"]/);
  assert.match(code, /import ['"]@vauweb\/board-grid\/style\.css['"]/);
  assert.match(code, /<BoardGrid\b/);

  await docs.getByRole('button', { name: 'Свернуть группу «Продажи»' }).click();
  await docs
    .locator('[data-board-group="Продажи"][data-board-collapsed]')
    .waitFor();
});

test('every README example links to a live story with a copyable source file', async (t) => {
  const readme = readFileSync('README.md', 'utf8');
  const links = [
    ...readme.matchAll(
      /\]\(https:\/\/wmcomp\.github\.io\/BoardGrid\/storybook\/\?path=\/story\/([\w-]+)\)\r?\n\r?\n```(tsx?)$/gm,
    ),
  ];
  assert.equal(links.length, [...readme.matchAll(/^```tsx?$/gm)].length);
  const page = await openApp(
    t,
    'dist/storybook',
    'https://boardgrid.test/BoardGrid/storybook/',
  );
  // Capture what the Copy button writes without replacing the system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(code: string) {
          document.documentElement.dataset.copied = code;
        },
      },
    });
  });
  const stories = new Set<string>();
  const preview = page.frameLocator('#storybook-preview-iframe');
  const code = page.getByRole('tabpanel');
  for (const [, id, language] of links) {
    await page.goto(new URL(`?path=/story/${id}`, page.url()).href);
    await preview.locator('[data-board-grid]').first().waitFor();
    const source = code.locator('pre').filter({ hasText: 'export function' });
    await source.waitFor();
    await code.getByRole('button', { exact: true, name: 'Copy' }).click();
    const copied = await page.locator('html').getAttribute('data-copied');
    assert.ok(copied, id);
    assert.equal(copied.trim(), (await source.innerText()).trim(), id);
    const name = copied.match(/export function (\w+)/)?.[1];
    const path =
      language === 'tsx'
        ? `stories/${name}.tsx`
        : `stories/core/examples/${id.slice('core--'.length)}.ts`;
    assert.equal(copied.trim(), readFileSync(path, 'utf8').trim(), id);
    stories.add(id);
  }
  assert.equal(stories.size, links.length);
});

test('Storybook runs layout calculations and restores a saved edit', async (t) => {
  const page = await openApp(
    t,
    'dist/storybook',
    '/BoardGrid/storybook/?path=/story/core--wrap',
  );
  const demo = page.frameLocator('#storybook-preview-iframe');
  const wrapped = demo.locator('[data-board-card="b"]');
  assert.equal((await cardGeometry(wrapped))[1], 2);
  await demo.getByRole('slider', { name: 'Количество колонок' }).press('End');
  assert.equal((await cardGeometry(wrapped))[1], 0);

  await page.goto(
    new URL('?path=/story/transfer--persistence', page.url()).href,
  );
  const orders = demo.locator('[data-board-card="orders"]');
  const corner = orders.locator('[data-resize="se"]');
  await corner.press('Enter');
  await corner.press('ArrowLeft');
  await corner.press('Enter');
  assert.equal((await cardGeometry(orders))[2], 5);
  await demo.getByRole('button', { name: 'Сбросить доску' }).click();
  assert.equal((await cardGeometry(orders))[2], 6);
  await demo.getByRole('button', { name: 'Восстановить' }).click();
  assert.equal((await cardGeometry(orders))[2], 5);
});
