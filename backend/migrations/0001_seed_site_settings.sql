-- Custom SQL migration file, put your code below! --
INSERT INTO "site_settings" ("email", "phone", "location", "social_links")
SELECT 'admin@sixfern.com', '', '', '{}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM "site_settings");