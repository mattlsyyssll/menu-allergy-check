// Display only: one line per allergen on a dish card, the other reasons for the same allergen folded under it.
// It never changes a mark. Before this, a dish like Pad Thai showed the same allergen three times
// (menu hint, recipe lookup, essential ingredient), which read as noise to a parent.
import type { Finding, FindingKind } from './core/core';

// Strongest first: an Avoid-level reason before an Ask-level one; then printed on the menu, the typical recipe, the lookup's rating, a hint word.
const MARK_RANK: Record<string, number> = { avoid: 0, ask: 1, no_listed: 2 };
const RANK: Record<FindingKind, number> = { listed: 0, typical: 1, rated: 2, variable: 3, hidden: 4, untranslated: 5, unplaced: 6, placed: 7 };

// Same level and kind: a plain statement ("Fish: ...") reads better than a hint ("Fish may be hidden: ...").
const hint = (f: Finding) => (/ may be hidden: /.test(f.reason) ? 1 : 0);

export interface ReasonGroup { allergen: string; main: string; more: string[] }

export function groupReasons(findings: Finding[]): ReasonGroup[] {
  const groups: { key: string; allergen: string; items: { f: Finding; i: number }[] }[] = [];
  findings.forEach((f, i) => {
    const key = f.allergen ? 'a:' + f.allergen : 'x:' + i; // findings with no allergen stay on their own line
    let g = groups.find((x) => x.key === key);
    if (!g) { g = { key, allergen: f.allergen, items: [] }; groups.push(g); }
    g.items.push({ f, i });
  });
  return groups.map((g) => {
    const sorted = [...g.items].sort((a, b) => (MARK_RANK[a.f.mark] ?? 9) - (MARK_RANK[b.f.mark] ?? 9) || (RANK[a.f.kind] ?? 9) - (RANK[b.f.kind] ?? 9) || hint(a.f) - hint(b.f) || a.i - b.i);
    const seen = new Set<string>();
    const lines = sorted.map((x) => x.f.reason).filter((r) => (seen.has(r) ? false : (seen.add(r), true)));
    return { allergen: g.allergen, main: lines[0], more: lines.slice(1) };
  });
}
