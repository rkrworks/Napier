import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, "migrations");
const schemaPath = path.join(__dirname, "schema.sql");

const HEADER = `-- =============================================================================
-- NAPIER v2.0 - Complete Idempotent Supabase Schema
-- =============================================================================
-- GENERATED FILE — DO NOT EDIT MANUALLY.
-- Regenerate from supabase/migrations/*.sql via: node supabase/build-schema.mjs
--
-- RLS ACCESS MATRIX
-- +-----------------------+------------------+------------------+------------------+------------------+
-- | Table                 | SELECT           | INSERT           | UPDATE           | DELETE           |
-- +-----------------------+------------------+------------------+------------------+------------------+
-- | fare_cache            | service_role     | service_role     | service_role     | service_role     |
-- | raw_flight_prices     | service_role     | service_role     | service_role     | service_role     |
-- | airfare_index_metrics | anon, auth, svc  | service_role     | service_role     | service_role     |
-- | watched_routes        | owner (auth.uid) | owner (auth.uid) | owner (auth.uid) | owner (auth.uid) |
-- | activity_logs         | owner (actor_id) | DB trigger only  | none (immutable) | none (immutable) |
-- +-----------------------+------------------+------------------+------------------+------------------+
`;

const files = fs
  .readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();

const sections = files.map((file) => {
  const raw = fs.readFileSync(path.join(migrationsDir, file), "utf8").trim();
  return `-- -----------------------------------------------------------------------------\n-- Migration: ${file}\n-- -----------------------------------------------------------------------------\n${raw}`;
});

const output = `${HEADER}\n${sections.join("\n\n")}\n`;

if (process.argv.includes("--check")) {
  const existing = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, "utf8") : "";
  if (existing !== output) {
    console.error("supabase/schema.sql is out of sync with supabase/migrations/*.sql");
    process.exit(1);
  }
  console.log(`supabase/schema.sql matches ${files.length} migrations.`);
} else {
  fs.writeFileSync(schemaPath, output, "utf8");
  console.log(`Generated supabase/schema.sql from ${files.length} migrations.`);
}
