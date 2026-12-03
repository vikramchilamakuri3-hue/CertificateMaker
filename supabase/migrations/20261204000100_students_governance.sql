-- ============================================================
-- 20261204000100  students + governance tables
-- Additive only: no existing table, column or row is dropped.
-- Safe to run more than once.
-- ============================================================

-- ---------- 1. helpers ----------
-- Write access = super admin, admin, or the org's own university_admin / user (staff)
create or replace function public.is_org_staff(target_organization_id uuid)
returns boolean
language sql stable security definer set search_path to ''
as $fn$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and (
        p.role in ('super_admin', 'admin')
        or (p.role in ('university_admin', 'user') and p.organization_id = target_organization_id)
      )
  );
$fn$;

-- ---------- 2. students ----------
create table if not exists public.students (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  student_number  text not null,
  full_name       text not null,
  email           text,
  phone           text,
  department      text,
  course          text,
  institution     text,
  academic_year   text,
  enrollment_date date,
  profile_id      uuid references public.profiles(id) on delete set null,
  is_active       boolean not null default true,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint students_number_not_blank check (btrim(student_number) <> ''),
  constraint students_name_not_blank   check (btrim(full_name) <> ''),
  constraint students_email_format     check (email is null or email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

-- one student number per organization, one email per organization
create unique index if not exists students_org_number_uidx
  on public.students (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), upper(btrim(student_number)));
create unique index if not exists students_org_email_uidx
  on public.students (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(email)))
  where email is not null and btrim(email) <> '';

create index if not exists students_org_idx        on public.students (organization_id);
create index if not exists students_department_idx on public.students (department);
create index if not exists students_course_idx     on public.students (course);
create index if not exists students_name_idx       on public.students (lower(full_name));

drop trigger if exists students_touch on public.students;
create trigger students_touch before update on public.students
  for each row execute function public.touch_updated_at();

-- ---------- 3. certificates: link students, keep participants ----------
alter table public.certificates add column if not exists student_id uuid;
alter table public.certificates add column if not exists grade text;
alter table public.certificates add column if not exists metadata jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'certificates_student_id_fkey') then
    alter table public.certificates
      add constraint certificates_student_id_fkey
      foreign key (student_id) references public.students(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'certificates_recipient_check') then
    alter table public.certificates
      add constraint certificates_recipient_check
      check (student_id is not null or participant_id is not null);
  end if;
end $$;

alter table public.certificates alter column participant_id drop not null;
create index if not exists certificates_student_idx  on public.certificates (student_id);
create index if not exists certificates_org_date_idx on public.certificates (organization_id, issue_date desc);
create index if not exists certificates_status_idx   on public.certificates (status);
create index if not exists certificates_title_idx    on public.certificates (lower(title));

-- ---------- 4. revocations ----------
create table if not exists public.certificate_revocations (
  id              uuid primary key default gen_random_uuid(),
  certificate_id  uuid not null references public.certificates(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  reason          text not null,
  revoked_by      uuid references public.profiles(id) on delete set null,
  revoked_by_email text,
  revoked_at      timestamptz not null default now(),
  reinstated_at   timestamptz,
  reinstated_by   uuid references public.profiles(id) on delete set null,
  constraint revocations_reason_not_blank check (btrim(reason) <> '')
);
create unique index if not exists revocations_one_active_uidx
  on public.certificate_revocations (certificate_id) where reinstated_at is null;
create index if not exists revocations_org_idx on public.certificate_revocations (organization_id, revoked_at desc);

-- ---------- 5. certificate audit trail ----------
create table if not exists public.certificate_audit_logs (
  id              uuid primary key default gen_random_uuid(),
  certificate_id  uuid references public.certificates(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  action          text not null,
  detail          text,
  actor_id        uuid references public.profiles(id) on delete set null,
  actor_email     text,
  created_at      timestamptz not null default now()
);
create index if not exists cert_audit_cert_idx on public.certificate_audit_logs (certificate_id, created_at desc);
create index if not exists cert_audit_org_idx  on public.certificate_audit_logs (organization_id, created_at desc);

create or replace function public.log_certificate_audit()
returns trigger
language plpgsql security definer set search_path to ''
as $fn$
declare
  actor uuid := auth.uid();
  actor_mail text;
begin
  select p.email into actor_mail from public.profiles p where p.id = actor;

  if tg_op = 'INSERT' then
    insert into public.certificate_audit_logs (certificate_id, organization_id, action, detail, actor_id, actor_email)
    values (new.id, new.organization_id, 'issued', coalesce(new.certificate_number, ''), actor, actor_mail);
    return new;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      insert into public.certificate_audit_logs (certificate_id, organization_id, action, detail, actor_id, actor_email)
      values (new.id, new.organization_id, 'status:' || new.status,
              coalesce(old.status, '') || ' -> ' || coalesce(new.status, ''), actor, actor_mail);
    end if;
    if new.title is distinct from old.title or new.issue_date is distinct from old.issue_date then
      insert into public.certificate_audit_logs (certificate_id, organization_id, action, detail, actor_id, actor_email)
      values (new.id, new.organization_id, 'updated', 'certificate details changed', actor, actor_mail);
    end if;
    return new;
  end if;
  return null;
end;
$fn$;

drop trigger if exists certificates_audit on public.certificates;
create trigger certificates_audit after insert or update on public.certificates
  for each row execute function public.log_certificate_audit();

-- only organisation admins may flip a certificate status
create or replace function public.guard_certificate_status()
returns trigger
language plpgsql security definer set search_path to ''
as $fn$
begin
  if new.status is distinct from old.status and auth.uid() is not null then
    if not public.is_org_admin(new.organization_id) then
      raise exception 'Only an organisation administrator can change a certificate status';
    end if;
  end if;
  return new;
end;
$fn$;

drop trigger if exists certificates_guard_status on public.certificates;
create trigger certificates_guard_status before update on public.certificates
  for each row execute function public.guard_certificate_status();

-- ---------- 6. notifications ----------
create table if not exists public.notifications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  title           text not null,
  body            text,
  link            text,
  kind            text not null default 'info' check (kind in ('info', 'success', 'warning', 'error')),
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------- 7. organization settings ----------
create table if not exists public.organization_settings (
  organization_id       uuid primary key references public.organizations(id) on delete cascade,
  certificate_prefix    text not null default 'CERT',
  verification_base_url text,
  default_template_id   uuid references public.templates(id) on delete set null,
  notify_on_generation  boolean not null default true,
  notify_on_revocation  boolean not null default true,
  notify_on_bulk        boolean not null default true,
  email_signature       text,
  updated_at            timestamptz not null default now()
);

-- ---------- 8. RLS ----------
alter table public.students                enable row level security;
alter table public.certificate_revocations enable row level security;
alter table public.certificate_audit_logs  enable row level security;
alter table public.notifications           enable row level security;
alter table public.organization_settings   enable row level security;

drop policy if exists students_read   on public.students;
drop policy if exists students_insert on public.students;
drop policy if exists students_update on public.students;
drop policy if exists students_delete on public.students;
create policy students_read on public.students for select
  using (
    public.is_org_staff(organization_id)
    or profile_id = (select auth.uid())
    or lower(coalesce(email, '')) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );
create policy students_insert on public.students for insert
  with check (public.is_org_staff(organization_id));
create policy students_update on public.students for update
  using (public.is_org_staff(organization_id))
  with check (public.is_org_staff(organization_id));
create policy students_delete on public.students for delete
  using (public.is_org_staff(organization_id));

drop policy if exists revocations_read on public.certificate_revocations;
drop policy if exists revocations_write on public.certificate_revocations;
create policy revocations_read on public.certificate_revocations for select
  using (public.is_org_staff(organization_id));
create policy revocations_write on public.certificate_revocations for insert
  with check (public.is_org_admin(organization_id));

drop policy if exists cert_audit_read on public.certificate_audit_logs;
create policy cert_audit_read on public.certificate_audit_logs for select
  using (public.is_org_staff(organization_id));

drop policy if exists notifications_read   on public.notifications;
drop policy if exists notifications_update on public.notifications;
drop policy if exists notifications_delete on public.notifications;
create policy notifications_read on public.notifications for select
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete
  using (user_id = (select auth.uid()));

drop policy if exists org_settings_read  on public.organization_settings;
drop policy if exists org_settings_write on public.organization_settings;
create policy org_settings_read on public.organization_settings for select
  using (public.is_org_staff(organization_id));
create policy org_settings_write on public.organization_settings for all
  using (public.is_org_admin(organization_id))
  with check (public.is_org_admin(organization_id));

-- certificates: staff read the whole org, students read their own
drop policy if exists certificates_read on public.certificates;
create policy certificates_read on public.certificates for select
  using (
    public.is_org_staff(organization_id)
    or exists (
      select 1 from public.students s
      where s.id = certificates.student_id
        and (s.profile_id = (select auth.uid())
             or lower(coalesce(s.email, '')) = lower(coalesce((select auth.jwt() ->> 'email'), '')))
    )
    or exists (
      select 1 from public.participants p
      where p.id = certificates.participant_id
        and p.organization_id = (select public.current_organization_id())
        and (p.profile_id = (select auth.uid())
             or lower(coalesce(p.email, '')) = lower(coalesce((select auth.jwt() ->> 'email'), '')))
    )
  );

drop policy if exists certificates_insert on public.certificates;
create policy certificates_insert on public.certificates for insert
  with check (
    public.is_org_staff(organization_id)
    and (
      (student_id is not null and exists (
        select 1 from public.students s
        where s.id = certificates.student_id
          and s.organization_id is not distinct from certificates.organization_id))
      or (participant_id is not null and exists (
        select 1 from public.participants p
        where p.id = certificates.participant_id
          and p.organization_id is not distinct from certificates.organization_id))
    )
  );

drop policy if exists certificates_update on public.certificates;
create policy certificates_update on public.certificates for update
  using (public.is_org_staff(organization_id))
  with check (public.is_org_staff(organization_id));

-- ---------- 9. grants ----------
grant select, insert, update, delete on public.students to authenticated;
grant select, insert on public.certificate_revocations to authenticated;
grant select on public.certificate_audit_logs to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
grant select, insert, update on public.organization_settings to authenticated;

-- ---------- 10. revoke / reinstate RPCs (org admins only) ----------
create or replace function public.revoke_certificate(certificate_id_input uuid, reason_input text)
returns jsonb
language plpgsql security definer set search_path to ''
as $fn$
declare
  cert public.certificates%rowtype;
  actor uuid := auth.uid();
  actor_mail text;
  trimmed text := btrim(coalesce(reason_input, ''));
begin
  if trimmed = '' then
    raise exception 'A revocation reason is required';
  end if;

  select * into cert from public.certificates where id = certificate_id_input;
  if not found then
    raise exception 'Certificate not found';
  end if;
  if not public.is_org_admin(cert.organization_id) then
    raise exception 'Only an organisation administrator can revoke a certificate';
  end if;
  if cert.status = 'revoked' then
    raise exception 'This certificate is already revoked';
  end if;

  select p.email into actor_mail from public.profiles p where p.id = actor;

  insert into public.certificate_revocations
    (certificate_id, organization_id, reason, revoked_by, revoked_by_email)
  values (certificate_id_input, cert.organization_id, trimmed, actor, actor_mail);

  update public.certificates
     set status = 'revoked', updated_at = now()
   where id = certificate_id_input;

  insert into public.certificate_audit_logs
    (certificate_id, organization_id, action, detail, actor_id, actor_email)
  values (certificate_id_input, cert.organization_id, 'revoked', trimmed, actor, actor_mail);

  return jsonb_build_object('status', 'revoked', 'certificate_id', certificate_id_input, 'reason', trimmed);
end;
$fn$;

create or replace function public.reinstate_certificate(certificate_id_input uuid, note_input text default null)
returns jsonb
language plpgsql security definer set search_path to ''
as $fn$
declare
  cert public.certificates%rowtype;
  actor uuid := auth.uid();
  actor_mail text;
begin
  select * into cert from public.certificates where id = certificate_id_input;
  if not found then
    raise exception 'Certificate not found';
  end if;
  if not public.is_org_admin(cert.organization_id) then
    raise exception 'Only an organisation administrator can reinstate a certificate';
  end if;

  select p.email into actor_mail from public.profiles p where p.id = actor;

  update public.certificate_revocations
     set reinstated_at = now(), reinstated_by = actor
   where certificate_id = certificate_id_input and reinstated_at is null;

  update public.certificates
     set status = 'active', updated_at = now()
   where id = certificate_id_input;

  insert into public.certificate_audit_logs
    (certificate_id, organization_id, action, detail, actor_id, actor_email)
  values (certificate_id_input, cert.organization_id, 'reinstated', coalesce(note_input, 'revocation lifted'), actor, actor_mail);

  return jsonb_build_object('status', 'active', 'certificate_id', certificate_id_input);
end;
$fn$;

-- ---------- 11. public verification (replaces the old signature) ----------
drop function if exists public.verify_certificate(text);

create or replace function public.verify_certificate(code_input text)
returns table (
  status text,
  certificate_number text,
  verification_id text,
  recipient_name text,
  title text,
  course_name text,
  organization text,
  issue_date date,
  expiry_date date,
  revoked_at timestamptz,
  message text
)
language sql stable security definer set search_path to ''
as $fn$
  select
    case
      when c.status = 'revoked' then 'REVOKED'
      when c.expiry_date is not null and c.expiry_date < current_date then 'EXPIRED'
      when c.status = 'expired' then 'EXPIRED'
      when c.status = 'active' then 'VALID'
      else 'INVALID'
    end,
    c.certificate_number,
    c.verification_id,
    coalesce(s.full_name, p.full_name),
    c.title,
    c.course_name,
    coalesce(o.name, c.organization),
    c.issue_date,
    c.expiry_date,
    (select r.revoked_at from public.certificate_revocations r
      where r.certificate_id = c.id and r.reinstated_at is null
      order by r.revoked_at desc limit 1),
    case
      when c.status = 'revoked' then 'This certificate has been revoked by the issuing organisation.'
      when c.expiry_date is not null and c.expiry_date < current_date then 'This certificate expired on ' || to_char(c.expiry_date, 'DD Mon YYYY') || '.'
      when c.status = 'active' then 'This certificate is authentic and currently valid.'
      else 'This certificate is not in a valid state.'
    end
  from public.certificates c
  left join public.students s on s.id = c.student_id
  left join public.participants p on p.id = c.participant_id
  left join public.organizations o on o.id = c.organization_id
  where upper(btrim(c.verification_id)) = upper(btrim(code_input))
     or upper(btrim(c.certificate_number)) = upper(btrim(code_input))
  limit 1;
$fn$;

grant execute on function public.verify_certificate(text) to anon, authenticated;
grant execute on function public.revoke_certificate(uuid, text) to authenticated;
grant execute on function public.reinstate_certificate(uuid, text) to authenticated;
