import { defineConfig } from 'vitest/config';

// Run the same core tests with Stryker's per-test coverage, without the DOM setup.
export default defineConfig({
  test: {
    alias: { '@rstest/core': 'vitest' },
    include: [
      'tests/{core-*,engine-*,item-constraints,layout,transfer}.test.ts',
    ],
  },
});
