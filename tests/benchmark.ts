import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRsbuild } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { type Browser, chromium } from 'playwright-core';

type Sample = {
  domCards: number;
  layoutMs: number;
  mountMs: number;
  moveMs: number;
  moveRenders: number;
  resizeStartMs: number;
  resizeCascadeMs: number;
  resizeCancelMs: number;
};

declare global {
  interface Window {
    benchmarkBoard: (
      count: number,
      mode: 'full' | 'virtual' | 'hook',
    ) => Sample;
    benchmarkNavigation: (count: number) => Promise<{
      cards: number;
      frameP95Ms: number;
      tabMs: number;
      tabRenders: number;
    }>;
  }
}

const rate = Number(process.env.CPU_THROTTLE ?? 1);
if (!Number.isFinite(rate) || rate < 1)
  throw new RangeError('CPU_THROTTLE must be a finite number >= 1');

const fixture = mkdtempSync(join(tmpdir(), 'board-grid-benchmark-'));
let browser: Browser | undefined;
try {
  const app = await createRsbuild({
    rsbuildConfig: {
      mode: 'production',
      output: { cleanDistPath: false, distPath: { root: fixture } },
      plugins: [pluginReact()],
      source: { entry: { index: './tests/BenchmarkBoard.tsx' } },
    },
  });
  await app.build();
  browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' },
  );
  const report = [];
  const navigation = [];
  // Give each mode its own page and warm-ups.
  for (const mode of ['full', 'hook', 'virtual'] as const) {
    const page = await browser.newPage({
      viewport: { height: 900, width: 1280 },
    });
    if (rate > 1) {
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate });
    }
    await page.route('http://boardgrid.test/**', (route) => {
      const { pathname } = new URL(route.request().url());
      return route.fulfill({ path: join(fixture, pathname) });
    });
    await page.goto('http://boardgrid.test/index.html');
    for (const cards of [50, 200, 500, 1000]) {
      const samples: Sample[] = [];
      for (let i = -2; i < 7; i++) {
        const result = await page.evaluate(
          ({ cards, mode }) => window.benchmarkBoard(cards, mode),
          { cards, mode },
        );
        if (i >= 0) samples.push(result);
      }
      const median = (key: keyof Sample) => {
        const values = samples
          .map((sample) => sample[key])
          .sort((a, b) => a - b);
        return Number(values[Math.floor(values.length / 2)].toFixed(3));
      };
      report.push({
        board: mode,
        cards,
        domCards: median('domCards'),
        layoutMs: median('layoutMs'),
        mountMs: median('mountMs'),
        moveMs: median('moveMs'),
        moveRenders: median('moveRenders'),
        resizeCancelMs: median('resizeCancelMs'),
        resizeCascadeMs: median('resizeCascadeMs'),
        resizeStartMs: median('resizeStartMs'),
      });
    }
    if (mode === 'virtual') {
      for (const count of [1000, 10000]) {
        navigation.push(
          await page.evaluate(
            (size) => window.benchmarkNavigation(size),
            count,
          ),
        );
      }
    }
    await page.close();
  }
  console.log(
    `Chrome ${browser.version()} (${process.platform} ${process.arch}), CPU throttle ${rate}x`,
  );
  console.log('Median ms over 7 runs after 2 warm-ups. Mount includes layout.');
  console.table(report);
  console.log(
    'Static virtual charts. One Tab keydown and 30 scroll frame intervals after 2 warm-ups.',
  );
  console.table(navigation);
} finally {
  await browser?.close();
  rmSync(fixture, { force: true, recursive: true });
}
