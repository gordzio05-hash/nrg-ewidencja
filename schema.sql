-- NRG Ewidencja Czasu Pracy — Supabase schema
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'employee' check (role in ('employee','manager')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.work_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id),
  work_date date not null,
  start_time time not null,
  end_time time not null,
  break_minutes integer not null default 0 check (break_minutes between 0 and 600),
  project text,
  notes text,
  status text not null default 'pending' check (status in ('pending','approved')),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (start_time <> end_time)
);

create index if not exists work_entries_date_idx on public.work_entries(work_date);
create index if not exists work_entries_employee_date_idx on public.work_entries(employee_id, work_date);

alter table public.profiles enable row level security;
alter table public.work_entries enable row level security;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='manager' and active=true); $$;

create policy "profiles read own or manager" on public.profiles for select to authenticated
using (id=auth.uid() or public.is_manager());
create policy "entries read own or manager" on public.work_entries for select to authenticated
using (employee_id=auth.uid() or public.is_manager());
create policy "employees insert own pending entries" on public.work_entries for insert to authenticated
with check (employee_id=auth.uid() and status='pending' and approved_by is null and approved_at is null);
create policy "manager insert entries" on public.work_entries for insert to authenticated
with check (public.is_manager());
create policy "manager approve entries" on public.work_entries for update to authenticated
using (public.is_manager()) with check (public.is_manager());

-- Konta twórz w Supabase Authentication. Następnie dodaj profil:
-- insert into public.profiles(id, full_name, role)
-- values ('UUID_Z_AUTH_USERS', 'Imię Nazwisko', 'employee');
-- Dla kierownika ustaw role='manager'. Nie udostępniaj klucza service_role.
