import { defineConfig } from '@playwright/test';

export default defineConfig({ testDir: 'tests/browser', testMatch: '*.spec.mjs', fullyParallel: true, workers: 4, reporter: 'list', timeout: 30000 });
