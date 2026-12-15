-- Pre-auth workspace resolution (ADR-031).
-- Login needs to resolve a workspace slug before the tenant context is known.
-- businesses has RLS enabled, so a normal tenant query cannot see rows without
-- app.business_id. This function is narrowly scoped and returns only the fields
-- needed to start an authenticated tenant-scoped flow.

CREATE OR REPLACE FUNCTION auth_resolve_workspace(slug_input text)
RETURNS TABLE (
  business_id uuid,
  slug text,
  name text,
  status "BusinessStatus"
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.id, b.slug, b.name, b.status
  FROM businesses b
  WHERE b.slug = lower(trim(slug_input))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION auth_resolve_workspace(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pos_app') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION auth_resolve_workspace(text) TO pos_app';
  END IF;
END
$$;
