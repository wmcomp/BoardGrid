import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  output: {
    copy: [
      {
        from: './src/components/BoardGrid/style.css.d.ts',
        to: 'style.css.d.ts',
      },
    ],
    distPath: { css: '.', js: '.', root: 'lib' },
    externals: [/^react(?:-dom)?(?:\/|$)/, 'clsx'],
    filename: { css: 'style.css', js: '[name].js' },
    filenameHash: false,
    module: true,
  },
  plugins: [pluginReact()],
  server: { publicDir: false },
  source: {
    entry: {
      core: './src/components/BoardGrid/core.ts',
      index: './src/components/index.ts',
    },
  },
  splitChunks: false,
  tools: {
    htmlPlugin: false,
    rspack: {
      externalsType: 'module',
      output: { library: { type: 'module' } },
    },
  },
});
