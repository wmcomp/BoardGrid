import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

test('the npm archive supports README and Storybook examples in a strict ESM consumer', (t) => {
  // Install outside the repository so undeclared imports cannot resolve
  // against the project's node_modules. Pack runs the same prepack as npm publish.
  const stage = mkdtempSync(join(tmpdir(), 'board-grid-consumer-'));
  t.after(() => rmSync(stage, { force: true, recursive: true }));
  const npm = process.env.npm_execpath;
  assert.ok(npm, 'Run via npm run test:package');
  execFileSync(
    process.execPath,
    [npm, 'pack', '--loglevel=error', '--pack-destination', stage],
    { stdio: 'inherit' },
  );
  const archives = readdirSync(stage).filter((file) => file.endsWith('.tgz'));
  assert.equal(archives.length, 1);
  const archive = archives[0];
  const peers = ['react', 'react-dom', '@types/react', '@types/react-dom'];
  for (const version of ['minimum', 'locked']) {
    const app = join(stage, version);
    mkdirSync(app);
    const versions = peers.map((name) => {
      if (version === 'minimum') return `${name}@19.0.0`;
      const manifest = readFileSync(
        resolve('node_modules', name, 'package.json'),
        'utf8',
      );
      return `${name}@${JSON.parse(manifest).version}`;
    });
    checkConsumer(npm, app, archive, versions);
  }
  mkdirSync('release', { recursive: true });
  copyFileSync(join(stage, archive), join('release', archive));
  console.log(`Verified release/${archive}`);
});

function checkConsumer(
  npm: string,
  app: string,
  archive: string,
  versions: string[],
) {
  writeFileSync(
    join(app, 'package.json'),
    '{"name":"consumer","type":"module"}',
  );
  execFileSync(
    process.execPath,
    [
      npm,
      'install',
      '--ignore-scripts',
      '--prefer-offline',
      '--no-audit',
      '--no-fund',
      `../${archive}`,
      ...versions,
    ],
    { cwd: app, stdio: 'inherit' },
  );
  const pkg = join(app, 'node_modules/@vauweb/board-grid');
  const read = (file: string) => readFileSync(join(pkg, file), 'utf8');
  const manifest = JSON.parse(read('package.json'));
  assert.equal(manifest.name, '@vauweb/board-grid');
  assert.ok(!manifest.private);
  assert.equal(manifest.publishConfig?.access, 'public');
  assert.equal(manifest.license, 'MIT');
  assert.match(read('LICENSE'), /MIT License/);
  assert.equal(archive, `vauweb-board-grid-${manifest.version}.tgz`);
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

  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import assert from 'node:assert/strict';
       import { createElement } from 'react';
       import { renderToStaticMarkup } from 'react-dom/server';
       import { BoardGrid, GridBackground, ResponsiveBoardGrid } from '@vauweb/board-grid';
       const layouts = [{i:'item',title:'Orders'}];
       assert.match(renderToStaticMarkup(createElement(BoardGrid,{layouts})), /Orders/);
       const background = createElement(GridBackground);
       assert.match(renderToStaticMarkup(createElement(BoardGrid,{layouts,background})), /data-board-background="lines"/);
       assert.match(renderToStaticMarkup(createElement(ResponsiveBoardGrid,{layouts:{lg:layouts}})), /Orders/);
       assert.match(import.meta.resolve('@vauweb/board-grid/style.css'), /lib\\/style\\.css$/);`,
    ],
    { cwd: app, stdio: 'inherit' },
  );

  // The core entry has no external runtime imports, even in isolation.
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { createLayout, transferItem, updateLayout } from '@vauweb/board-grid/core';
     import assert from 'node:assert/strict';
     import { readFileSync } from 'node:fs';
     const code = readFileSync(new URL(import.meta.resolve('@vauweb/board-grid/core')));
     const isolated = await import('data:text/javascript;base64,' + code.toString('base64'));
     assert.deepEqual(Object.keys(isolated).sort(), [
       'createLayout', 'fastHorizontalCompactor', 'fastVerticalCompactor', 'findFreePosition',
       'getCellSize', 'getCollisions', 'gridToPixels', 'overlaps', 'pixelsToGrid',
       'transferItem', 'updateLayout', 'wrapCompactor'
     ]);
     const items = createLayout([{i:'card'},{i:'g',children:[]}]);
     assert.deepEqual(isolated.findFreePosition(items, {w:1,h:1}), {x:2,y:0});
     assert.equal(isolated.getCollisions(items, {...items[0],x:1})[0].i,'g');
     const metrics = {width:840,cols:8,gap:10,containerPadding:[30,12]};
     const box = {x:1,y:2,w:3,h:4};
     assert.deepEqual(isolated.pixelsToGrid(isolated.gridToPixels(box, metrics), metrics), box);
     assert.equal(isolated.wrapCompactor(items, {cols:1})[1].y,1);
     const wrapped = createLayout([{i:'a',h:2},{i:'b',w:2},{i:'c',h:2},{i:'d',w:2,h:2}],
       {cols:3,rows:4,compactor:isolated.wrapCompactor});
     assert.deepEqual(wrapped.map(({x,y})=>[x,y]), [[0,0],[1,0],[0,2],[1,2]]);
     // A built-in compactor from a different bundle must still pack before
     // checking whether the receiving group would need to grow.
     const board = createLayout([
       {i:'fixed',static:true,h:3,children:[{i:'a',x:0,y:1,w:1,h:1}]},
       {i:'incoming',h:2}
     ]);
     const moved = transferItem(board, 'incoming', {
       autoPlace:true, to:['fixed'], compactor:isolated.fastVerticalCompactor
     });
     assert.deepEqual(moved[0].children.map(({i,y})=>[i,y]), [['a',0],['incoming',1]]);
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
    assert.ok(/from '@vauweb\/board-grid(?:\/core)?'/.test(code));
    const name = `Example${index}.${extension}`;
    writeFileSync(join(app, name), code);
    return name;
  });
  // Compile the standalone React and core examples that Storybook displays for copying.
  for (const dir of ['stories', 'stories/core/examples']) {
    for (const file of readdirSync(dir)) {
      if (file.endsWith('.stories.ts') || !/\.tsx?$/.test(file)) continue;
      copyFileSync(join(dir, file), join(app, file));
      sources.push(file);
    }
  }
  // Type-only fixtures exercise the published declarations in both modes.
  const widgetTypes = 'widget-props.types.ts';
  copyFileSync(join('tests', widgetTypes), join(app, widgetTypes));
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
        widgetTypes,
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
}
