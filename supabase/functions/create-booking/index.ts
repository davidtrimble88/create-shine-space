import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod";

const NullableString = z.string().trim().min(1).nullable().optional();

const BookingSchema = z.object({
  id: z.string().uuid(),
  schedule_id: z.string().uuid().nullable().optional(),
  course: z.string().trim().min(1),
  location: z.string().trim().min(1),
  location_label: z.string().trim().min(1),
  schedule_date: z.string().nullable().optional(),
  first_name: z.string().trim().min(1),
  middle_name: NullableString,
  last_name: z.string().trim().min(1),
  preferred_name: NullableString,
  email: z.string().trim().email(),
  phone: z.string().trim().min(1),
  gender: NullableString,
  date_of_birth: z.string().nullable().optional(),
  referral_source: NullableString,
  fee: NullableString,
  address: NullableString,
  city: NullableString,
  state: NullableString,
  zip: NullableString,
  license_number: NullableString,
  issuing_country: NullableString,
  issuing_state: NullableString,
  license_expiration: z.string().nullable().optional(),
  waiver_id: z.string().uuid().nullable().optional(),
  id_photo_path: NullableString,
  guardian_id_photo_path: NullableString,
  emergency_contact_name: NullableString,
  emergency_contact_relationship: NullableString,
  emergency_contact_phone: NullableString,
  guardian_name: NullableString,
  guardian_relationship: NullableString,
  guardian_phone: NullableString,
  guardian_email: NullableString,
  rider_track: NullableString,
  bike_info: NullableString,
  roster_comment: NullableString,
  discount_amount_cents: z.number().int().min(0).optional(),
  discount_reason: z.string().trim().min(1).nullable().optional(),
  discount_code: z.string().trim().min(1).nullable().optional(),
});

const BodySchema = z.object({
  booking: BookingSchema,
  paymentStatus: z.enum(["skipped", "unpaid", "cash_pending"]),
  paymentProvider: z.string().trim().min(1).optional(),
  discountCodeId: z.string().uuid().optional(),
});


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: "Invalid request", details: parsed.error.flatten() }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { booking, paymentStatus, paymentProvider, discountCodeId } = parsed.data;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: existing, error: existingError } = await supabase
      .from("bookings")
      .select("id")
      .eq("id", booking.id)
      .maybeSingle();

    if (existingError) {
      console.error("create-booking existing lookup failed", existingError);
      return new Response(JSON.stringify({ error: "Could not verify existing registration" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (existing) {
      return new Response(JSON.stringify({ success: true, bookingId: existing.id, existing: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // The class decides the saved location, never the browser.
    if (booking.schedule_id) {
      const { data: sched } = await supabase
        .from("schedules")
        .select("location, location_label")
        .eq("id", booking.schedule_id)
        .maybeSingle();
      if (sched?.location) {
        booking.location = sched.location;
        booking.location_label = sched.location_label || booking.location_label;
      }
    }

    const isCashPending = paymentStatus === "cash_pending";

    const payload = {
      ...booking,
      booking_status: isCashPending ? "pending_payment" : "confirmed",
      payment_status: isCashPending ? "unpaid" : paymentStatus,
      payment_provider: isCashPending ? "cash" : (paymentProvider ?? null),
      pending_payment: isCashPending,
      pending_payment_note: isCashPending ? "Student selected cash — awaiting office payment" : null,
    };


    const { data: inserted, error: insertError } = await supabase
      .from("bookings")
      .insert(payload)
      .select("id")
      .single();

    if (insertError) {
      console.error("create-booking insert failed", insertError, { bookingId: booking.id, email: booking.email });
      return new Response(JSON.stringify({ error: "Could not save booking" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Mark a one-time discount code as used (best-effort)
    if (discountCodeId) {
      try {
        await supabase
          .from("discount_codes")
          .update({
            used_at: new Date().toISOString(),
            used_by_booking_id: booking.id,
            used_by_email: booking.email,
          })
          .eq("id", discountCodeId)
          .is("used_at", null);
      } catch (e) {
        console.warn("Failed to mark discount code used:", e);
      }
    }

    // For cash holds, mint a personal pay-by-card link so the student can
    // change their mind and pay online without calling the office.
    let payToken: string | null = null;
    if (isCashPending) {
      try {
        payToken = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
        const { error: tokErr } = await supabase.from("booking_form_tokens").insert({
          booking_id: inserted.id,
          token: payToken,
        });
        if (tokErr) { console.warn("pay token insert failed", tokErr); payToken = null; }
      } catch (e) {
        console.warn("pay token failed", e);
        payToken = null;
      }
    }

    return new Response(JSON.stringify({ success: true, bookingId: inserted.id, existing: false, payToken }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("create-booking error", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});