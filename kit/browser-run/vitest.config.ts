// run from build/app: npx vitest run --config ../kit/browser-run/vitest.config.ts
const app = process.cwd();
export default { root: app, cacheDir: 'node_modules/.vitest-cache', server: { fs: { strict: false } }, test: { include: ['../kit/browser-run/score.test.ts'] } };
