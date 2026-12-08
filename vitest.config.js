import { defineConfig, configDefaults } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    clearMocks: true,
    // The service refuses to start without ENVIRONMENT, so tests run as local
    env: { ENVIRONMENT: 'local' },
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      reporter: ['text', 'lcov'],
      // The Defra minimum: the build fails if any of these drops below 90%
      thresholds: {
        lines: 90,
        statements: 90,
        branches: 90,
        functions: 90
      },
      include: ['src/**/*.js'],
      exclude: [
        ...configDefaults.exclude,
        '.public',
        'coverage',
        'postcss.config.js',
        'stylelint.config.js',
        'vitest.config.js',
        '.sonarlint',
        'babel.config.cjs'
      ]
    }
  }
})
