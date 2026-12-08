"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function signUp() {
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signUp({ email, password });
    setIsError(!!error);
    setMessage(error ? error.message : "Account created — you are signed in.");
    setBusy(false);
  }

  async function signIn() {
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithPassword({
      email,
      password,
    });
    setIsError(!!error);
    setMessage(error ? error.message : "Signed in.");
    setBusy(false);
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-line bg-surface p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-muted">
          Create an account or continue where you left off.
        </p>

        <div className="mt-6 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted">
              Email
            </label>
            <input
              className="w-full rounded-xl border border-line bg-base px-4 py-2.5 text-sm outline-none placeholder:text-muted/70 focus:border-muted"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted">
              Password
            </label>
            <input
              className="w-full rounded-xl border border-line bg-base px-4 py-2.5 text-sm outline-none placeholder:text-muted/70 focus:border-muted"
              type="password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-6 flex gap-2">
          <button
            className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-base transition hover:brightness-110 disabled:opacity-40"
            onClick={signIn}
            disabled={busy}
          >
            Sign in
          </button>
          <button
            className="flex-1 rounded-xl border border-line px-4 py-2.5 text-sm font-medium transition hover:border-muted"
            onClick={signUp}
            disabled={busy}
          >
            Create account
          </button>
        </div>

        {message && (
          <p
            className={`mt-4 rounded-xl border px-3 py-2 text-xs ${
              isError
                ? "border-rose-500/30 bg-rose-500/10 text-rose-400"
                : "border-accent/30 bg-accent/10 text-accent"
            }`}
          >
            {message}
          </p>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-muted">
Sign in or create an account. Nothing to pay.
      </p>
    </main>
  );
}
