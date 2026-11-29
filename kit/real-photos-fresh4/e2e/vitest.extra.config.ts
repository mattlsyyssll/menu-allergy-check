// Run from build/app: npx vitest run --config ../kit/real-photos-fresh4/e2e/vitest.config.ts
const app = process.cwd();
export default { root: app, resolve: { alias: { '@firebase/ai': app + '/node_modules/@firebase/ai/dist/esm/index.esm.js' } }, server: { fs: { strict: false } }, test: { include: ['../kit/real-photos-fresh4/e2e/extra.run.ts'], testTimeout: 7200000, server: { deps: { inline: [/@firebase\/ai/, /\/firebase\/ai\//] } } } };
