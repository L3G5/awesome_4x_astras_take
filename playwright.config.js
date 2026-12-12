import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';

const path = '/awesome_4x_astras_take/';
const baseURL = process.env.GAME_URL || 'http://127.0.0.1:4181'+path;
const browserName = process.env.BROWSER || 'chromium';
const local = homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell';
const executablePath = process.env.BROWSER_PATH || (browserName === 'chromium' && existsSync(local) ? local : undefined);
export default defineConfig({
  testDir:'tests', testMatch:'**/*.spec.js', reporter:'line', workers:2,
  timeout:40_000, expect:{ timeout:6500 },
  use:{ baseURL, browserName, launchOptions:{executablePath}, screenshot:'only-on-failure', trace:'retain-on-failure', actionTimeout:8000 },
  webServer:process.env.GAME_URL ? undefined : {
    command:'npm run preview -- --strictPort --base '+path,
    url:baseURL, reuseExistingServer:false,
  },
});
