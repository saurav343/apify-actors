import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: [
        'packages/backend/src/{catalog,export,server}.ts',
        'packages/core/src/{contracts,engine,profile-html,profile-identifier,source}.ts',
        'packages/domains/src/**/*.ts',
        'Frontend/src/{export,input,profile-batch}.ts',
      ],
      reportsDirectory: 'test-results/coverage',
      reporter: ['text', 'json-summary'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
