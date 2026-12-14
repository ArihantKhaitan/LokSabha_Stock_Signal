/**
 * Seed script: inserts all real parliament events into Supabase.
 * Run once: npm run seed
 * Safe to re-run — uses upsert (no duplicates).
 */
import { createClient } from "@supabase/supabase-js";
import { PARLIAMENT_EVENTS } from "../lib/parliament";

const url  = process.env.SIGNAL_SUPABASE_URL ?? "https://gupbmconzmgnquzgplaa.supabase.co";
const key  = process.env.SUPABASE_SERVICE_ROLE_KEY!; // writes need the service role
const db   = createClient(url, key);

async function seed() {
  console.log(`\nSeeding ${PARLIAMENT_EVENTS.length} parliament events…`);

  const { error } = await db
    .from("parliament_events")
    .upsert(PARLIAMENT_EVENTS, { onConflict: "id" });

  if (error) {
    console.error("❌ Seed failed:", error.message);
    process.exit(1);
  }

  console.log(`✅ Seeded ${PARLIAMENT_EVENTS.length} events successfully.`);

  // Verify
  const { count } = await db
    .from("parliament_events")
    .select("*", { count: "exact", head: true });

  console.log(`   Table now has ${count} rows.`);
}

seed();
