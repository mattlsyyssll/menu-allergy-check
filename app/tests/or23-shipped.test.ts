// OR23: (B1) the shipped reader is the measured reader; (B4) the privacy boundary fails closed; (B5) the receipt words.
import { describe, expect, it, vi } from 'vitest';
import { processPrivateReplies, privateReadDevice, privateReadLine, PHOTO_SENT_ONCE_LINE, PHOTO_SENT_TWICE_LINE, BLUR_SENT_LINE_TWICE, type PrivateReadStats } from '../src/privateRead';
import { BLUR_PROMISE, blurProblem, coveredShare, dropLinesInBlurBoxes, textProblem, type OcrLines } from '../src/privateBoundary';
import { SOURCE_LABEL_CLOUD, SOURCE_LABEL_CLOUD_RECORDED, SOURCE_LABEL_DEVICE, SOURCE_LABEL_DEVICE_RECORDED } from '../src/sourceLabels';
import { localClean } from '../src/localStep';
import { parseMenuJson } from '../src/core/core';
import { blurOk, linesOf, PIC_H, PIC_W, withLines } from './or23-lib';

const rep = (names: string[], language = 'en') => JSON.stringify({ language, dishes: names.map((n) => ({ name: n, nameEnglish: n })) });
const IMG = 'data:image/jpeg;base64,AAAA', BLURRED = 'data:image/jpeg;base64,QkxVUlJFRA==';

describe('B1: one shared read-processing function', () => {
  it('merges the replies read by read, then runs the app local step; same input gives the same dishes as the scorer recipe (concatenate names, localClean)', () => {
    const a = ['Pad Thai $12.50', 'Green Curry - with coconut milk and basil', 'MAINS:', 'Satay'], b = ['pad thai', 'Chow Mien', 'Satay'];
    const res = processPrivateReplies([rep(a), rep(b)]);
    // the scorer (kit/real-photos-fresh/tools/score2.run.ts, mode local) did exactly this:
    const scorer = localClean({ language: 'xx', dishes: [...a, ...b].map((n) => ({ name: n, ingredients: [], ingredientsEnglish: [] })) }).menu.dishes.map((d) => d.name);
    expect(res.menu.dishes.map((d) => d.name)).toEqual(scorer);
    expect(res.ok).toBe(true); expect(res.readable).toBe(2);
    expect(res.stats.deduped).toBeGreaterThan(0); expect(res.stats.headings).toBe(1);
  });
  it('keeps every dish until the final list: no 60-dish or 100-character limit inside the function; the app limits come after, in parseMenuJson', () => {
    let seed = 7; const word = () => Array.from({ length: 14 }, () => { seed = (seed * 1103515245 + 12345) % 2147483648; return String.fromCharCode(97 + (seed >> 8) % 26); }).join('');
    const many = Array.from({ length: 80 }, (_, i) => (i === 0 ? word() + ' ' + word().repeat(8) : word()));
    const res = processPrivateReplies([rep(many.slice(0, 40)), rep(many.slice(40))]);
    expect(res.menu.dishes).toHaveLength(80);
    expect(res.menu.dishes[0].name.length).toBeGreaterThan(100);
    const finalList = parseMenuJson(res.json);
    expect(finalList.dishes).toHaveLength(60); expect(finalList.dishes[0].name.length).toBe(100);
  });
  it('an unreadable reply is skipped; none readable: ok false', () => {
    expect(processPrivateReplies(['not json', undefined, rep(['A'])]).menu.dishes.map((d) => d.name)).toEqual(['A']);
    const none = processPrivateReplies(['nope', undefined]);
    expect(none.ok).toBe(false); expect(none.menu.dishes).toHaveLength(0);
  });
  it('production identity: the app reader (privateReadDevice) returns exactly processPrivateReplies of the two replies', async () => {
    const first = rep(['Pad Thai $12.50', 'Satay', 'Heading:']), second = rep(['pad thai', 'Chow Mien']);
    const dev = privateReadDevice('blur_image_text_cloud', withLines(async () => 'Pad Thai 12.50\nSatay\nHeading:\nChow Mien'), undefined, () => {}, undefined,
      { redactor: { redact: async () => blurOk(BLURRED) }, imageStructurer: { structure: async () => first }, photoFor: async (u) => u, second: { structure: async () => second } });
    const out = await dev.readMenu(IMG);
    expect(out).toBe(processPrivateReplies([first, second]).json);
  });
});

describe('B4: boundary geometry', () => {
  const person = { left: 100, top: 100, width: 200, height: 400 };
  it('share of a line inside the blurred boxes is exact, also across two boxes', () => {
    expect(coveredShare({ left: 100, top: 100, width: 100, height: 10 }, [person])).toBe(1);
    expect(coveredShare({ left: 250, top: 100, width: 100, height: 10 }, [person])).toBe(0.5);
    expect(coveredShare({ left: 0, top: 0, width: 50, height: 10 }, [person])).toBe(0);
    expect(coveredShare({ left: 250, top: 100, width: 100, height: 10 }, [person, { left: 300, top: 100, width: 50, height: 10 }])).toBe(1);
    expect(coveredShare({ left: 0, top: 0, width: 0, height: 10 }, [person])).toBe(0);
  });
  it('a line is dropped only when MORE than half of it is inside; the dropped lines are counted', () => {
    const lines = [
      { text: 'JOHN SMITH staff', box: { left: 120, top: 200, width: 80, height: 12 } }, // inside
      { text: 'Pad Thai', box: { left: 600, top: 200, width: 80, height: 12 } },          // outside
      { text: 'half on the shirt', box: { left: 250, top: 300, width: 100, height: 12 } }, // exactly half: kept
      { text: 'mostly on the shirt', box: { left: 240, top: 300, width: 100, height: 12 } }, // 60 percent: dropped
    ];
    const r = dropLinesInBlurBoxes(lines, [person]);
    expect(r.kept.map((l) => l.text)).toEqual(['Pad Thai', 'half on the shirt']); expect(r.dropped).toBe(2);
  });
  it('blurProblem: every missing piece is a problem; a full report is none', () => {
    const ok = blurOk(BLURRED, 1, 1);
    expect(blurProblem(ok)).toBeUndefined();
    expect(blurProblem(undefined)).toBeDefined();
    expect(blurProblem({ ...ok, faceModelRan: false })).toMatch(/face model/);
    expect(blurProblem({ ...ok, faceModelRan: undefined })).toMatch(/face model/);
    expect(blurProblem({ ...ok, boxes: undefined })).toMatch(/person boxes/);
    expect(blurProblem({ ...ok, faceBoxes: undefined })).toMatch(/face boxes/);
    expect(blurProblem({ ...ok, width: undefined })).toMatch(/size/);
  });
  it('textProblem: no placed lines, or a different picture size, is a problem', () => {
    const ok = blurOk(BLURRED);
    expect(textProblem(linesOf('a\nb'), ok)).toBeUndefined();
    expect(textProblem(undefined, ok)).toBeDefined();
    expect(textProblem(linesOf('a', PIC_W + 1, PIC_H), ok)).toMatch(/picture size/);
  });
});

const TEXT_LINES: OcrLines = {
  width: PIC_W, height: PIC_H, lines: [
    { text: 'Pad Thai 12.50', box: { left: 600, top: 100, width: 200, height: 20 } },
    { text: 'Hello my name is MARIA GARCIA', box: { left: 120, top: 220, width: 150, height: 20 } }, // on the person
    { text: 'Green Curry 14.00', box: { left: 600, top: 140, width: 200, height: 20 } },
    { text: 'Acme Catering staff', box: { left: 110, top: 400, width: 100, height: 20 } },          // on the person
    { text: 'Satay 9.00', box: { left: 600, top: 180, width: 200, height: 20 } },
  ],
};
const PERSON = { left: 100, top: 200, width: 200, height: 300 };
type Rep = ReturnType<typeof blurOk>;
function rig(opts: { redact?: () => Promise<Rep>; lines?: OcrLines | undefined; second?: boolean; escalate?: boolean; nano?: boolean; noLines?: boolean } = {}) {
  const requests: unknown[][] = [];
  const stats: PrivateReadStats[] = [];
  const one = vi.fn(async (t: string, i: string) => { requests.push([t, i]); return rep(['Pad Thai', 'Green Curry']); });
  const two = vi.fn(async (i: string) => { requests.push([i]); return rep(['Satay']); });
  const big = vi.fn(async (t: string, i: string) => { requests.push([t, i]); return rep(['Pad Thai']); });
  const text = (opts.lines ?? TEXT_LINES).lines.map((l) => l.text).join('\n');
  const nanoCalls: string[] = [];
  const nano = opts.nano === false ? undefined : { async readMenu(u: string) { nanoCalls.push(u); return rep(['Nano Dish']); } };
  const ocr = opts.noLines ? { recognise: async () => text } : { recognise: async () => text, recogniseLines: async () => opts.lines ?? TEXT_LINES };
  const redact = vi.fn(opts.redact ?? (async () => blurOk(BLURRED, 1, 0, [PERSON], [])));
  const dev = privateReadDevice('blur_image_text_cloud', ocr, undefined, (s) => stats.push({ ...s }), nano,
    { redactor: { redact }, imageStructurer: { structure: one }, photoFor: async (u) => u, ...(opts.second ? { second: { structure: two } } : {}), ...(opts.escalate ? { escalate: { structure: big, model: 'big' } } : {}) });
  return { dev, requests, stats, one, two, big, redact, nanoCalls };
}
const anyImage = (requests: unknown[][]) => JSON.stringify(requests).includes('data:image');

describe('B4: text on blurred people never leaves the device', () => {
  it('lines inside a person box are not in any request (first read, second read, larger-model read); dropped lines are counted', async () => {
    const r = rig({ second: true, escalate: true });
    await r.dev.readMenu(IMG);
    expect(r.one).toHaveBeenCalledTimes(1);
    const sent = JSON.stringify(r.requests);
    for (const secret of ['MARIA', 'GARCIA', 'Acme', 'Hello my name']) expect(sent).not.toContain(secret);
    expect(r.one.mock.calls[0][0]).toBe('Pad Thai 12.50\nGreen Curry 14.00\nSatay 9.00');
    const last = r.stats.at(-1)!;
    expect(last.ocrLinesDropped).toBe(2); expect(last.imageSent).toBe(true);
    expect(last.ocrCharsSent).toBe('Pad Thai 12.50\nGreen Curry 14.00\nSatay 9.00'.length);
    expect(privateReadLine(last, 'blur_image_text_cloud', 'm', 'c')).toContain('2 text lines found on blurred people removed');
  });
  it('a face box counts too', async () => {
    const r = rig({ redact: async () => blurOk(BLURRED, 0, 1, [], [{ left: 105, top: 215, width: 180, height: 40 }]) });
    await r.dev.readMenu(IMG);
    expect(JSON.stringify(r.requests)).not.toContain('MARIA');
    expect(r.stats.at(-1)!.ocrLinesDropped).toBe(1);
  });
});

describe('B4: fail closed, no request with an image or any text', () => {
  const cases: [string, Parameters<typeof rig>[0]][] = [
    ['the person or face blur throws', { redact: async () => { throw new Error('model files missing'); } }],
    ['the face model did not run', { redact: async () => ({ ...blurOk(BLURRED), faceModelRan: false }) }],
    ['the face model did not report', { redact: async () => ({ ...blurOk(BLURRED), faceModelRan: undefined as unknown as boolean }) }],
    ['the person boxes are not reported', { redact: async () => ({ ...blurOk(BLURRED), boxes: undefined as never }) }],
    ['the text lines have no places (old text program)', { noLines: true }],
    ['the text lines come from another picture size', { lines: { ...TEXT_LINES, width: 640, height: 480 } }],
  ];
  for (const [name, o] of cases) {
    it(`${name}: nothing is sent; the on-device model reads the photo; the line says so`, async () => {
      const r = rig({ ...o, second: true, escalate: true });
      const menu = parseMenuJson(await r.dev.readMenu(IMG));
      expect(r.one).not.toHaveBeenCalled(); expect(r.two).not.toHaveBeenCalled(); expect(r.big).not.toHaveBeenCalled();
      expect(r.requests).toHaveLength(0);
      expect(menu.dishes.map((d) => d.name)).toEqual(['Nano Dish']);
      expect(r.nanoCalls).toEqual([IMG]); // the original photo goes only to the on-device model
      const last = r.stats.at(-1)!;
      expect(last).toMatchObject({ blurFailed: true, textSent: false, fellBackToNano: true }); expect(last.imageSent).toBeFalsy();
      expect(privateReadLine(last, 'blur_image_text_cloud', 'm', 'c')).toMatch(/so nothing was sent: no photo and no text\. The on-device model read the menu on this phone\./);
    });
  }
  it('no on-device model: the plain text rules split the text; still nothing is sent', async () => {
    const r = rig({ redact: async () => { throw new Error('x'); }, nano: false });
    const menu = parseMenuJson(await r.dev.readMenu(IMG));
    expect(r.requests).toHaveLength(0); expect(anyImage(r.requests)).toBe(false);
    expect(menu.dishes.length).toBeGreaterThan(0);
    expect(privateReadLine(r.stats.at(-1)!, 'blur_image_text_cloud', 'm', 'c')).toContain('split out on this device by plain rules');
  });
});

describe('B5: the receipt words', () => {
  it('v2: the top line and the detail say the blurred photo was sent twice, once with the recognised text and once alone; v1 says once', async () => {
    const r2 = rig({ second: true }); await r2.dev.readMenu(IMG);
    const last = r2.stats.at(-1)!;
    expect(PHOTO_SENT_TWICE_LINE).toBe('Your menu photo: blurred on this device, then sent twice to the cloud model, once with the recognised text and once alone (details below)');
    expect(privateReadLine(last, 'blur_image_text_cloud', 'm', 'c').startsWith(BLUR_SENT_LINE_TWICE)).toBe(true);
    expect(privateReadLine(last, 'blur_image_text_cloud', 'm', 'c')).not.toContain('sent once');
    expect(privateReadLine(undefined, 'blur_image_text_cloud', 'm', 'c', true)).toContain('sent twice');
    const r1 = rig(); await r1.dev.readMenu(IMG);
    expect(privateReadLine(r1.stats.at(-1)!, 'blur_image_text_cloud', 'm', 'c')).toContain('sent once');
    expect(PHOTO_SENT_ONCE_LINE).toContain('sent once');
  });
  it('the promise is exact', () => {
    expect(BLUR_PROMISE).toBe('Faces and people are blurred on this device before the photo is sent, and text found on them is removed. If the blur cannot run, nothing is sent. The blur can miss a person it does not detect.');
  });
  it('the dish label says the mark is set on this device by fixed rules, and that a cloud recipe and ratings were used when they were', () => {
    expect(SOURCE_LABEL_CLOUD).toBe('Mark set on this device by fixed rules, using the recipe and allergen ratings from the cloud model');
    expect(SOURCE_LABEL_CLOUD_RECORDED).toContain('recorded cloud recipe');
    expect(SOURCE_LABEL_DEVICE).toBe('Mark set on this device by fixed rules, from the menu text and your list');
    expect(SOURCE_LABEL_DEVICE_RECORDED).toContain('recorded read');
    for (const l of [SOURCE_LABEL_CLOUD, SOURCE_LABEL_CLOUD_RECORDED, SOURCE_LABEL_DEVICE, SOURCE_LABEL_DEVICE_RECORDED]) expect(l).not.toMatch(/^Decided/);
  });
});
