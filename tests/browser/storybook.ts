import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openApp } from './fixtures.ts';

test('Storybook on GitHub Pages renders the grid and its source code', async (t) => {
  const page = await openApp(t, 'dist', '/BoardGrid/');
  await page.getByRole('link', { name: 'Примеры кода в Storybook' }).click();
  assert.equal(new URL(page.url()).pathname, '/BoardGrid/storybook/');

  const docs = page.frameLocator('#storybook-preview-iframe');
  const card = docs.locator('[data-board-card="Заказы"]');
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
  assert.match(code, /from ['"]board-grid['"]/);
  assert.match(code, /import ['"]board-grid\/style\.css['"]/);
  assert.match(code, /<BoardGrid\b/);

  await docs.getByRole('button', { name: 'Свернуть группу «Продажи»' }).click();
  await docs
    .locator('[data-board-group="Продажи"][data-board-collapsed]')
    .waitFor();
});
