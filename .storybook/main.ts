import type { StorybookConfig } from 'storybook-react-rsbuild';

export default {
  addons: ['@storybook/addon-docs'],
  core: { disableTelemetry: true },
  // Each story supplies its own controls and the complete TSX example.
  features: { docgenServer: false },
  framework: 'storybook-react-rsbuild',
  stories: ['../stories/*.stories.ts'],
  storySorts: [
    {
      order: [
        'BoardGrid',
        'useBoardGrid',
        'BoardCard',
        'Перенос и сохранение',
        'ResponsiveBoardGrid',
        'Core',
      ],
    },
  ],
  typescript: { reactDocgen: false },
} satisfies StorybookConfig;
