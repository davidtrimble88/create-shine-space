import { describe, it, expect } from "vitest";
import {
  otherPaymentProblem,
  looksLikeRegistration,
  REGISTRATION_CATEGORY,
  REGISTRATION_REDIRECT_MESSAGE,
} from "../../supabase/functions/_shared/other-payment-rules";

const ok = {
  category: "Expedited shipping",
  purpose: "Overnight shipping of completion card",
  payerName: "Jane Rider",
  amountCents: 3500,
  method: "card" as const,
};

describe("other payment rules", () => {
  it("allows an expedited shipping payment", () => {
    expect(otherPaymentProblem(ok)).toBeNull();
  });

  it("requires what the payment is for", () => {
    expect(otherPaymentProblem({ ...ok, purpose: "" })).toBe("Describe what the payment is for.");
    expect(otherPaymentProblem({ ...ok, category: "" })).toBe("Pick what the payment is for.");
  });

  it("sends registration payments to the registration process (category)", () => {
    expect(otherPaymentProblem({ ...ok, category: REGISTRATION_CATEGORY })).toBe(REGISTRATION_REDIRECT_MESSAGE);
  });

  it("sends registration payments to the registration process (description)", () => {
    expect(otherPaymentProblem({ ...ok, category: "Other", purpose: "Registration for Dec 5 class" })).toBe(REGISTRATION_REDIRECT_MESSAGE);
    expect(looksLikeRegistration("paying for the class on Saturday")).toBe(true);
    expect(looksLikeRegistration("retest fee")).toBe(true);
    expect(looksLikeRegistration("Overnight shipping of completion card")).toBe(false);
  });

  it("requires a check number for checks and a positive amount", () => {
    expect(otherPaymentProblem({ ...ok, method: "check" })).toBe("Enter the check number.");
    expect(otherPaymentProblem({ ...ok, method: "check", checkNumber: "1042" })).toBeNull();
    expect(otherPaymentProblem({ ...ok, amountCents: 0 })).toBe("Enter an amount above $0.");
  });
});
