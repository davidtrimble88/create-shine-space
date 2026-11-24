// Shared rules for "Other Payments": money office/owner take that is NOT
// for a class (e.g. expedited shipping). Used by the staff screen and by the
// square-charge-other function so both refuse the same things.

export const OTHER_PAYMENT_CATEGORIES = [
  "Expedited shipping",
  "Replacement certificate or card",
  "Merchandise",
  "Equipment damage",
  "Other",
] as const;

export type OtherPaymentCategory = typeof OTHER_PAYMENT_CATEGORIES[number];
export type OtherPaymentMethod = "card" | "cash" | "check";

/** Category staff can pick that is never allowed here — it routes them to registration. */
export const REGISTRATION_CATEGORY = "Class registration or class fee";

export const REGISTRATION_REDIRECT_MESSAGE =
  "Class registrations and class fees can't be taken here. Please sign the student up through the registration process " +
  "(or use the student's roster entry for retest, rescheduling or balance fees) so they land on the class roster.";

export const MIN_PURPOSE_LENGTH = 5;
export const MAX_AMOUNT_CENTS = 500000; // $5,000

// Words that mean the money is really for a class / registration.
const REGISTRATION_PATTERNS: RegExp[] = [
  /regist/i,
  /\benrol/i,
  /\btuition\b/i,
  /\bsign[\s-]?up\b/i,
  /\b(class|course)\s+(fee|payment|cost|price|spot)/i,
  /\bfor\s+(the|a|an|my|his|her|their)?\s*(class|course)\b/i,
  /\b(re-?test|reschedul\w*)\b/i,
  /\bdeposit\b/i,
  /\b(remaining\s+)?balance\b/i,
  /\bseat\b/i,
  /\bmotorcyclist training\b/i,
  /\bMTC\b/,
];

/** True when what staff typed looks like a class registration payment. */
export function looksLikeRegistration(text: string): boolean {
  const t = (text ?? "").trim();
  if (!t) return false;
  return REGISTRATION_PATTERNS.some((re) => re.test(t));
}

export type OtherPaymentInput = {
  category: string;
  purpose: string;
  payerName: string;
  amountCents: number;
  method: OtherPaymentMethod;
  checkNumber?: string | null;
};

/** Returns the reason the payment can't be taken, or null when it's fine. */
export function otherPaymentProblem(input: OtherPaymentInput): string | null {
  const category = (input.category ?? "").trim();
  const purpose = (input.purpose ?? "").trim();
  if (category === REGISTRATION_CATEGORY) return REGISTRATION_REDIRECT_MESSAGE;
  if (!(OTHER_PAYMENT_CATEGORIES as readonly string[]).includes(category)) {
    return "Pick what the payment is for.";
  }
  if (purpose.length < MIN_PURPOSE_LENGTH) {
    return "Describe what the payment is for.";
  }
  if (looksLikeRegistration(purpose)) return REGISTRATION_REDIRECT_MESSAGE;
  if (!(input.payerName ?? "").trim()) return "Enter who is paying.";
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    return "Enter an amount above $0.";
  }
  if (input.amountCents > MAX_AMOUNT_CENTS) return "Amount is over the $5,000 limit.";
  if (!["card", "cash", "check"].includes(input.method)) return "Pick how they are paying.";
  if (input.method === "check" && !(input.checkNumber ?? "").trim()) {
    return "Enter the check number.";
  }
  return null;
}
