// One rule for "this student has been rescheduled", shared by the Bookings filter.
// A student counts when they were moved from one class to another: either the
// registration carries a reschedule time, or the class-move history has a
// class-to-class move for it (some older moves were never time-stamped).

export type RescheduleFields = { id: string; rescheduled_at?: string | null };

export function hasBeenRescheduled(b: RescheduleFields, movedBookingIds?: ReadonlySet<string>): boolean {
  return Boolean(b.rescheduled_at) || Boolean(movedBookingIds?.has(b.id));
}
