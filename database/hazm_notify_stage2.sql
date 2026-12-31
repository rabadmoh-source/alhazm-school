-- Stage 2 draft. Separate private notification state; no edits to existing tables.
begin;
create table public.hazm_notify_preferences (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false,
 sound_enabled boolean not null default true,
 morning_hour integer not null default 7 check (morning_hour between 6 and 10),
 snapshot jsonb not null default '[]'::jsonb check (jsonb_typeof(snapshot)='array' and jsonb_array_length(snapshot)<=500),
 source_updated_at timestamptz,
 synced_at timestamptz
);
create table public.hazm_notify_devices (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 subscription jsonb not null check (jsonb_typeof(subscription)='object'),
 updated_at timestamptz not null default now(),
 last_test_at timestamptz,
 test_accepted_at timestamptz
);
create table public.hazm_notify_daily_log (
 owner_id uuid not null references auth.users(id) on delete cascade,
 local_day date not null,
 status text not null default 'claimed' check (status in ('claimed','sent','failed','expired','cancelled')),
 created_at timestamptz not null default now(),
 primary key(owner_id,local_day)
);
create table public.hazm_notify_config (
 id boolean primary key default true check (id),
 job_token text not null default (replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','')),
 vapid_public text,
 vapid_private text
);
insert into public.hazm_notify_config(id) values(true);
alter table public.hazm_notify_preferences enable row level security;
alter table public.hazm_notify_devices enable row level security;
alter table public.hazm_notify_daily_log enable row level security;
alter table public.hazm_notify_config enable row level security;
-- All access through the edge function: it checks current user and riwaq_admins.
revoke all on public.hazm_notify_preferences, public.hazm_notify_devices, public.hazm_notify_daily_log, public.hazm_notify_config from public, anon, authenticated;
grant select,insert,update,delete on public.hazm_notify_preferences, public.hazm_notify_devices, public.hazm_notify_daily_log, public.hazm_notify_config to service_role;
create index hazm_notify_enabled_hour_idx on public.hazm_notify_preferences(morning_hour) where enabled;
commit;
-- Cron intentionally NOT installed by this migration. Verify service and real phone first.
