// OR10 calibration of the photo check (src/photoCheck.ts) on the real photo sets (R01-R14, H01-H10).
// Step 1: python3 scripts/or10-dump-gray.py <dir>   (brightness of each photo at long side 640 + original size)
// Step 2: npx vite-node scripts/or10-calibrate.ts <dir>   (runs the app's own measure functions on those arrays)
// "Read well" = the reader found 60% or more of the key's certain dishes (the same rule as scripts/or6b-calibrate.ts),
// from real-or4-base.json (R01-R12) and held-or4-base.json (H01-H07, H09, H10). R13, R14 and H08 have no usable read.
import { readFileSync } from 'node:fs';
import { PHOTO_THRESHOLDS, measurePhoto, photoWarning } from '../src/photoCheck';

const dir = process.argv[2];
const idx: Record<string, { origW: number; origH: number; w: number; h: number }> = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8'));
const GOOD = ['R01', 'R04', 'R05', 'R06', 'R12', 'H01', 'H03', 'H04', 'H10'];
const BAD = ['R02', 'R03', 'R07', 'R08', 'R09', 'R10', 'R11', 'H02', 'H05', 'H06', 'H07', 'H09'];
const rows = Object.entries(idx).map(([id, v]) => {
  const g = new Uint8Array(readFileSync(`${dir}/${id}.gray`));
  const m = measurePhoto(g, v.w, v.h, v.origW, v.origH);
  const w = photoWarning(m);
  return { id, kind: GOOD.includes(id) ? 'read well' : BAD.includes(id) ? 'read poorly' : 'no usable read', m, w };
});
console.log(`thresholds: ${JSON.stringify(PHOTO_THRESHOLDS)}`);
console.log('| Photo | Reader | long | short | bright99 | sharp | warning |\n|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.id} | ${r.kind} | ${r.m.longSide} | ${r.m.shortSide} | ${r.m.bright99} | ${r.m.sharp.toFixed(1)} | ${r.w?.problem ?? '-'} |`);
const n = (f: (r: (typeof rows)[0]) => boolean) => rows.filter(f).length;
console.log(`\nwarned: ${n((r) => !!r.w)} of ${rows.length}; read well and warned: ${n((r) => r.kind === 'read well' && !!r.w)} of ${n((r) => r.kind === 'read well')}; read poorly and warned: ${n((r) => r.kind === 'read poorly' && !!r.w)} of ${n((r) => r.kind === 'read poorly')}; no usable read and warned: ${n((r) => r.kind === 'no usable read' && !!r.w)} of ${n((r) => r.kind === 'no usable read')}`);
