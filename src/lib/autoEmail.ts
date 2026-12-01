import { supabase } from "@/integrations/supabase/client";

// The email sender answers "OK" even when it skipped the message (no matching
// template, blocked address, mail service refused it). Staff screens once
// showed "Email sent" for those, so every staff send goes through this check.

/** Plain-language reason an automatic email did NOT go out, or null when it was sent. */
export function autoEmailProblem(data: unknown, error?: unknown): string | null {
  if (error) return "The email service could not be reached. Nothing was sent — please try again.";
  const d = (data ?? {}) as { sent?: boolean; skipped?: boolean; reason?: string; error?: string };
  if (d.sent === true && !d.skipped && !d.error) return null;
  switch (d.reason) {
    case "no_template":
    case "no_matching_template":
      return "Nothing was sent: there is no email set up for this class's course, location and group. Check the class's group name and the Auto Emails screen.";
    case "recipient_suppressed":
      return "Nothing was sent: this address can't receive our emails (it bounced or unsubscribed earlier). Confirm the email address with the student.";
    default:
      return "Nothing was sent: the email service did not accept the message. Please try again in a minute.";
  }
}

/** Sends an automatic email and throws a readable error when it did not go out. */
export function assertAutoEmailSent(data: unknown, error?: unknown): void {
  const problem = autoEmailProblem(data, error);
  if (problem) throw new Error(problem);
}

export async function sendAutoEmail(body: Record<string, unknown>): Promise<void> {
  const { data, error } = await supabase.functions.invoke("send-auto-email", { body });
  assertAutoEmailSent(data, error);
}
