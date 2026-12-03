// ============================================================
// Roles and permissions
// ------------------------------------------------------------
// The database ships four roles: super_admin, admin,
// university_admin, user (plus 'student' for recipients).
// They map onto the four product roles like this:
//
//   super_admin                      -> Super Admin
//   admin / university_admin         -> Organization Admin
//   user                             -> Staff
//   student                          -> Viewer (own records only)
//
// Nothing here grants database access on its own: every rule
// below has a matching RLS policy in supabase/migrations.
// ============================================================

export const ROLES = ['super_admin', 'admin', 'university_admin', 'user', 'student'];

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Organization Admin',
  university_admin: 'Organization Admin',
  user: 'Staff',
  student: 'Viewer',
};

export const ROLE_DESCRIPTIONS = {
  super_admin: 'Full access to every organization, user and certificate.',
  admin: 'Full control of one organization: certificates, templates, students, users.',
  university_admin: 'Full control of one organization: certificates, templates, students, users.',
  user: 'Can add students, build templates and issue certificates. Cannot revoke or manage users.',
  student: 'Read-only: sees only their own certificates.',
};

export function roleLabel(role) {
  return ROLE_LABELS[role] || 'Viewer';
}

export const isSuperAdmin = (role) => role === 'super_admin';
export const isOrgAdmin = (role) => ['super_admin', 'admin', 'university_admin'].includes(role);
export const isStaff = (role) => ['super_admin', 'admin', 'university_admin', 'user'].includes(role);
export const isViewer = (role) => role === 'student';

/** Capability map - one place that decides what the UI may show. */
export function capabilities(role) {
  const staff = isStaff(role);
  const admin = isOrgAdmin(role);
  return {
    viewDashboard: staff,
    manageStudents: staff,
    manageTemplates: staff,
    deleteTemplates: admin,
    issueCertificates: staff,
    bulkGenerate: staff,
    revokeCertificates: admin,
    manageUsers: admin,
    manageOrganization: admin,
    viewReports: staff,
    viewAudit: staff,
    viewAllCertificates: staff,
    viewOwnCertificates: true,
  };
}

export function can(role, action) {
  return Boolean(capabilities(role)[action]);
}
