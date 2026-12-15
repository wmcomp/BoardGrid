import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  html: {
    template: './src/demo/index.html',
  },
  output: { assetPrefix: './' },
  plugins: [pluginReact()],
  server: { host: '0.0.0.0', port: 3000 },
  source: { entry: { index: './src/demo/index.tsx' } },
});
