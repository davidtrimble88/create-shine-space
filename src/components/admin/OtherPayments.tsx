import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Banknote, CreditCard, Loader2, Receipt, Search } from "lucide-react";
import { SquarePaymentDialog, type SquareRegion } from "@/components/SquarePaymentDialog";
import { fetchAllRows } from "@/lib/fetchAllRows";
import {
  OTHER_PAYMENT_CATEGORIES,
  REGISTRATION_CATEGORY,
  REGISTRATION_REDIRECT_MESSAGE,
  looksLikeRegistration,
  otherPaymentProblem,
  type OtherPaymentMethod,
} from "../../../supabase/functions/_shared/other-payment-rules";

type OtherPaymentRow = {
  id: string;
  category: string;
  purpose: string;
  payer_name: string;
  payer_email: string | null;
  payer_phone: string | null;
  amount_cents: number;
  method: string;
  check_number: string | null;
  region: string;
  card_brand: string | null;
  card_last4: string | null;
  provider_payment_id: string | null;
  taken_by_name: string | null;
  created_at: string;
};

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const regionLabel = (r: string) => (r === "high_desert" ? "High Desert" : "Ventura");

const parseAmount = (v: string) => {
  const n = Number(v.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

const emptyForm = {
  category: "",
  purpose: "",
  payerName: "",
  payerEmail: "",
  payerPhone: "",
  amount: "",
  region: "ventura" as SquareRegion,
  method: "card" as OtherPaymentMethod,
  checkNumber: "",
  byPhone: true,
};

const OtherPayments = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState(emptyForm);
  const [rows, setRows] = useState<OtherPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const warningRef = useRef<string | null>(null);

  const set = <K extends keyof typeof emptyForm>(k: K, v: (typeof emptyForm)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await fetchAllRows<OtherPaymentRow>((from, to) =>
        supabase
          .from("other_payments")
          .select("id, category, purpose, payer_name, payer_email, payer_phone, amount_cents, method, check_number, region, card_brand, card_last4, provider_payment_id, taken_by_name, created_at")
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to),
      );
      setRows(all);
    } catch (e) {
      toast({ title: "Couldn't load payments", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const amountCents = parseAmount(form.amount);
  const isRegistration =
    form.category === REGISTRATION_CATEGORY || looksLikeRegistration(form.purpose);
  const problem = otherPaymentProblem({
    category: form.category,
    purpose: form.purpose,
    payerName: form.payerName,
    amountCents,
    method: form.method,
    checkNumber: form.checkNumber,
  });
  const emailProblem =
    form.payerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.payerEmail.trim())
      ? "Enter a valid email or leave it blank."
      : null;
  const blocker = problem ?? emailProblem;

  const purposeLabel = `${form.category.toLowerCase()} (${form.purpose.trim()})`;

  const submit = async () => {
    setShowErrors(true);
    if (blocker) return;
    if (form.method === "card") {
      warningRef.current = null;
      setCardOpen(true);
      return;
    }
    if (!user) return;
    setSaving(true);
    const { data: emp } = await supabase
      .from("employees")
      .select("full_name")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    const { error } = await supabase.from("other_payments").insert({
      category: form.category,
      purpose: form.purpose.trim(),
      payer_name: form.payerName.trim(),
      payer_email: form.payerEmail.trim() || null,
      payer_phone: form.payerPhone.trim() || null,
      amount_cents: amountCents,
      method: form.method,
      check_number: form.method === "check" ? form.checkNumber.trim() : null,
      region: form.region,
      taken_by: user.id,
      taken_by_name: emp?.full_name ?? user.email ?? null,
    });
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't save the payment", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Payment recorded", description: `${money(amountCents)} ${form.method} from ${form.payerName.trim()}.` });
    setForm({ ...emptyForm, region: form.region });
    setShowErrors(false);
    load();
  };

  const charge = async (sourceId: string) => {
    const res = await supabase.functions.invoke("square-charge-other", {
      body: {
        sourceId,
        region: form.region,
        amountCents,
        category: form.category,
        purpose: form.purpose.trim(),
        payerName: form.payerName.trim(),
        payerEmail: form.payerEmail.trim(),
        payerPhone: form.payerPhone.trim(),
      },
    });
    warningRef.current = (res.data as { warning?: string } | null)?.warning ?? null;
    return res;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.payer_name, r.payer_email, r.payer_phone, r.category, r.purpose, r.taken_by_name, r.check_number, r.card_last4]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [rows, search]);
  const filteredTotal = filtered.reduce((s, r) => s + r.amount_cents, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Other Payments</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Take a payment that isn't for a class, like expedited shipping. Every payment is kept on record.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <h3 className="font-semibold text-foreground flex items-center gap-2"><Receipt className="h-4 w-4 text-primary" /> Take a payment</h3>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>What is it for? *</Label>
            <Select value={form.category} onValueChange={(v) => set("category", v)}>
              <SelectTrigger><SelectValue placeholder="Pick one" /></SelectTrigger>
              <SelectContent>
                {OTHER_PAYMENT_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                <SelectItem value={REGISTRATION_CATEGORY}>{REGISTRATION_CATEGORY}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Amount *</Label>
            <Input inputMode="decimal" placeholder="$0.00" value={form.amount} onChange={(e) => set("amount", e.target.value.replace(/[^0-9.]/g, ""))} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Describe what the payment is for *</Label>
          <Textarea
            rows={2}
            maxLength={500}
            placeholder="e.g. Overnight shipping of completion card to Phoenix, AZ"
            value={form.purpose}
            onChange={(e) => set("purpose", e.target.value)}
          />
        </div>

        {isRegistration && (
          <div role="alert" className="flex gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm">
            <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
            <div>
              <p className="font-semibold text-destructive">Use the registration process instead</p>
              <p className="text-foreground/90 mt-0.5">{REGISTRATION_REDIRECT_MESSAGE}</p>
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Who is paying? *</Label>
            <Input maxLength={200} value={form.payerName} onChange={(e) => set("payerName", e.target.value)} placeholder="Full name" />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input type="email" maxLength={255} value={form.payerEmail} onChange={(e) => set("payerEmail", e.target.value)} placeholder="Optional" />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input maxLength={40} value={form.payerPhone} onChange={(e) => set("payerPhone", e.target.value)} placeholder="Optional" />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>How are they paying? *</Label>
            <Select value={form.method} onValueChange={(v) => set("method", v as OtherPaymentMethod)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="card">Card (enter it now)</SelectItem>
                <SelectItem value="cash">Cash (already received)</SelectItem>
                <SelectItem value="check">Check (already received)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Location account</Label>
            <Select value={form.region} onValueChange={(v) => set("region", v as SquareRegion)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ventura">Ventura</SelectItem>
                <SelectItem value="high_desert">High Desert</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.method === "check" && (
            <div className="space-y-1.5">
              <Label>Check number *</Label>
              <Input maxLength={40} value={form.checkNumber} onChange={(e) => set("checkNumber", e.target.value)} />
            </div>
          )}
          {form.method === "card" && (
            <label className="flex items-center gap-2 text-sm md:pt-7 cursor-pointer">
              <input type="checkbox" className="accent-primary" checked={form.byPhone} onChange={(e) => set("byPhone", e.target.checked)} />
              Customer is paying over the phone
            </label>
          )}
        </div>

        {showErrors && blocker && !isRegistration && (
          <p className="text-sm text-destructive">{blocker}</p>
        )}

        <div className="flex justify-end">
          <Button onClick={submit} disabled={saving || isRegistration}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : form.method === "card" ? <CreditCard className="mr-2 h-4 w-4" /> : <Banknote className="mr-2 h-4 w-4" />}
            {form.method === "card" ? `Enter card${amountCents > 0 ? ` for ${money(amountCents)}` : ""}` : `Record ${form.method} payment`}
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold text-foreground">Payment records</h3>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search name, purpose, staff…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {filtered.length} payment{filtered.length === 1 ? "" : "s"} · {money(filteredTotal)}
        </p>
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
        ) : filtered.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground border-b border-border">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Paid by</th>
                  <th className="py-2 pr-3 font-medium">For</th>
                  <th className="py-2 pr-3 font-medium text-right">Amount</th>
                  <th className="py-2 pr-3 font-medium">Method</th>
                  <th className="py-2 pr-3 font-medium">Location</th>
                  <th className="py-2 font-medium">Taken by</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-b border-border/50 align-top">
                    <td className="py-2 pr-3 whitespace-nowrap text-foreground">
                      {new Date(r.created_at).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                    </td>
                    <td className="py-2 pr-3 text-foreground">
                      <div>{r.payer_name}</div>
                      {(r.payer_email || r.payer_phone) && (
                        <div className="text-xs text-muted-foreground">{[r.payer_email, r.payer_phone].filter(Boolean).join(" · ")}</div>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-foreground">
                      <div className="font-medium">{r.category}</div>
                      <div className="text-xs text-muted-foreground">{r.purpose}</div>
                    </td>
                    <td className="py-2 pr-3 text-right font-medium text-foreground">{money(r.amount_cents)}</td>
                    <td className="py-2 pr-3 text-foreground whitespace-nowrap">
                      {r.method === "card"
                        ? `Card${r.card_brand ? ` · ${r.card_brand}` : ""}${r.card_last4 ? ` ••${r.card_last4}` : ""}`
                        : r.method === "check"
                          ? `Check #${r.check_number ?? ""}`
                          : "Cash"}
                    </td>
                    <td className="py-2 pr-3 text-foreground">{regionLabel(r.region)}</td>
                    <td className="py-2 text-foreground">{r.taken_by_name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SquarePaymentDialog
        open={cardOpen}
        onOpenChange={setCardOpen}
        region={form.region}
        amountCents={amountCents}
        amountLabel={money(amountCents)}
        bookingPayload={{ first_name: form.payerName.trim(), last_name: "", zip: "" }}
        charge={charge}
        purposeLabel={purposeLabel}
        phoneAuthorization={form.byPhone}
        onSuccess={() => {
          if (warningRef.current) {
            toast({ title: "Card charged — record problem", description: warningRef.current, variant: "destructive" });
          }
          setForm({ ...emptyForm, region: form.region });
          setShowErrors(false);
          load();
        }}
      />
    </div>
  );
};

export default OtherPayments;
