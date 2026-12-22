-- =====================================================================
-- 1. Keep the AI's uncertainty warnings with each saved scan, so the reviewing doctor sees them.
-- 2. Staff sign-up needs an access code. Before this, anyone could sign up as a doctor by choosing
--    "Doctor" on the sign-up page. Now a doctor / MRI technician role is only granted when the sign-up
--    form carries the correct staff code; otherwise the account is created as a patient.
--
-- Run this once in Supabase: SQL Editor -> paste -> Run. Then read your staff code with:
--     select value from public.app_settings where key = 'staff_signup_code';
-- Change it with:
--     update public.app_settings set value = 'your-new-code' where key = 'staff_signup_code';
-- Existing accounts and roles are not changed.
-- =====================================================================

-- ---------- 1. Warnings on scans ----------
alter table public.scans
  add column if not exists uncertain boolean not null default false,
  add column if not exists warnings  jsonb   not null default '[]'::jsonb;

-- ---------- 2. Staff access code ----------
create table if not exists public.app_settings (
  key   text primary key,
  value text not null
);
-- RLS on and no policies: the app (anon / authenticated) can neither read nor change these settings.
alter table public.app_settings enable row level security;

insert into public.app_settings (key, value)
values ('staff_signup_code', substr(md5(random()::text || clock_timestamp()::text), 1, 10))
on conflict (key) do nothing;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_requested text := new.raw_user_meta_data ->> 'role';
  v_code      text := (select value from public.app_settings where key = 'staff_signup_code');
  v_role      public.app_role := 'patient';
  v_name      text;
begin
  if v_requested in ('doctor', 'mri_technician')
     and v_code is not null
     and coalesce(new.raw_user_meta_data ->> 'staff_code', '') = v_code then
    v_role := v_requested::public.app_role;
  end if;
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

  -- The role actually granted is stored in public.profiles; the app reads it from there,
  -- never from the sign-up metadata (which only says what the user asked for).
  insert into public.profiles (id, full_name, email, role, organization)
  values (new.id, v_name, new.email, v_role, nullif(trim(new.raw_user_meta_data ->> 'organization'), ''));

  if v_role = 'patient' then
    update public.patients
       set user_id = new.id
     where user_id is null and email is not null and lower(email) = lower(new.email);
    if not found then
      insert into public.patients (user_id, full_name, email, created_by)
      values (new.id, v_name, new.email, new.id);
    end if;
  end if;
  return new;
end $$;
