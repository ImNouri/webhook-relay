import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const MAX_ATTEMPTS = 4;
const BACKOFF_MINUTES = [1, 5, 25, 0];

export async function GET(request: Request) {
  const secret = process.env.SWEEP_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = supabaseAdmin();
  const now = new Date().toISOString();

  const { data: due, error } = await sb
    .from("deliveries")
    .select("id, event_id, attempt, events(endpoint_id, payload, endpoints(destination_url, is_active))")
    .eq("status", "pending")
    .lte("next_attempt_at", now)
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const results: Array<{ id: string; outcome: string }> = [];

  for (const d of due ?? []) {
    const ev = d.events as unknown as {
      endpoint_id: string;
      payload: unknown;
      endpoints: { destination_url: string; is_active: boolean } | null;
    } | null;

    const dest = ev?.endpoints;
    if (!dest || !dest.is_active) {
      await sb.from("deliveries").update({ status: "dead", error: "Endpoint missing or paused" }).eq("id", d.id);
      results.push({ id: d.id, outcome: "dead" });
      continue;
    }

    const started = Date.now();
    let code: number | null = null;
    let failure: string | null = null;
    let ok = false;

    try {
      const res = await fetch(dest.destination_url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(ev.payload),
        signal: AbortSignal.timeout(8000),
      });
      code = res.status;
      ok = res.ok;
      if (!ok) failure = `Destination returned ${res.status}`;
    } catch (err) {
      failure = err instanceof Error ? err.message : "Unknown error";
    }

    const latency = Date.now() - started;

    if (ok) {
      await sb.from("deliveries").update({
        status: "success",
        response_code: code,
        latency_ms: latency,
        attempted_at: new Date().toISOString(),
      }).eq("id", d.id);
      results.push({ id: d.id, outcome: "success" });
      continue;
    }

    const nextAttempt = d.attempt + 1;
    if (nextAttempt > MAX_ATTEMPTS) {
      await sb.from("deliveries").update({
        status: "dead",
        response_code: code,
        latency_ms: latency,
        error: failure,
        attempted_at: new Date().toISOString(),
      }).eq("id", d.id);
      results.push({ id: d.id, outcome: "dead" });
    } else {
      const delay = BACKOFF_MINUTES[d.attempt - 1] ?? 60;
      const next = new Date(Date.now() + delay * 60_000).toISOString();

      await sb.from("deliveries").update({
        status: "failed",
        response_code: code,
        latency_ms: latency,
        error: failure,
        attempted_at: new Date().toISOString(),
      }).eq("id", d.id);

      await sb.from("deliveries").insert({
        event_id: d.event_id,
        attempt: nextAttempt,
        status: "pending",
        next_attempt_at: next,
      });
      results.push({ id: d.id, outcome: `retry in ${delay}m` });
    }
  }

  return NextResponse.json({ processed: results.length, results });
}
