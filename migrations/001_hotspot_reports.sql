create table if not exists hotspot_reports (
  id bigserial primary key,
  area text not null,
  occurred_at timestamptz not null,
  lat double precision,
  lon double precision,
  created_at timestamptz not null default now()
);

create index if not exists hotspot_reports_occurred_at_idx on hotspot_reports (occurred_at);
