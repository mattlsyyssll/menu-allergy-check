// Plain object (no imports): this folder has no node_modules of its own. Run from app/.
const app = process.cwd();
export default {
  root: app,
  resolve: { alias: { '@firebase/ai': app + '/node_modules/@firebase/ai/dist/esm/index.esm.js' } },
  server: { fs: { strict: false } },
  test: { include: ['../kit/real-photos-fresh2/tools/*.run.ts'], testTimeout: 3600000, server: { deps: { inline: [/@firebase\/ai/, /\/firebase\/ai\//] } } },
};
