// The four steps a parent takes: list, photo, result, ask the waiter.
// Pure logic (no DOM) so it can be tested. main.ts shows one step at a time from this.

export type StepId = 1 | 2 | 3 | 4;

export interface StepInfo { id: StepId; short: string; title: string; }

export const STEPS: StepInfo[] = [
  { id: 1, short: 'List', title: "Your child's allergy list" },
  { id: 2, short: 'Photo', title: 'Menu photo' },
  { id: 3, short: 'Result', title: 'Dishes' },
  { id: 4, short: 'Waiter', title: 'Ask the waiter' },
];

export interface StepContext {
  hasList: boolean;   // the active child has at least one allergen saved
  hasResults: boolean; // dishes are on screen (a live run or the recording)
}

/** A step can be opened when what it needs exists. Step 4 also opens from the list alone: the card needs no menu. */
export function canEnter(step: StepId, ctx: StepContext): boolean {
  if (step === 1) return true;
  if (step === 2) return ctx.hasList;
  if (step === 3) return ctx.hasResults;
  return ctx.hasList;
}

export function nextStep(step: StepId, ctx: StepContext): StepId {
  for (let s = step + 1; s <= 4; s++) if (canEnter(s as StepId, ctx)) return s as StepId;
  return step;
}

export function prevStep(step: StepId): StepId {
  return (step > 1 ? step - 1 : 1) as StepId;
}

/** "Step 2 of 4: Menu photo" */
export function progressLabel(step: StepId): string {
  const s = STEPS.find((x) => x.id === step)!;
  return `Step ${step} of ${STEPS.length}: ${s.title}`;
}

/** Share of the bar that is full, 25 / 50 / 75 / 100. */
export function progressPercent(step: StepId): number {
  return step * (100 / STEPS.length);
}
