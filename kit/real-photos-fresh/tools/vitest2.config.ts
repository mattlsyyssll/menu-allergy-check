const app = process.cwd();
export default { root: app, resolve: { alias: { '@firebase/ai': app + '/node_modules/@firebase/ai/dist/esm/index.esm.js' } }, server: { fs: { strict: false } }, test: { include: ['../kit/real-photos-fresh/tools/score2.run.ts'], testTimeout: 3600000, server: { deps: { inline: [/@firebase\/ai/, /\/firebase\/ai\//] } } } };
