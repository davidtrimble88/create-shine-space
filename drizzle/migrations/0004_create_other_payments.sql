CREATE TABLE public.other_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  purpose text NOT NULL,
  payer_name text NOT NULL,
  payer_email text,
  payer_phone text,
  amount_cents integer NOT NULL,
  method text NOT NULL,
  check_number text,
  region text NOT NULL DEFAULT 'ventura',
  provider_payment_id text,
  card_brand text,
  card_last4 text,
  transaction_id uuid,
  status text NOT NULL DEFAULT 'completed',
  taken_by uuid NOT NULL,
  taken_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT other_payments_amount_ck CHECK (amount_cents > 0 AND amount_cents <= 500000),
  CONSTRAINT other_payments_method_ck CHECK (method IN ('card','cash','check')),
  CONSTRAINT other_payments_region_ck CHECK (region IN ('ventura','high_desert')),
  CONSTRAINT other_payments_purpose_ck CHECK (length(btrim(purpose)) >= 5 AND length(purpose) <= 500),
  CONSTRAINT other_payments_category_ck CHECK (category <> 'Class registration or class fee' AND length(btrim(category)) > 0 AND length(category) <= 100),
  CONSTRAINT other_payments_payer_ck CHECK (length(btrim(payer_name)) > 0 AND length(payer_name) <= 200),
  CONSTRAINT other_payments_check_no_ck CHECK (method <> 'check' OR length(btrim(coalesce(check_number,''))) > 0),
  CONSTRAINT other_payments_card_ck CHECK (method <> 'card' OR provider_payment_id IS NOT NULL)
);

GRANT SELECT, INSERT ON public.other_payments TO authenticated;
GRANT ALL ON public.other_payments TO service_role;

ALTER TABLE public.other_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners and admins can view other payments"
ON public.other_payments FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'owner') OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owners and admins can record cash or check payments"
ON public.other_payments FOR INSERT TO authenticated
WITH CHECK (
  (public.has_role(auth.uid(), 'owner') OR public.has_role(auth.uid(), 'admin'))
  AND taken_by = auth.uid()
  AND method IN ('cash','check')
  AND provider_payment_id IS NULL
  AND transaction_id IS NULL
);

CREATE INDEX other_payments_created_at_idx ON public.other_payments (created_at DESC);