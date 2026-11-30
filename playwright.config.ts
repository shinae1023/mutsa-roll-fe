import { defineConfig, devices } from '@playwright/test'

/**
 * The rehearsal, end to end, on emulated phones: WebKit stands in for iOS Safari and Chromium for Android Chrome.
 * It does not replace checking real phones. Needs the backend jar (`./gradlew bootJar` in the backend repository,
 * `../mutsa-roll` by default; set BACKEND_DIR to use another checkout).
 */
export default defineConfig({
  testDir: './e2e',
  // One backend at a time on one port.
  workers: 1,
  timeout: 180_000,
  use: { baseURL: 'http://localhost:4318', locale: 'ko-KR', trace: 'retain-on-failure' },
  projects: [
    { name: 'ios-safari', use: { ...devices['iPhone 13'] } },
    // The narrowest screen still around.
    { name: 'ios-safari-small', use: { ...devices['iPhone SE'] } },
    { name: 'android-chrome', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4318 --strictPort',
    url: 'http://localhost:4318',
    env: { API_TARGET: 'http://localhost:18318' },
    reuseExistingServer: false,
  },
})
