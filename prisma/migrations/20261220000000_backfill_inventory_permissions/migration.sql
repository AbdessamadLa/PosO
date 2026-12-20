-- Workspaces bootstrapped before the inventory slice never received the new
-- owner-role permissions. Restore them without touching custom roles.
INSERT INTO "role_permissions" ("id", "business_id", "role_id", "permission_key")
SELECT gen_random_uuid(), "r"."business_id", "r"."id", "p"."key"
FROM "roles" AS "r"
JOIN "permissions" AS "p"
  ON "p"."key" IN ('inventory.read', 'inventory.manage')
WHERE "r"."is_system" = TRUE
ON CONFLICT ("business_id", "role_id", "permission_key") DO NOTHING;
