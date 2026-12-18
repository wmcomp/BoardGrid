import type { StorybookConfig } from 'storybook-react-rsbuild';

export default {
  addons: ['@storybook/addon-docs'],
  core: { disableTelemetry: true },
  // Each story supplies its own controls and the complete TSX example.
  features: { docgenServer: false },
  framework: 'storybook-react-rsbuild',
  stories: ['../stories/*.stories.ts'],
  typescript: { reactDocgen: false },
} satisfies StorybookConfig;
