import postgres from 'postgres';
import { readFileSync } from 'node:fs';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL necessária para preparar Smart IA.');
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
 await sql.begin(async tx => {
  await tx`SELECT pg_advisory_xact_lock(739204711)`;
  const [row] = await tx`SELECT to_regclass('smart_ia_submissions') AS name`;
  if (!row.name) {
   const migration = readFileSync(new URL('../docs/smart-ia/migration.sql', import.meta.url), 'utf8').replace(/^BEGIN;\s*$/m, '').replace(/^COMMIT;\s*$/m, '');
   await tx.unsafe(migration);
  }
  await tx`ALTER TABLE smart_ia_submissions ADD COLUMN IF NOT EXISTS notification_status text NOT NULL DEFAULT 'pending', ADD COLUMN IF NOT EXISTS notification_sent_at timestamptz, ADD COLUMN IF NOT EXISTS notification_provider_id text, ADD COLUMN IF NOT EXISTS notification_attempt_at timestamptz`;
 });
 console.log('Smart IA: schema preparado.');
} finally { await sql.end({ timeout: 5 }); }
