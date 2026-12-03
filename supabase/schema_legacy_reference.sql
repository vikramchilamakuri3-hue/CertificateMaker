-- ============================================================
-- CertificateMaker - complete Supabase database setup
-- ============================================================
-- HOW TO RUN:
--   1. Open your project on https://supabase.com
--   2. Go to "SQL Editor" -> "New query"
--   3. Paste this whole file and press "Run"
--   4. Then open "Project Settings -> API" and copy
--      Project URL + anon/publishable key into your .env file
--
-- This file is safe to run more than once.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. TABLES
-- ------------------------------------------------------------

-- profiles: one row per signed-up user, linked to Supabase Auth
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default 'User',
  email      text,
  role       text not null default 'user'
             check (role in ('user', 'admin', 'super_admin')),
  created_at timestamptz not null default now()
);

-- organizations: branding details (name, logo) used on certificates
create table if not exists public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  logo_url   text,
  website    text,
  address    text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- templates: certificate designs
create table if not exists public.templates (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  category       text not null default 'Course Completion',
  description    text,
  design_config  jsonb not null default '{}'::jsonb,
  background_url text,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);

-- participants: people who receive certificates
create table if not exists public.participants (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  email       text,
  phone       text,
  organization text,
  course_name text,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- certificates: the issued certificates
create sequence if not exists public.certificate_number_seq start 1;

create table if not exists public.certificates (
  id                 uuid primary key default gen_random_uuid(),
  certificate_number text not null unique default (
                       'CERT-' || to_char(now(), 'YYYY') || '-' ||
                       lpad(nextval('public.certificate_number_seq')::text, 6, '0')
                     ),
  verification_id    text not null unique default (
                       'VRF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
                     ),
  participant_id     uuid not null references public.participants(id) on delete cascade,
  template_id        uuid references public.templates(id) on delete set null,
  organization       text not null,
  title              text not null,
  description        text,
  course_name        text,
  issue_date         date not null default current_date,
  expiry_date        date,
  pdf_url            text,
  status             text not null default 'active'
                     check (status in ('active', 'revoked', 'expired')),
  created_by         uuid references public.profiles(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- certificate_downloads: a simple download log
create table if not exists public.certificate_downloads (
  id            uuid primary key default gen_random_uuid(),
  certificate_id uuid not null references public.certificates(id) on delete cascade,
  downloaded_by uuid references public.profiles(id) on delete set null,
  downloaded_at timestamptz not null default now()
);

-- audit_logs: who did what
create table if not exists public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null,
  action      text not null,
  entity_type text,
  entity_id   text,
  created_at  timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 2. INDEXES
-- ------------------------------------------------------------
create index if not exists certificates_participant_idx on public.certificates(participant_id);
create index if not exists certificates_template_idx    on public.certificates(template_id);
create index if not exists certificates_status_idx      on public.certificates(status);
create index if not exists certificates_verification_idx on public.certificates(verification_id);
create index if not exists participants_email_idx       on public.participants(lower(email));
create index if not exists participants_name_idx        on public.participants(lower(full_name));
create index if not exists downloads_certificate_idx    on public.certificate_downloads(certificate_id);
create index if not exists audit_logs_created_idx       on public.audit_logs(created_at desc);

-- ------------------------------------------------------------
-- 3. HELPER FUNCTIONS
-- ------------------------------------------------------------

-- Keep certificates.updated_at fresh
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists certificates_touch_updated_at on public.certificates;
create trigger certificates_touch_updated_at
before update on public.certificates
for each row execute function public.touch_updated_at();

-- Automatically create a profile row when somebody signs up.
-- IMPORTANT: the role is always 'user'. Nobody can self-register as admin.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.email,
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Role helpers used by the RLS policies below.
-- These read the role from the database, never from the browser.
create or replace function public.current_role_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.role from public.profiles p where p.id = auth.uid()), 'anon');
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_role_name() in ('admin', 'super_admin');
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_role_name() = 'super_admin';
$$;

-- Only a super admin may change a role. The SQL editor (no auth.uid())
-- is still allowed, which is how you promote the very first account.
create or replace function public.protect_role_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_super_admin() then
    raise exception 'Only a super admin can change roles';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
before update on public.profiles
for each row execute function public.protect_role_changes();

-- ------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- ------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.organizations         enable row level security;
alter table public.templates             enable row level security;
alter table public.participants          enable row level security;
alter table public.certificates          enable row level security;
alter table public.certificate_downloads enable row level security;
alter table public.audit_logs            enable row level security;

-- ---------- profiles ----------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin());

-- A user may edit their own name/email, but NOT their own role.
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
for update to authenticated
using (id = auth.uid())
with check (
  id = auth.uid()
  and role = public.current_role_name()
);

-- Admins (and super admins) may edit any profile, e.g. to change a role.
drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists profiles_delete_super on public.profiles;
create policy profiles_delete_super on public.profiles
for delete to authenticated
using (public.is_super_admin() and id <> auth.uid());

-- ---------- organizations ----------
drop policy if exists organizations_read on public.organizations;
create policy organizations_read on public.organizations
for select to authenticated using (true);

drop policy if exists organizations_insert on public.organizations;
create policy organizations_insert on public.organizations
for insert to authenticated with check (public.is_admin());

drop policy if exists organizations_update on public.organizations;
create policy organizations_update on public.organizations
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists organizations_delete on public.organizations;
create policy organizations_delete on public.organizations
for delete to authenticated using (public.is_super_admin());

-- ---------- templates ----------
drop policy if exists templates_read on public.templates;
create policy templates_read on public.templates
for select to authenticated using (true);

drop policy if exists templates_insert on public.templates;
create policy templates_insert on public.templates
for insert to authenticated with check (public.is_admin());

drop policy if exists templates_update on public.templates;
create policy templates_update on public.templates
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists templates_delete on public.templates;
create policy templates_delete on public.templates
for delete to authenticated using (public.is_admin());

-- ---------- participants ----------
-- Admins see everyone. A signed-in user sees only their own record
-- (matched on the email address of their account).
drop policy if exists participants_read on public.participants;
create policy participants_read on public.participants
for select to authenticated
using (
  public.is_admin()
  or lower(coalesce(email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

drop policy if exists participants_insert on public.participants;
create policy participants_insert on public.participants
for insert to authenticated with check (public.is_admin());

drop policy if exists participants_update on public.participants;
create policy participants_update on public.participants
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists participants_delete on public.participants;
create policy participants_delete on public.participants
for delete to authenticated using (public.is_admin());

-- ---------- certificates ----------
drop policy if exists certificates_read on public.certificates;
create policy certificates_read on public.certificates
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.participants p
    where p.id = certificates.participant_id
      and lower(coalesce(p.email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
);

drop policy if exists certificates_insert on public.certificates;
create policy certificates_insert on public.certificates
for insert to authenticated with check (public.is_admin());

drop policy if exists certificates_update on public.certificates;
create policy certificates_update on public.certificates
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists certificates_delete on public.certificates;
create policy certificates_delete on public.certificates
for delete to authenticated using (public.is_admin());

-- ---------- certificate_downloads ----------
drop policy if exists downloads_read on public.certificate_downloads;
create policy downloads_read on public.certificate_downloads
for select to authenticated using (public.is_admin() or downloaded_by = auth.uid());

drop policy if exists downloads_insert on public.certificate_downloads;
create policy downloads_insert on public.certificate_downloads
for insert to authenticated with check (downloaded_by = auth.uid());

-- ---------- audit_logs ----------
drop policy if exists audit_read on public.audit_logs;
create policy audit_read on public.audit_logs
for select to authenticated using (public.is_admin());

drop policy if exists audit_insert on public.audit_logs;
create policy audit_insert on public.audit_logs
for insert to authenticated with check (user_id = auth.uid());

-- Every certificate action is written to audit_logs automatically,
-- so the Reports page always has real history to show.
create or replace function public.log_certificate_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs (user_id, action, entity_type, entity_id)
    values (auth.uid(),
            'generated certificate ' || coalesce(new.certificate_number, ''),
            'certificate', new.id::text);
    return new;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      insert into public.audit_logs (user_id, action, entity_type, entity_id)
      values (auth.uid(),
              'set certificate ' || coalesce(new.certificate_number, '') || ' to ' || new.status,
              'certificate', new.id::text);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.audit_logs (user_id, action, entity_type, entity_id)
    values (auth.uid(),
            'deleted certificate ' || coalesce(old.certificate_number, ''),
            'certificate', old.id::text);
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists certificates_audit on public.certificates;
create trigger certificates_audit
after insert or update or delete on public.certificates
for each row execute function public.log_certificate_activity();

-- ------------------------------------------------------------
-- 5. PUBLIC VERIFICATION FUNCTION
-- ------------------------------------------------------------
-- This is the ONLY way anonymous visitors can read certificate data.
-- It returns just the public fields - never emails, phones or user ids.
create or replace function public.verify_certificate(code_input text)
returns table (
  status        text,
  certificate_number text,
  verification_id text,
  recipient_name text,
  title          text,
  course_name    text,
  organization   text,
  issue_date     date,
  expiry_date    date,
  message        text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when c.status = 'revoked' then 'REVOKED'
      when c.expiry_date is not null and c.expiry_date < current_date then 'EXPIRED'
      when c.status = 'expired' then 'EXPIRED'
      else 'VALID'
    end as status,
    c.certificate_number,
    c.verification_id,
    p.full_name,
    c.title,
    c.course_name,
    c.organization,
    c.issue_date,
    c.expiry_date,
    case
      when c.status = 'revoked' then 'This certificate has been revoked by the issuer.'
      when c.expiry_date is not null and c.expiry_date < current_date then 'This certificate has expired.'
      else 'This certificate is authentic and currently valid.'
    end as message
  from public.certificates c
  join public.participants p on p.id = c.participant_id
  where upper(c.verification_id) = upper(trim(code_input))
     or upper(c.certificate_number) = upper(trim(code_input))
  limit 1;
$$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- ------------------------------------------------------------
-- 6. GRANTS (RLS still decides what each row can be)
-- ------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, update, delete          on public.profiles              to authenticated;
grant select, insert, update, delete  on public.organizations         to authenticated;
grant select, insert, update, delete  on public.templates             to authenticated;
grant select, insert, update, delete  on public.participants          to authenticated;
grant select, insert, update, delete  on public.certificates          to authenticated;
grant select, insert                  on public.certificate_downloads to authenticated;
grant select, insert                  on public.audit_logs            to authenticated;

-- ------------------------------------------------------------
-- 7. STORAGE BUCKETS
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('organization-logos',   'organization-logos',   true,  2097152,
   array['image/png','image/jpeg','image/webp','image/svg+xml']),
  ('certificate-templates','certificate-templates', true, 5242880,
   array['image/png','image/jpeg','image/webp','application/pdf']),
  ('generated-certificates','generated-certificates', false, 10485760,
   array['application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Public read for logos and template backgrounds
drop policy if exists "cm_public_read_logos" on storage.objects;
create policy "cm_public_read_logos" on storage.objects
for select to public
using (bucket_id in ('organization-logos', 'certificate-templates'));

-- Only admins may upload/change/delete branding images
drop policy if exists "cm_admin_write_logos" on storage.objects;
create policy "cm_admin_write_logos" on storage.objects
for insert to authenticated
with check (bucket_id in ('organization-logos', 'certificate-templates') and public.is_admin());

drop policy if exists "cm_admin_update_logos" on storage.objects;
create policy "cm_admin_update_logos" on storage.objects
for update to authenticated
using (bucket_id in ('organization-logos', 'certificate-templates') and public.is_admin());

drop policy if exists "cm_admin_delete_logos" on storage.objects;
create policy "cm_admin_delete_logos" on storage.objects
for delete to authenticated
using (bucket_id in ('organization-logos', 'certificate-templates') and public.is_admin());

-- Generated certificate PDFs are PRIVATE: admins read all,
-- a participant may read files stored under their own user id folder.
drop policy if exists "cm_cert_read" on storage.objects;
create policy "cm_cert_read" on storage.objects
for select to authenticated
using (
  bucket_id = 'generated-certificates'
  and (public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text)
);

drop policy if exists "cm_cert_insert" on storage.objects;
create policy "cm_cert_insert" on storage.objects
for insert to authenticated
with check (bucket_id = 'generated-certificates' and public.is_admin());

drop policy if exists "cm_cert_delete" on storage.objects;
create policy "cm_cert_delete" on storage.objects
for delete to authenticated
using (bucket_id = 'generated-certificates' and public.is_admin());

-- ------------------------------------------------------------
-- 8. DEFAULT TEMPLATES (5 ready-made designs)
-- ------------------------------------------------------------
insert into public.templates (name, category, description, design_config)
select v.name, v.category, v.description, v.design_config::jsonb
from (values
  ('Classic Navy & Gold', 'Course Completion',
   'Formal double border, navy serif text with gold accents.',
   '{"primaryColor":"#14233F","accentColor":"#B78F41","orientation":"landscape","fontFamily":"serif","borderStyle":"classic","signatureName":"Dr. A. Sharma","signatureTitle":"Director"}'),

  ('Royal Blue Modern', 'Achievement',
   'Bold royal blue frame with a clean modern layout.',
   '{"primaryColor":"#1E3A8A","accentColor":"#3B82F6","orientation":"landscape","fontFamily":"sans","borderStyle":"modern","signatureName":"Priya Menon","signatureTitle":"Programme Head"}'),

  ('Minimal Emerald', 'Participation',
   'Thin emerald rule, lots of white space, very clean.',
   '{"primaryColor":"#065F46","accentColor":"#10B981","orientation":"landscape","fontFamily":"sans","borderStyle":"minimal","signatureName":"R. Iyer","signatureTitle":"Coordinator"}'),

  ('Elegant Burgundy', 'Workshop',
   'Ornamental corners in deep burgundy with gold trim.',
   '{"primaryColor":"#6B1F2A","accentColor":"#C9A227","orientation":"landscape","fontFamily":"serif","borderStyle":"elegant","signatureName":"S. Nair","signatureTitle":"Dean"}'),

  ('Gold Prestige Portrait', 'Internship',
   'Portrait A4 layout with a wide gold band header.',
   '{"primaryColor":"#1B1B1B","accentColor":"#C8A24A","orientation":"portrait","fontFamily":"serif","borderStyle":"royal","signatureName":"V. Rao","signatureTitle":"Head of HR"}')
) as v(name, category, description, design_config)
where not exists (select 1 from public.templates);

-- ============================================================
-- 9. FINAL STEP - MAKE YOURSELF AN ADMIN
-- ============================================================
-- 1) Sign up in the app first (Register page).
-- 2) Come back to SQL Editor and run the block below,
--    replacing the email with the one you signed up with.
--
--   update public.profiles p
--      set role = 'super_admin'
--     from auth.users u
--    where p.id = u.id
--      and lower(u.email) = lower('you@example.com');
--
-- ============================================================
