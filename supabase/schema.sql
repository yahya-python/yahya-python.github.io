-- ============================================================================
-- مسار التركيز | 1 باك علوم رياضية — Supabase PostgreSQL + RLS Schema
-- Run this SQL in Supabase SQL Editor when enabling cloud user accounts & sync.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Study Tasks (قائمة المهمات الذكية)
create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text not null,
  is_custom_subject boolean not null default false,
  effort text not null check (effort in ('high', 'medium', 'low')),
  estimated_minutes integer not null check (estimated_minutes >= 5),
  spent_minutes integer not null default 0,
  completed boolean not null default false,
  in_progress boolean not null default false,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 2. Study Sessions (جلسات المراجعة المسجلة)
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.study_tasks(id) on delete set null,
  task_title text,
  subject text not null,
  planned_minutes integer not null,
  completed_minutes integer not null,
  break_minutes_earned integer not null default 0,
  date_key date not null,
  started_at timestamptz not null,
  ended_at timestamptz not null
);

-- 3. Study Commitments (الامتحانات والتمارين القادمة - ما يجب فعله وما يتبعني)
create table if not exists public.study_commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('exam', 'exercise', 'homework', 'revision')),
  subject text not null,
  due_date date not null,
  difficulty smallint not null check (difficulty between 1 and 4),
  estimated_minutes integer not null default 60,
  notes text,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Distraction Parking Lot (موقف المشتتات المؤجلة)
create table if not exists public.distraction_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  text text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. AI-Verified Activity Logs (سجل النشاط اليومي الموثق بالذكاء الاصطناعي)
create table if not exists public.verified_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date_key date not null,
  subject text not null,
  task_id uuid references public.study_tasks(id) on delete set null,
  task_title text,
  explanation text not null,
  image_storage_path text not null,
  ai_feedback text not null,
  ai_score integer not null check (ai_score between 0 and 100),
  ai_mode text not null check (ai_mode in ('api', 'mock')),
  study_minutes_on_day integer not null default 0,
  verified_at timestamptz not null default now()
);

-- Enable Row Level Security on every table
alter table public.study_tasks enable row level security;
alter table public.study_sessions enable row level security;
alter table public.study_commitments enable row level security;
alter table public.distraction_items enable row level security;
alter table public.verified_logs enable row level security;

-- Per-user isolation policies
create policy "Users manage own tasks"
  on public.study_tasks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own sessions"
  on public.study_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own commitments"
  on public.study_commitments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own distractions"
  on public.distraction_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own verified logs"
  on public.verified_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Private storage bucket for student notebook verification photos
insert into storage.buckets (id, name, public)
values ('verified-work-images', 'verified-work-images', false)
on conflict (id) do nothing;

create policy "Users upload own notebook images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'verified-work-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users read own notebook images"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'verified-work-images' and (storage.foldername(name))[1] = auth.uid()::text);
