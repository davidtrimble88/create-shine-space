// Picks which automatic email template a send uses. Class group, location and
// course names are compared ignoring case and stray spaces, because a class
// saved as "Group B " once matched no template and its emails were silently
// skipped.

export type MatchableTemplate = {
  match_location?: string | null;
  match_group?: string | null;
  match_course?: string | null;
};
export type TemplateTarget = { location?: string | null; groupName?: string | null; course?: string | null };

export const normalizeMatchValue = (v: unknown): string =>
  String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Most specific enabled template for the class, or null when none fits. */
export function pickTemplate<T extends MatchableTemplate>(candidates: T[], target: TemplateTarget): T | null {
  const same = (rule: string | null | undefined, value: string | null | undefined) =>
    !normalizeMatchValue(rule) || normalizeMatchValue(rule) === normalizeMatchValue(value);
  const has = (rule: string | null | undefined) => normalizeMatchValue(rule) !== "";
  let best: T | null = null;
  let bestScore = -1;
  for (const t of candidates) {
    if (!same(t.match_location, target.location) || !same(t.match_group, target.groupName) || !same(t.match_course, target.course)) continue;
    const score = (has(t.match_course) ? 4 : 0) + (has(t.match_location) ? 2 : 0) + (has(t.match_group) ? 1 : 0);
    if (score > bestScore) { best = t; bestScore = score; }
  }
  return best;
}
