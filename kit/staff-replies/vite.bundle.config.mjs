// Builds runner/staffReader.bundle.js from the app's own src/staffReader.ts and src/privateReviewModel.ts (one ES module, no dependencies).
// Run through ../build.sh from build/app (Node 22), which has vite.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
export default {
  root: here,
  logLevel: 'warn',
  build: {
    outDir: path.join(here, 'runner'),
    emptyOutDir: false,
    minify: false,
    lib: { entry: path.join(here, 'runner/bundle-entry.ts'), formats: ['es'], fileName: () => 'staffReader.bundle.js' },
  },
};
