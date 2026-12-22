-- =====================================================================
-- NeuroScan: brain tumor MRI analysis
-- Roles: doctor, mri_technician (MRI worker), patient
--
-- Workflow:
--   1. MRI technician or doctor uploads an MRI, runs the AI model, saves the scan
--      (status = 'pending_review').
--   2. A doctor reviews it, writes a diagnosis, and marks it 'reviewed'.
--   3. The patient can see the scan in their reports only after it is reviewed.
-- =====================================================================

-- ---------- Types ----------
create type public.app_role as enum ('doctor', 'mri_technician', 'patient');
create type public.scan_status as enum ('pending_review', 'reviewed');

create sequence public.patient_code_seq start 1;
create sequence public.scan_code_seq start 1001;

-- ---------- Tables ----------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null default '',
  email        text,
  role         public.app_role not null default 'patient',
  organization text,
  phone        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.patients (
  id            uuid primary key default gen_random_uuid(),
  patient_code  text not null unique
                default ('PT-' || lpad(nextval('public.patient_code_seq')::text, 5, '0')),
  user_id       uuid unique references auth.users (id) on delete set null, -- linked patient login
  full_name     text not null,
  email         text,
  date_of_birth date,
  gender        text check (gender in ('male', 'female', 'other')),
  phone         text,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index patients_email_key on public.patients (lower(email)) where email is not null;

create table public.scans (
  id               uuid primary key default gen_random_uuid(),
  scan_code        text not null unique default ('SCN-' || nextval('public.scan_code_seq')),
  patient_id       uuid not null references public.patients (id) on delete cascade,
  uploaded_by      uuid references public.profiles (id) on delete set null default auth.uid(),

  -- AI result
  model_id         text not null,
  model_name       text,
  tumor_type       text not null check (tumor_type in ('Glioma', 'Meningioma', 'Pituitary', 'No tumor')),
  confidence       numeric(5, 2) not null check (confidence between 0 and 100),
  probabilities    jsonb not null default '{}'::jsonb,
  risk             text not null check (risk in ('Low', 'Moderate', 'High', 'Critical')),
  size_mm          numeric(6, 1) not null default 0,
  position_region  text,
  position_x       numeric(5, 1),
  position_y       numeric(5, 1),

  -- Files in the 'mri-scans' storage bucket
  original_path    text,   -- file as uploaded (PNG/JPG/DICOM)
  image_path       text,   -- preprocessed PNG the model saw
  heatmap_path     text,   -- Grad-CAM overlay PNG

  technician_notes text,

  -- Doctor review
  status           public.scan_status not null default 'pending_review',
  diagnosis        text,
  recommendations  text,
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,

  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index scans_patient_id_idx on public.scans (patient_id);
create index scans_created_at_idx on public.scans (created_at desc);
create index scans_status_idx on public.scans (status);

-- ---------- Role helpers (security definer avoids RLS recursion) ----------
create or replace function public.get_my_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.get_my_role() in ('doctor', 'mri_technician'), false)
$$;

create or replace function public.is_doctor()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.get_my_role() = 'doctor', false)
$$;

-- ---------- Triggers ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger patients_updated_at before update on public.patients
  for each row execute function public.set_updated_at();
create trigger scans_updated_at before update on public.scans
  for each row execute function public.set_updated_at();

-- Users cannot change their own role from the app (only via SQL / dashboard).
create or replace function public.protect_profile_role()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.role is distinct from old.role and current_user in ('authenticated', 'anon') then
    raise exception 'Changing role is not allowed';
  end if;
  return new;
end $$;

create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- Review fields can only be set by doctors; review metadata is stamped automatically.
-- (not security definer: current_user must be the caller's role for the check below)
create or replace function public.guard_scan_review()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;  -- service role / SQL editor: no restrictions
  end if;

  if tg_op = 'INSERT' then
    new.uploaded_by := auth.uid();
    new.status := 'pending_review';
    new.diagnosis := null;
    new.recommendations := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    return new;
  end if;

  if not public.is_doctor() and (
       new.status is distinct from old.status
    or new.diagnosis is distinct from old.diagnosis
    or new.recommendations is distinct from old.recommendations
    or new.reviewed_by is distinct from old.reviewed_by
    or new.reviewed_at is distinct from old.reviewed_at) then
    raise exception 'Only doctors can review scans';
  end if;

  if new.status = 'reviewed' and old.status is distinct from 'reviewed' then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  elsif new.status = 'pending_review' then
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end $$;

create trigger scans_guard_review before insert or update on public.scans
  for each row execute function public.guard_scan_review();

-- Create a profile for every new auth user. Patients also get (or are linked to) a patient record:
-- if staff already registered them with the same email, their past scans appear in their reports.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.app_role;
  v_name text;
begin
  v_role := case new.raw_user_meta_data ->> 'role'
              when 'doctor' then 'doctor'::public.app_role
              when 'mri_technician' then 'mri_technician'::public.app_role
              else 'patient'::public.app_role
            end;
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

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

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.patients enable row level security;
alter table public.scans    enable row level security;

-- profiles
-- Staff see everyone; patients see themselves plus staff (e.g. the doctor who reviewed their report).
create policy "profiles: read own, staff, or staff reads all" on public.profiles
  for select to authenticated using (id = auth.uid() or role <> 'patient' or public.is_staff());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- patients
create policy "patients: staff read all, patient reads own" on public.patients
  for select to authenticated using (public.is_staff() or user_id = auth.uid());
create policy "patients: staff create" on public.patients
  for insert to authenticated with check (public.is_staff());
create policy "patients: staff update, patient updates own" on public.patients
  for update to authenticated
  using (public.is_staff() or user_id = auth.uid())
  with check (public.is_staff() or user_id = auth.uid());
create policy "patients: doctor delete" on public.patients
  for delete to authenticated using (public.is_doctor());

-- scans
create policy "scans: staff read all, patient reads own reviewed" on public.scans
  for select to authenticated using (
    public.is_staff()
    or (status = 'reviewed' and exists (
          select 1 from public.patients p where p.id = scans.patient_id and p.user_id = auth.uid()))
  );
create policy "scans: staff create" on public.scans
  for insert to authenticated with check (public.is_staff());
create policy "scans: staff update" on public.scans
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "scans: doctor delete" on public.scans
  for delete to authenticated using (public.is_doctor());

grant usage, select on sequence public.patient_code_seq, public.scan_code_seq to authenticated;

-- ---------- Storage: private bucket for MRI images ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('mri-scans', 'mri-scans', false, 26214400)  -- 25 MB
on conflict (id) do nothing;

create policy "mri-scans: staff read" on storage.objects
  for select to authenticated using (bucket_id = 'mri-scans' and public.is_staff());
create policy "mri-scans: staff upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'mri-scans' and public.is_staff());
create policy "mri-scans: staff update" on storage.objects
  for update to authenticated using (bucket_id = 'mri-scans' and public.is_staff());
create policy "mri-scans: doctor delete" on storage.objects
  for delete to authenticated using (bucket_id = 'mri-scans' and public.is_doctor());
create policy "mri-scans: patient reads own reviewed scans" on storage.objects
  for select to authenticated using (
    bucket_id = 'mri-scans'
    and exists (
      select 1
        from public.scans s
        join public.patients p on p.id = s.patient_id
       where p.user_id = auth.uid()
         and s.status = 'reviewed'
         and objects.name in (s.original_path, s.image_path, s.heatmap_path))
  );
