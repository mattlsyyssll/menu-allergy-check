const app = process.cwd();
export default { root: app, resolve: { alias: { '@firebase/ai': app + '/node_modules/@firebase/ai/dist/esm/index.esm.js' } }, server: { fs: { strict: false } }, test: { include: ['../kit/real-photos-fresh3/e2e/e2e.run.ts'], testTimeout: 7200000, server: { deps: { inline: [/@firebase\/ai/, /\/firebase\/ai\//] } } } };
