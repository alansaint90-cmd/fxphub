-- REVIEW ONLY. Do not run against production without separate approval.
-- Dedicated table; no alteration or backfill of legacy capture/CRM data.
BEGIN;
CREATE TABLE smart_ia_submissions (
  id uuid PRIMARY KEY,
  form_slug text NOT NULL CHECK (form_slug = 'diagnostico-smart-ia'),
  form_version text NOT NULL,
  receipt_hash text NOT NULL, payload_hash text NOT NULL,
  full_name text NOT NULL, company_name text NOT NULL, segment text NOT NULL, phone text NOT NULL,
  acquisition text NOT NULL, volume text NOT NULL, organization text NOT NULL, challenge text NOT NULL,
  origin text NOT NULL, tracking jsonb NOT NULL,
  message_consent boolean NOT NULL DEFAULT false,
  consent_at timestamptz, consent_source text, consent_version text NOT NULL, consent_text text NOT NULL,
  whatsapp_clicked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz, is_deleted boolean NOT NULL DEFAULT false, modified_by uuid NOT NULL,
  CONSTRAINT smart_ia_consent CHECK (
    (message_consent AND consent_at IS NOT NULL AND consent_source IS NOT NULL)
    OR (NOT message_consent AND consent_at IS NULL AND consent_source IS NULL)
  )
);
COMMIT;
