// The "recorded sample" route (owner review: judge access without Gemini Nano).
// It replays ONE stored real run: the menu image, the exact text Gemini Nano returned on the device, the exact text
// the cloud model returned, both from the real run of 2026-11-15 (build 9, held-out set 5, menu M56).
// The labels are NOT stored: they are computed now, on this device, by the same rule code as a live run,
// from those two stored answers. Nothing is sent anywhere, and no model is needed.

import recording from './recorded/m56.json';
import recordingReal from './recorded/r12.json';
import type { AllergyList } from './core/core';
import type { CloudEngine, DeviceEngine } from './pipeline';

export interface RecordedRun {
  id: string;
  title: string;
  image: string;
  imageNote: string;
  recordedAt: string;
  build: string;
  runSeconds: number;
  deviceModel: string;
  cloudModel: string;
  listName: string;
  list: AllergyList;
  deviceRead: string;
  cloudPrompt: string;
  cloudReply: string;
}

export const recorded = recording as unknown as RecordedRun;

/**
 * Second recording (OR4): a REAL photograph (kit photo R12, CC BY-SA 4.0, Wikimedia Commons) read by the device in the 14-photo real-photo run of
 * build 9c. The first recording (above) is a rendered test menu; this one is labelled as a real photo in its image note.
 */
export const recordedReal = recordingReal as unknown as RecordedRun;


/** Engines that return the stored answers. The cloud engine receives the normal cloud payload (dish names only). */
export function recordedEngines(rec: RecordedRun = recorded): { device: DeviceEngine; cloud: CloudEngine } {
  return {
    device: { async readMenu() { return rec.deviceRead; } },
    cloud: { async recipes() { return rec.cloudReply; } },
  };
}

/** Plain-words description of where each step of the recording came from. */
export function recordedSteps(rec: RecordedRun = recorded): { step: string; source: string }[] {
  const when = rec.recordedAt.slice(0, 10);
  return [
    { step: '1. Read the menu photo', source: `on the device: ${rec.deviceModel}. Recorded ${when}, ${rec.build}. The whole real run took ${Math.round(rec.runSeconds)} s.` },
    { step: '2. Look up typical recipes', source: `in the cloud: ${rec.cloudModel}, dish names only. Recorded in the same real run.` },
    { step: '3. Mark every dish', source: 'on this device, now, by the app\'s own rules, from the two recorded answers above. This step is live, not recorded.' },
  ];
}
