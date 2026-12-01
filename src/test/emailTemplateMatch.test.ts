import { describe, expect, it } from "vitest";
import { pickTemplate } from "../../supabase/functions/_shared/email-template-match";

const templates = [
  { id: "ventura-a", match_course: "basic", match_location: "ventura-county", match_group: "Group A" },
  { id: "ventura-b", match_course: "basic", match_location: "ventura-county", match_group: "Group B" },
  { id: "hesperia", match_course: "basic", match_location: "high-desert-hesperia", match_group: null },
  { id: "intermediate", match_course: "intermediate", match_location: null, match_group: null },
];

describe("confirmation email template choice", () => {
  it("still finds the Group B email when the class group was saved with a stray space", () => {
    expect(pickTemplate(templates, { course: "basic", location: "ventura-county", groupName: "Group B " })?.id).toBe("ventura-b");
  });
  it("ignores capitalisation in the group name", () => {
    expect(pickTemplate(templates, { course: "basic", location: "ventura-county", groupName: "group a" })?.id).toBe("ventura-a");
  });
  it("keeps the two Ventura groups apart", () => {
    expect(pickTemplate(templates, { course: "basic", location: "ventura-county", groupName: "Group A" })?.id).toBe("ventura-a");
  });
  it("uses the location email whatever the group is", () => {
    expect(pickTemplate(templates, { course: "basic", location: "high-desert-hesperia", groupName: "HD" })?.id).toBe("hesperia");
  });
  it("finds nothing for a Ventura class with an unknown group", () => {
    expect(pickTemplate(templates, { course: "basic", location: "ventura-county", groupName: "Group C" })).toBeNull();
  });
});
