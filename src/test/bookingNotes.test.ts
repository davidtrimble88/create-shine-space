import { describe, expect, it } from "vitest";
import { BOOKING_NOTE_MAX_LENGTH, bookingNoteProblem } from "@/lib/bookingNotes";

describe("adding a note to a registration", () => {
  it("refuses an empty or spaces-only note", () => {
    expect(bookingNoteProblem("")).toBeTruthy();
    expect(bookingNoteProblem("   \n ")).toBeTruthy();
    expect(bookingNoteProblem(null)).toBeTruthy();
  });
  it("accepts a written note", () => {
    expect(bookingNoteProblem("Called 12/2, left voicemail")).toBeNull();
  });
  it("refuses a note longer than the saved limit", () => {
    expect(bookingNoteProblem("a".repeat(BOOKING_NOTE_MAX_LENGTH))).toBeNull();
    expect(bookingNoteProblem("a".repeat(BOOKING_NOTE_MAX_LENGTH + 1))).toBeTruthy();
  });
});
