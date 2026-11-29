import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { recorded, recordedEngines, recordedSteps } from '../src/recorded';
import { runCheck } from '../src/pipeline';
import { buildCloudPayload, parseRecipesJson, unspecifiedOilFinding } from '../src/core/core';

describe('recorded sample route', () => {
  it('replays through the real pipeline with no model: 12 dishes, both sources, labels computed now', async () => {
    const { device, cloud } = recordedEngines();
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: recorded.list, device, cloud, recipeBatchSize: 60 });
    expect(s.stage).toBe('done');
    expect(s.dishes).toHaveLength(12);
    expect(s.language).toBe('zh');
    expect(s.dishes.some((d) => d.decision?.source === 'cloud')).toBe(true);
    expect(s.dishes.some((d) => d.decision?.source === 'device')).toBe(true);
    expect(s.cloudLog).toHaveLength(1);
    expect(s.cloudLog[0].outcome).toBe('answered');
  });

  it('the cloud text of today\'s code equals the recorded cloud text (nothing drifted)', async () => {
    const { device, cloud } = recordedEngines();
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: recorded.list, device, cloud, recipeBatchSize: 60 });
    expect(s.cloudLog[0].prompt).toBe(recorded.cloudPrompt);
    const dishes = JSON.parse(recorded.deviceRead).dishes as { name: string; nameEnglish: string }[];
    expect(buildCloudPayload(dishes).prompt).toBe(recorded.cloudPrompt);
  });

  it('labels equal the labels the real build-9 run produced (kit/runs/saved/app-final5.json, profile A)', async () => {
    const { device, cloud } = recordedEngines();
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: recorded.list, device, cloud, recipeBatchSize: 60 });
    const saved = JSON.parse(readFileSync(new URL('../../kit/runs/saved/app-final5.json', import.meta.url), 'utf8')).cases.M56.profiles['PROFILE-A'] as { dish: string; label: string }[];
    const label: Record<string, string> = { avoid: 'Avoid', ask: 'Ask the kitchen', no_listed: 'No listed allergen found' };
    // W4 (peanut root fix, on purpose): the real build-9 run is the baseline; a dish whose recorded recipe lists an unnamed cooking oil
    // ("vegetable oil") was "No listed allergen found" then and is "Ask the kitchen" now for this peanut list. Nothing else may differ.
    const oiled = new Set(parseRecipesJson(recorded.cloudReply).filter((r) => unspecifiedOilFinding(r, recorded.list, 'cloud').length).map((r) => r.name));
    const expected = saved.map((x) => [x.dish, x.label === 'No listed allergen found' && oiled.has(x.dish) ? 'Ask the kitchen' : x.label]);
    expect(s.dishes.map((d) => [d.dish.name, label[d.decision!.mark]])).toEqual(expected);
    expect(expected.filter((e, i) => e[1] !== saved[i].label)).toHaveLength(2);
  });

  it('the recorded image file exists and the steps name the source of each step', () => {
    expect(readFileSync(new URL('../public' + recorded.image, import.meta.url)).length).toBeGreaterThan(10000);
    const steps = recordedSteps();
    expect(steps).toHaveLength(3);
    expect(steps[0].source).toMatch(/on the device/);
    expect(steps[1].source).toMatch(/in the cloud/);
    expect(steps[2].source).toMatch(/live/);
  });
});

describe('retry accounting (one lookup, retried once if needed)', () => {
  it('a first cloud attempt that fails and a retry that answers give two log entries', async () => {
    const { device } = recordedEngines();
    let n = 0;
    const cloud = { async recipes() { n++; if (n === 1) throw new Error('first fail'); return recorded.cloudReply; } };
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: recorded.list, device, cloud, recipeBatchSize: 60 });
    expect(s.cloudLog.map((e) => [e.attempt, e.outcome])).toEqual([[1, 'failed'], [2, 'answered']]);
    expect(s.cloudLog[0].error).toBe('first fail');
    expect(s.warnings.join(' ')).not.toMatch(/cloud recipe step failed/);
  });
  it('a timed-out first attempt is closed as failed', async () => {
    const { device } = recordedEngines();
    let n = 0;
    const cloud = { recipes: () => (++n === 1 ? new Promise<string>(() => {}) : Promise.resolve(recorded.cloudReply)) };
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: recorded.list, device, cloud, cloudTimeoutMs: 30, recipeBatchSize: 60 });
    expect(s.cloudLog.map((e) => [e.attempt, e.outcome])).toEqual([[1, 'failed'], [2, 'answered']]);
    expect(s.cloudLog[0].error).toMatch(/timed out/);
  });
  it('two failures give two failed entries', async () => {
    const { device } = recordedEngines();
    const cloud = { async recipes(): Promise<string> { throw new Error('down'); } };
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: recorded.list, device, cloud, recipeBatchSize: 60 });
    expect(s.cloudLog.map((e) => [e.attempt, e.outcome])).toEqual([[1, 'failed'], [2, 'failed']]);
  });
});

describe('second recording: a real photograph (OR4)', () => {
  it('replays through the real pipeline with no model; labels equal the saved real-photo run (R12, list D)', async () => {
    const { recordedReal } = await import('../src/recorded');
    const { device, cloud } = recordedEngines(recordedReal);
    const s = await runCheck({ imageDataUrl: 'data:image/jpeg;base64,AAAA', list: recordedReal.list, device, cloud, recipeBatchSize: 60 });
    expect(s.stage).toBe('done');
    expect(s.cloudLog[0].prompt).toBe(recordedReal.cloudPrompt);
    const saved = JSON.parse(readFileSync(new URL('../../kit/runs/saved/real-photos-build9c.json', import.meta.url), 'utf8')).cases.R12.profiles['PROFILE-D'] as { dish: string; label: string }[];
    const label: Record<string, string> = { avoid: 'Avoid', ask: 'Ask the kitchen', no_listed: 'No listed allergen found' };
    expect(s.dishes.map((d) => [d.dish.name, label[d.decision!.mark]])).toEqual(saved.map((x) => [x.dish, x.label]));
  });
  it('is labelled as a real photo with its author and licence, and the image file exists', async () => {
    const { recordedReal } = await import('../src/recorded');
    expect(recordedReal.imageNote).toMatch(/Real photo/);
    expect(recordedReal.imageNote).toMatch(/Андрей Романенко/);
    expect(recordedReal.imageNote).toMatch(/CC BY-SA 4\.0/);
    expect(readFileSync(new URL('../public' + recordedReal.image, import.meta.url)).length).toBeGreaterThan(10000);
    expect(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).toContain('recordedRealBtn');
  });
});
