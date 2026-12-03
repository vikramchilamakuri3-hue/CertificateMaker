# Database

## Migrations

Run in filename order. They are additive and idempotent where possible.

| File | What it does |
| --- | --- |
| `20261204000100_students_governance.sql` | `students`, certificate links to students, revocations, certificate audit log, notifications, organization settings, RLS, `revoke_certificate`, `reinstate_certificate`, public `verify_certificate` |
| `20261204000200_onboarding_permissions.sql` | `create_organization_for_me`, staff template permissions, notification and download policies, `certificate_stats` |
| `20261204000300_onboarding_role_guard.sql` | Lets onboarding set the first role without weakening `protect_role_changes` |
| `20261204000400_sequence_grants.sql` | `USAGE` on `certificate_number_seq` for `authenticated` (without it every insert fails) |

`schema_legacy_reference.sql` is the original project schema kept for reference only. Do not run it.

## Tests

`tests/rls_and_flow.sql` runs 28 assertions inside a transaction and rolls back. Paste it into the
SQL editor and expect every row to report `PASS`.
