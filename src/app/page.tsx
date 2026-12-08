"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type Endpoint = {
  id: string;
  name: string;
  destination_url: string;
  secret: string;
  is_active: boolean;
};

export default function Home() {
  const [email, setEmail] = useState<string | null>(null);
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [name, setName] = useState("");
  const [destination, setDestination] = useState("");
  const [revealed, setRevealed] = useState<string | null>(null);

  async function load() {
    const sb = supabaseBrowser();
    const { data: u } = await sb.auth.getUser();
    setEmail(u.user?.email ?? null);
    if (!u.user) return;

    const { data } = await sb
      .from("endpoints")
      .select("id, name, destination_url, secret, is_active")
      .eq("owner_id", u.user.id)
      .order("created_at", { ascending: false });
    setEndpoints(data ?? []);
  }

  useEffect(() => {
    // Initial fetch on mount is intentional.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  function randomSecret() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  async function create() {
    if (!name.trim() || !destination.startsWith("http")) {
      return alert("Name and a full http(s) destination URL are required");
    }
    const sb = supabaseBrowser();
    const { data: u } = await sb.auth.getUser();
    if (!u.user) return alert("Sign in first");

    const { error } = await sb.from("endpoints").insert({
      owner_id: u.user.id,
      name: name.trim(),
      destination_url: destination.trim(),
      secret: randomSecret(),
    });
    if (error) return alert(error.message);
    setName("");
    setDestination("");
    await load();
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12 space-y-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Endpoints</h1>
        <p className="mt-1 text-sm text-muted">{email ?? "Not signed in"}</p>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-sm font-medium">New endpoint</h2>
        <p className="mt-1 text-sm text-muted">
          Where webhooks are forwarded to, plus a signing secret.
        </p>
        <div className="mt-4 space-y-2">
          <input
            className="w-full rounded-xl border border-line bg-base px-4 py-2.5 text-sm outline-none placeholder:text-muted/70 focus:border-muted"
            placeholder="Name, e.g. Stripe payments"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex gap-2">
            <input
              className="flex-1 rounded-xl border border-line bg-base px-4 py-2.5 font-mono text-sm outline-none placeholder:text-muted/70 focus:border-muted"
              placeholder="https://myapp.com/webhooks"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
            <button
              className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-base transition hover:brightness-110"
              onClick={create}
            >
              Create
            </button>
          </div>
        </div>
      </section>

      <section className="space-y-2">
        {endpoints.map((ep) => (
          <div
            key={ep.id}
            className="rounded-2xl border border-line bg-surface p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{ep.name}</p>
                <p className="mt-0.5 truncate font-mono text-xs text-muted">
                  {ep.destination_url}
                </p>
              </div>
              <span
                className={`shrink-0 font-mono text-xs ${
                  ep.is_active ? "text-accent" : "text-muted"
                }`}
              >
                {ep.is_active ? "ACTIVE" : "PAUSED"}
              </span>
            </div>

            <p className="mt-4 text-xs text-muted">Ingest URL</p>
            <a
              href={`/in/${ep.id}`}
              className="block truncate font-mono text-xs text-accent"
            >
              /in/{ep.id}
            </a>
            <a
              href={`/endpoints/${ep.id}`}
              className="mt-2 inline-block text-xs text-muted transition hover:text-ink"
            >
              View events →
            </a>

            <div className="mt-3 flex items-center gap-2">
              <p className="text-xs text-muted">Secret</p>
              <button
                className="rounded-lg border border-line px-2 py-1 text-xs transition hover:border-muted"
                onClick={() => setRevealed(revealed === ep.id ? null : ep.id)}
              >
                {revealed === ep.id ? "Hide" : "Show"}
              </button>
            </div>
            <p className="mt-1 break-all font-mono text-xs text-muted">
              {revealed === ep.id ? ep.secret : "•".repeat(32)}
            </p>
          </div>
        ))}
        {endpoints.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line p-10 text-center">
            <p className="text-sm font-medium">No endpoints yet</p>
            <p className="mt-1 text-sm text-muted">
              Create one above to get an ingest URL.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
