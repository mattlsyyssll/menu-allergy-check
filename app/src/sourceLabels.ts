// OR23 (B5): what the small label under each dish means, in the words shown. Checked against the code:
//  - the mark (Avoid / Ask the kitchen / No listed allergen found) is ALWAYS computed on this device by fixed rules (src/core/core.ts: applyRecipe, applyRatings, checkListed, checkHidden, mergeMarks);
//  - source 'cloud' = the deciding finding used a recipe, and the allergen ratings (usually / often / rarely / unknown), that the cloud model returned for the dish name. The cloud model makes those ratings; the device rules turn them into the mark.
//  - source 'device' = the deciding finding came from the menu text and the allergy list on this device (or from the on-device model when the cloud could not be reached).
export const SOURCE_LABEL_CLOUD = 'Mark set on this device by fixed rules, using the recipe and allergen ratings from the cloud model';
export const SOURCE_LABEL_CLOUD_RECORDED = 'Mark set on this device by fixed rules, using the recorded cloud recipe and ratings';
export const SOURCE_LABEL_DEVICE = 'Mark set on this device by fixed rules, from the menu text and your list';
export const SOURCE_LABEL_DEVICE_RECORDED = 'Mark set on this device by fixed rules, from the recorded read';

// W4: where the recipe behind a dish's mark came from. The mark is always set on this device, by the same fixed rules, whatever the source.
//  - 'pack'   the compiled rule pack that ships with the app (public/rules/pack-v1.json): nothing was sent for this dish;
//  - 'cache'  a recipe saved on this device from an earlier lookup: nothing was sent for this dish;
//  - 'shared' the shared public table (Cloud Firestore): the normalised dish name was asked of the table; the recipe raised a mark;
//  - 'cloud'  the dish name was sent to the cloud model in this run;
//  - 'device' the cloud could not be reached and the on-device model answered.
export type RecipeSourceKey = 'pack' | 'cache' | 'shared' | 'cloud' | 'device';
export const RECIPE_SOURCE_LABEL: Record<RecipeSourceKey, string> = {
  pack: 'compiled rule pack',
  cache: 'saved on this device',
  shared: 'shared public table',
  cloud: 'looked up now',
  device: 'looked up now by the on-device model',
};
export function recipeSourceLabel(from: RecipeSourceKey | undefined): string { return from ? RECIPE_SOURCE_LABEL[from] : ''; }

/** What the recipe step did, in the receipt's words ("What left this device"). Counts only; no dish name. */
export function recipeStepLines(st: { fromCache: number; fromPack?: number; fromShared?: number; sharedAsked?: number; sharedWritten?: number; lookedUp: number }): string[] {
  const n = (k: number, what: string) => `${k} dish${k === 1 ? '' : 'es'} ${what}`;
  const out: string[] = [];
  if (st.fromPack) out.push(`${n(st.fromPack, 'from the compiled rule pack on this device (names not sent)')}.`);
  if (st.fromCache) out.push(`${n(st.fromCache, 'from the cache on this device (names not sent)')}.`);
  if (st.sharedAsked) out.push(`${st.sharedAsked} dish name${st.sharedAsked === 1 ? '' : 's'} asked of the shared public table (only the name, no list)${st.fromShared ? `; ${st.fromShared} gave a recipe that raised a mark` : ''}.`);
  if (st.sharedWritten) out.push(`${st.sharedWritten} new dish recipe${st.sharedWritten === 1 ? '' : 's'} added to the shared public table (dish name and public recipe only).`);
  return out;
}
