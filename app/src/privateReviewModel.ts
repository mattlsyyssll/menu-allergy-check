// W7: the on-device model for the private review. It calls the browser's built-in LanguageModel API directly (the same API that
// Firebase AI Logic hybrid inference uses on the device), and NOT the Firebase SDK: the SDK builds a cloud request when the
// browser has no on-device model (see the header of src/ai.ts), so this review keeps the allergy list off every network path by
// construction. No model ready = no review, silently, with the reason shown in the receipt.
import type { ReviewModel } from './privateReview';

const OPTIONS = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};
interface Session { prompt(text: string, o?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>; destroy?(): void }
interface LanguageModelApi { availability(o?: unknown): Promise<string>; create(o?: unknown): Promise<Session> }
const api = () => (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;

/** The model when Gemini Nano reports "available" (a download is never started by the review); otherwise null and the reason. */
export async function getOnDeviceReviewModel(): Promise<{ model: ReviewModel | null; note: string }> {
  const LM = api();
  if (!LM) return { model: null, note: 'this browser has no built-in model API' };
  let status: string;
  try { status = await LM.availability(OPTIONS); } catch { return { model: null, note: 'the browser could not report its status' }; }
  if (status !== 'available') return { model: null, note: `status: ${status}` };
  return {
    note: 'available',
    model: {
      async prompt(text, schema, { signal }) {
        const session = await LM.create({ ...OPTIONS, signal });
        try { return await session.prompt(text, { responseConstraint: schema, signal }); } finally { try { session.destroy?.(); } catch { /* ignore */ } }
      },
    },
  };
}
