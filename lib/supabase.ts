import { createClient } from "@supabase/supabase-js";
import type {
  ParliamentEvent,
  StockPrice,
  EventSignal,
  DataFreshness,
} from "@/types";

/*
 * This app has its own Supabase project (loksabha-stock-signal). It used to
 * share Rajneeti's database; the old NEXT_PUBLIC_SUPABASE_* variables on
 * Vercel still point there, so they are deliberately not read any more.
 * The publishable key below is meant to be public — it only grants the
 * read-only access that RLS allows.
 */
const url =
  process.env.SIGNAL_SUPABASE_URL ?? "https://gupbmconzmgnquzgplaa.supabase.co";
const anon =
  process.env.SIGNAL_SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd1cGJtY29uem1nbnF1emdwbGFhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNDA4NDgsImV4cCI6MjExMjgxNjg0OH0.OxNkYNmV_jPdmREHuP93vbifZslRIpy9RQ-gAPu6B-Q";

export const supabase = createClient(url, anon);

/*
 * Writes (the daily cron) need the service-role key: RLS only lets the
 * public key read. Without it every upsert was rejected, which is why the
 * data stopped updating in June 2026. Server-only — never NEXT_PUBLIC_.
 */
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const writer = serviceKey
  ? createClient(url, serviceKey, { auth: { persistSession: false } })
  : null;

function requireWriter() {
  if (!writer) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set; the cron cannot write to the database."
    );
  }
  return writer;
}

/* ── Parliament events ─────────────────────────────────────────────── */
export async function getParliamentEvents(): Promise<ParliamentEvent[]> {
  const { data, error } = await supabase
    .from("parliament_events")
    .select("*")
    .order("date", { ascending: true });
  if (error) throw error;
  return data as ParliamentEvent[];
}

export async function getEventById(id: string): Promise<ParliamentEvent | null> {
  const { data, error } = await supabase
    .from("parliament_events")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as ParliamentEvent;
}

/* ── Stock prices ──────────────────────────────────────────────────── */
export async function getStockPrices(
  ticker: string,
  from: string,
  to: string
): Promise<StockPrice[]> {
  const { data, error } = await supabase
    .from("stock_prices")
    .select("*")
    .eq("ticker", ticker)
    .gte("date", from)
    .lte("date", to)
    .order("date", { ascending: true });
  if (error) throw error;
  return data as StockPrice[];
}

export async function upsertStockPrices(prices: StockPrice[]): Promise<void> {
  if (!prices.length) return;
  const { error } = await requireWriter()
    .from("stock_prices")
    .upsert(prices, { onConflict: "ticker,date" });
  if (error) throw error;
}

/* ── Signals ───────────────────────────────────────────────────────── */
export async function getSignals(): Promise<EventSignal[]> {
  const { data, error } = await supabase
    .from("signals")
    .select(`
      *,
      event:parliament_events(*)
    `);
  if (error) throw error;
  return data as unknown as EventSignal[];
}

export async function upsertSignal(
  sig: Omit<EventSignal, "event">
): Promise<void> {
  const { error } = await requireWriter()
    .from("signals")
    .upsert(
      {
        event_id:       sig.event_id,
        ret_tm1:        sig.ret_tm1,
        ret_t0:         sig.ret_t0,
        ret_t1:         sig.ret_t1,
        ret_t2:         sig.ret_t2,
        ret_t5:         sig.ret_t5,
        avg_daily_ret:  sig.avg_daily_ret,
        excess_t1:      sig.excess_t1,
        signal_strength: sig.signal_strength,
        computed_at:    new Date().toISOString(),
      },
      { onConflict: "event_id" }
    );
  if (error) throw error;
}

/* ── Freshness ─────────────────────────────────────────────────────── */
export async function getFreshness(key: string): Promise<DataFreshness | null> {
  const { data } = await supabase
    .from("data_freshness")
    .select("*")
    .eq("key", key)
    .single();
  return data as DataFreshness | null;
}

export async function setFreshness(
  key: string,
  meta?: Record<string, unknown>
): Promise<void> {
  await requireWriter().from("data_freshness").upsert({
    key,
    last_updated: new Date().toISOString(),
    metadata: meta ?? {},
  });
}
