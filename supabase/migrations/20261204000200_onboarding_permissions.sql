-- ============================================================
-- 20261204000200  organisation onboarding + staff permissions
-- Additive only. Safe to run more than once.
-- ============================================================

-- ---------- onboarding: create an organisation and become its admin ----------
create or replace function public.create_organization_for_me(
  p_name text,
  p_address text default null,
  p_website text default null,
  p_logo_url text default null
)
returns public.organizations
language plpgsql security definer set search_path to ''
as $fn$
declare
  uid uuid := auth.uid();
  org public.organizations%rowtype;
  current_org uuid;
  current_role text;
begin
  if uid is null then
    raise exception 'You must be signed in';
  end if;
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'Organisation name is required';
  end if;

  select p.organization_id, p.role into current_org, current_role
  from public.profiles p where p.id = uid;

  if current_org is not null then
    raise exception 'You already belong to an organisation';
  end if;

  insert into public.organizations (name, address, website, logo_url, created_by)
  values (btrim(p_name), nullif(btrim(coalesce(p_address, '')), ''),
          nullif(btrim(coalesce(p_website, '')), ''),
          nullif(btrim(coalesce(p_logo_url, '')), ''), uid)
  returning * into org;

  update public.profiles
     set organization_id = org.id,
         role = case when role = 'super_admin' then role else 'university_admin' end,
         updated_at = now()
   where id = uid;

  insert into public.organization_settings (organization_id)
  values (org.id)
  on conflict (organization_id) do nothing;

  insert into public.certificate_audit_logs (organization_id, action, detail, actor_id, actor_email)
  values (org.id, 'organization:created', org.name, uid,
          (select email from public.profiles where id = uid));

  return org;
end;
$fn$;

grant execute on function public.create_organization_for_me(text, text, text, text) to authenticated;

-- ---------- notifications: staff may notify their own organisation ----------
drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications for insert
  with check (
    user_id = (select auth.uid())
    or public.is_org_staff(organization_id)
  );

-- ---------- templates: staff can build templates, admins delete ----------
drop policy if exists templates_insert on public.templates;
create policy templates_insert on public.templates for insert
  with check (public.is_org_staff(organization_id));

drop policy if exists templates_update on public.templates;
create policy templates_update on public.templates for update
  using (public.is_org_staff(organization_id))
  with check (public.is_org_staff(organization_id));

drop policy if exists templates_delete on public.templates;
create policy templates_delete on public.templates for delete
  using (public.is_org_admin(organization_id));

-- ---------- organisations: staff read their own ----------
drop policy if exists organizations_read on public.organizations;
create policy organizations_read on public.organizations for select
  using (
    id = (select public.current_organization_id())
    or public.is_org_staff(id)
    or created_by = (select auth.uid())
  );

-- ---------- downloads: students may record their own download ----------
drop policy if exists downloads_insert on public.certificate_downloads;
create policy downloads_insert on public.certificate_downloads for insert
  with check (
    downloaded_by = (select auth.uid())
    and exists (
      select 1
      from public.certificates c
      left join public.students s on s.id = c.student_id
      left join public.participants p on p.id = c.participant_id
      where c.id = certificate_downloads.certificate_id
        and c.organization_id is not distinct from certificate_downloads.organization_id
        and (
          public.is_org_staff(c.organization_id)
          or s.profile_id = (select auth.uid())
          or lower(coalesce(s.email, '')) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
          or p.profile_id = (select auth.uid())
          or lower(coalesce(p.email, '')) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
        )
    )
  );

-- ---------- analytics helpers (server side, RLS-safe) ----------
create or replace function public.certificate_stats(p_from date default null, p_to date default null)
returns jsonb
language sql stable security definer set search_path to ''
as $fn$
  with scoped as (
    select c.* from public.certificates c
    where (p_from is null or c.issue_date >= p_from)
      and (p_to is null or c.issue_date <= p_to)
      and (
        public.is_org_staff(c.organization_id)
        or exists (
          select 1 from public.students s
          where s.id = c.student_id
            and (s.profile_id = (select auth.uid())
                 or lower(coalesce(s.email, '')) = lower(coalesce((select auth.jwt() ->> 'email'), '')))
        )
      )
  )
  select jsonb_build_object(
    'total', (select count(*) from scoped),
    'active', (select count(*) from scoped where status = 'active'
                and (expiry_date is null or expiry_date >= current_date)),
    'revoked', (select count(*) from scoped where status = 'revoked'),
    'expired', (select count(*) from scoped where status <> 'revoked'
                and ((expiry_date is not null and expiry_date < current_date) or status = 'expired')),
    'by_month', coalesce((
      select jsonb_agg(jsonb_build_object('month', m, 'count', n) order by m)
      from (
        select to_char(date_trunc('month', issue_date), 'YYYY-MM') as m, count(*) as n
        from scoped group by 1
      ) t), '[]'::jsonb),
    'by_course', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'count', n) order by n desc)
      from (
        select coalesce(nullif(btrim(course_name), ''), 'Not specified') as name, count(*) as n
        from scoped group by 1
      ) t), '[]'::jsonb)
  );
$fn$;

grant execute on function public.certificate_stats(date, date) to authenticated;
