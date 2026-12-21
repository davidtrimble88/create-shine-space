// Decides which sign-up attempts the Registration Issues screen must show.
// An attempt where the card was charged but no registration was saved is
// always shown, even if the student later got a registration another way,
// because the money still has to be matched up or refunded.

export interface AttemptLike {
  status?: string | null;
  stage?: string | null;
  error_message?: string | null;
  booking_id?: string | null;
  email?: string | null;
  resolved?: boolean | null;
}

export function chargedWithoutRegistration(a: AttemptLike): boolean {
  if (a.status === "completed") return false;
  return a.stage === "payment_booking" || /payment (succeeded|captured)/i.test(a.error_message ?? "");
}

export function showOnRegistrationIssues(
  a: AttemptLike,
  existingBookingIds: Set<string>,
  bookedEmails: Set<string>,
): boolean {
  if (chargedWithoutRegistration(a)) return true;
  // Anyone who ended up with a real booking isn't a lost registration.
  if (a.booking_id && existingBookingIds.has(a.booking_id)) return false;
  return !bookedEmails.has(String(a.email ?? "").trim().toLowerCase());
}
