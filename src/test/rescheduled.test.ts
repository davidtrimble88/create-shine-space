import { describe, expect, it } from "vitest";
import { hasBeenRescheduled } from "@/lib/rescheduled";

describe("rescheduled students filter", () => {
  it("includes a student stamped as rescheduled", () => {
    expect(hasBeenRescheduled({ id: "a", rescheduled_at: "2026-12-01T18:55:41Z" })).toBe(true);
  });
  it("includes a student whose class-to-class move is only in the move history", () => {
    expect(hasBeenRescheduled({ id: "b", rescheduled_at: null }, new Set(["b"]))).toBe(true);
  });
  it("leaves out a student who was never moved", () => {
    expect(hasBeenRescheduled({ id: "c", rescheduled_at: null }, new Set(["b"]))).toBe(false);
    expect(hasBeenRescheduled({ id: "c" })).toBe(false);
  });
});
