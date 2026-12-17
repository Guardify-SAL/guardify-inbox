-- 071: Guardify Inbox as a service (inbox.guardify.cloud only)
--
-- Billing, support tickets, announcements and an append-only audit log.
--
-- Plans, per-account subscriptions with a free trial, manual payments
-- (Whish / OMT / bank / cash recorded by Guardify staff), upgrade
-- requests from clients, platform admins and platform-wide settings.
--
-- Additive: new tables plus one trigger on `accounts` that gives every
-- new workspace a trial. Existing rows are back-filled with a trial.

-- ---------------------------------------------------------------
-- 1. Plans (prices and limits editable from the platform admin panel)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS plans (
  id                     TEXT PRIMARY KEY,           -- 'starter' | 'business' | 'enterprise'
  name                   TEXT NOT NULL,
  tagline                TEXT,
  price_monthly          NUMERIC(10, 2),             -- NULL = custom price ("Contact us")
  currency               TEXT NOT NULL DEFAULT 'USD',
  max_members            INTEGER,                    -- NULL = unlimited
  broadcasts_enabled     BOOLEAN NOT NULL DEFAULT false,
  automations_enabled    BOOLEAN NOT NULL DEFAULT true,
  flows_enabled          BOOLEAN NOT NULL DEFAULT false,
  api_enabled            BOOLEAN NOT NULL DEFAULT false, -- public API, API keys, outgoing webhooks
  integrations_enabled   BOOLEAN NOT NULL DEFAULT false, -- ERP / CRM connectors (coming soon)
  features               TEXT[] NOT NULL DEFAULT '{}',   -- bullet points for the pricing table
  sort_order             INTEGER NOT NULL DEFAULT 0,
  is_public              BOOLEAN NOT NULL DEFAULT true,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO plans (id, name, tagline, price_monthly, max_members, broadcasts_enabled, automations_enabled, flows_enabled, api_enabled, integrations_enabled, features, sort_order)
VALUES
  ('starter', 'Starter', 'For small teams getting organised on WhatsApp', 29, 2,
    false, true, false, false, false,
    ARRAY['Shared WhatsApp inbox', 'Contacts, tags and notes', 'Sales pipeline', 'Message templates and quick replies', 'Basic automations', 'Message cost tracking'], 10),
  ('business', 'Business', 'For growing businesses that sell on WhatsApp', 79, 5,
    true, true, true, false, false,
    ARRAY['Everything in Starter', 'Broadcast campaigns', 'Chatbot menus (flows)', 'Advanced automations', 'Customer ratings and auto-assign', 'Phone notifications'], 20),
  ('enterprise', 'Enterprise', 'For companies that connect WhatsApp to their systems', NULL, NULL,
    true, true, true, true, true,
    ARRAY['Everything in Business', 'Full API access and webhooks', 'ERP and CRM integrations (coming soon)', 'Priority support and onboarding'], 30)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS plans_read ON plans;
CREATE POLICY plans_read ON plans FOR SELECT TO anon, authenticated USING (is_public);
REVOKE ALL ON plans FROM anon, authenticated;
GRANT SELECT ON plans TO anon, authenticated;

-- ---------------------------------------------------------------
-- 2. Platform-wide settings (one row)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_settings (
  id                    SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  trial_days            INTEGER NOT NULL DEFAULT 14 CHECK (trial_days BETWEEN 0 AND 90),
  trial_plan_id         TEXT NOT NULL DEFAULT 'business' REFERENCES plans(id),
  grace_days            INTEGER NOT NULL DEFAULT 5 CHECK (grace_days BETWEEN 0 AND 30),
  ai_addon_price        NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ai_addon_note         TEXT NOT NULL DEFAULT 'Connect your own AI provider key. AI usage is billed to you directly by your AI provider.',
  payment_instructions  TEXT NOT NULL DEFAULT E'Pay by Whish, OMT or bank transfer to Guardify SAL, then send us the receipt.\nYour plan is activated as soon as we confirm the payment.',
  support_email         TEXT,
  support_whatsapp      TEXT,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_settings_read ON platform_settings;
CREATE POLICY platform_settings_read ON platform_settings FOR SELECT TO anon, authenticated USING (true);
REVOKE ALL ON platform_settings FROM anon, authenticated;
GRANT SELECT ON platform_settings TO anon, authenticated;

-- ---------------------------------------------------------------
-- 3. Subscriptions (one per workspace)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS account_subscriptions (
  account_id          UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  plan_id             TEXT NOT NULL REFERENCES plans(id),
  status              TEXT NOT NULL DEFAULT 'trialing'
                        CHECK (status IN ('trialing', 'active', 'suspended', 'canceled')),
  trial_ends_at       TIMESTAMPTZ,
  current_period_end  TIMESTAMPTZ,
  ai_addon            BOOLEAN NOT NULL DEFAULT false,
  custom_price        NUMERIC(10, 2),            -- Enterprise / negotiated price
  admin_notes         TEXT,                      -- visible to Guardify staff only (API never returns it to clients)
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE account_subscriptions ENABLE ROW LEVEL SECURITY;
-- Clients read their subscription through /api/billing (server), which
-- strips admin_notes. No direct client access.
REVOKE ALL ON account_subscriptions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_account_trial()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days INTEGER;
  v_plan TEXT;
BEGIN
  SELECT trial_days, trial_plan_id INTO v_days, v_plan FROM platform_settings WHERE id = 1;

  INSERT INTO account_subscriptions (account_id, plan_id, status, trial_ends_at)
  VALUES (NEW.id, COALESCE(v_plan, 'business'), 'trialing', now() + make_interval(days => COALESCE(v_days, 14)))
  ON CONFLICT (account_id) DO NOTHING;
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.start_account_trial() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.start_account_trial() FROM PUBLIC;

DROP TRIGGER IF EXISTS accounts_start_trial ON accounts;
CREATE TRIGGER accounts_start_trial
  AFTER INSERT ON accounts
  FOR EACH ROW EXECUTE FUNCTION public.start_account_trial();

-- Back-fill any workspace created before this migration.
INSERT INTO account_subscriptions (account_id, plan_id, status, trial_ends_at)
SELECT a.id, 'business', 'trialing', now() + interval '14 days'
FROM accounts a
ON CONFLICT (account_id) DO NOTHING;

-- ---------------------------------------------------------------
-- 4. Payments recorded by Guardify staff
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_records (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id    UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  plan_id       TEXT REFERENCES plans(id),
  amount        NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  currency      TEXT NOT NULL DEFAULT 'USD',
  method        TEXT NOT NULL CHECK (method IN ('whish', 'omt', 'bank', 'cash', 'card', 'other')),
  reference     TEXT,
  months        INTEGER NOT NULL DEFAULT 1 CHECK (months BETWEEN 1 AND 36),
  period_start  TIMESTAMPTZ NOT NULL,
  period_end    TIMESTAMPTZ NOT NULL,
  recorded_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_records_account_idx ON payment_records(account_id, created_at DESC);
ALTER TABLE payment_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON payment_records FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 5. Plan / renewal requests from clients
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS upgrade_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id    UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  requested_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  plan_id       TEXT NOT NULL REFERENCES plans(id),
  ai_addon      BOOLEAN NOT NULL DEFAULT false,
  months        INTEGER NOT NULL DEFAULT 1 CHECK (months BETWEEN 1 AND 36),
  method        TEXT CHECK (method IN ('whish', 'omt', 'bank', 'cash', 'other')),
  note          TEXT,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'dismissed')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  handled_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS upgrade_requests_open_idx ON upgrade_requests(status, created_at DESC);
ALTER TABLE upgrade_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON upgrade_requests FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 6. Platform admins (Guardify staff who manage all clients)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_admins (
  user_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform_admins FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 6b. Extra seats, request kinds and platform-wide options
-- ---------------------------------------------------------------
ALTER TABLE account_subscriptions
  ADD COLUMN IF NOT EXISTS extra_seats INTEGER NOT NULL DEFAULT 0 CHECK (extra_seats BETWEEN 0 AND 500);

ALTER TABLE upgrade_requests
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'plan' CHECK (kind IN ('plan', 'seats', 'ai')),
  ADD COLUMN IF NOT EXISTS extra_seats INTEGER CHECK (extra_seats BETWEEN 1 AND 100);

ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS extra_seat_price NUMERIC(10, 2) NOT NULL DEFAULT 9 CHECK (extra_seat_price >= 0),
  ADD COLUMN IF NOT EXISTS signups_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS payment_methods TEXT[] NOT NULL DEFAULT ARRAY['bank', 'whish', 'omt', 'cash'],
  ADD COLUMN IF NOT EXISTS support_reply_hours INTEGER NOT NULL DEFAULT 4 CHECK (support_reply_hours BETWEEN 1 AND 168),
  -- Database-level limits (seats, paused sign-ups). OFF by default so a
  -- database shared with Guardify's own inbox is never limited; turned on
  -- only in the inbox.guardify.cloud project.
  ADD COLUMN IF NOT EXISTS enforce_limits BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE payment_records
  ADD COLUMN IF NOT EXISTS idempotency_key UUID UNIQUE;

-- ---------------------------------------------------------------
-- 6c. Support tickets (client <-> Guardify). Server-only access:
--     the API checks the workspace and strips internal notes.
-- ---------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS support_ticket_number_seq START 1001;

CREATE TABLE IF NOT EXISTS support_tickets (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number             BIGINT NOT NULL UNIQUE DEFAULT nextval('support_ticket_number_seq'),
  account_id         UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  subject            TEXT NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 200),
  category           TEXT NOT NULL DEFAULT 'question'
                       CHECK (category IN ('billing', 'setup', 'whatsapp', 'bug', 'feature', 'question')),
  priority           TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  -- open = waiting on Guardify, pending = waiting on the client
  status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending', 'solved', 'closed')),
  assigned_to        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  first_response_at  TIMESTAMPTZ,
  last_message_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER SEQUENCE support_ticket_number_seq OWNED BY support_tickets.number;
CREATE INDEX IF NOT EXISTS support_tickets_account_idx ON support_tickets(account_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON support_tickets(status, last_message_at DESC);
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON support_tickets FROM anon, authenticated;
REVOKE ALL ON SEQUENCE support_ticket_number_seq FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id    UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name  TEXT,
  author_kind  TEXT NOT NULL CHECK (author_kind IN ('client', 'staff', 'system')),
  body         TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 8000),
  -- Internal notes are only ever returned to Guardify staff.
  internal     BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT internal OR author_kind = 'staff')
);
CREATE INDEX IF NOT EXISTS support_ticket_messages_ticket_idx ON support_ticket_messages(ticket_id, created_at);
ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON support_ticket_messages FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 6d. Announcements shown inside client workspaces
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_announcements (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  body        TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 1000),
  style       TEXT NOT NULL DEFAULT 'info' CHECK (style IN ('info', 'warning', 'success')),
  audience    TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'trial', 'paying')),
  starts_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at     TIMESTAMPTZ,
  published   BOOLEAN NOT NULL DEFAULT false,
  created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);
ALTER TABLE platform_announcements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform_announcements FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 6e. Audit log of every platform-admin and billing action.
--     Append-only: updates, deletes and truncates are refused for
--     everyone, the service role included. No FK on account_id so the
--     record survives a deleted workspace.
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_audit_log (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id     UUID,
  actor_email  TEXT,
  action       TEXT NOT NULL CHECK (char_length(action) BETWEEN 1 AND 80),
  category     TEXT NOT NULL DEFAULT 'other'
                 CHECK (category IN ('billing', 'access', 'plans', 'support', 'security', 'settings', 'other')),
  target_account UUID,
  summary      TEXT NOT NULL CHECK (char_length(summary) <= 500),
  details      JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip           TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_audit_log_created_idx ON platform_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS platform_audit_log_account_idx ON platform_audit_log(target_account, created_at DESC);
ALTER TABLE platform_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform_audit_log FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON platform_audit_log FROM service_role;

CREATE OR REPLACE FUNCTION public.platform_audit_log_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'platform_audit_log is append-only' USING ERRCODE = '42501';
END;
$$;
REVOKE ALL ON FUNCTION public.platform_audit_log_immutable() FROM PUBLIC;

DROP TRIGGER IF EXISTS platform_audit_log_no_update ON platform_audit_log;
CREATE TRIGGER platform_audit_log_no_update
  BEFORE UPDATE OR DELETE ON platform_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.platform_audit_log_immutable();
DROP TRIGGER IF EXISTS platform_audit_log_no_truncate ON platform_audit_log;
CREATE TRIGGER platform_audit_log_no_truncate
  BEFORE TRUNCATE ON platform_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.platform_audit_log_immutable();

-- ---------------------------------------------------------------
-- 6f. Seat limits enforced in the database (H1): any insert or revival
--     of an invitation, through the API or directly, must fit the plan.
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.account_seat_limit(p_account_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p.max_members IS NULL THEN NULL ELSE p.max_members + COALESCE(s.extra_seats, 0) END
  FROM account_subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.account_id = p_account_id
$$;
ALTER FUNCTION public.account_seat_limit(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.account_seat_limit(UUID) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.enforce_invitation_seats()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enforce BOOLEAN;
  v_limit INTEGER;
  v_used INTEGER;
BEGIN
  SELECT enforce_limits INTO v_enforce FROM platform_settings WHERE id = 1;
  IF NOT COALESCE(v_enforce, false) THEN RETURN NEW; END IF;
  -- Only a pending, unexpired invitation takes a seat.
  IF NEW.accepted_at IS NOT NULL OR NEW.expires_at <= now() THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.accepted_at IS NULL AND OLD.expires_at > now() AND OLD.account_id = NEW.account_id THEN
    RETURN NEW; -- already counted
  END IF;
  -- Serialise seat checks per workspace.
  PERFORM 1 FROM accounts WHERE id = NEW.account_id FOR UPDATE;
  v_limit := account_seat_limit(NEW.account_id);
  IF v_limit IS NULL THEN RETURN NEW; END IF;
  SELECT (SELECT count(*) FROM profiles WHERE account_id = NEW.account_id)
       + (SELECT count(*) FROM account_invitations
          WHERE account_id = NEW.account_id AND accepted_at IS NULL AND expires_at > now() AND id <> NEW.id)
    INTO v_used;
  IF v_used >= v_limit THEN
    RAISE EXCEPTION 'Your plan includes up to % team members. Add seats to invite more.', v_limit
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
ALTER FUNCTION public.enforce_invitation_seats() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_invitation_seats() FROM PUBLIC;

DROP TRIGGER IF EXISTS account_invitations_seats ON account_invitations;
CREATE TRIGGER account_invitations_seats
  BEFORE INSERT OR UPDATE ON account_invitations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_invitation_seats();

-- ---------------------------------------------------------------
-- 6g. Recording a payment, atomically (M2). One call locks the
--     subscription, works out the new period, writes the payment and
--     activates the plan. A repeated call with the same idempotency key
--     returns the first payment instead of recording it twice.
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_platform_payment(
  p_account_id UUID,
  p_plan_id TEXT,
  p_amount NUMERIC,
  p_currency TEXT,
  p_method TEXT,
  p_reference TEXT,
  p_months INTEGER,
  p_recorded_by UUID,
  p_idempotency_key UUID,
  p_extra_seats INTEGER,
  p_ai_addon BOOLEAN
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub account_subscriptions%ROWTYPE;
  v_existing payment_records%ROWTYPE;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_payment payment_records%ROWTYPE;
BEGIN
  SELECT * INTO v_sub FROM account_subscriptions WHERE account_id = p_account_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing FROM payment_records WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('payment', to_jsonb(v_existing), 'subscription', to_jsonb(v_sub), 'duplicate', true);
    END IF;
  END IF;

  -- Paying early keeps the remaining paid days; a trial does not carry over.
  IF v_sub.status = 'active' AND v_sub.current_period_end IS NOT NULL AND v_sub.current_period_end > now() THEN
    v_start := v_sub.current_period_end;
  ELSE
    v_start := now();
  END IF;
  v_end := v_start + make_interval(months => p_months);

  INSERT INTO payment_records (account_id, plan_id, amount, currency, method, reference, months,
                               period_start, period_end, recorded_by, idempotency_key)
  VALUES (p_account_id, p_plan_id, p_amount, p_currency, p_method, p_reference, p_months,
          v_start, v_end, p_recorded_by, p_idempotency_key)
  RETURNING * INTO v_payment;

  UPDATE account_subscriptions
  SET plan_id = p_plan_id,
      status = 'active',
      current_period_end = v_end,
      extra_seats = COALESCE(p_extra_seats, extra_seats),
      ai_addon = COALESCE(p_ai_addon, ai_addon),
      updated_at = now()
  WHERE account_id = p_account_id
  RETURNING * INTO v_sub;

  UPDATE upgrade_requests SET status = 'done', handled_at = now()
  WHERE account_id = p_account_id AND status = 'open';

  RETURN jsonb_build_object('payment', to_jsonb(v_payment), 'subscription', to_jsonb(v_sub), 'duplicate', false);
END;
$$;
ALTER FUNCTION public.record_platform_payment(UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT, INTEGER, UUID, UUID, INTEGER, BOOLEAN) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_platform_payment(UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT, INTEGER, UUID, UUID, INTEGER, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_platform_payment(UUID, TEXT, NUMERIC, TEXT, TEXT, TEXT, INTEGER, UUID, UUID, INTEGER, BOOLEAN) TO service_role;

-- ---------------------------------------------------------------
-- 6h. Paused sign-ups, enforced in the database (M1). Runs before the
--     auth user is created, so a refused sign-up leaves nothing behind.
--     People signing up from a valid invitation are always let through.
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_paused_signups()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enforce BOOLEAN;
  v_open BOOLEAN;
  v_hash TEXT := NEW.raw_user_meta_data->>'invite_token_hash';
BEGIN
  SELECT enforce_limits, signups_enabled INTO v_enforce, v_open FROM platform_settings WHERE id = 1;
  IF NOT COALESCE(v_enforce, false) OR COALESCE(v_open, true) THEN RETURN NEW; END IF;
  IF v_hash IS NOT NULL AND EXISTS (
    SELECT 1 FROM account_invitations
    WHERE token_hash = v_hash AND accepted_at IS NULL AND expires_at > now()
  ) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'New sign-ups are paused' USING ERRCODE = 'P0001';
END;
$$;
ALTER FUNCTION public.guard_paused_signups() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.guard_paused_signups() FROM PUBLIC;

DROP TRIGGER IF EXISTS guard_paused_signups ON auth.users;
CREATE TRIGGER guard_paused_signups
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_paused_signups();

-- ---------------------------------------------------------------
-- 7. Keep the "join a team" safety check complete: real billing data
--    counts as data. account_subscriptions is NOT listed because every
--    workspace gets one automatically at creation.
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_invitation(
  p_token_hash TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_inv account_invitations%ROWTYPE;
  v_old_account_id UUID;
  v_old_account_owner UUID;
  v_has_other_members BOOLEAN;
  v_has_data BOOLEAN;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM account_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found' USING ERRCODE = '22023';
  END IF;
  IF v_inv.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invitation has already been redeemed'
      USING ERRCODE = '22023';
  END IF;
  IF v_inv.expires_at <= NOW() THEN
    RAISE EXCEPTION 'Invitation has expired' USING ERRCODE = '22023';
  END IF;

  SELECT p.account_id, a.owner_user_id
  INTO v_old_account_id, v_old_account_owner
  FROM profiles p
  JOIN accounts a ON a.id = p.account_id
  WHERE p.user_id = v_caller_id
  FOR UPDATE OF p, a;

  IF v_old_account_id IS NULL THEN
    RAISE EXCEPTION 'Caller has no profile' USING ERRCODE = '42501';
  END IF;

  IF v_old_account_id = v_inv.account_id THEN
    RAISE EXCEPTION 'You are already a member of this account'
      USING ERRCODE = '23505';
  END IF;

  IF v_old_account_owner <> v_caller_id THEN
    RAISE EXCEPTION 'You are already in a shared account; sign up with a different email to join this one'
      USING ERRCODE = '23505';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE account_id = v_old_account_id
      AND user_id <> v_caller_id
  ) INTO v_has_other_members;

  IF v_has_other_members THEN
    RAISE EXCEPTION 'Your account has other members; remove them or transfer ownership before joining another account'
      USING ERRCODE = '23505';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM contacts WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM conversations WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM broadcasts WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automations WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automation_logs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automation_pending_executions WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM flows WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM flow_runs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM pipelines WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM deals WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM message_templates WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM tags WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM custom_fields WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM contact_notes WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM whatsapp_config WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM api_keys WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM webhook_endpoints WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM quick_replies WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM notifications WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_configs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_knowledge_documents WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_knowledge_chunks WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_usage_log WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM message_charges WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM csat_ratings WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM growth_settings WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM order_submissions WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM push_subscriptions WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM shopify_events WHERE account_id = v_old_account_id
    -- Tables added by 071 (billing)
    UNION ALL SELECT 1 FROM payment_records WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM upgrade_requests WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM support_tickets WHERE account_id = v_old_account_id
    LIMIT 1
  ) INTO v_has_data;

  IF v_has_data THEN
    RAISE EXCEPTION 'Your account already contains data; sign up with a different email to join this one'
      USING ERRCODE = '23505';
  END IF;

  -- Seat limit (inbox.guardify.cloud only). The pending invitation already
  -- held a seat; refuse if members alone have reached the limit.
  IF COALESCE((SELECT enforce_limits FROM platform_settings WHERE id = 1), false) THEN
    PERFORM 1 FROM accounts WHERE id = v_inv.account_id FOR UPDATE;
    IF account_seat_limit(v_inv.account_id) IS NOT NULL
       AND (SELECT count(*) FROM profiles WHERE account_id = v_inv.account_id) >= account_seat_limit(v_inv.account_id) THEN
      RAISE EXCEPTION 'This team has no free seats. Ask the owner to add seats.' USING ERRCODE = '23505';
    END IF;
  END IF;

  UPDATE profiles
  SET account_id = v_inv.account_id,
      account_role = v_inv.role
  WHERE user_id = v_caller_id;

  UPDATE account_invitations
  SET accepted_at = NOW(),
      accepted_by_user_id = v_caller_id
  WHERE id = v_inv.id;

  DELETE FROM accounts WHERE id = v_old_account_id;

  RETURN v_inv.account_id;
END;
$$;

ALTER FUNCTION public.redeem_invitation(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.redeem_invitation(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_invitation(TEXT) TO authenticated;
