import { defineConfig } from '@playwright/test';

const CI_PORT_CLIENT = 5173;
const CI_PORT_SERVER = 2567;

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts/,
  timeout: 240_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: './test-results',
  use: {
    baseURL: `http://localhost:${CI_PORT_CLIENT}`,
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
    },
  },
  webServer: [
    {
      command: 'npx tsx server/index.ts',
      cwd: '..',
      port: CI_PORT_SERVER,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'npx vite --config client/vite.config.ts',
      cwd: '..',
      port: CI_PORT_CLIENT,
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
