create table if not exists accounts (
  id text primary key,
  provider text not null,
  email text,
  subject text not null,
  password_salt text,
  password_hash text,
  created_at timestamptz not null default now(),
  unique (provider, subject)
);

create table if not exists sessions (
  token_hash text primary key,
  account_id text not null references accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_account_id_idx on sessions (account_id);
create index if not exists sessions_expires_at_idx on sessions (expires_at);

create table if not exists rate_limit_events (
  id bigserial primary key,
  bucket text not null,
  hit_at timestamptz not null default now()
);

create index if not exists rate_limit_events_bucket_hit_idx on rate_limit_events (bucket, hit_at);
