// A card is only charged when the class still has a seat for the student.
// A full class once took two payments that could not be saved as a registration.

export interface SeatFlags {
  schedule_id?: string | null;
  archived?: boolean | null;
  dropped?: boolean | null;
  is_retest?: boolean | null;
  pending_payment?: boolean | null;
}

/** Mirrors the database rule for which registrations hold a seat. */
export function bookingTakesSeat(b: SeatFlags | null | undefined): boolean {
  return !!b && !!b.schedule_id && !b.archived && !b.dropped && !b.is_retest && !b.pending_payment;
}

/** True when a class with a seat limit has no seat left. No limit = never full here. */
export function classIsFull(totalSeats: number | null | undefined, seatsTaken: number): boolean {
  return totalSeats != null && seatsTaken >= totalSeats;
}

/** Whether paying would newly take a seat, so the seat count must be checked first. */
export function paymentNeedsFreeSeat(
  scheduleId: string,
  existing: (SeatFlags & { overbook_override?: boolean | null }) | null | undefined,
  payloadIsRetest: boolean,
): boolean {
  if (existing) {
    if (existing.overbook_override) return false;
    if (existing.is_retest) return false;
    if (bookingTakesSeat(existing) && existing.schedule_id === scheduleId) return false;
    return true;
  }
  return !payloadIsRetest;
}

export const CLASS_FULL_MESSAGE =
  "This class is now full, so your card was NOT charged. Please choose another date or contact us.";
