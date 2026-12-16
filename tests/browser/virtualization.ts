import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import {
  afterPaint,
  cardGeometry,
  checkDemoTarget,
  closeGridSettings,
  drag,
  fixture,
  openApp,
  openGridSettings,
  tabToButton,
} from './fixtures.ts';

function mountedRows(page: Page) {
  return page
    .locator('[data-board-card^="row-"]')
    .evaluateAll((cards) =>
      cards.map((card) =>
        Number(card.getAttribute('data-board-card')?.slice(4)),
      ),
    );
}

test('a scrollport keeps the full grid height and two extra rows on either side', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual');
  const port = page.locator('main');
  await page.locator('[data-board-card="row-0"]').waitFor();
  assert.equal(await port.evaluate((node) => node.scrollHeight), 9980);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollHeight === innerHeight,
    ),
  );
  assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4]);

  await port.evaluate((node) => node.scrollTo(0, 2010));
  await page.locator('[data-board-card="row-20"]').waitFor();
  assert.deepEqual(await mountedRows(page), [18, 19, 20, 21, 22, 23, 24]);
  // Both ends of the group are outside the window, but its middle is visible.
  const group = page.locator('[data-board-group="tall"]');
  assert.equal(await group.locator('[data-board-card]').count(), 2);

  await port.evaluate((node) => {
    node.style.height = '470px';
  });
  await page.locator('[data-board-card="row-26"]').waitFor();
  assert.deepEqual(
    await mountedRows(page),
    [18, 19, 20, 21, 22, 23, 24, 25, 26],
  );
  await port.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  await page.locator('[data-board-card="row-99"]').waitFor();
  assert.equal(await group.count(), 0);
  assert.equal(await port.evaluate((node) => node.scrollHeight), 9980);
});

test('a responsive grid tracks window scrolling and changes in square row size', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&window');
  await page.locator('[data-board-card="row-0"]').waitFor();
  await page.evaluate(() => window.scrollTo(0, 2035));
  await page.locator('[data-board-card="row-20"]').waitFor();
  assert.deepEqual(
    await mountedRows(page),
    [20, 21, 22, 23, 24, 25, 26, 27, 28],
  );
  await page.locator('main').evaluate((node) => {
    node.style.width = '300px';
  });
  await page.locator('[data-board-card="row-40"]').waitFor();
  assert.deepEqual(
    await mountedRows(page),
    Array.from({ length: 18 }, (_, i) => i + 40),
  );
});

test('keyboard focus survives scrolling away from the active card and back', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual');
  const move = page.getByRole('button', { name: 'Переместить a' });
  await move.press('Enter');
  await page.locator('main').evaluate((node) => node.scrollTo(0, 5000));
  await page.locator('[data-board-card="row-50"]').waitFor();
  assert.equal(await page.locator('[data-board-card="row-0"]').count(), 0);
  assert.ok(await move.evaluate((button) => button === document.activeElement));
  await page.keyboard.press('ArrowDown');
  await page.locator('[data-board-card="row-1"]').waitFor();
  assert.ok(await move.evaluate((button) => button === document.activeElement));
  await page.keyboard.press('Enter');
  await page.locator('main[data-y="1"]').waitFor();
});

for (const mode of ['move', 'resize']) {
  test(`wheel scrolling during a virtualized ${mode} preserves the preview through release`, async (t) => {
    const page = await openApp(t, fixture, '?case=virtual');
    const card = page.locator('[data-board-card="a"]');
    const resize = mode === 'resize';
    const handle = card.locator(
      resize ? '[data-resize="s"]' : '[data-board-drag]',
    );
    await drag(page, handle, 0, 100);
    await page.mouse.wheel(0, 2000);
    await page.locator('[data-board-card="row-20"]').waitFor();
    await afterPaint(page);
    const expected = resize ? [0, 0, 1, 22] : [0, 21, 1, 1];
    assert.deepEqual(await cardGeometry(card), expected);
    await page.mouse.up();
    await page
      .locator(resize ? 'main[data-h="22"]' : 'main[data-y="21"]')
      .waitFor();
    assert.deepEqual(await cardGeometry(card), expected);
  });
}

test('disabling virtualization leaves every row mounted', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&off');
  await page.locator('main').evaluate((node) => node.scrollTo(0, 5000));
  await afterPaint(page);
  assert.equal((await mountedRows(page)).length, 100);
});

test('Tab and Shift+Tab reach offscreen controls without keeping the whole grid mounted', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&tab');
  await page.locator('[data-board-drag]').first().focus();
  for (const [key, id] of [
    ['Tab', '1'],
    ['Tab', '2'],
    ['Shift+Tab', '1'],
  ]) {
    await page.keyboard.press(key);
    await afterPaint(page);
    assert.equal(
      await page
        .locator('[data-board-card]:focus-within')
        .getAttribute('data-board-card'),
      id,
    );
    assert.ok((await page.locator('[data-board-card]').count()) <= 2);
  }
});

test('collapsing content above a virtual grid remeasures rows without scrolling or resizing', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&window');
  await page.locator('[data-board-card="row-8"]').waitFor();
  await page.locator('main').evaluate((main) => {
    const panel = document.createElement('div');
    panel.id = 'panel';
    panel.style.height = '1100px';
    main.prepend(panel);
    // Start offscreen with an up-to-date measurement.
    window.dispatchEvent(new Event('resize'));
  });
  const first = page.locator('[data-board-card="row-0"]');
  await first.waitFor({ state: 'detached' });
  await afterPaint(page);
  await page.locator('#panel').evaluate((node) => {
    node.remove();
  });
  await first.waitFor();
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4, 5, 6, 7, 8]);

  // A shift between two partially visible positions also changes the range.
  await page.locator('main').evaluate((main) => {
    main.style.marginTop = '350px';
  });
  await page
    .locator('[data-board-card="row-5"]')
    .waitFor({ state: 'detached' });
  assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4]);
});

test('a panel inside a fixed scrollport can reveal the next row across a gap', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual');
  await page.locator('main').evaluate((main) => {
    main.style.height = '310px';
    const panel = document.createElement('div');
    panel.id = 'panel';
    panel.style.height = '20px';
    main.prepend(panel);
  });
  await afterPaint(page);
  assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4]);
  await page.locator('#panel').evaluate((panel) => {
    panel.remove();
  });
  await page.locator('[data-board-card="row-5"]').waitFor();
  assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4, 5]);
});

test('a row exactly at the viewport edge mounts on a small shift of a wide grid', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&window');
  await page.setViewportSize({ height: 840, width: 480 });
  const main = page.locator('main');
  await main.evaluate((node) => {
    document.body.style.margin = '0';
    node.style.transform = 'translateY(40px)';
    window.dispatchEvent(new Event('resize'));
  });
  await afterPaint(page);
  assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4, 5, 6, 7]);
  await main.evaluate((node) => {
    node.style.transform = 'translateY(20px)';
  });
  await page.locator('[data-board-card="row-8"]').waitFor();
  assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

// Cover both overlay scrollbars and scrollbars that narrow the grid.
for (const scrollbarWidth of [0, 15]) {
  test(`a grid follows an ancestor switching between page and local scrolling with a ${scrollbarWidth}px scrollbar`, async (t) => {
    const page = await openApp(t, fixture, '?case=virtual&window');
    const main = page.locator('main');
    await page.addStyleTag({
      content: `main::-webkit-scrollbar { width: ${scrollbarWidth}px }`,
    });
    await page.locator('[data-board-card="row-8"]').waitFor();
    await main.evaluate((node) => {
      node.style.height = '250px';
      node.style.overflowY = 'auto';
    });
    await page
      .locator('[data-board-card="row-3"]')
      .waitFor({ state: 'detached' });
    assert.deepEqual(await mountedRows(page), [0, 1, 2]);
    // Square rows shrink with the available width. Scroll just inside each
    // target row to avoid rounding a fractional offset into the preceding row.
    const rowHeight = await page
      .locator('[data-board-card="row-0"]')
      .evaluate((row) => row.getBoundingClientRect().height);
    await main.evaluate(
      (node, top) => node.scrollTo(0, top),
      20 * rowHeight + 1,
    );
    await page.locator('[data-board-card="row-20"]').waitFor();
    assert.deepEqual(await mountedRows(page), [20, 21, 22]);
    // Switch back immediately after a scroll commit, before the browser
    // has sampled the new edge rows for IntersectionObserver.
    await afterPaint(page);
    await main.evaluate(
      (node, top) => {
        const observer = new MutationObserver(() => {
          if (!node.querySelector('[data-board-card="row-40"]')) return;
          observer.disconnect();
          node.style.overflowY = 'visible';
        });
        observer.observe(node, { childList: true, subtree: true });
        node.scrollTo(0, top);
      },
      40 * rowHeight + 1,
    );
    await page.locator('[data-board-card="row-8"]').waitFor();
    assert.deepEqual(await mountedRows(page), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
}

test('a fully offscreen scrollport unmounts tall groups even if their rows span the viewport', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual');
  const main = page.locator('main');
  const group = page.locator('[data-board-group="tall"]');
  await main.evaluate((node) => node.scrollTo(0, 2000));
  await group.waitFor();
  await main.evaluate((node) => {
    node.style.transform = 'translateY(1200px)';
  });
  await group.waitFor({ state: 'detached' });
  assert.deepEqual(await mountedRows(page), []);
  assert.equal(await group.count(), 0);
  await main.evaluate((node) => {
    node.style.transform = '';
  });
  await group.waitFor();
  assert.equal(await main.evaluate((node) => node.scrollTop), 2000);
});

test('Tab can enter a sparse board in both directions with no cards currently mounted', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&sparse');
  const before = page.getByRole('button', { name: 'Before' });
  await before.focus();
  await afterPaint(page);
  assert.equal(await page.locator('[data-board-card]').count(), 0);
  for (const [key, label] of [
    ['Tab', 'Переместить 0'],
    ['Tab', 'Переместить 1'],
    ['Tab', 'After'],
    ['Shift+Tab', 'Переместить 1'],
    ['Shift+Tab', 'Переместить 0'],
    ['Shift+Tab', 'Before'],
  ]) {
    await page.keyboard.press(key);
    await afterPaint(page);
    const target = page.getByRole('button', { name: label });
    assert.ok(
      await target.evaluate((node) => node === document.activeElement),
      label,
    );
    if (label === 'After')
      assert.equal(await page.locator('[data-board-card]').count(), 0);
  }
});

test('Tab crosses disabled offscreen widgets in explicit JSX order and skips unchecked radios', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&explicit');
  const first = page.getByLabel('First');
  await first.focus();
  await page.keyboard.press('Tab');
  await afterPaint(page);
  assert.equal(await page.locator('button:focus').textContent(), '2');
  await page.keyboard.press('Shift+Tab');
  await afterPaint(page);
  assert.ok(await first.evaluate((node) => node === document.activeElement));
});

test('a named anchor without a link does not block Tab into an offscreen row', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&tab');
  const first = page.locator('[data-board-drag]').first();
  await first.evaluate((node) => {
    const anchor = document.createElement('a');
    anchor.name = 'section';
    anchor.textContent = 'Section';
    node.after(anchor);
    node.focus();
  });
  await page.keyboard.press('Tab');
  await afterPaint(page);
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.getAttribute('aria-label'),
    ),
    'Переместить 1',
  );
});

test('Tab and Shift+Tab reach an offscreen chart link between HTML inputs', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&inputs&svg');
  for (const [label, key] of [
    ['8', 'Tab'],
    ['10', 'Shift+Tab'],
  ]) {
    if (key === 'Shift+Tab') {
      await page.evaluate(() => window.scrollTo(0, 1030));
      await afterPaint(page);
    }
    await page.getByLabel(label, { exact: true }).evaluate((node) => {
      node.focus({ preventScroll: true });
    });
    await page.locator('svg').waitFor({ state: 'detached' });
    await page.keyboard.press(key);
    await afterPaint(page);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute('href')),
      '#details',
    );
  }
});

test('Tab between visible widget inputs never mounts the rest of a read-only grid', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&inputs');
  await page.locator('input').first().focus();
  await afterPaint(page);
  await page.locator('[data-board-grid]').evaluate((grid) => {
    let mounts = 0;
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of Array.from(record.addedNodes))
          if (node instanceof Element && node.hasAttribute('data-board-card'))
            mounts++;
      grid.setAttribute('data-mounts', String(mounts));
    }).observe(grid, { childList: true });
  });
  await page.keyboard.press('Tab');
  await afterPaint(page);
  assert.equal(
    await page.locator('input:focus').getAttribute('aria-label'),
    '1',
  );
  assert.equal(
    Number(await page.locator('[data-board-grid]').getAttribute('data-mounts')),
    0,
  );
});

test('a click in a displaced group survives cancellation of the parent keyboard preview', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&nested');
  await page
    .locator('[data-board-card="a"] > [data-resize="s"]')
    .press('Enter');
  for (let i = 0; i < 18; i++) await page.keyboard.press('ArrowDown');
  await page.evaluate(() => window.scrollTo(0, 1800));
  await afterPaint(page);
  const move = page.getByRole('button', { name: 'Переместить b' });
  const box = await move.boundingBox();
  assert.ok(box);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await afterPaint(page);
  assert.equal(
    await page
      .locator('[aria-pressed="true"]:focus')
      .getAttribute('aria-label'),
    'Переместить b',
  );
  assert.deepEqual(
    await cardGeometry(page.locator('[data-board-card="a"]')),
    [0, 0, 1, 1],
  );
});

test('a fixed scrollport remains visible above a page with locked overflow', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&inputs');
  await page.addStyleTag({
    content: `
      body { overflow: hidden; margin: 0 }
      main { position: fixed; inset: 0; overflow: auto }
      #root { height: 0; overflow: hidden }
    `,
  });
  await afterPaint(page);
  assert.equal(await page.locator('input').count(), 9);
  await page.locator('main').evaluate((node) => {
    const top =
      node.querySelector('[data-board-grid]')?.getBoundingClientRect().top ?? 0;
    node.scrollTo(0, 5005 + top);
  });
  await page.getByLabel('50', { exact: true }).waitFor();
  assert.equal(
    await page.locator('input').first().getAttribute('aria-label'),
    '50',
  );
});

test('Tab after clicking blank space reaches handles even with no focusable widgets', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&sparse&skipWidgets');
  await page.locator('[data-board-grid]').waitFor();
  await page.mouse.click(280, 400);
  await page.keyboard.press('Tab');
  await afterPaint(page);
  assert.equal(
    await page.locator(':focus').getAttribute('aria-label'),
    'Переместить 0',
  );
});

for (const kind of ['scroll', 'shadow']) {
  test(`Tab reaches a native ${kind} control in an unmounted widget`, async (t) => {
    const page = await openApp(t, fixture, `?case=virtual&probe=${kind}`);
    await page.getByText('Before').press('Tab');
    await afterPaint(page);
    assert.equal(
      await page.evaluate(() =>
        document.activeElement
          ?.closest('[data-board-card]')
          ?.getAttribute('data-board-card'),
      ),
      '0',
    );
    if (kind === 'shadow')
      assert.equal(
        await page.evaluate(
          () => document.activeElement?.shadowRoot?.activeElement?.textContent,
        ),
        '0',
      );
    else {
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(
        () => (document.activeElement?.scrollTop ?? 0) > 0,
      );
    }
  });
}

test('Tab traverses both controls of a shadow widget before probing distant rows in either direction', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&probe=shadow');
  await page.getByText('Before').focus();
  for (const [key, expected] of [
    ['Tab', '0'],
    ['Tab', '0-more'],
    ['Tab', '199'],
    ['Tab', '199-more'],
    ['Shift+Tab', '199'],
    ['Shift+Tab', '0-more'],
    ['Shift+Tab', '0'],
  ]) {
    await page.keyboard.press(key);
    await page.waitForFunction(
      (text) =>
        document.activeElement?.shadowRoot?.activeElement?.textContent === text,
      expected,
    );
  }
});

async function countProbes(page: Page) {
  await page
    .locator('[data-board-grid]')
    .first()
    .evaluate((grid) => {
      let mounted = 0;
      const count = (records: MutationRecord[]) => {
        for (const record of records)
          for (const node of Array.from(record.addedNodes))
            if (
              node instanceof HTMLElement &&
              node.hasAttribute('data-board-card')
            )
              mounted++;
      };
      const observer = new MutationObserver(count);
      observer.observe(grid, { childList: true });
      window.addEventListener(
        'keydown',
        () => {
          count(observer.takeRecords());
          grid.setAttribute('data-sync-mounts', String(mounted));
        },
        { once: true },
      );
    });
}

for (const kind of ['plain', 'hint', 'late', 'text', 'pair']) {
  test(`Tab bounds synchronous mounts while crossing a ${kind} grid`, async (t) => {
    const page = await openApp(t, fixture, `?case=virtual&probe=${kind}`);
    const before = page.getByText('Before');
    await before.focus();
    await countProbes(page);
    await page.keyboard.press('Tab');
    const target =
      kind === 'pair'
        ? '[data-board-drag]:focus'
        : kind === 'late' || kind === 'hint'
          ? '[data-board-card="130"] > button:focus'
          : 'main > button:last-child:focus';
    await page.locator(target).waitFor();
    const mounts = Number(
      await page
        .locator('[data-board-grid]')
        .first()
        .getAttribute('data-sync-mounts'),
    );
    if (kind === 'plain') assert.equal(mounts, 0);
    else if (kind === 'hint') assert.equal(mounts, 1);
    else assert.ok(mounts > 0 && mounts <= 17, String(mounts));
    await page.keyboard.press('Shift+Tab');
    await page.locator('main > button:first-child:focus').waitFor();
  });
}

test('a pending Tab search stops when the user moves focus', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&probe=late');
  const after = page.getByText('After');
  await page.getByText('Before').focus();
  await page.evaluate(() => {
    window.addEventListener(
      'keydown',
      () => {
        document
          .querySelector<HTMLButtonElement>('main > button:last-child')
          ?.focus();
      },
      { once: true },
    );
  });
  await page.keyboard.press('Tab');
  await afterPaint(page);
  assert.ok(await after.evaluate((node) => document.activeElement === node));
  assert.equal(await page.locator('[data-board-card]').count(), 0);
});

test('an empty reverse search lets the next Shift+Tab leave the document', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&probe=text');
  await page.getByText('After').focus();
  await page.evaluate(() => {
    document.querySelector('main > button')?.setAttribute('hidden', '');
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Tab')
        document.body.dataset.prevented = String(event.defaultPrevented);
    });
  });
  await page.keyboard.press('Shift+Tab');
  await page
    .locator('[data-board-card]')
    .first()
    .waitFor({ state: 'detached' });
  assert.equal(
    await page.locator('body').getAttribute('data-prevented'),
    'true',
  );
  await page.keyboard.press('Shift+Tab');
  assert.equal(
    await page.locator('body').getAttribute('data-prevented'),
    'false',
  );
});

async function addVirtualGroups(page: Page) {
  const button = (name: string) =>
    page.getByRole('button', { exact: true, name });
  await button('Настройки дашборда').click();
  await button('Очистить дашборд').click();
  const panel = await openGridSettings(page);
  for (const name of [
    'Виртуализация',
    'Прокрутка в блоке',
    'Рост группы при изменении размера',
  ]) {
    await panel.getByRole('checkbox', { name }).check();
  }
  await panel.getByRole('spinbutton', { name: 'Добавить групп' }).fill('100');
  assert.equal(
    await panel
      .getByRole('spinbutton', { name: 'Виджетов в группе' })
      .inputValue(),
    '10',
  );
  await panel.getByRole('button', { name: 'Добавить группы' }).click();
  await closeGridSettings(page);
  const board = page.locator('[data-virtual-board]');
  const group = (number: number) =>
    board.locator('[data-board-group]').filter({
      has: page.getByRole('heading', { exact: true, name: `Группа ${number}` }),
    });
  // IDs are generated on creation. The sample stays with a widget after transfers.
  const widget = (number: number, kind = 'revenue') =>
    board.locator(
      `[data-board-card]:has(> article[data-sample="${number}"][data-kind="${kind}"])`,
    );
  await widget(1).waitFor();
  await afterPaint(page);
  return { board, button, group, widget };
}

test('a virtual dashboard scrolls its block to a newly added widget and restores the batch after undo', async (t) => {
  const page = await openApp(t, 'dist', '/');
  const { board, button, group } = await addVirtualGroups(page);
  await button('Отменить').click();
  await button('Выбрать первый виджет').waitFor();
  assert.equal(await board.locator('[data-board-group]').count(), 0);
  assert.ok(await page.getByRole('radio', { name: 'В блоке' }).isChecked());
  await button('Повторить').click();
  await group(1).waitFor();
  await button('Добавить виджет').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Выручка' })
    .click();
  const action = board.locator(
    'article:not([data-sample]) [data-card-action]:focus',
  );
  await action.waitFor();
  await checkDemoTarget(action);
  assert.ok(await board.evaluate((node) => node.scrollTop > 0));
  await group(1).waitFor({ state: 'detached' });
  await button('Отменить').click();
  await button('В начало').click();
  await group(1).waitFor();
  await page.reload();
  await closeGridSettings(page);
  await group(1).waitFor();
  assert.ok(await page.getByRole('radio', { name: 'В блоке' }).isChecked());
  await button('В конец').click();
  await group(100).waitFor();
  assert.equal(await board.locator('article:not([data-sample])').count(), 0);
});

test('a virtual dashboard fits the block below the catalog without losing the current group', async (t) => {
  const page = await openApp(t, 'dist', '/', {
    viewport: { height: 900, width: 1360 },
  });
  const { board, button, group } = await addVirtualGroups(page);
  const measure = async () => {
    await afterPaint(page);
    await checkDemoTarget(group(50).locator('h2').first());
    return board.evaluate((node) => ({
      height: node.clientHeight,
      pageScroll: document.documentElement.scrollHeight > innerHeight + 1,
      top: node.scrollTop,
    }));
  };
  await button('Перейти').click();
  await group(50).waitFor();
  const original = await measure();
  await button('Каталог').click();
  const withCatalog = await measure();
  assert.ok(withCatalog.height < original.height);
  assert.equal(withCatalog.pageScroll, false);
  assert.equal(withCatalog.top, original.top);
  await button('Просмотр').click();
  assert.deepEqual(await measure(), original);
  await button('Редактировать').click();
  assert.deepEqual(await measure(), withCatalog);
  await button('Каталог').click();
  assert.deepEqual(await measure(), original);
});

for (const width of [375, 1360]) {
  test(`enabling block scrolling keeps the current group without a navigation bar at ${width}px`, async (t) => {
    const page = await openApp(t, 'dist', '/', {
      viewport: { height: 850, width },
    });
    const panel = await openGridSettings(page);
    const contained = panel.getByLabel('Прокрутка в блоке');
    await panel.getByLabel('Добавить групп').fill('12');
    await panel.getByLabel('Виджетов в группе').fill('4');
    await panel.getByRole('button', { name: 'Добавить группы' }).click();
    for (const number of [4, 9]) {
      const heading = page.getByRole('heading', {
        exact: true,
        name: `Группа ${number}`,
      });
      assert.equal(await page.locator('[data-virtual-board]').count(), 0);
      // A centered heading can start half a pixel above the viewport after
      // scrollIntoView rounds the offset. Align the group itself instead.
      await page
        .locator('[data-board-group]')
        .filter({ has: heading })
        .evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await afterPaint(page);
      await checkDemoTarget(heading);
      await contained.check();
      await afterPaint(page);
      await checkDemoTarget(heading);
      await checkDemoTarget(contained);
      await contained.uncheck();
      await afterPaint(page);
      await checkDemoTarget(heading);
    }
  });
}

test('page scrolling keeps keyboard focus when the navigation bar disappears', async (t) => {
  const page = await openApp(t, 'dist', '/');
  const panel = await openGridSettings(page);
  await panel.getByLabel('Прокрутка в блоке').check();
  const mode = page.getByRole('radio', { name: 'На странице' });
  await mode.press('Space');
  await mode.waitFor({ state: 'detached' });
  const region = page.getByRole('region', { name: 'Карточки дашборда' });
  assert.ok(await region.evaluate((el) => document.activeElement === el));
  assert.ok(!(await panel.getByLabel('Прокрутка в блоке').isChecked()));
});

test('jumping to row one reveals the first group below a tall catalog', async (t) => {
  const page = await openApp(t, 'dist', '/', {
    viewport: { height: 400, width: 1280 },
  });
  const panel = await openGridSettings(page);
  await panel.getByRole('button', { name: 'Сгруппировать виджеты' }).click();
  await panel.getByLabel('Виртуализация').check();
  await panel.getByLabel('Каталог над доской').check();
  const first = page.getByRole('button', { name: 'Свернуть группу «Финансы»' });
  const end = page.getByRole('button', { name: 'В конец' });
  for (const width of [1280, 640]) {
    if (width === 640) {
      await closeGridSettings(page);
      await page.setViewportSize({ height: 360, width });
    }
    await end.click();
    await page.getByLabel('Группа', { exact: true }).fill('1');
    await page.getByRole('button', { name: 'Перейти' }).click();
    await afterPaint(page);
    await checkDemoTarget(first);
    await end.click();
    await page.getByRole('button', { name: 'В начало' }).click();
    await afterPaint(page);
    await checkDemoTarget(first);
  }
});

test('virtual navigation keeps the destination above the mobile settings sheet', async (t) => {
  const page = await openApp(t, 'dist', '/', {
    viewport: { height: 680, width: 375 },
  });
  const { button, group, widget } = await addVirtualGroups(page);
  await openGridSettings(page);
  const onPage = page.getByRole('radio', { name: 'На странице' });
  await onPage.check();
  await button('Перейти').click();
  const target = group(50).locator('h2').first();
  await checkDemoTarget(target);
  await page.getByRole('radio', { name: 'В блоке' }).check();
  await afterPaint(page);
  await checkDemoTarget(target);
  await button('В конец').click();
  await checkDemoTarget(widget(100, 'returns'));
  await onPage.check();
  await button('В начало').click();
  await checkDemoTarget(group(1).locator('h2').first());
});

test('collapsing settings keeps the current virtual group across column changes', async (t) => {
  const page = await openApp(t, 'dist', '/', {
    viewport: { height: 900, width: 1100 },
  });
  const { button, group, widget } = await addVirtualGroups(page);
  await group(1).locator('button[aria-expanded]').click();
  await button('В конец').click();
  const target = group(50).locator('h2').first();
  for (const [name, current] of [
    ['В блоке', widget(100, 'returns')],
    ['На странице', target],
  ] as const) {
    await checkDemoTarget(current);
    await openGridSettings(page);
    await afterPaint(page);
    await checkDemoTarget(current);
    await page.getByRole('radio', { name }).check();
    await button('Перейти').click();
    await checkDemoTarget(target);
    assert.equal((await cardGeometry(group(50)))[2], 2);
    await closeGridSettings(page);
    await checkDemoTarget(target);
    assert.equal((await cardGeometry(group(50)))[2], 12);
  }
});

for (const width of [375, 1360]) {
  test(`virtual group headers use the dashboard height and jumps stay aligned at ${width}px`, async (t) => {
    const page = await openApp(t, 'dist', '/', {
      viewport: { height: 900, width },
    });
    const { board, button, group } = await addVirtualGroups(page);
    const toggle = (i: number) =>
      group(i).locator('button[aria-expanded]').click();
    const box = (i: number) =>
      group(i).evaluate((el) => {
        const { height, top } = el.getBoundingClientRect();
        return { height: Math.round(height), top: Math.round(top) };
      });
    const gap = width === 375 ? 12 : 18;
    const rows = width === 375 ? 10 : 6;
    const initial = await box(1);
    assert.equal(initial.height, rows * (67 + gap) - gap);
    const fullHeight = await board.evaluate((el) => el.scrollHeight);
    await toggle(1);
    assert.deepEqual(await box(1), { height: 67, top: initial.top });
    assert.deepEqual(await box(2), {
      height: initial.height,
      top: initial.top + 67 + gap,
    });
    await toggle(2);
    assert.equal(
      await board.evaluate((el) => el.scrollHeight),
      fullHeight - 2 * (initial.height - 67),
    );

    await button('Перейти').click();
    assert.equal((await box(50)).top, initial.top);
    await button('В начало').click();
    await toggle(2);
    await toggle(1);
    assert.deepEqual(await box(1), initial);
    assert.equal(await board.evaluate((el) => el.scrollHeight), fullHeight);
  });

  test(`the virtual dashboard renders 100 groups of ten across both scroll modes at ${width}px`, async (t) => {
    const page = await openApp(t, 'dist', '/', {
      viewport: { height: width === 375 ? 680 : 900, width },
    });
    const { board, button, group, widget } = await addVirtualGroups(page);
    const block = page.getByRole('radio', { name: 'В блоке' });
    const onPage = page.getByRole('radio', { name: 'На странице' });
    const target = page.getByRole('heading', {
      exact: true,
      name: 'Группа 57',
    });
    async function checkWindow(mode: 'block' | 'page', atTop = false) {
      await afterPaint(page);
      assert.deepEqual(
        await board.evaluate((node) => ({
          block: node.scrollHeight > node.clientHeight + 1,
          blockScrolled: node.scrollTop > 0,
          page: document.documentElement.scrollHeight > innerHeight + 1,
          pageScrolled: window.scrollY > 0,
        })),
        {
          block: mode === 'block',
          blockScrolled: mode === 'block' && !atTop,
          page: mode === 'page',
          pageScrolled: mode === 'page' && !atTop,
        },
      );
      const groups = await board.locator('[data-board-group]').count();
      const cards = await board.locator('[data-sample]').count();
      assert.ok(groups > 0 && groups < 10);
      assert.equal(cards, groups * 10);
      assert.equal(
        Number(await page.locator('[data-mounted-groups]').textContent()),
        groups,
      );
      assert.equal(
        Number(await page.locator('[data-mounted-widgets]').textContent()),
        cards,
      );
      assert.ok(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
    }
    assert.ok(await block.isChecked());
    await checkWindow('block', true);
    assert.equal((await cardGeometry(group(1)))[2], width === 375 ? 2 : 12);
    const moved = widget(1, width === 375 ? 'revenue' : 'returns');
    const x = (await cardGeometry(moved))[0];
    await moved.locator('[data-board-drag]').press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.equal((await cardGeometry(moved))[0], x + 1);
    await page.getByLabel('Группа', { exact: true }).fill('57');
    for (const [from, to, toggle] of [
      ['block', 'page', onPage],
      ['page', 'block', block],
    ] as const) {
      await button('Перейти').click();
      await widget(57).waitFor();
      await group(1).waitFor({ state: 'detached' });
      await checkWindow(from);
      await checkDemoTarget(target);
      await toggle.check();
      await checkWindow(to);
      await checkDemoTarget(target);
      if (to === 'page') {
        await group(57).locator('button[aria-expanded]').focus();
        await tabToButton(page, true);
        await afterPaint(page);
        const previous = group(56).locator(':scope > [data-resize="se"]');
        assert.ok(
          await previous.evaluate((el) => el === document.activeElement),
        );
        await checkDemoTarget(previous);
      }
      await checkDemoTarget(button('В конец'));
      await button('В конец').click();
      await widget(100).waitFor();
      await checkWindow(to);
      await checkDemoTarget(widget(100, 'returns'));
      assert.equal(await group(100).locator('[data-sample]').count(), 10);
      await checkDemoTarget(button('В начало'));
      await button('В начало').click();
      await widget(1).waitFor();
      await checkWindow(to, true);
      await checkDemoTarget(widget(1));
      assert.equal((await cardGeometry(moved))[0], x + 1);
    }
    await page.reload();
    await closeGridSettings(page);
    await widget(1).waitFor();
    await checkWindow('block', true);
    assert.equal((await cardGeometry(moved))[0], x + 1);
  });
}

test('resizing a virtual card grows its group and both edits survive remounting', async (t) => {
  const page = await openApp(t, 'dist', '/', {
    viewport: { height: 1100, width: 1360 },
  });
  const { button, group, widget } = await addVirtualGroups(page);
  const last = widget(1, 'returns');
  const checkSize = async (rows: number, nextGroupY = rows) => {
    assert.deepEqual(await cardGeometry(last), [3, 4, 3, 3]);
    assert.deepEqual(await cardGeometry(group(1)), [0, 0, 12, rows]);
    assert.equal((await cardGeometry(group(2)))[1], nextGroupY);
  };
  assert.deepEqual(await cardGeometry(group(1)), [0, 0, 12, 6]);
  assert.deepEqual(await cardGeometry(last), [3, 4, 3, 2]);
  await drag(page, last.locator('[data-resize="se"]'), 0, 75, 6);
  await afterPaint(page);
  await checkSize(7);
  await page.mouse.up();
  await afterPaint(page);
  await checkSize(7);

  const bottom = group(1).locator(':scope > [data-resize="s"]');
  await drag(page, bottom, 0, 85, 6);
  await page.mouse.up();
  await afterPaint(page);
  await checkSize(8);
  await button('В конец').click();
  await group(1).waitFor({ state: 'detached' });
  await button('В начало').click();
  await checkSize(8);

  await group(1).locator(':scope > [data-resize="se"]').press('Enter');
  await page.keyboard.press('ArrowUp');
  await afterPaint(page);
  // Vertical compaction is off, so shrinking leaves the next group in place.
  await checkSize(7, 8);
  await page.keyboard.press('Escape');
  await afterPaint(page);
  await checkSize(8);
});

test('virtual dashboard settings switch between one window and all 1000 cards without losing edits', async (t) => {
  const page = await openApp(t, 'dist', '/', {
    viewport: { height: 680, width: 375 },
  });
  const { board, button, widget } = await addVirtualGroups(page);
  const settings = button('Настройки сетки');
  const first = widget(1);
  const handle = first.locator('[data-board-drag]');
  await handle.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal((await cardGeometry(first))[0], 1);

  const panel = await openGridSettings(page);
  const virtual = panel.getByRole('checkbox', { name: 'Виртуализация' });
  const overscan = panel.getByRole('spinbutton', { name: 'Запас строк' });
  const edit = panel.getByRole('checkbox', {
    exact: true,
    name: 'Изменение размера',
  });
  await virtual.uncheck();
  assert.ok(await overscan.isDisabled());
  await page.waitForFunction(
    () =>
      document.querySelector('[data-mounted-widgets]')?.textContent === '1000',
  );
  assert.ok(await edit.isChecked());
  await edit.uncheck();
  await checkDemoTarget(edit);
  assert.equal(await board.locator('[data-sample]').count(), 1000);
  assert.equal(await board.locator('[data-board-group]').count(), 100);
  assert.equal(
    await page.locator('[data-mounted-groups]').textContent(),
    '100',
  );
  assert.equal(await first.locator('[data-resize]').count(), 0);
  await closeGridSettings(page);
  assert.equal((await cardGeometry(first))[0], 1);
  assert.ok(await settings.evaluate((node) => node === document.activeElement));

  await openGridSettings(page);
  await virtual.check();
  await edit.check();
  await overscan.fill('0');
  await panel.getByRole('checkbox', { name: 'Только просмотр' }).check();
  assert.ok(await edit.isDisabled());
  assert.ok(
    await panel
      .getByRole('spinbutton', { name: 'Добавить групп' })
      .isDisabled(),
  );
  await closeGridSettings(page);
  await page.waitForFunction(
    () =>
      Number(document.querySelector('[data-mounted-widgets]')?.textContent) <
      100,
  );
  assert.equal(
    await board.locator('[data-board-drag], [data-resize]').count(),
    0,
  );
  assert.equal((await cardGeometry(first))[0], 1);
  await button('Редактировать').click();
  await handle.waitFor();
  assert.equal(await first.locator('[data-resize]').count(), 1);
  await openGridSettings(page);
  assert.equal(await overscan.inputValue(), '0');
  await closeGridSettings(page);
  await button('Настройки дашборда').click();
  await button('Восстановить пример').click();
  await board.waitFor({ state: 'detached' });
  assert.equal(await page.locator('article[data-kind]').count(), 8);
});

test('virtual dashboard settings control collision, growth, packing and transfers between groups', async (t) => {
  const page = await openApp(t, 'dist', '/', {
    viewport: { height: 1400, width: 1360 },
  });
  const { button, group, widget } = await addVirtualGroups(page);
  const move = async (kind: string, key: string) => {
    await widget(1, kind).locator('[data-board-drag]').press('Enter');
    await page.keyboard.press(key);
    await page.keyboard.press('Enter');
    await afterPaint(page);
  };
  const panel = await openGridSettings(page);
  const collision = panel.getByLabel('При столкновении');
  await collision.selectOption('prevent');
  await closeGridSettings(page);
  await move('revenue', 'ArrowRight');
  assert.equal((await cardGeometry(widget(1)))[0], 0);
  await openGridSettings(page);
  await collision.selectOption('push');
  await panel
    .getByRole('checkbox', { name: 'Автоматически увеличивать высоту групп' })
    .check();
  await closeGridSettings(page);
  await move('pending', 'ArrowDown');
  assert.deepEqual(await cardGeometry(group(1)), [0, 0, 12, 7]);
  assert.equal((await cardGeometry(group(2)))[1], 7);
  await openGridSettings(page);
  await panel.getByLabel('Уплотнение').selectOption('vertical');
  await panel
    .getByRole('checkbox', { name: 'Авторазмещение при переносе' })
    .check();
  await closeGridSettings(page);
  assert.equal((await cardGeometry(widget(1, 'pending')))[1], 4);
  await widget(1).locator('[data-board-drag]').dragTo(group(2));
  const transferred = group(2).locator(
    '[data-sample="1"][data-kind="revenue"]',
  );
  await transferred.waitFor();
  assert.equal(await group(1).locator('[data-sample]').count(), 9);
  assert.equal(await group(2).locator('[data-sample]').count(), 11);
  await page.getByLabel('Группа', { exact: true }).fill('98');
  await button('Перейти').click();
  await group(98).waitFor();
  await button('В начало').click();
  await transferred.waitFor();
});

for (const backwards of [false, true]) {
  const key = backwards ? 'Shift+Tab' : 'Tab';
  test(`${key} at a modal boundary leaves the background board alone until close`, async (t) => {
    const page = await openApp(t, fixture, '?case=virtual&probe=late');
    const grid = page.locator('[data-board-grid]');
    await grid.waitFor();
    await countProbes(page);
    await grid.evaluate((node, backwards) => {
      const dialog = document.createElement('dialog');
      const first = document.createElement('button');
      const last = document.createElement('button');
      dialog.append(first, last);
      if (backwards) node.after(dialog);
      else node.before(dialog);
      dialog.showModal();
      (backwards ? first : last).focus();
      window.addEventListener('keydown', (event) => {
        if (event.key === 'Tab')
          dialog.dataset.prevented = String(event.defaultPrevented);
      });
    }, backwards);
    await page.keyboard.press(key);
    const dialog = page.locator('dialog');
    assert.equal(await dialog.getAttribute('data-prevented'), 'false');
    assert.equal(await grid.getAttribute('data-sync-mounts'), '0');
    await dialog.evaluate((node: HTMLDialogElement) => node.close());
    await page.getByText(backwards ? 'After' : 'Before').press(key);
    await page.locator('[data-board-card="130"] button:focus').waitFor();
  });
}

test('Tab can still probe a virtual grid inside a modal dialog', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&probe=late&dialog');
  await page
    .locator('dialog')
    .evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await page.getByText('Before').press('Tab');
  await page.locator('dialog [data-board-card="130"] button:focus').waitFor();
});

test('an absolute scrollport escapes clipping only below its containing block', async (t) => {
  const page = await openApp(t, fixture, '?case=virtual&tab');
  const panel = page.locator('main');
  await panel.evaluate((node) => {
    document.body.style.position = 'relative';
    const wrapper = node.parentElement;
    if (!wrapper) throw new Error('Missing root');
    wrapper.style.cssText = 'height:0; overflow:hidden';
    Object.assign(node.style, {
      height: '400px',
      inset: '0',
      position: 'absolute',
    });
    node.scrollTop = 1000;
  });
  const cards = panel.locator('[data-board-card]');
  await panel.locator('[data-board-card="10"]').waitFor();
  assert.deepEqual(
    await cards.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-board-card')),
    ),
    ['10', '11', '12', '13'],
  );
  await afterPaint(page);
  await page.locator('#root').evaluate((root) => {
    root.style.position = 'relative';
  });
  await cards.first().waitFor({ state: 'detached' });
  assert.equal(await cards.count(), 0);
});

for (const checked of ['10', '130', 'none']) {
  test(`Tab probes for the selected virtual radio in both directions (checked: ${checked})`, async (t) => {
    const page = await openApp(
      t,
      fixture,
      `?case=virtual&probe=radio&checked=${checked}`,
    );
    const grid = page.locator('[data-board-grid]');
    for (const backwards of [false, true]) {
      const button = page.getByText(backwards ? 'After' : 'Before');
      await button.focus();
      await afterPaint(page);
      await page.locator('input').first().waitFor({ state: 'detached' });
      if (backwards) await page.keyboard.down('Shift');
      await countProbes(page);
      await page.keyboard.press('Tab');
      if (backwards) await page.keyboard.up('Shift');
      const expected = checked === 'none' ? (backwards ? '199' : '0') : checked;
      await page.locator(`input[aria-label="${expected}"]:focus`).waitFor();
      const syncMounts = Number(await grid.getAttribute('data-sync-mounts'));
      assert.ok(syncMounts > 0 && syncMounts <= 17, String(syncMounts));
      await afterPaint(page);
      assert.ok((await page.locator('input').count()) < 18);
    }
  });
}
