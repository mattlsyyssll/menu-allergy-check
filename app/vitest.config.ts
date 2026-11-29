// Tests run the BROWSER build of the Firebase AI SDK (the one that ships in the app and has the Chrome on-device
// adapter), not the Node build, which has no on-device adapter. Needed by tests/b1-privacy.test.ts.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: { '@firebase/ai': path.resolve(here, 'node_modules/@firebase/ai/dist/esm/index.esm.js') },
  },
  test: {
    testTimeout: 15000,
    // OR38: browser tests (Playwright) run with `npx playwright test`, not here.
    exclude: ['**/node_modules/**', '**/dist/**', 'tests/e2e/**'],
    server: { deps: { inline: [/@firebase\/ai/, /\/firebase\/ai\//] } },
  },
});
