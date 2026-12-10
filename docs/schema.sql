create table endpoints (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  destination_url text not null,
  secret text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table events (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references endpoints(id) on delete cascade,
  idempotency_key text,
  payload jsonb not null,
  headers jsonb not null default (chr(123) || chr(125))::jsonb,
  received_at timestamptz not null default now(),
  unique (endpoint_id, idempotency_key)
);
create table deliveries (
  id bigserial primary key,
  event_id uuid not null references events(id) on delete cascade,
  attempt int not null,
  status text not null default (chr(112)||chr(101)||chr(110)||chr(100)||chr(105)||chr(110)||chr(103)),
  response_code int,
  latency_ms int,
  error text,
  next_attempt_at timestamptz,
  attempted_at timestamptz not null default now()
);
alter table endpoints enable row level security;
alter table events enable row level security;
alter table deliveries enable row level security;
