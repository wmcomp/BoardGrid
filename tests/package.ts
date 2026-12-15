import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

test('the npm archive supports all README examples in a strict ESM consumer', (t) => {
  // Reuse installed peer dependencies, but resolve board-grid from the archive.
  const app = mkdtempSync(resolve('.consumer-'));
  t.after(() => rmSync(app, { force: true, recursive: true }));
  const pkg = join(app, 'node_modules/board-grid');
  mkdirSync(pkg, { recursive: true });
  assert.ok(process.env.npm_execpath, 'Run via npm run test:package');
  const archive = execFileSync(
    process.execPath,
    [
      process.env.npm_execpath,
      'pack',
      '--loglevel=error',
      '--cache',
      join(app, 'cache'),
      '--pack-destination',
      app,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  ).trim();
  execFileSync('tar', [
    '-xzf',
    join(app, archive),
    '-C',
    pkg,
    '--strip-components=1',
  ]);
  writeFileSync(
    join(app, 'package.json'),
    '{"name":"consumer","type":"module"}',
  );
  const read = (file: string) => readFileSync(join(pkg, file), 'utf8');
  const readme = read('README.md');
  assert.ok(read('lib/style.css').length > 0);
  for (const doc of [readme, read('ROADMAP.md')]) {
    for (const [, url] of doc.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(url)) continue;
      assert.ok(
        existsSync(join(pkg, url.split('#')[0])),
        `Missing link in archive: ${url}`,
      );
    }
  }

  // The core entry has no external runtime imports, even in isolation.
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { createLayout, transferItem, updateLayout } from 'board-grid/core';
     import assert from 'node:assert/strict';
     import { readFileSync } from 'node:fs';
     const code = readFileSync(new URL(import.meta.resolve('board-grid/core')));
     const isolated = await import('data:text/javascript;base64,' + code.toString('base64'));
     assert.deepEqual(Object.keys(isolated).sort(), ['createLayout','transferItem','updateLayout']);
     const items = createLayout([{i:'card'},{i:'g',children:[]}]);
     assert.equal(updateLayout(items,'card',0,1)[0].y,1);
     assert.equal(transferItem(items,'card',{to:['g']})[0].children.length,1);`,
    ],
    { cwd: app, stdio: 'inherit' },
  );

  const blocks = [...readme.matchAll(/^```(tsx?)\r?\n([\s\S]*?)^```/gm)];
  assert.ok(blocks.some(([, , code]) => code.includes('BoardDragHandle')));
  assert.ok(blocks.some(([, , code]) => code.includes('getItemLabel')));
  assert.ok(
    blocks.some(([, , code]) =>
      /renderItem\s*=\s*\{[^}]*<BoardCard\b/.test(code),
    ),
  );
  assert.ok(blocks.some(([, , code]) => code.includes('transferItem')));
  const sources = blocks.map(([, extension, code], index) => {
    assert.ok(/from 'board-grid(?:\/core)?'/.test(code));
    const name = `Example${index}.${extension}`;
    writeFileSync(join(app, name), code);
    return name;
  });
  for (const [module, resolution] of [
    ['esnext', 'bundler'],
    ['nodenext', 'nodenext'],
  ]) {
    execFileSync(
      process.execPath,
      [
        resolve('node_modules/@typescript/native/bin/tsc'),
        '--ignoreConfig',
        '--strict',
        '--noUncheckedSideEffectImports',
        '--skipLibCheck',
        'false',
        '--module',
        module,
        '--moduleResolution',
        resolution,
        '--target',
        'es2022',
        '--jsx',
        'react-jsx',
        '--outDir',
        'out',
        ...sources,
      ],
      { cwd: app, stdio: 'inherit' },
    );
  }
  for (const name of sources) {
    if (!name.endsWith('.ts')) continue;
    execFileSync(
      process.execPath,
      [join('out', name.replace(/\.ts$/, '.js'))],
      {
        cwd: app,
        stdio: 'inherit',
      },
    );
  }
});
