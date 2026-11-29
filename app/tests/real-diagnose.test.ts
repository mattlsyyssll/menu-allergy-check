import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classify, diagnose } from '../scripts/real-diagnose';
import type { Keys } from '../scripts/real-score';

const kit = path.resolve(__dirname, '../../kit');

describe('real-photo diagnosis rules', () => {
  it('a timed-out menu is "timeout" whatever else is true', () => {
    expect(classify('Cannelloni', [], true, false).cause).toBe('timeout');
  });
  it('a key name inside a longer read line is "merged"', () => {
    expect(classify('Crab Linguine', ['Crab Linguine Bisque broth cherry Tomatoes, spinach & chilli'], false, false).cause).toBe('merged');
  });
  it('a close read is "misread", a far one is "not-read"', () => {
    expect(classify('Cannelloni', ['Cannellone'], false, false).cause).toBe('misread');
    expect(classify('Cannelloni', ['Tiramisu al caffe'], false, false).cause).toBe('not-read');
  });
  it('Simplified read for a Traditional key with different characters is "script"', () => {
    expect(classify('紅燒豬軟骨飯', ['红烧猪救反'], false, true).cause).toBe('script');
  });
});

const RUN = process.env.REAL_RUN;
describe.runIf(!!RUN && !!process.env.DIAG_OUT)('diagnose a real run', () => {
  it('writes the diagnosis', () => {
    const keys = JSON.parse(fs.readFileSync(process.env.REAL_KEYS || path.join(kit, 'real-photos/keys.json'), 'utf8')) as Keys;
    const run = JSON.parse(fs.readFileSync(RUN!, 'utf8'));
    const sizes = process.env.DIAG_SIZES ? JSON.parse(fs.readFileSync(process.env.DIAG_SIZES, 'utf8')) : {};
    const r = diagnose(keys, run, sizes);
    fs.writeFileSync(process.env.DIAG_OUT!, JSON.stringify({ totals: r.totals, diag: r.diag }, null, 1) + '\n---\n' + r.md);
    expect(r.md.length).toBeGreaterThan(100);
  });
});
