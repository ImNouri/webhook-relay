# webhook-relay

An open-source webhook relay. Receives webhooks, verifies their signature,
stores them durably, forwards them to your endpoint, and retries on failure
with visible delivery history.

## Why this exists

Senders fire a webhook once. If your server is deploying, slow, or broken, the
event is lost. A relay accepts immediately, stores it, and delivers when your
endpoint recovers — or records exactly why it could not.

## How it works

## Ingest guarantees

- Signatures are mandatory. Requests are verified with HMAC-SHA256 over the
  exact received bytes, compared in constant time.
- Duplicates are rejected by the database. A unique constraint on
  `(endpoint_id, idempotency_key)` means the second identical delivery returns
  `200 {"duplicate":true}` instead of creating another event.
- Accepted means stored. The route returns `202` only after the event row
  exists, so an acknowledged webhook cannot be lost.

## Retry design

- Attempts are separate rows, not updates, so the full history stays visible
- Backoff of 1, 5, 25 minutes, capped at 4 attempts
- After the cap, the delivery is marked `dead` rather than retried forever
- The sweep reads a partial index on pending deliveries only, so cost does not
  grow with history

Trade-off, stated deliberately: the database is the queue. Polling means up to
about a minute of redelivery latency. At much higher volume a dedicated queue
would be the right call; at this scale it would add operational cost without
benefit.

## Security model

Two Supabase keys with different trust levels:

| Key | Where | Purpose |
| --- | --- | --- |
| anon | Browser | Row-level-secured client access |
| service_role | Server only | Ingest and sweep routes, which act on behalf of no user |

The ingest route is public by design — anyone can POST to `/in/{id}` — which is
exactly why signature verification is mandatory.

Row Level Security is enabled on all three tables. Ownership flows
`endpoints.owner_id -> events.endpoint_id -> deliveries.event_id`.

## Data model

- `endpoints` — a destination URL plus its signing secret, owned by a user
- `events` — every webhook received, stored as JSONB before acknowledging
- `deliveries` — one row per attempt, with status, response code, and latency

## Known limitations

- No replay UI, alerting, rate limiting, or team accounts
- Retries on 4xx responses, which are usually permanent failures
- Delivery bodies are re-serialised JSON rather than forwarded byte-identically
- No provider-specific signature schemes (Stripe, GitHub); one generic HMAC

## Run locally

```bash
npm install
npm run dev

nvironment variables in .env.local:

NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
SWEEP_SECRET
Apply the schema in the Supabase SQL editor. Tables are endpoints, events, and deliveries, with RLS enabled on all three.

License
AGPL-3.0, see LICENSE.