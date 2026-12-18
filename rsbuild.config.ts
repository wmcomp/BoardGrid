import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  html: {
    template: './src/demo/index.html',
  },
  output: { assetPrefix: './' },
  plugins: [pluginReact()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    setup({ action, server }) {
      server.middlewares.use((req, res, next) => {
        // Storybook resolves assets relative to its directory, including the slash.
        const url = req.url ?? '';
        const [path] = url.split('?');
        if (
          path === '/storybook' ||
          (action === 'dev' && path === '/storybook/')
        ) {
          const base =
            action === 'dev' ? 'http://localhost:6006/' : '/storybook/';
          res.writeHead(302, { Location: base + url.slice(path.length) });
          res.end();
        } else {
          next();
        }
      });
    },
  },
  source: { entry: { index: './src/demo/index.tsx' } },
});
