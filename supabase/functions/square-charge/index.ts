// Charges a card via Square (server-side) and creates the booking.
// Picks the correct Square account based on the booking's region.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { sendRegistrationConfirmationForBooking } from "../_shared/registration-confirmation.ts";
import { CLASS_FULL_MESSAGE, classIsFull, paymentNeedsFreeSeat } from "../_shared/seat-capacity.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DiscountSchema = z
  .object({
    source: z.enum(["returning", "code"]),
    code: z.string().trim().min(1).max(50).optional(),
  })
  .optional();

const BodySchema = z.object({
  sourceId: z.string().min(1),
  region: z.enum(["ventura", "high_desert"]),
  amountCents: z.number().int().positive().max(100000), // max $1000 sanity cap
  booking: z.record(z.any()),
  discount: DiscountSchema,
  attemptTracking: z.object({
    attemptId: z.string().uuid().nullable(),
    visitorId: z.string().min(8).max(200).nullable(),
  }).optional(),
});

function regionCreds(region: "ventura" | "high_desert") {
  // Trim whitespace defensively — Square rejects IDs with stray spaces.
  const env = (k: string) => (Deno.env.get(k) ?? "").trim();
  if (region === "ventura") {
    return {
      token: env("SQUARE_VENTURA_ACCESS_TOKEN"),
      locationId: env("SQUARE_VENTURA_LOCATION_ID"),
    };
  }
  return {
    token: env("SQUARE_HIGH_DESERT_ACCESS_TOKEN"),
    locationId: env("SQUARE_HIGH_DESERT_LOCATION_ID"),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: "Invalid request", details: parsed.error.flatten() }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const { sourceId, region: clientRegion, amountCents: clientAmountCents, booking, discount, attemptTracking } = parsed.data;

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const recordFailure = async (stage: string, message: string) => {
      try {
        const fields = {
          status: stage === "payment_form" ? "payment_setup_failed" : "payment_failed",
          stage,
          error_message: message,
          course: booking.course,
          location_label: booking.location_label,
          schedule_id: booking.schedule_id,
          schedule_date: booking.schedule_date,
          first_name: booking.first_name,
          last_name: booking.last_name,
          email: booking.email,
          phone: booking.phone,
          amount_cents: clientAmountCents,
          booking_id: booking.id,
        };
        if (attemptTracking?.attemptId && attemptTracking.visitorId) {
          const { data } = await supabaseAdmin
            .from("registration_attempts")
            .update({ status: fields.status, stage, error_message: message.slice(0, 1000) })
            .eq("id", attemptTracking.attemptId)
            .eq("visitor_id", attemptTracking.visitorId)
            .select("id")
            .maybeSingle();
          if (data) return;
        }
        await supabaseAdmin.from("registration_attempts").insert({
          ...fields,
          visitor_id: attemptTracking?.visitorId ?? `server-${crypto.randomUUID()}`,
        });
      } catch (loggingError) {
        console.error("[square-charge] failure logging failed", loggingError);
      }
    };

    // Server-side price validation — never trust client-supplied amountCents.
    // Look up the booking's schedule and derive the expected charge from its
    // stored price. If a request tries to submit a lower amount, reject it.
    const scheduleId = typeof booking.schedule_id === "string" ? booking.schedule_id : null;
    if (!scheduleId) {
      await recordFailure("payment_request", "schedule_id is required");
      return new Response(
        JSON.stringify({ error: "schedule_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: sched, error: schedErr } = await supabaseAdmin
      .from("schedules")
      .select("id, price, location, location_label, total_seats")
      .eq("id", scheduleId)
      .is("cancelled_at", null)
      .maybeSingle();

    if (schedErr || !sched) {
      await recordFailure("payment_request", "Schedule not found or cancelled");
      return new Response(
        JSON.stringify({ error: "Schedule not found or cancelled" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // The class, not the browser, decides the location and which Square
    // account is charged: a page opened without its location once saved a High
    // Desert class as Ventura and charged the Ventura account.
    const schedLocation = String((sched as any).location || "");
    if (schedLocation) {
      booking.location = schedLocation;
      booking.location_label = (sched as any).location_label || booking.location_label;
    }
    const region: "ventura" | "high_desert" = schedLocation
      ? (schedLocation.startsWith("high-desert") ? "high_desert" : "ventura")
      : clientRegion;

    const { token, locationId } = regionCreds(region);
    if (!token || !locationId) {
      await recordFailure("payment_provider", `Square not configured for ${region}`);
      return new Response(
        JSON.stringify({ error: `Square not configured for ${region}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }


    const parsePriceCents = (p: string | null | undefined): number | null => {
      if (!p) return null;
      const n = Number(String(p).replace(/[^0-9.]/g, ""));
      if (!isFinite(n) || n <= 0) return null;
      return Math.round(n * 100);
    };
    let expectedCents = parsePriceCents(sched.price as any);
    if (expectedCents == null) {
      await recordFailure("payment_request", "This class has no price configured");
      return new Response(
        JSON.stringify({ error: "This class has no price configured" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Under-21 riders never pay more than the under-21 fee ($395) — mirrors the
    // pricing shown during registration.
    const dobRaw = typeof booking.date_of_birth === "string" ? booking.date_of_birth : null;
    if (dobRaw) {
      const dob = new Date(dobRaw);
      const ref = booking.schedule_date ? new Date(String(booking.schedule_date)) : new Date();
      if (!isNaN(dob.getTime()) && !isNaN(ref.getTime())) {
        let age = ref.getFullYear() - dob.getFullYear();
        const m = ref.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && ref.getDate() < dob.getDate())) age--;
        if (age < 21) expectedCents = Math.min(expectedCents, 39500);
      }
    }


    // Server is authoritative: charge the schedule's price minus any verified discount.
    let discountCents = 0;
    let discountReason: string | null = null;
    let discountCodeStr: string | null = null;
    let discountCodeId: string | null = null;
    let discountCodeIsMultiUse = false;

    const DISCOUNT_ELIGIBLE = new Set(["intermediate", "advanced"]);

    if (discount) {
      const { data: settings } = await supabaseAdmin
        .from("discount_settings")
        .select("intermediate_returning_amount_cents, advanced_returning_amount_cents, promo_default_amount_cents")
        .eq("id", 1)
        .maybeSingle();
      const intAmount = (settings as any)?.intermediate_returning_amount_cents ?? 7500;
      const advAmount = (settings as any)?.advanced_returning_amount_cents ?? 7500;
      const promoAmount = (settings as any)?.promo_default_amount_cents ?? 5000;

      if (discount.source === "code" && discount.code) {
        const { data: dc } = await supabaseAdmin
          .from("discount_codes")
          .select("id, code, amount_cents, used_at, starts_at, expires_at, applies_to_courses, usage_type, max_uses, use_count")
          .ilike("code", discount.code)
          .maybeSingle();
        if (dc) {
          const now = new Date();
          const notStarted = dc.starts_at && new Date(dc.starts_at) > now;
          const expired = dc.expires_at && new Date(dc.expires_at) < now;
          const restrictedTo: string[] = Array.isArray(dc.applies_to_courses) ? dc.applies_to_courses : [];
          const courseOk = restrictedTo.length === 0 || restrictedTo.includes(booking.course);
          const isMulti = dc.usage_type === "multi_use";
          const usageOk = isMulti
            ? (dc.max_uses == null || (dc.use_count ?? 0) < dc.max_uses)
            : !dc.used_at;
          if (!notStarted && !expired && courseOk && usageOk) {
            discountCents = dc.amount_cents ?? (isMulti ? promoAmount : intAmount);
            discountReason = isMulti ? "promo" : "code";
            discountCodeStr = dc.code;
            discountCodeId = dc.id;
            discountCodeIsMultiUse = isMulti;
          }
        }
      } else if (discount.source === "returning" && DISCOUNT_ELIGIBLE.has(booking.course)) {
        const lic = typeof booking.license_number === "string" ? booking.license_number : null;
        const em = typeof booking.email === "string" ? booking.email : null;
        let q = supabaseAdmin.from("bookings").select("id", { count: "exact", head: true }).neq("payment_status", "cancelled");
        if (lic && em) q = q.or(`license_number.ilike.${lic},email.ilike.${em}`);
        else if (lic) q = q.ilike("license_number", lic);
        else if (em) q = q.ilike("email", em);
        else q = q.eq("id", "00000000-0000-0000-0000-000000000000");
        const { count } = await q;
        if (count && count > 0) {
          discountCents = booking.course === "advanced" ? advAmount : intAmount;
          discountReason = "returning_student";
        }
      }
    }


    const amountCents = Math.max(expectedCents - discountCents, 100);
    // Reject any client-supplied amount that doesn't match the server-derived
    // charge (allow a $1 rounding tolerance). This prevents undercharging via
    // a tampered client request. The server-computed amount is always used
    // for the actual Square charge below.
    if (Math.abs(clientAmountCents - amountCents) > 100) {
      console.warn("[square-charge] client amountCents mismatch — rejecting", {
        scheduleId,
        clientAmountCents,
        expectedCents,
        discountCents,
        amountCents,
      });
      await recordFailure("payment_request", "Payment amount mismatch. Please refresh and try again.");
      return new Response(
        JSON.stringify({ error: "Payment amount mismatch. Please refresh and try again." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Never charge for a seat that does not exist: confirm the class still has
    // room BEFORE the card is charged. A full class once took two payments that
    // the database then refused to save as a registration.
    const precheckId = typeof booking.id === "string" ? booking.id : null;
    let precheckRow: any = null;
    if (precheckId) {
      const { data } = await supabaseAdmin
        .from("bookings")
        .select("id, schedule_id, archived, dropped, is_retest, pending_payment, overbook_override")
        .eq("id", precheckId)
        .maybeSingle();
      precheckRow = data;
    }
    const totalSeats = (sched as any).total_seats as number | null;
    if (totalSeats != null && paymentNeedsFreeSeat(scheduleId, precheckRow, booking.is_retest === true || booking.overbook_override === true)) {
      const { count: seatsTaken, error: seatErr } = await supabaseAdmin
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("schedule_id", scheduleId)
        .eq("archived", false)
        .eq("dropped", false)
        .eq("is_retest", false)
        .eq("pending_payment", false)
        .neq("id", precheckId ?? "00000000-0000-0000-0000-000000000000");
      if (seatErr || seatsTaken == null) {
        await recordFailure("payment_request", "Could not confirm an open seat, so the card was not charged.");
        return new Response(
          JSON.stringify({ error: "We could not confirm an open seat, so your card was NOT charged. Please try again.", stage: "payment_request" }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (classIsFull(totalSeats, seatsTaken)) {
        await recordFailure("class_full", `Class was full (${seatsTaken} of ${totalSeats}) — card not charged.`);
        return new Response(
          JSON.stringify({ error: CLASS_FULL_MESSAGE, stage: "class_full" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Charge the card via Square Payments API (production)
    const idempotencyKey = crypto.randomUUID();
    const sqRes = await fetch("https://connect.squareup.com/v2/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Square-Version": "2024-10-17",
      },
      body: JSON.stringify({
        source_id: sourceId,
        idempotency_key: idempotencyKey,
        amount_money: { amount: amountCents, currency: "USD" },
        location_id: locationId,
        autocomplete: true,
        note: `${booking.course ?? "Course"} — ${booking.first_name ?? ""} ${booking.last_name ?? ""}`.trim(),
      }),
    });

    const sqData = await sqRes.json();
    if (!sqRes.ok || sqData?.errors?.length) {
      console.error("Square charge failed:", JSON.stringify(sqData));
      const msg = sqData?.errors?.[0]?.detail ?? "Payment failed";
      const code = sqData?.errors?.[0]?.code;
      const loggedMessage = code ? `${code}: ${msg}` : msg;
      await recordFailure("payment_processor", loggedMessage);
      return new Response(JSON.stringify({ error: msg, code, stage: "payment_processor" }), {
        status: 402,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payment = sqData.payment;
    const paymentId = payment?.id;

    // Reuse the admin client from above.
    const supabase = supabaseAdmin;

    const bookingId = typeof booking.id === "string" ? booking.id : null;

    if (!bookingId) {
      await recordFailure("payment_booking", "Booking id is required after payment");
      return new Response(
        JSON.stringify({ error: "Booking id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: existing, error: existingErr } = await supabase
      .from("bookings")
      .select("id")
      .eq("id", bookingId)
      .maybeSingle();

    if (existingErr) {
      console.error("Booking lookup failed after successful charge:", existingErr);
      await recordFailure("payment_booking", `Payment succeeded but booking verification failed. Reference: ${paymentId}`);
      return new Response(
        JSON.stringify({
          error: "Payment succeeded but booking verification failed. Please contact us with this reference: " + paymentId,
          paymentId,
          stage: "payment_booking",
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (existing) {
      // Existing row (e.g. a cash hold being paid online) — flip it to paid.
      const { data: updatedRows, error: updErr } = await supabase
        .from("bookings")
        .update({
          payment_status: "paid",
          booking_status: "confirmed",
          payment_provider: "square",
          pending_payment: false,
          marked_paid_at: new Date().toISOString(),
        })
        .eq("id", bookingId)
        .select("id, payment_status, booking_status, pending_payment");

      const confirmed = updatedRows?.[0];
      const stuck =
        !!updErr ||
        !confirmed ||
        confirmed.payment_status !== "paid" ||
        confirmed.booking_status !== "confirmed" ||
        confirmed.pending_payment === true;

      if (stuck) {
        // Never swallow this: the money is captured but the student would not
        // appear on the roster and their seat would look open.
        console.error("Booking confirmation failed after successful charge:", updErr, { bookingId, paymentId });
        await recordFailure(
          "payment_booking",
          `Payment captured but registration was NOT confirmed. Reference: ${paymentId}. ${updErr?.message ?? "Update did not take effect."}`,
        );
      }
    }


    if (!existing) {
      const { error: insertErr } = await supabase.from("bookings").insert({
        ...booking,
        payment_status: "paid",
        booking_status: "confirmed",
        payment_provider: "square",
        discount_amount_cents: discountCents,
        discount_reason: discountReason,
        discount_code: discountCodeStr,
      });

      if (insertErr) {
        console.error("Booking insert failed after successful charge:", insertErr);
        await recordFailure("payment_booking", `Payment succeeded but booking could not be saved. Reference: ${paymentId}. ${insertErr.message ?? ""}`.trim());
        return new Response(
          JSON.stringify({
            error: "Payment succeeded but booking could not be saved. Please contact us with this reference: " + paymentId,
            paymentId,
            stage: "payment_booking",
          }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Record the payment transaction for financial history (best effort).
    try {
      const card = payment?.card_details?.card ?? {};
      await supabaseAdmin.from("payment_transactions").insert({
        booking_id: bookingId,
        student_email: typeof booking.email === "string" ? booking.email : null,
        student_name: `${booking.first_name ?? ""} ${booking.last_name ?? ""}`.trim() || null,
        region,
        provider: "square",
        provider_payment_id: paymentId,
        amount_cents: amountCents,
        card_brand: card.card_brand ?? null,
        card_last4: card.last_4 ?? null,
        description: `${booking.course ?? "Course"} — ${booking.location_label ?? ""} ${booking.schedule_date ?? ""}`.trim(),
        status: "completed",
      });
    } catch (e) {
      console.warn("Failed to record payment transaction:", e);
    }

    // Record discount code redemption (best effort — never fail the response here).
    if (discountCodeId) {
      try {
        if (discountCodeIsMultiUse) {
          // Fetch-then-write to increment (avoid rpc dependency).
          const { data: current } = await supabaseAdmin
            .from("discount_codes")
            .select("use_count, max_uses")
            .eq("id", discountCodeId)
            .maybeSingle();
          const nextCount = ((current as any)?.use_count ?? 0) + 1;
          if ((current as any)?.max_uses == null || nextCount <= (current as any).max_uses) {
            await supabaseAdmin
              .from("discount_codes")
              .update({ use_count: nextCount })
              .eq("id", discountCodeId);
          }
        } else {
          await supabaseAdmin
            .from("discount_codes")
            .update({
              used_at: new Date().toISOString(),
              used_by_booking_id: bookingId,
              used_by_email: typeof booking.email === "string" ? booking.email : null,
            })
            .eq("id", discountCodeId)
            .is("used_at", null);
        }
      } catch (e) {
        console.warn("Failed to record discount code usage:", e);
      }
    }


    // Confirmation email goes out from here so it can't be lost if the
    // student closes the page right after paying.
    const confirmationSent = await sendRegistrationConfirmationForBooking(supabaseAdmin, bookingId);

    return new Response(JSON.stringify({ success: true, paymentId, bookingId, confirmationSent }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("square-charge error:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
