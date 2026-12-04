// Sends the student's registration confirmation from the SERVER right after a
// paid registration is saved. The browser used to send it after payment, so a
// closed tab or dropped connection meant the student never got the email.

const COURSE_LABELS: Record<string, string> = {
  basic: "Motorcyclist Training Course",
  intermediate: "Intermediate Course",
  advanced: "Advanced Riding Clinic",
};

export const formatScheduleDate = (iso: string | null | undefined): string => {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return d.toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  });
};

// "Sat 6:45am–5:00pm, Sun 6:45am–5:00pm" -> dated lines.
export const expandScheduleDetailWithDates = (
  detail: string | null | undefined,
  startIso: string | null | undefined,
): string => {
  if (!detail) return "";
  if (!startIso) return detail;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(startIso);
  if (!m) return detail;
  const dowMap: Record<string, number> = {
    sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6,
  };
  const start = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  const startDow = start.getUTCDay();
  const out: string[] = [];
  for (const part of detail.split(/\s*,\s*/).filter(Boolean)) {
    const mm = /^([A-Za-z]+)\s+(.*)$/.exec(part.trim());
    if (!mm) { out.push(part); continue; }
    const dow = dowMap[mm[1].toLowerCase()];
    if (dow === undefined) { out.push(part); continue; }
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + ((dow - startDow + 7) % 7));
    const label = d.toLocaleDateString("en-US", {
      weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
    });
    out.push(`${label} — ${mm[2]}`);
  }
  return out.join("\n");
};

export type ConfirmationBooking = {
  email: string;
  first_name: string;
  last_name: string;
  course: string;
  rider_track?: string | null;
  location: string;
  location_label: string;
  schedule_date: string | null;
  fee: string | null;
  guardian_email?: string | null;
};
export type ConfirmationSchedule = {
  group_name: string | null; schedule: string | null; price: string | null;
  location?: string | null; location_label?: string | null;
} | null;

/** Builds the exact send-auto-email request the registration screens used to send. */
export function buildConfirmationRequest(b: ConfirmationBooking, s: ConfirmationSchedule) {
  const detail = s?.schedule ?? null;
  const expanded = expandScheduleDetailWithDates(detail, b.schedule_date);
  const guardian = (b.guardian_email ?? "").trim();
  return {
    trigger_event: "registration_confirmation",
    recipientEmail: b.email,
    // The class decides the location: a registration once saved "Ventura" on a
    // High Desert class, matched no email template and the email was skipped.
    location: s?.location || b.location,
    groupName: s?.group_name ?? null,
    course: b.rider_track === "1dpc" ? "1dpc" : b.course,
    additionalRecipients:
      guardian && guardian.toLowerCase() !== String(b.email).toLowerCase() ? [guardian] : [],
    variables: {
      firstName: b.first_name,
      lastName: b.last_name,
      course: COURSE_LABELS[b.course] || b.course,
      locationLabel: s?.location_label || b.location_label,
      groupName: s?.group_name ?? "",
      scheduleDate: formatScheduleDate(b.schedule_date),
      scheduleDetail: expanded,
      schedule: expanded,
      scheduleTimes: detail ?? "",
      fee: b.fee || s?.price || "",
      email: b.email,
    },
  };
}

// deno-lint-ignore no-explicit-any
const env = (k: string): string => (globalThis as any).Deno?.env?.get(k) ?? "";

// deno-lint-ignore no-explicit-any
export async function sendRegistrationConfirmationForBooking(admin: any, bookingId: string): Promise<boolean> {
  try {
    const { data: b } = await admin
      .from("bookings")
      .select("email, first_name, last_name, course, rider_track, location, location_label, schedule_id, schedule_date, fee, guardian_email, archived, booking_status")
      .eq("id", bookingId)
      .maybeSingle();
    if (!b || b.archived || b.booking_status !== "confirmed" || !b.email) return false;
    let s: ConfirmationSchedule = null;
    if (b.schedule_id) {
      const { data } = await admin.from("schedules").select("group_name, schedule, price, location, location_label").eq("id", b.schedule_id).maybeSingle();
      s = data ?? null;
    }
    const res = await fetch(`${env("SUPABASE_URL")}/functions/v1/send-auto-email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: env("SUPABASE_ANON_KEY"),
      },
      body: JSON.stringify(buildConfirmationRequest(b, s)),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out?.skipped || out?.error) {
      console.error("Registration confirmation NOT sent", { bookingId, status: res.status, out });
      return false;
    }
    return true;
  } catch (e) {
    console.error("Registration confirmation send failed", { bookingId, e: String(e) });
    return false;
  }
}
