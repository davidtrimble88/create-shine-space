// Sends an automatic email based on a configured template in auto_email_templates.
// Looks up the template by trigger_event, renders {{variable}} placeholders, and
// dispatches via the Lovable Email API. If the project's email domain isn't yet
// active, the function logs and returns gracefully instead of throwing — the UI
// flow continues even when delivery isn't configured yet.
//
// Request body: { trigger_event: string, recipientEmail: string, variables: Record<string,string> }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendManagedEmail } from "../_shared/managed-email.ts";
import { labelRegistrationSchedule } from "../_shared/registration-schedule.ts";
import { pickTemplate } from "../_shared/email-template-match.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const render = (tpl: string, vars: Record<string, string>) =>
  tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => {
    const v = vars?.[k];
    return v === undefined || v === null ? "" : String(v);
  });

const WRIGHTWOOD_SITEMAP_URL = "https://learntoridevc.com/__l5e/assets-v1/933f135b-19d6-4b37-bd22-6b8b1ed5ef8e/wrightwood-site-map.png";
const VENTURA_SITEMAP_URL = "https://learntoridevc.com/__l5e/assets-v1/9e5d2098-aca5-444f-bff4-40d0621277a7/ventura-site-map.png";


// Only these triggers may be invoked anonymously (e.g. from the public
// registration/waiver flow). All others require an authenticated staff caller.
const PUBLIC_TRIGGERS = new Set<string>([
  "registration_confirmation",
  "waiver_signed",
  "model_release_signed",
  "cash_payment_hold",
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const { trigger_event, recipientEmail, variables = {}, location = null, groupName = null, course = null, additionalRecipients = [], suppressCopies = false } = await req.json();
    if (!trigger_event || !recipientEmail) {
      return new Response(JSON.stringify({ error: "trigger_event and recipientEmail are required" }), {
        status: 400, headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Auth / abuse-prevention: staff callers may send anything they choose.
    // Anonymous callers may only invoke a whitelisted trigger AND only to a
    // recipient address we can already prove is in our system (booking,
    // signed waiver, or employee). This blocks using the function as an
    // open email relay to arbitrary addresses.
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    let callerIsStaff = false;
    if (bearer) {
      const { data: u } = await supabase.auth.getUser(bearer);
      if (u?.user) {
        const { data: hasAny } = await supabase.rpc("has_any_role", { _user_id: u.user.id });
        callerIsStaff = !!hasAny;
      }
    }
    if (!callerIsStaff) {
      if (!PUBLIC_TRIGGERS.has(String(trigger_event))) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const rcpt = String(recipientEmail).trim().toLowerCase();
      const [{ count: bkCount }, { count: wvCount }, { count: emCount }] = await Promise.all([
        supabase.from("bookings").select("id", { count: "exact", head: true }).ilike("email", rcpt),
        supabase.from("signed_waivers").select("id", { count: "exact", head: true }).ilike("signer_email", rcpt),
        supabase.from("employees").select("id", { count: "exact", head: true }).ilike("email", rcpt),
      ]);
      if ((bkCount ?? 0) + (wvCount ?? 0) + (emCount ?? 0) === 0) {
        return new Response(JSON.stringify({ error: "Recipient not recognized" }), {
          status: 403, headers: { ...cors, "Content-Type": "application/json" },
        });
      }
    }

    // Fetch all enabled templates for this trigger, pick the most specific match.
    const { data: candidates, error } = await supabase
      .from("auto_email_templates")
      .select("*")
      .eq("trigger_event", trigger_event)
      .eq("enabled", true);

    if (error) throw error;
    if (!candidates || candidates.length === 0) {
      return new Response(JSON.stringify({ skipped: true, reason: "no_template" }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const tpl: any = pickTemplate(candidates as any[], { location, groupName, course });

    if (!tpl) {
      console.error("[send-auto-email] no template matches, email NOT sent", { trigger_event, recipientEmail, location, groupName, course });
      return new Response(JSON.stringify({ skipped: true, reason: "no_matching_template" }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Class venue addresses by location. Always available to templates as
    // {{locationAddress}} / {{locationMapLink}}, even if the caller didn't pass them.
    const VENUES: Record<string, { name: string; address: string }> = {
      "ventura-county": {
        name: "Mesa School",
        address: "3901 Mesa School Rd\nCamarillo, CA 93066\nUnited States",
      },
      "high-desert-hesperia": {
        name: "Elks Lodge",
        address: "9202 E Ave\nHesperia, CA 92345\nUnited States",
      },
      "high-desert-wrightwood": {
        name: "Wrightwood",
        address: "24510 State Highway 2\nWrightwood, CA 92397\nUnited States",
      },
    };
    const resolveVenue = () => {
      const key = String(location || "").toLowerCase();
      if (VENUES[key]) return VENUES[key];
      const label = String(variables?.locationLabel || "").toLowerCase();
      if (label.includes("wrightwood")) return VENUES["high-desert-wrightwood"];
      if (label.includes("hesperia")) return VENUES["high-desert-hesperia"];
      if (label.includes("ventura") || label.includes("somis") || label.includes("camarillo")) {
        return VENUES["ventura-county"];
      }
      return null;
    };
    const venue = resolveVenue();
    const vars: Record<string, string> = { ...variables };
    if (trigger_event === "registration_confirmation") {
      for (const key of ["scheduleDetail", "schedule", "scheduleTimes"]) {
        if (typeof vars[key] === "string") {
          vars[key] = labelRegistrationSchedule(vars[key], course);
        }
      }
    }
    if (venue) {
      const full = `${venue.name}\n${venue.address}`;
      if (!vars.locationAddress) vars.locationAddress = full;
      if (!vars.locationName) vars.locationName = venue.name;
      if (!vars.mapLink) {
        vars.mapLink = `https://maps.google.com/?q=${encodeURIComponent(venue.address.replace(/\n/g, ", "))}`;
      }
      if (!vars.locationMapLink) vars.locationMapLink = vars.mapLink;
      if (venue.name === "Wrightwood" && !vars.siteMapImage) {
        vars.siteMapImage = WRIGHTWOOD_SITEMAP_URL;
      }
      if (venue.name === "Mesa School" && !vars.siteMapImage) {
        vars.siteMapImage = VENTURA_SITEMAP_URL;
      }
    }

    const subject = render(tpl.subject, vars);
    let body = render(tpl.body, vars);


    // Refresh attachment URLs at send time. The admin UI stores a short-lived
    // preview URL, which expires; emails need a newly minted signed URL.
    const rawAttachments: Array<{ name?: string; path?: string; url?: string }> = Array.isArray(tpl.attachments)
      ? (tpl.attachments as any[])
      : [];
    const attList = await Promise.all(rawAttachments.map(async (attachment) => {
      if (!attachment?.name) return null;

      if (attachment.path) {
        try {
          const { data } = await supabase.storage
            .from("email-attachments")
            .createSignedUrl(attachment.path, 60 * 60 * 24 * 365);
          if (data?.signedUrl) {
            return { name: attachment.name, url: data.signedUrl };
          }
        } catch (_err) {
          // Fall back to any stored URL below.
        }
      }

      if (attachment.url) {
        return { name: attachment.name, url: attachment.url };
      }

      return null;
    }));

    const htmlLinks = attList
      .filter((a): a is { name: string; url: string } => Boolean(a?.name && a?.url))
      .map(
        (a) =>
          `<div style="margin:4px 0"><a href="${a.url}" target="_blank" rel="noopener" style="color:#c2410c;text-decoration:underline;font-weight:600">📎 ${a.name}</a></div>`,
      )
      .join("");
    if (htmlLinks) {
      body = `${body}\n\n<div style="margin-top:20px;padding-top:14px;border-top:1px solid #e5e7eb"><div style="font-weight:700;margin-bottom:8px">Attachments</div>${htmlLinks}</div>`;
    }

    const linkify = (escapedText: string) =>
      escapedText.replace(
        /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]}'"])/g,
        '<a href="$1" style="color:#c2410c;text-decoration:underline" target="_blank" rel="noopener">$1</a>'
      );

    // Detect if the template body already contains HTML markup (tags, entities, or images).
    // If so, pass through as-is (only converting blank lines/newlines for spacing) instead
    // of escaping every < and >, which would otherwise render tags like <img>, <strong>,
    // and <mark> as literal text in the email.
    const looksLikeHtml = (text: string) =>
      /<\/?[a-zA-Z][^>]*>|&[a-zA-Z#0-9]+;/.test(text);

    const replaceEmailHighlights = (html: string) =>
      html.replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, (_match, content) => {
        const cleaned = String(content).trim();
        return `<strong style="display:inline-block;background:#fff59d;background-color:#fff59d;color:#111111;padding:2px 6px;font-weight:700;mso-highlight:yellow;text-decoration:none;">${cleaned}</strong>`;
      });

    const textToHtml = (text: string) => {
      const isHtml = looksLikeHtml(text);
      const paras = (isHtml ? text : text)
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      const htmlBody = paras
        .map((p) => {
          if (isHtml) {
            const withBreaks = p.replace(/\n/g, "<br>");
            // Only auto-link bare URLs in text. URLs inside attributes
            // (href="...", src="...") must be left alone or images/links break.
            const linked = withBreaks.replace(
              /(?<!["'=])(https?:\/\/[^\s<"']+[^\s<.,;:!?)\]}'"])/g,
              '<a href="$1" style="color:#c2410c;text-decoration:underline" target="_blank" rel="noopener">$1</a>'
            );

            return `<div style="margin:0 0 16px 0;line-height:1.6">${replaceEmailHighlights(linked)}</div>`;
          }
          const esc = p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          return `<p style="margin:0 0 16px 0;line-height:1.6">${linkify(esc).replace(/\n/g, "<br>")}</p>`;
        })
        .join("");
      const inner = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222;max-width:640px;line-height:1.6">${htmlBody}</div>`;
      // Wrap in a full email document so clients (Gmail, Outlook) reliably
      // preserve inline styles like background-color on <span> tags instead
      // of stripping them as part of "stray fragment" sanitization.
      return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Email</title></head><body style="margin:0;padding:16px;background:#ffffff">${inner}</body></html>`;
    };

    // Build a real plain-text alternative by stripping HTML tags. Mail clients
    // showing the text/plain part would otherwise see raw tags or nothing.
    const htmlToPlainText = (input: string) => {
      const normalized = replaceEmailHighlights(input);
      if (!looksLikeHtml(normalized)) return normalized;
      return normalized
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|h[1-6]|li)>/gi, "\n")
        .replace(/<li[^>]*>/gi, "• ")
        .replace(/<strong\b[^>]*background(?:-color)?\s*:[^>]*>([\s\S]*?)<\/strong>/gi, "$1")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    };



    // Send through managed email delivery.
    try {
      const idempotencyKey = `auto-${trigger_event}-${recipientEmail}-${Date.now()}`;
      const primary = await sendManagedEmail(supabase, {
        to: recipientEmail,
        subject,
        text: htmlToPlainText(body),
        html: textToHtml(body),
        label: `auto_${trigger_event}`,
        idempotencyKey,
      });
      // A blocked address (earlier bounce/unsubscribe) is not a sent email.
      if (!primary.sent) {
        console.error("[send-auto-email] recipient blocked, email NOT sent", { trigger_event, recipientEmail });
        return new Response(JSON.stringify({ skipped: true, reason: "recipient_suppressed" }), {
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }

      // CC the office on every auto-generated email by sending a copy.
      const ccEmail = "Office@LearnToRidevc.com";
      const enqueueExtra = async (toAddr: string, subj: string, suffix: string) => {
        const key = `auto-${trigger_event}-${suffix}-${toAddr}-${Date.now()}`;
        return sendManagedEmail(supabase, {
          to: toAddr,
          subject: subj,
          text: htmlToPlainText(body),
          html: textToHtml(body),
          label: `auto_${trigger_event}_${suffix}`,
          idempotencyKey: key,
        });
      };

      if (!suppressCopies && recipientEmail.toLowerCase() !== ccEmail.toLowerCase()) {
        try {
          await enqueueExtra(ccEmail, `[CC: ${recipientEmail}] ${subject}`, "cc");
        } catch (ccErr) {
          console.warn("[send-auto-email] CC send failed:", ccErr instanceof Error ? ccErr.message : String(ccErr));
        }
      }

      // Additional recipients (e.g. parent/guardian for a minor's registration).
      // Only honored when the primary recipient passed the auth/whitelist above.
      const extras: string[] = Array.isArray(additionalRecipients)
        ? additionalRecipients.filter((v: unknown) => typeof v === "string" && v.trim().length > 0)
        : [];
      for (const addr of extras) {
        const norm = addr.trim();
        if (
          norm.toLowerCase() === recipientEmail.toLowerCase() ||
          norm.toLowerCase() === ccEmail.toLowerCase()
        ) continue;
        try {
          await enqueueExtra(norm, subject, "guardian");
        } catch (exErr) {
          console.warn("[send-auto-email] guardian send failed:", exErr instanceof Error ? exErr.message : String(exErr));
        }
      }

      // Owner BCC — silent copy based on email_bcc_settings.
      try {
        const { data: bccCfg } = await supabase
          .from("email_bcc_settings")
          .select("*").eq("id", true).maybeSingle();
        if (
          !suppressCopies &&
          bccCfg?.enabled &&
          bccCfg.bcc_email &&
          !(bccCfg.excluded_triggers ?? []).includes(trigger_event) &&
          bccCfg.bcc_email.toLowerCase() !== recipientEmail.toLowerCase() &&
          bccCfg.bcc_email.toLowerCase() !== ccEmail.toLowerCase()
        ) {
          await enqueueExtra(bccCfg.bcc_email, subject, "bcc");
        }
      } catch (e) {
        console.warn("[send-auto-email] BCC settings lookup failed:", (e as Error).message);
      }

      return new Response(JSON.stringify({ sent: true, cc: ccEmail }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    } catch (e) {
      console.warn("[send-auto-email] email unavailable, email not delivered:", (e as Error).message);
      console.log("[send-auto-email] would send:", { to: recipientEmail, subject });
      return new Response(JSON.stringify({
        skipped: true,
        reason: "email_infra_not_configured",
        preview: { to: recipientEmail, subject, body },
      }), { headers: { ...cors, "Content-Type": "application/json" } });
    }
  } catch (e) {
    console.error("[send-auto-email] error:", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
