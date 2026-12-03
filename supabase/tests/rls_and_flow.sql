-- ============================================================
-- Database test suite. Runs inside a transaction that is
-- rolled back, so it never leaves data behind.
-- Every row in t_results is one assertion.
-- ============================================================
begin;

create temp table t_results (id serial, name text, ok boolean, detail text);
grant all on t_results to authenticated, anon;
grant all on sequence t_results_id_seq to authenticated, anon;

-- ---------- fixtures: four users ----------
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
 ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-a@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Admin A"}', now(), now()),
 ('bbbbbbbb-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-b@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Admin B"}', now(), now()),
 ('cccccccc-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff-a@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Staff A"}', now(), now()),
 ('dddddddd-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'viewer-a@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Viewer A"}', now(), now());

insert into t_results (name, ok, detail)
select 'signup trigger creates a profile for every new user',
       count(*) = 4, count(*)::text || ' profiles'
from public.profiles where id in ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','cccccccc-0000-0000-0000-000000000003','dddddddd-0000-0000-0000-000000000004');

-- ---------- user 1: create organization A ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"admin-a@test.local","role":"authenticated"}', true);

select set_config('test.org_a', (public.create_organization_for_me('Test Org A', 'Address A', 'https://a.test')).id::text, true);

insert into t_results (name, ok, detail)
select 'create_organization_for_me makes the caller organization admin',
       role = 'university_admin' and organization_id is not null, role
from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001';

insert into t_results (name, ok, detail)
select 'organization settings row created',
       count(*) = 1, count(*)::text
from public.organization_settings where organization_id = current_setting('test.org_a')::uuid;

-- ---------- user 2: create organization B ----------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","email":"admin-b@test.local","role":"authenticated"}', true);
select set_config('test.org_b', (public.create_organization_for_me('Test Org B')).id::text, true);

-- ---------- back to admin A: students ----------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"admin-a@test.local","role":"authenticated"}', true);

insert into public.students (organization_id, student_number, full_name, email, department, course, institution, academic_year, enrollment_date, created_by)
values (current_setting('test.org_a')::uuid, 'STU-001', 'Aarav Sharma', 'aarav@test.local', 'Computer Science', 'B.Tech CSE', 'Test Org A', '2022-2026', '2022-08-01', 'aaaaaaaa-0000-0000-0000-000000000001');

insert into t_results (name, ok, detail)
select 'org admin can add a student to their own organization',
       count(*) = 1, count(*)::text
from public.students where organization_id = current_setting('test.org_a')::uuid;

do $$
begin
  begin
    insert into public.students (organization_id, student_number, full_name)
    values (current_setting('test.org_b')::uuid, 'STU-X', 'Cross Org Student');
    insert into t_results (name, ok, detail) values ('cross-organization student insert blocked', false, 'insert succeeded');
  exception when others then
    insert into t_results (name, ok, detail) values ('cross-organization student insert blocked', true, sqlerrm);
  end;
end $$;

do $$
begin
  begin
    insert into public.students (organization_id, student_number, full_name)
    values (current_setting('test.org_a')::uuid, 'STU-001', 'Duplicate Number');
    insert into t_results (name, ok, detail) values ('duplicate student_number rejected', false, 'insert succeeded');
  exception when others then
    insert into t_results (name, ok, detail) values ('duplicate student_number rejected', true, sqlerrm);
  end;
end $$;

do $$
begin
  begin
    insert into public.students (organization_id, student_number, full_name, email)
    values (current_setting('test.org_a')::uuid, 'STU-999', 'Bad Email', 'not-an-email');
    insert into t_results (name, ok, detail) values ('invalid student email rejected', false, 'insert succeeded');
  exception when others then
    insert into t_results (name, ok, detail) values ('invalid student email rejected', true, sqlerrm);
  end;
end $$;

-- ---------- certificates ----------
insert into public.certificates (student_id, template_id, organization_id, organization, title, course_name, grade, issue_date, created_by)
select s.id, null, current_setting('test.org_a')::uuid, 'Test Org A', 'Certificate of Completion', 'B.Tech CSE', 'A+', current_date, 'aaaaaaaa-0000-0000-0000-000000000001'
from public.students s where s.student_number = 'STU-001';

insert into t_results (name, ok, detail)
select 'certificate id follows CERT-YYYY-NNNNNN',
       certificate_number ~ '^CERT-\d{4}-\d{6}$', certificate_number
from public.certificates where organization_id = current_setting('test.org_a')::uuid limit 1;

insert into t_results (name, ok, detail)
select 'verification id follows VRF-XXXXXXXXXX',
       verification_id ~ '^VRF-[A-Z0-9]{10}$', verification_id
from public.certificates where organization_id = current_setting('test.org_a')::uuid limit 1;

insert into public.certificates (student_id, organization_id, organization, title, issue_date)
select s.id, current_setting('test.org_a')::uuid, 'Test Org A', 'Certificate of Participation', current_date
from public.students s where s.student_number = 'STU-001';

insert into t_results (name, ok, detail)
select 'certificate numbers are never duplicated',
       count(*) = count(distinct certificate_number), count(*)::text || ' certificates'
from public.certificates where organization_id = current_setting('test.org_a')::uuid;

select set_config('test.cert_vrf', (select verification_id from public.certificates where organization_id = current_setting('test.org_a')::uuid order by created_at limit 1), true);
select set_config('test.cert_num', (select certificate_number from public.certificates where organization_id = current_setting('test.org_a')::uuid order by created_at limit 1), true);

-- ---------- public verification ----------
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;

insert into t_results (name, ok, detail)
select 'public verification returns VALID for a new certificate',
       status = 'VALID', status || ' / ' || recipient_name
from public.verify_certificate(current_setting('test.cert_vrf'));

insert into t_results (name, ok, detail)
select 'public verification also accepts the certificate ID',
       status = 'VALID', status
from public.verify_certificate(current_setting('test.cert_num'));

insert into t_results (name, ok, detail)
select 'unknown code returns no rows (NOT_FOUND)',
       count(*) = 0, count(*)::text
from public.verify_certificate('CERT-0000-000000');

do $$
declare n int;
begin
  begin
    select count(*) into n from public.students;
    insert into t_results (name, ok, detail) values ('anonymous cannot read the students table', n = 0, n::text || ' rows');
  exception when others then
    insert into t_results (name, ok, detail) values ('anonymous cannot read the students table', true, sqlerrm);
  end;
end $$;

-- ---------- revocation ----------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"admin-a@test.local","role":"authenticated"}', true);

select set_config('test.cert', (select id::text from public.certificates where organization_id = current_setting('test.org_a')::uuid order by created_at limit 1), true);
select public.revoke_certificate(current_setting('test.cert')::uuid, 'Issued with the wrong student name');

insert into t_results (name, ok, detail)
select 'revocation sets status and keeps the row',
       status = 'revoked', status
from public.certificates where id = current_setting('test.cert')::uuid;

insert into t_results (name, ok, detail)
select 'revocation records reason, admin and date',
       count(*) = 1 and bool_and(reason <> '' and revoked_by is not null and revoked_at is not null), count(*)::text
from public.certificate_revocations where certificate_id = current_setting('test.cert')::uuid;

insert into t_results (name, ok, detail)
select 'revocation writes an audit entry',
       count(*) >= 1, count(*)::text
from public.certificate_audit_logs where certificate_id = current_setting('test.cert')::uuid and action = 'revoked';

select set_config('test.cert_vrf', (select verification_id from public.certificates where id = current_setting('test.cert')::uuid), true);

reset role;
set local role anon;
insert into t_results (name, ok, detail)
select 'revoked certificate verifies as REVOKED, never VALID',
       status = 'REVOKED', status
from public.verify_certificate(current_setting('test.cert_vrf'));

-- ---------- staff permissions ----------
reset role;
select set_config('request.jwt.claims', '', true);
update public.profiles set role = 'user', organization_id = current_setting('test.org_a')::uuid where id = 'cccccccc-0000-0000-0000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003","email":"staff-a@test.local","role":"authenticated"}', true);

insert into public.students (organization_id, student_number, full_name, created_by)
values (current_setting('test.org_a')::uuid, 'STU-002', 'Staff Added Student', 'cccccccc-0000-0000-0000-000000000003');

insert into t_results (name, ok, detail)
select 'staff can add students',
       count(*) = 1, count(*)::text
from public.students where student_number = 'STU-002';

do $$
begin
  begin
    perform public.revoke_certificate(current_setting('test.cert')::uuid, 'staff attempt');
    insert into t_results (name, ok, detail) values ('staff cannot revoke certificates', false, 'revoke succeeded');
  exception when others then
    insert into t_results (name, ok, detail) values ('staff cannot revoke certificates', true, sqlerrm);
  end;
end $$;

do $$
begin
  begin
    update public.certificates set status = 'active' where id = current_setting('test.cert')::uuid;
    insert into t_results (name, ok, detail) values ('staff cannot flip certificate status directly', false, 'update succeeded');
  exception when others then
    insert into t_results (name, ok, detail) values ('staff cannot flip certificate status directly', true, sqlerrm);
  end;
end $$;

insert into t_results (name, ok, detail)
select 'staff sees only their own organization certificates',
       count(*) > 0 and bool_and(organization_id = current_setting('test.org_a')::uuid), count(*)::text
from public.certificates;

-- ---------- cross-organization isolation ----------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","email":"admin-b@test.local","role":"authenticated"}', true);

insert into t_results (name, ok, detail)
select 'admin B cannot read organization A certificates',
       count(*) = 0, count(*)::text
from public.certificates where organization_id = current_setting('test.org_a')::uuid;

insert into t_results (name, ok, detail)
select 'admin B cannot read organization A students',
       count(*) = 0, count(*)::text
from public.students where organization_id = current_setting('test.org_a')::uuid;

do $$
begin
  begin
    perform public.revoke_certificate(current_setting('test.cert')::uuid, 'cross org attempt');
    insert into t_results (name, ok, detail) values ('admin B cannot revoke organization A certificate', false, 'revoke succeeded');
  exception when others then
    insert into t_results (name, ok, detail) values ('admin B cannot revoke organization A certificate', true, sqlerrm);
  end;
end $$;

-- ---------- viewer (student) ----------
reset role;
select set_config('request.jwt.claims', '', true);
update public.profiles set role = 'student', organization_id = current_setting('test.org_a')::uuid where id = 'dddddddd-0000-0000-0000-000000000004';
insert into public.students (organization_id, student_number, full_name, email, profile_id)
values (current_setting('test.org_a')::uuid, 'STU-VIEW', 'Viewer A', 'viewer-a@test.local', 'dddddddd-0000-0000-0000-000000000004');
insert into public.certificates (student_id, organization_id, organization, title, issue_date)
select id, current_setting('test.org_a')::uuid, 'Test Org A', 'Viewer Certificate', current_date
from public.students where student_number = 'STU-VIEW';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000004","email":"viewer-a@test.local","role":"authenticated"}', true);

insert into t_results (name, ok, detail)
select 'viewer sees only their own certificate',
       count(*) = 1 and bool_and(title = 'Viewer Certificate'), count(*)::text
from public.certificates;

insert into t_results (name, ok, detail)
select 'viewer sees only their own student record',
       count(*) = 1 and bool_and(student_number = 'STU-VIEW'), count(*)::text
from public.students;

do $$
begin
  begin
    insert into public.students (organization_id, student_number, full_name)
    values (current_setting('test.org_a')::uuid, 'STU-HACK', 'Viewer Created');
    insert into t_results (name, ok, detail) values ('viewer cannot create students', false, 'insert succeeded');
  exception when others then
    insert into t_results (name, ok, detail) values ('viewer cannot create students', true, sqlerrm);
  end;
end $$;

reset role;

select id, case when ok then 'PASS' else 'FAIL' end as result, name, detail from t_results order by id;

rollback;
