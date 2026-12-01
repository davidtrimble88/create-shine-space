import { describe, it, expect } from "vitest";
import { buildConfirmationRequest } from "../../supabase/functions/_shared/registration-confirmation";

const booking = {
  email: "student@example.com",
  first_name: "Noah",
  last_name: "Allen",
  course: "basic",
  location: "ventura-county",
  location_label: "Ventura County — Somis",
  schedule_date: "2026-12-04",
  fee: "$395",
  guardian_email: null,
};
const schedule = { group_name: "Group A", schedule: "Fri 6:00pm–9:00pm, Sat 6:45am–5:00pm", price: "$395" };

describe("server-sent registration confirmation", () => {
  it("is addressed to the student with real class dates", () => {
    const r = buildConfirmationRequest(booking, schedule);
    expect(r.trigger_event).toBe("registration_confirmation");
    expect(r.recipientEmail).toBe("student@example.com");
    expect(r.variables.course).toBe("Motorcyclist Training Course");
    expect(r.variables.scheduleDate).toBe("Friday, December 4, 2026");
    expect(r.variables.schedule).toBe("Fri, Dec 4, 2026 — 6:00pm–9:00pm\nSat, Dec 5, 2026 — 6:45am–5:00pm");
    expect(r.groupName).toBe("Group A");
  });

  it("copies a minor's guardian and uses the 1-Day Premier template", () => {
    const r = buildConfirmationRequest({ ...booking, guardian_email: "Parent@Example.com", rider_track: "1dpc" }, schedule);
    expect(r.additionalRecipients).toEqual(["Parent@Example.com"]);
    expect(r.course).toBe("1dpc");
  });
});
