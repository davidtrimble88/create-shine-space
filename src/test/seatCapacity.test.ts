import { describe, expect, it } from "vitest";
import { bookingTakesSeat, classIsFull, paymentNeedsFreeSeat } from "../../supabase/functions/_shared/seat-capacity";
import { chargedWithoutRegistration, showOnRegistrationIssues } from "@/lib/registrationIssues";

describe("a card is not charged for a full class", () => {
  it("treats 12 of 12 seats as full and 11 of 12 as open", () => {
    expect(classIsFull(12, 12)).toBe(true);
    expect(classIsFull(12, 11)).toBe(false);
    expect(classIsFull(null, 40)).toBe(false);
  });
  it("needs a free seat for a new sign-up and for a cash hold being paid", () => {
    expect(paymentNeedsFreeSeat("s1", null, false)).toBe(true);
    expect(paymentNeedsFreeSeat("s1", { schedule_id: "s1", pending_payment: true }, false)).toBe(true);
  });
  it("does not need one for a student already seated, a retest or an approved overbook", () => {
    expect(paymentNeedsFreeSeat("s1", { schedule_id: "s1" }, false)).toBe(false);
    expect(paymentNeedsFreeSeat("s1", null, true)).toBe(false);
    expect(paymentNeedsFreeSeat("s1", { schedule_id: "s1", pending_payment: true, overbook_override: true }, false)).toBe(false);
  });
  it("does not count cash holds, dropped or archived students as seated", () => {
    expect(bookingTakesSeat({ schedule_id: "s1", pending_payment: true })).toBe(false);
    expect(bookingTakesSeat({ schedule_id: "s1", dropped: true })).toBe(false);
    expect(bookingTakesSeat({ schedule_id: "s1" })).toBe(true);
  });
});

describe("Registration Issues list", () => {
  const charged = {
    status: "payment_failed", stage: "payment_booking", booking_id: "gone", email: "a@b.com",
    error_message: "Payment succeeded but booking could not be saved. Reference: X",
  };
  it("always shows a charge with no registration, even when the student has another booking", () => {
    expect(chargedWithoutRegistration(charged)).toBe(true);
    expect(showOnRegistrationIssues(charged, new Set(), new Set(["a@b.com"]))).toBe(true);
    expect(showOnRegistrationIssues(
      { status: "abandoned", stage: "payment", email: "a@b.com", booking_id: "gone",
        error_message: "Customer cancelled at the payment step (last error: Payment succeeded but booking could not be saved.)" },
      new Set(), new Set(["a@b.com"]))).toBe(true);
  });
  it("shows a failed attempt whose booking was never saved, and hides one that became a booking", () => {
    const declined = { status: "payment_failed", stage: "payment_processor", booking_id: "b1", email: "x@y.com", error_message: "Card declined" };
    expect(showOnRegistrationIssues(declined, new Set(), new Set())).toBe(true);
    expect(showOnRegistrationIssues(declined, new Set(["b1"]), new Set())).toBe(false);
    expect(showOnRegistrationIssues(declined, new Set(), new Set(["x@y.com"]))).toBe(false);
  });
});
