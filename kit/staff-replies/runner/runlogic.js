// The measurement loop, free of the page: used by run.js (browser) and ../tools/dryrun.mjs (Node, fake model).
// `api` = { readStaffReply, STAFF_CALL_MS } from staffReader.bundle.js (the app's own code). One request per case, one at a time.
export async function runCases({ cases, api, model, onProgress, warmup = true, callMs }) {
  const out = { settings: { callMs: callMs ?? api.STAFF_CALL_MS, perCase: 'one request, fresh session' }, warmup: null, cases: [] };
  let last = { prompt: '', reply: '' };
  // The same model object, remembering the last prompt and reply so each case can keep the exact text sent and received.
  const rec = { async prompt(text, schema, o) { last = { prompt: text, reply: '' }; const r = await model.prompt(text, schema, o); last.reply = String(r); return r; } };
  if (warmup) {
    const t0 = Date.now();
    try {
      const ctl = new AbortController();
      const r = await model.prompt('Reply with JSON only: {"answer":"unclear","quote":""}', { type: 'object', properties: { answer: { type: 'string' }, quote: { type: 'string' } }, required: ['answer', 'quote'] }, { signal: ctl.signal });
      out.warmup = { ok: true, ms: Date.now() - t0, reply: String(r).slice(0, 200) };
    } catch (e) { out.warmup = { ok: false, ms: Date.now() - t0, error: String(e && e.message || e) }; }
  }
  let n = 0;
  for (const c of cases) {
    const ctx = { dish: c.dish, topicLabel: c.topicLabel, allergen: c.allergen };
    last = { prompt: '', reply: '' };
    const r = await api.readStaffReply(rec, ctx, c.staff, { callMs: out.settings.callMs });
    const row = { id: c.id, lang: c.lang, ok: r.ok, ms: r.ms, prompt: last.prompt, reply: last.reply };
    if (r.ok) row.suggestion = r.suggestion; else row.error = r.error;
    out.cases.push(row);
    n++;
    onProgress && onProgress({ done: n, total: cases.length, last: row });
  }
  return out;
}
