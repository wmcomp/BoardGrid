import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRsbuild } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { type Browser, chromium } from 'playwright-core';

type Sample = Record<'layoutMs' | 'mountMs' | 'moveMs' | 'cascadeMs', number>;

declare global {
  interface Window {
    benchmarkBoard: (count: number) => Sample;
  }
}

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
  const page = await browser.newPage({
    viewport: { height: 900, width: 1280 },
  });
  await page.route('http://boardgrid.test/**', (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ path: join(fixture, pathname) });
  });
  await page.goto('http://boardgrid.test/index.html');
  const report = [];
  for (const cards of [50, 200, 500, 1000]) {
    const samples: Sample[] = [];
    for (let i = -2; i < 7; i++) {
      const result = await page.evaluate(
        (n) => window.benchmarkBoard(n),
        cards,
      );
      if (i >= 0) samples.push(result);
    }
    const median = (key: keyof Sample) => {
      const values = samples.map((sample) => sample[key]).sort((a, b) => a - b);
      return Number(values[Math.floor(values.length / 2)].toFixed(3));
    };
    report.push({
      cards,
      layoutMs: median('layoutMs'),
      mountMs: median('mountMs'),
      moveMs: median('moveMs'),
      resizeCascadeMs: median('cascadeMs'),
    });
  }
  console.log(
    `Chrome ${browser.version()} (${process.platform} ${process.arch})`,
  );
  console.log('Median ms over 7 runs after 2 warm-ups. Mount includes layout.');
  console.table(report);
} finally {
  await browser?.close();
  rmSync(fixture, { force: true, recursive: true });
}
