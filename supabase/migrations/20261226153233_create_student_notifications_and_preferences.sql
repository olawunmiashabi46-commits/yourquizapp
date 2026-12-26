-- Applied to the connected PrepPilot Supabase project as migration 20261226153233.
-- Adds private in-app notification storage, per-student preferences, device push endpoints,
-- and a server-only delivery dedupe log. No existing student/championship/payment rows are changed.
begin;

create table if not exists public.student_notifications (
  id uuid primary key default gen_random_uuid(),
  student_id bigint not null references public.students(id) on delete cascade,
  category text not null check (category in ('announcement','championship_reminder','championship_update','registration_confirmed','study_reminder','streak','weekly_summary','achievement')),
  title text not null check (length(title) between 1 and 140),
  body text not null check (length(body) between 1 and 1200),
  href text not null default '/dashboard.html',
  dedupe_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  expires_at timestamptz,
  unique (student_id, dedupe_key)
);
create index if not exists student_notifications_inbox_idx on public.student_notifications(student_id, created_at desc);
create index if not exists student_notifications_unread_idx on public.student_notifications(student_id, created_at desc) where read_at is null;

create table if not exists public.notification_preferences (
  student_id bigint primary key references public.students(id) on delete cascade,
  in_app_enabled boolean not null default true,
  push_enabled boolean not null default false,
  championship_enabled boolean not null default true,
  study_enabled boolean not null default true,
  streak_enabled boolean not null default true,
  weekly_summary_enabled boolean not null default true,
  preferred_time time not null default '18:00',
  study_days smallint[] not null default array[1,2,3,4,5,6,7]::smallint[],
  quiet_start time,
  quiet_end time,
  timezone text not null default 'Africa/Lagos',
  updated_at timestamptz not null default now(),
  constraint notification_preferences_days_valid check (cardinality(study_days) between 1 and 7),
  constraint notification_preferences_timezone_nonempty check (length(trim(timezone)) > 0)
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  student_id bigint not null references public.students(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  content_encoding text not null default 'aes128gcm',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(student_id, endpoint)
);
create index if not exists push_subscriptions_student_idx on public.push_subscriptions(student_id);

create table if not exists public.notification_delivery_log (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  dedupe_key text not null,
  channel text not null check (channel in ('in_app','push')),
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  unique(student_id, dedupe_key, channel)
);
create index if not exists notification_delivery_pending_idx on public.notification_delivery_log(status, attempted_at) where status in ('pending','failed');

alter table public.student_notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_delivery_log enable row level security;

create policy student_notifications_read_self on public.student_notifications for select to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy student_notifications_mark_read_self on public.student_notifications for update to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()))
  with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy notification_preferences_read_self on public.notification_preferences for select to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy notification_preferences_insert_self on public.notification_preferences for insert to authenticated
  with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy notification_preferences_update_self on public.notification_preferences for update to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()))
  with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy notification_preferences_delete_self on public.notification_preferences for delete to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy push_subscriptions_select_self on public.push_subscriptions for select to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy push_subscriptions_insert_self on public.push_subscriptions for insert to authenticated
  with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy push_subscriptions_update_self on public.push_subscriptions for update to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()))
  with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy push_subscriptions_delete_self on public.push_subscriptions for delete to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));

revoke all on public.student_notifications, public.notification_preferences, public.push_subscriptions, public.notification_delivery_log from anon, authenticated;
grant select, update(read_at) on public.student_notifications to authenticated;
grant select, insert, update, delete on public.notification_preferences to authenticated;
grant select, insert, update(endpoint, p256dh, auth_key, content_encoding, updated_at), delete on public.push_subscriptions to authenticated;
grant all on public.student_notifications, public.notification_preferences, public.push_subscriptions, public.notification_delivery_log to service_role;

commit;
