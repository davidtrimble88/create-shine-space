// One rule for the staff notes log on a registration (call attempts, follow-ups):
// a note must say something and fit the saved size. Shared by the notes box and the tests.

export const BOOKING_NOTE_MAX_LENGTH = 2000;

/** Returns the problem to show staff, or null when the note can be saved. */
export function bookingNoteProblem(text: string | null | undefined): string | null {
  const body = (text ?? "").trim();
  if (!body) return "Write the note before adding it.";
  if (body.length > BOOKING_NOTE_MAX_LENGTH) {
    return `Notes can be up to ${BOOKING_NOTE_MAX_LENGTH} characters. Split this into more than one note.`;
  }
  return null;
}
