// Office/owner card payment for something that is NOT a class (e.g. expedited
// shipping). Requires what it's for, refuses class registrations, charges
// Square, and keeps a permanent record in other_payments + payment_transactions.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { otherPaymentProblem } from "../_shared/other-payment-rules.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const BodySchema = z.object({
  sourceId: z.string().min(1).max(500),
  region: z.enum(["ventura", "high_desert"]),
  amountCents: z.number().int(),
  category: z.string().trim().max(100),
  purpose: z.string().trim().max(500),
  payerName: z.string().trim().max(200),
  payerEmail: z.string().trim().email().max(255).optional().or(z.literal("")),
  payerPhone: z.string().trim().max(40).optional().or(z.literal("")),
});

function regionCreds(region: "ventura" | "high_desert") {
  const env = (k: string) => (Deno.env.get(k) ?? "").trim();
  if (region === "ventura") {
    return { token: env("SQUARE_VENTURA_ACCESS_TOKEN"), locationId: env("SQUARE_VENTURA_LOCATION_ID") };
  }
  return { token: env("SQUARE_HIGH_DESERT_ACCESS_TOKEN"), locationId: env("SQUARE_HIGH_DESERT_LOCATION_ID") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: userData, error: userErr } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);
    const user = userData.user;

    const { data: roles } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["owner", "admin"]);
    if (!roles?.length) return json({ error: "Only the office and owners can take payments." }, 403);

    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: "Invalid request", details: parsed.error.flatten().fieldErrors }, 400);
    const b = parsed.data;

    const problem = otherPaymentProblem({
      category: b.category,
      purpose: b.purpose,
      payerName: b.payerName,
      amountCents: b.amountCents,
      method: "card",
    });
    if (problem) return json({ error: problem, stage: "validation" }, 400);

    const { token: sqToken, locationId } = regionCreds(b.region);
    if (!sqToken || !locationId) return json({ error: "Payments are not configured for this location." }, 500);

    const { data: emp } = await admin
      .from("employees")
      .select("full_name")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    const takenByName = emp?.full_name ?? user.email ?? null;

    const label = `${b.category}: ${b.purpose}`;
    const sqRes = await fetch("https://connect.squareup.com/v2/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sqToken}`,
        "Content-Type": "application/json",
        "Square-Version": "2024-10-17",
      },
      body: JSON.stringify({
        source_id: b.sourceId,
        idempotency_key: crypto.randomUUID(),
        amount_money: { amount: b.amountCents, currency: "USD" },
        location_id: locationId,
        autocomplete: true,
        note: `${label} — ${b.payerName}`.slice(0, 500),
        ...(b.payerEmail ? { buyer_email_address: b.payerEmail } : {}),
      }),
    });
    const sqData = await sqRes.json();
    if (!sqRes.ok || sqData?.errors?.length) {
      console.error("square-charge-other failed:", JSON.stringify(sqData));
      const msg = sqData?.errors?.[0]?.detail ?? "Payment failed";
      return json({ error: msg, code: sqData?.errors?.[0]?.code, stage: "payment_processor" }, 402);
    }

    const payment = sqData.payment;
    const paymentId: string = payment?.id;
    const card = payment?.card_details?.card ?? {};

    // Money is captured from here on — record it, and shout if recording fails.
    let transactionId: string | null = null;
    const { data: tx, error: txErr } = await admin
      .from("payment_transactions")
      .insert({
        booking_id: null,
        student_email: b.payerEmail || null,
        student_name: b.payerName,
        region: b.region,
        provider: "square",
        provider_payment_id: paymentId,
        amount_cents: b.amountCents,
        card_brand: card.card_brand ?? null,
        card_last4: card.last_4 ?? null,
        description: `Other payment — ${label}`.slice(0, 500),
        status: "completed",
      })
      .select("id")
      .maybeSingle();
    if (txErr) console.error("other payment transaction log failed", { paymentId, txErr });
    transactionId = tx?.id ?? null;

    const { data: rec, error: recErr } = await admin
      .from("other_payments")
      .insert({
        category: b.category,
        purpose: b.purpose,
        payer_name: b.payerName,
        payer_email: b.payerEmail || null,
        payer_phone: b.payerPhone || null,
        amount_cents: b.amountCents,
        method: "card",
        region: b.region,
        provider_payment_id: paymentId,
        card_brand: card.card_brand ?? null,
        card_last4: card.last_4 ?? null,
        transaction_id: transactionId,
        taken_by: user.id,
        taken_by_name: takenByName,
      })
      .select("id")
      .maybeSingle();
    if (recErr) {
      console.error("Card charged but other_payments record FAILED", { paymentId, recErr });
      return json({
        success: true,
        paymentId,
        warning: "The card was charged, but the record didn't save. Please tell the owner (Square payment " + paymentId + ").",
      });
    }

    return json({ success: true, paymentId, recordId: rec?.id });
  } catch (e) {
    console.error("square-charge-other error", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
