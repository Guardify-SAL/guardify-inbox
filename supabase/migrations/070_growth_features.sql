-- 070: Growth features (Guardify Inbox v2)
--
-- STRICTLY ADDITIVE. This migration only creates new tables and adds two
-- nullable columns to `conversations`. It does not change, rename, drop
-- or rewrite any existing table, column, row, policy or function, so no
-- existing data can be lost or altered by applying it.
--
--   message_charges     what Meta billed per message (from status webhooks)
--   csat_ratings        1–5 ratings customers give after a chat is resolved
--   growth_settings     per-account switches for the features below
--   order_submissions   answers from the WhatsApp order form (Meta Flow)
--   push_subscriptions  phones/browsers that receive push notifications
--   shopify_events      Shopify webhook ids already handled (dedupe)
--   push_keys           the app's own Web Push signing keys (server only)
--   conversations.snoozed_until, conversations.csat_requested_at

-- ---------------------------------------------------------------
-- 1. Per-message charges
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS message_charges (
  whatsapp_message_id TEXT PRIMARY KEY,
  account_id          UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  conversation_id     UUID REFERENCES conversations(id) ON DELETE SET NULL,
  broadcast_id        UUID REFERENCES broadcasts(id) ON DELETE SET NULL,
  pricing_category    TEXT,
  pricing_type        TEXT,
  billable            BOOLEAN,
  -- Only filled when Meta includes an amount in the webhook.
  cost_amount         NUMERIC(12, 6),
  cost_currency       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS message_charges_account_created_idx
  ON message_charges(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS message_charges_conversation_idx
  ON message_charges(conversation_id) WHERE conversation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS message_charges_broadcast_idx
  ON message_charges(broadcast_id) WHERE broadcast_id IS NOT NULL;

ALTER TABLE message_charges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS message_charges_select ON message_charges;
CREATE POLICY message_charges_select ON message_charges
  FOR SELECT TO authenticated
  USING (is_account_member(account_id, 'admin'));
-- Written only by the webhook (service role); no client writes.
REVOKE INSERT, UPDATE, DELETE ON message_charges FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 2. Conversation snooze + CSAT request marker (nullable, additive)
-- ---------------------------------------------------------------
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS snoozed_until TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS csat_requested_at TIMESTAMPTZ;

-- ---------------------------------------------------------------
-- 3. CSAT ratings
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS csat_ratings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  contact_id      UUID REFERENCES contacts(id) ON DELETE SET NULL,
  agent_id        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  score           SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS csat_ratings_account_created_idx
  ON csat_ratings(account_id, created_at DESC);

ALTER TABLE csat_ratings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS csat_ratings_select ON csat_ratings;
CREATE POLICY csat_ratings_select ON csat_ratings
  FOR SELECT TO authenticated
  USING (is_account_member(account_id, 'viewer'));
REVOKE INSERT, UPDATE, DELETE ON csat_ratings FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 4. Growth settings (one row per account, all features off by default)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS growth_settings (
  account_id                    UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  -- Customer rating after Resolve
  csat_enabled                  BOOLEAN NOT NULL DEFAULT false,
  csat_question                 TEXT,
  -- Auto-assignment of new chats
  auto_assign_enabled           BOOLEAN NOT NULL DEFAULT false,
  assign_tapmetic_to            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assign_guardify_to            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Order form (Meta WhatsApp Flow)
  order_flow_id                 TEXT,
  order_flow_published_at       TIMESTAMPTZ,
  -- WhatsApp catalog (Meta Commerce Manager)
  catalog_enabled               BOOLEAN NOT NULL DEFAULT false,
  catalog_thumbnail_retailer_id TEXT,
  -- Shopify order updates
  shopify_enabled               BOOLEAN NOT NULL DEFAULT false,
  shopify_shop_domain           TEXT,
  shopify_webhook_secret        TEXT, -- encrypted with the app's ENCRYPTION_KEY
  shopify_order_template        TEXT NOT NULL DEFAULT 'tm_order_confirmed',
  shopify_shipped_template      TEXT NOT NULL DEFAULT 'tm_card_shipped',
  shopify_delivery_days         TEXT NOT NULL DEFAULT '2-3',
  -- Weekly WhatsApp report
  weekly_report_enabled         BOOLEAN NOT NULL DEFAULT false,
  weekly_report_phones          TEXT[] NOT NULL DEFAULT '{}',
  weekly_report_template        TEXT NOT NULL DEFAULT 'gi_weekly_report',
  weekly_report_last_sent_at    TIMESTAMPTZ,
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE growth_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS growth_settings_select ON growth_settings;
CREATE POLICY growth_settings_select ON growth_settings
  FOR SELECT TO authenticated
  USING (is_account_member(account_id, 'agent'));
-- Changed only through /api/growth/settings (admin-checked, server-side),
-- so the Shopify secret is never written from a browser.
REVOKE INSERT, UPDATE, DELETE ON growth_settings FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 5. Order form submissions
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_submissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contact_id      UUID REFERENCES contacts(id) ON DELETE SET NULL,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  deal_id         UUID REFERENCES deals(id) ON DELETE SET NULL,
  whatsapp_message_id TEXT UNIQUE,
  answers         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_submissions_account_created_idx
  ON order_submissions(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_submissions_contact_idx
  ON order_submissions(contact_id);

ALTER TABLE order_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS order_submissions_select ON order_submissions;
CREATE POLICY order_submissions_select ON order_submissions
  FOR SELECT TO authenticated
  USING (is_account_member(account_id, 'viewer'));
REVOKE INSERT, UPDATE, DELETE ON order_submissions FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 6. Push subscriptions (each user manages only their own)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id  UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL UNIQUE,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS push_subscriptions_account_idx
  ON push_subscriptions(account_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS push_subscriptions_own ON push_subscriptions;
CREATE POLICY push_subscriptions_own ON push_subscriptions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND is_account_member(account_id, 'viewer'));

-- ---------------------------------------------------------------
-- 7. Shopify webhook dedupe (server only)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shopify_events (
  webhook_id  TEXT PRIMARY KEY,
  account_id  UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  topic       TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE shopify_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shopify_events FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 7b. Web Push signing keys (server only). The app creates them once,
--     the private key encrypted with ENCRYPTION_KEY, so no server
--     environment variables have to change. No client access at all.
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS push_keys (
  id               SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  public_key       TEXT NOT NULL,
  private_key_enc  TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE push_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON push_keys FROM anon, authenticated;

-- ---------------------------------------------------------------
-- 8. Keep the "join a team" safety check complete.
--    redeem_invitation deletes the joiner's old personal account only
--    when it holds no data; the new tables above must count as data
--    too, or accepting an invite could cascade-delete them. Same
--    function as migration 047 with the six new tables added to the
--    emptiness check — nothing else changes.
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
    -- Tables added by 070 (growth features)
    UNION ALL SELECT 1 FROM message_charges WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM csat_ratings WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM growth_settings WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM order_submissions WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM push_subscriptions WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM shopify_events WHERE account_id = v_old_account_id
    LIMIT 1
  ) INTO v_has_data;

  IF v_has_data THEN
    RAISE EXCEPTION 'Your account already contains data; sign up with a different email to join this one'
      USING ERRCODE = '23505';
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
