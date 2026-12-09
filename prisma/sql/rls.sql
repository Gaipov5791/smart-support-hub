-- Колонка организации на чанках, роль приложения и политики RLS.
-- Запускать от владельца схемы (DIRECT_URL), после prisma db push.
-- Если в DocumentChunk уже есть строки со старой схемы, сначала выполните
-- блок ALTER/UPDATE ниже, и только потом prisma db push.

ALTER TABLE "DocumentChunk" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;

UPDATE "DocumentChunk" AS dc
SET "organizationId" = d."organizationId"
FROM "Document" AS d
WHERE dc."documentId" = d.id
  AND dc."organizationId" IS NULL;

DELETE FROM "DocumentChunk" WHERE "organizationId" IS NULL;

ALTER TABLE "DocumentChunk" ALTER COLUMN "organizationId" SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;

-- Supabase's postgres role is not a superuser, so it cannot change the SUPERUSER attribute.
-- NOBYPASSRLS is set on create. This second step only repairs a role that already existed.
DO $$
BEGIN
  EXECUTE 'ALTER ROLE app_user NOBYPASSRLS';
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Could not set NOBYPASSRLS on app_user. Confirm rolbypassrls is false before using this role as DATABASE_URL.';
END
$$;

-- Пароль задаётся отдельно и попадает только в DATABASE_URL:
--   ALTER ROLE app_user WITH PASSWORD 'choose-a-password';

GRANT USAGE ON SCHEMA public TO app_user;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "Organization",
  "User",
  "Document",
  "DocumentChunk",
  "Assistant",
  "Conversation",
  "Message"
TO app_user;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

DO $$
DECLARE
  function_signature text;
BEGIN
  SELECT p.oid::regprocedure::text
  INTO function_signature
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'match_document_chunks_hybrid';

  IF function_signature IS NULL THEN
    RAISE EXCEPTION 'match_document_chunks_hybrid is missing. Run prisma/sql/match_document_chunks_hybrid.sql first';
  END IF;

  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO app_user', function_signature);
END
$$;

ALTER TABLE "Document" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Document" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_org_isolation ON "Document";
CREATE POLICY document_org_isolation ON "Document"
  USING ("organizationId" = current_setting('app.organization_id', true))
  WITH CHECK ("organizationId" = current_setting('app.organization_id', true));

ALTER TABLE "DocumentChunk" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DocumentChunk" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS chunk_org_isolation ON "DocumentChunk";
CREATE POLICY chunk_org_isolation ON "DocumentChunk"
  USING ("organizationId" = current_setting('app.organization_id', true))
  WITH CHECK ("organizationId" = current_setting('app.organization_id', true));
