import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { autoEmailProblem } from "@/lib/autoEmail";

describe("staff are told when an automatic email did not go out", () => {
  it("reports nothing wrong for a sent email", () => {
    expect(autoEmailProblem({ sent: true, cc: "office" })).toBeNull();
  });
  it("flags a send skipped because no template matched the class", () => {
    expect(autoEmailProblem({ skipped: true, reason: "no_matching_template" })).toMatch(/Nothing was sent/);
  });
  it("flags a blocked address", () => {
    expect(autoEmailProblem({ skipped: true, reason: "recipient_suppressed" })).toMatch(/can't receive/);
  });
  it("flags a refused or failed send", () => {
    expect(autoEmailProblem({ skipped: true, reason: "email_infra_not_configured" })).toMatch(/Nothing was sent/);
    expect(autoEmailProblem(null, new Error("network"))).toMatch(/Nothing was sent/);
    expect(autoEmailProblem({})).toMatch(/Nothing was sent/);
  });
});
