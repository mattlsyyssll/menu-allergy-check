// Results belong to the photo and the allergy list they were made from (owner review B4).
// A change to either, or the start of a new run, makes the results on screen stale: the screen clears them and a
// run that is still going stops writing to the screen. Pure logic, tested in tests/binding.test.ts.

import type { AllergyList } from './core/core';

/** Same list in any order and case gives the same key. */
export function listKey(list: AllergyList): string {
  const a = [...list.allergens].sort();
  const c = list.custom.map((s) => s.trim().toLowerCase()).filter(Boolean).sort();
  return JSON.stringify([a, c]);
}

export class ResultBinding {
  private runId = 0;
  private bound: { list: string; image: string } | null = null;

  /** A new run starts: older runs and older results are stale from now on. Returns the id of this run. */
  begin(list: AllergyList, image: string): number {
    this.runId++;
    this.bound = { list: listKey(list), image };
    return this.runId;
  }

  /** True while the screen may still show this run's results for exactly this list and photo. */
  accepts(id: number, list: AllergyList, image: string): boolean {
    return this.bound !== null && id === this.runId && this.bound.list === listKey(list) && this.bound.image === image;
  }

  /** True when results exist and were made from a different list or photo than the ones given. */
  isStale(list: AllergyList, image: string): boolean {
    return this.bound !== null && (this.bound.list !== listKey(list) || this.bound.image !== image);
  }

  /** Forget the results; a run still going is no longer accepted. */
  invalidate(): void {
    this.runId++;
    this.bound = null;
  }

  get hasResults(): boolean { return this.bound !== null; }
}
