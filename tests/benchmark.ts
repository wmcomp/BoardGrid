import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRsbuild } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import {
  fastHorizontalCompactor,
  fastVerticalCompactor,
} from '@vauweb/board-grid/core';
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

function benchmarkPacking() {
  const report = [];
  for (const count of [1000, 10000]) {
    // Reverse the order so both axes must sort. Keep the same shape for
    // sparse inputs, scaling the coordinates and spans together.
    for (const scale of [1, 1_000_000]) {
      const items = Array.from({ length: count }, (_, i) => ({
        h: scale,
        i: String(i),
        w: 2 * scale,
        x: ((i % 10) * 3 + 1) * scale,
        y: (Math.floor(i / 10) * 2 + 1) * scale,
      })).reverse();
      const grid = { cols: 30 * scale };
      const measure = (horizontal: boolean) => {
        const compact = horizontal
          ? fastHorizontalCompactor
          : fastVerticalCompactor;
        const result = compact(items, grid);
        for (const [index, item] of items.entries()) {
          const i = Number(item.i);
          const x = horizontal ? (i % 10) * 2 * scale : item.x;
          const y = horizontal ? item.y : Math.floor(i / 10) * scale;
          const packed = result[index];
          if (packed?.i !== item.i || packed.x !== x || packed.y !== y)
            throw new Error(`Incorrect packing at ${index}`);
        }
        const samples = [];
        const iterations = 100_000 / count;
        for (let round = -4; round < 21; round++) {
          const start = performance.now();
          for (let i = 0; i < iterations; i++) compact(items, grid);
          if (round >= 0)
            samples.push((performance.now() - start) / iterations);
        }
        return Number(samples.sort((a, b) => a - b)[10].toFixed(3));
      };
      report.push({
        cards: count,
        coordinates: scale === 1 ? 'dense' : 'sparse',
        horizontalMs: measure(true),
        verticalMs: measure(false),
      });
    }
  }
  console.log(
    `Node ${process.version} core compaction. Median ms over 21 batches of 100,000 cards after 4 warm-ups.`,
  );
  console.table(report);
}

benchmarkPacking();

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
