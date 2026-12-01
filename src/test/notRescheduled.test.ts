import { describe, expect, it } from "vitest";
import { notRescheduledProblem, notRescheduledSummary, tallyNotRescheduled } from "@/lib/notRescheduled";

describe("closing out a student who is not rescheduled", () => {
  it("refuses to save without a reason category", () => {
    expect(notRescheduledProblem("", "called twice")).toBeTruthy();
    expect(notRescheduledProblem(null, "")).toBeTruthy();
    expect(notRescheduledProblem("made_up", "x")).toBeTruthy();
  });
  it("requires written details when the category is Other", () => {
    expect(notRescheduledProblem("other", "   ")).toBeTruthy();
    expect(notRescheduledProblem("other", "Moved out of state")).toBeNull();
  });
  it("accepts a named category without extra details", () => {
    expect(notRescheduledProblem("refunded", "")).toBeNull();
  });
  it("keeps the category and details in the saved reason", () => {
    expect(notRescheduledSummary("no_response", " 3 calls, no answer ")).toBe(
      "Not rescheduled — Could not reach student: 3 calls, no answer",
    );
    expect(notRescheduledSummary("refunded", "")).toBe("Not rescheduled — Refunded / asked for money back");
  });
  it("counts the main reasons, most common first", () => {
    const tally = tallyNotRescheduled([
      { not_rescheduled_category: "refunded" },
      { not_rescheduled_category: "no_response" },
      { not_rescheduled_category: "refunded" },
    ]);
    expect(tally.map(t => [t.category, t.count])).toEqual([["refunded", 2], ["no_response", 1]]);
  });
});
