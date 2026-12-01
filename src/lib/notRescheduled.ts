// One rule for closing out a student who is waiting to be rescheduled but will
// not be: staff must pick a reason category (so the main reasons can be
// counted) and, for "Other", write what happened. Shared by the Cancellations
// screen, the Bookings student details and the tests.

export const NOT_RESCHEDULED_CATEGORIES = [
  { value: "refunded", label: "Refunded / asked for money back" },
  { value: "no_response", label: "Could not reach student" },
  { value: "no_dates", label: "No class dates work for student" },
  { value: "trained_elsewhere", label: "Trained elsewhere / no longer needs class" },
  { value: "not_interested", label: "Changed mind / no longer interested" },
  { value: "counseled_out", label: "Counseled out / not ready to ride" },
  { value: "other", label: "Other" },
] as const;

export type NotRescheduledCategory = (typeof NOT_RESCHEDULED_CATEGORIES)[number]["value"];

export function notRescheduledLabel(category: string | null | undefined): string {
  return NOT_RESCHEDULED_CATEGORIES.find(c => c.value === category)?.label ?? "No category recorded";
}

/** Returns the problem to show staff, or null when the choice can be saved. */
export function notRescheduledProblem(category: string | null | undefined, details: string | null | undefined): string | null {
  if (!NOT_RESCHEDULED_CATEGORIES.some(c => c.value === category)) {
    return "Choose why this student is not being rescheduled.";
  }
  if (category === "other" && !(details ?? "").trim()) {
    return "Describe the reason when you choose Other.";
  }
  return null;
}

/** The sentence saved on the registration so the reason is readable everywhere. */
export function notRescheduledSummary(category: string, details: string | null | undefined): string {
  const note = (details ?? "").trim();
  const label = notRescheduledLabel(category);
  return note ? `Not rescheduled — ${label}: ${note}` : `Not rescheduled — ${label}`;
}

/** Counts per category, most common first, for tracking the main reasons. */
export function tallyNotRescheduled(rows: { not_rescheduled_category?: string | null }[]): { category: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = NOT_RESCHEDULED_CATEGORIES.some(c => c.value === r.not_rescheduled_category)
      ? (r.not_rescheduled_category as string)
      : "other";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts, ([category, count]) => ({ category, label: notRescheduledLabel(category), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
