-- ============================================================
-- 20261204000300  let organization onboarding set the first role
-- ------------------------------------------------------------
-- protect_role_changes() blocks role/organization changes unless
-- the caller is a super admin. Onboarding is the one legitimate
-- exception: create_organization_for_me() must promote the caller
-- to organization admin. It now raises a transaction-local flag
-- that only that function sets, then clears it again.
-- ============================================================

create or replace function public.protect_role_changes()
returns trigger
language plpgsql security definer set search_path to ''
as $fn$
begin
  if (new.role is distinct from old.role
      or new.organization_id is distinct from old.organization_id)
     and auth.uid() is not null
     and not public.is_super_admin()
     and coalesce(current_setting('app.allow_profile_role_change', true), 'off') <> 'on'
  then
    raise exception 'Only a super admin can change a profile role or organization';
  end if;
  return new;
end;
$fn$;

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
begin
  if uid is null then
    raise exception 'You must be signed in';
  end if;
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'Organisation name is required';
  end if;

  select p.organization_id into current_org from public.profiles p where p.id = uid;
  if current_org is not null then
    raise exception 'You already belong to an organisation';
  end if;

  insert into public.organizations (name, address, website, logo_url, created_by)
  values (btrim(p_name), nullif(btrim(coalesce(p_address, '')), ''),
          nullif(btrim(coalesce(p_website, '')), ''),
          nullif(btrim(coalesce(p_logo_url, '')), ''), uid)
  returning * into org;

  perform set_config('app.allow_profile_role_change', 'on', true);
  update public.profiles
     set organization_id = org.id,
         role = case when role = 'super_admin' then role else 'university_admin' end,
         updated_at = now()
   where id = uid;
  perform set_config('app.allow_profile_role_change', 'off', true);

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
