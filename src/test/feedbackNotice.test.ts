import { describe, expect, it } from "vitest";
import { FEEDBACK_NOTICE_KEY, shouldShowFeedbackNotice } from "@/lib/feedbackNotice";

describe("one-time feedback notice", () => {
  it("shows for a person who has not acknowledged the notice", () => {
    expect(shouldShowFeedbackNotice(undefined)).toBe(true);
    expect(shouldShowFeedbackNotice({})).toBe(true);
  });

  it("does not show again after either button records acknowledgement", () => {
    expect(shouldShowFeedbackNotice({ [FEEDBACK_NOTICE_KEY]: true })).toBe(false);
  });

  it("keeps acknowledgement separate for each person", () => {
    expect(shouldShowFeedbackNotice({ [FEEDBACK_NOTICE_KEY]: true })).toBe(false);
    expect(shouldShowFeedbackNotice({ unrelated_preference: true })).toBe(true);
  });
});