"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type EventRow = {
  id: string;
  idempotency_key: string | null;
  received_at: string;
  payload: unknown;
};

type DeliveryRow = {
  id: number;
  event_id: string;
  attempt: number;
  status: string;
  response_code: number | null;
  latency_ms: number | null;
  error: string | null;
  attempted_at: string;
  next_attempt_at: string | null;
};

function EndpointEventsInner() {
  const params = useParams<{ id: string }>();
  const endpointId = params.id;

  const [events, setEvents] = useState<EventRow[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  async function load() {
    const sb = supabaseBrowser();

    const { data: evs } = await sb
      .from("events")
      .select("id, idempotency_key, received_at, payload")
      .eq("endpoint_id", endpointId)
      .order("received_at", { ascending: false })
      .limit(50);
    setEvents(evs ?? []);

    if (evs && evs.length > 0) {
      const { data: dels } = await sb
        .from("deliveries")
        .select(
          "id, event_id, attempt, status, response_code, latency_ms, error, attempted_at, next_attempt_at",
        )
        .in("event_id", evs.map((e) => e.id))
        .order("attempt", { ascending: true });
      setDeliveries(dels ?? []);
    } else {
      setDeliveries([]);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpointId]);

  const statusColour = (s: string) =>
    s === "success"
      ? "text-accent"
      : s === "failed"
        ? "text-amber-400"
        : s === "dead"
          ? "text-rose-400"
          : "text-muted";

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 space-y-6">
      <Link href="/" className="text-xs text-muted hover:text-ink">
        ← Endpoints
      </Link>

      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Events</h1>
        <p className="mt-1 text-sm text-muted">
          {events.length} received · newest first
        </p>
      </header>

      <ul className="space-y-2">
        {events.map((ev) => {
          const dels = deliveries
            .filter((d) => d.event_id === ev.id)
            .sort((a, b) => a.attempt - b.attempt);
          const latest = dels[dels.length - 1];
          const isOpen = open === ev.id;

          return (
            <li
              key={ev.id}
              className="overflow-hidden rounded-2xl border border-line bg-surface"
            >
              <button
                onClick={() => setOpen(isOpen ? null : ev.id)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-surface-2"
              >
                <span className="min-w-0">
                  <span className="block truncate font-mono text-xs text-muted">
                    {ev.id.slice(0, 8)} · {ev.idempotency_key ?? "no key"}
                  </span>
                  <span className="mt-0.5 block truncate text-sm">
                    {new Date(ev.received_at).toLocaleString("en-GB", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {latest && (
                    <span
                      className={`font-mono text-xs ${statusColour(latest.status)}`}
                    >
                      {latest.status.toUpperCase()}
                    </span>
                  )}
                  <span className="font-mono text-xs text-muted">
                    {dels.length} attempt{dels.length === 1 ? "" : "s"}
                  </span>
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-line/60 px-5 py-4 space-y-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted">
                      Payload
                    </p>
                    <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-base p-3 font-mono text-xs text-muted">
                      {JSON.stringify(ev.payload, null, 2)}
                    </pre>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted">
                      Delivery attempts
                    </p>
                    <table className="mt-2 w-full text-left font-mono text-xs">
                      <thead className="text-muted">
                        <tr>
                          <th className="py-1 font-normal">#</th>
                          <th className="py-1 font-normal">Status</th>
                          <th className="py-1 font-normal">Code</th>
                          <th className="py-1 font-normal">Latency</th>
                          <th className="py-1 font-normal">When</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dels.map((d) => (
                          <tr key={d.id} className="border-t border-line/40">
                            <td className="py-1.5">{d.attempt}</td>
                            <td className={`py-1.5 ${statusColour(d.status)}`}>
                              {d.status}
                            </td>
                            <td className="py-1.5">
                              {d.response_code ?? "—"}
                            </td>
                            <td className="py-1.5">
                              {d.latency_ms != null ? `${d.latency_ms}ms` : "—"}
                            </td>
                            <td className="py-1.5 text-muted">
                              {new Date(d.attempted_at).toLocaleTimeString(
                                "en-GB",
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {latest?.error && (
                      <p className="mt-2 text-xs text-rose-400">
                        {latest.error}
                      </p>
                    )}
                    {latest?.status === "pending" && latest.next_attempt_at && (
                      <p className="mt-2 text-xs text-amber-400">
                        Next attempt at{" "}
                        {new Date(latest.next_attempt_at).toLocaleTimeString(
                          "en-GB",
                        )}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
        {events.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line p-10 text-center">
            <p className="text-sm font-medium">No events yet</p>
            <p className="mt-1 text-sm text-muted">
              POST a signed webhook to the ingest URL for this endpoint.
            </p>
          </li>
        )}
      </ul>
    </main>
  );
}

export default function EndpointEvents() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-6 py-10">
          <p className="text-sm text-muted">Loading…</p>
        </main>
      }
    >
      <EndpointEventsInner />
    </Suspense>
  );
}
