// ============================================================
// Data layer (src/lib/db.js)
// ------------------------------------------------------------
// The pages import only from this module. Under the hood:
//   * auth        -> FastAPI /api/auth/*, with Supabase JS keeping
//                    the session (persistence, refresh, recovery links)
//   * everything  -> FastAPI, which forwards the caller's JWT to
//                    Postgres so row level security applies
//
// There is no demo mode and no local sample data: if the API is
// down you get a clear error, not fake numbers.
// ============================================================
import { supabase, hasSupabase } from './supabase';
import { api, apiRequest, query } from './api';

export const isDemo = false;

// ------------------------------------------------------------ helpers
export function recipientOf(certificate) {
  return certificate?.student || certificate?.participant || null;
}

export function recipientName(certificate) {
  return recipientOf(certificate)?.full_name || 'Unknown recipient';
}

function requireApi() {
  if (!hasSupabase) {
    throw new Error(
      'Supabase is not configured. Copy .env.example to .env and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
}

// ============================================================
// AUTHENTICATION
// ============================================================
export async function signIn(email, password) {
  requireApi();
  const data = await api.post('/api/auth/login', { email: email.trim().toLowerCase(), password });
  await supabase.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  return data.user;
}

export async function signUp({ fullName, email, password }) {
  requireApi();
  const data = await api.post('/api/auth/signup', {
    email: email.trim().toLowerCase(),
    password,
    full_name: fullName.trim(),
  });
  if (data.session) {
    await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  }
  return { profile: data.user, needsEmailConfirm: data.needs_email_confirm };
}

export async function signOut() {
  try {
    await api.post('/api/auth/logout', {});
  } catch {
    /* the local session is cleared regardless */
  }
  await supabase.auth.signOut();
}

export async function getCurrentUser() {
  const { data } = await supabase.auth.getSession();
  if (!data?.session) return null;
  const me = await api.get('/api/auth/me');
  return {
    ...me.user,
    organization: me.organization || null,
  };
}

export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange(() => callback());
  return () => data.subscription.unsubscribe();
}

export async function sendPasswordReset(email) {
  const data = await api.post('/api/auth/forgot-password', { email: email.trim().toLowerCase() });
  return data.message;
}

export async function updatePassword(newPassword) {
  const data = await api.post('/api/auth/reset-password', { password: newPassword });
  return data.message;
}

export async function updateProfile(_userId, patch) {
  const data = await api.patch('/api/auth/me', { full_name: patch.full_name });
  return data.user;
}

// ============================================================
// USERS
// ============================================================
export async function listProfiles() {
  const data = await api.get('/api/users');
  return data.users || [];
}

export async function setUserRole(userId, role) {
  const data = await api.patch(`/api/users/${userId}/role`, { role });
  return data.user;
}

// ============================================================
// ORGANIZATION
// ============================================================
export async function createOrganizationForMe(values) {
  const data = await api.post('/api/organizations', {
    name: values.name,
    address: values.address || null,
    website: values.website || null,
    logo_url: values.logo_url || null,
  });
  return data.organization;
}

export async function fetchOrganization(organizationId) {
  if (!organizationId) return null;
  const data = await api.get(`/api/organizations/${organizationId}`);
  return data.organization || null;
}

export async function saveOrganization(id, values) {
  if (!id) throw new Error('No organization to update.');
  const data = await api.patch(`/api/organizations/${id}`, {
    name: values.name,
    address: values.address || null,
    website: values.website || null,
    logo_url: values.logo_url || null,
  });
  return data.organization;
}

export async function fetchOrgSettings(organizationId) {
  if (!organizationId) {
    return {
      organization_id: null, certificate_prefix: 'CERT', verification_base_url: '',
      default_template_id: null, notify_on_generation: true, notify_on_revocation: true,
      notify_on_bulk: true, email_signature: '',
    };
  }
  const data = await api.get(`/api/organizations/${organizationId}/settings`);
  return data.settings;
}

export async function saveOrgSettings(organizationId, values) {
  const data = await api.put(`/api/organizations/${organizationId}/settings`, {
    certificate_prefix: values.certificate_prefix || 'CERT',
    verification_base_url: values.verification_base_url || null,
    default_template_id: values.default_template_id || null,
    notify_on_generation: values.notify_on_generation !== false,
    notify_on_revocation: values.notify_on_revocation !== false,
    notify_on_bulk: values.notify_on_bulk !== false,
    email_signature: values.email_signature || null,
  });
  return data.settings;
}

// ============================================================
// STUDENTS
// ============================================================
export async function fetchStudents({
  organizationId, search = '', department = '', course = '', academicYear = '',
  page = 1, pageSize = 10, sort = 'newest',
} = {}) {
  const data = await api.get(
    `/api/students${query({
      search, department, course, academic_year: academicYear,
      page, page_size: pageSize, sort,
    })}`
  );
  return { rows: data.rows || [], total: data.total || 0 };
}

export async function fetchAllStudents() {
  const data = await api.get(`/api/students${query({ all: true })}`);
  return data.rows || [];
}

export async function getStudent(id) {
  const data = await api.get(`/api/students/${id}`);
  return data.student;
}

export async function saveStudent(values) {
  const payload = {
    student_number: values.student_number,
    full_name: values.full_name,
    email: values.email || null,
    phone: values.phone || null,
    department: values.department || null,
    course: values.course || null,
    institution: values.institution || null,
    academic_year: values.academic_year || null,
    enrollment_date: values.enrollment_date || null,
  };
  const data = values.id
    ? await api.patch(`/api/students/${values.id}`, payload)
    : await api.post('/api/students', payload);
  return data.student;
}

export async function deleteStudent(id) {
  await api.del(`/api/students/${id}`);
  return true;
}

export async function importStudents(rows) {
  const data = await api.post('/api/students/import', { rows });
  return { created: data.created || [], failed: data.failed || [] };
}

// ============================================================
// TEMPLATES
// ============================================================
export async function fetchTemplates() {
  const data = await api.get('/api/templates');
  return data.templates || [];
}

export async function getTemplate(id) {
  const data = await api.get(`/api/templates/${id}`);
  return data.template;
}

export async function saveTemplate(values) {
  const payload = {
    name: values.name,
    category: values.category || 'Course Completion',
    description: values.description || null,
    design_config: values.design_config || {},
    background_url: values.background_url || null,
    logo_path: values.logo_path || null,
    signature_path: values.signature_path || null,
    is_active: values.is_active !== false,
  };
  const data = values.id
    ? await api.patch(`/api/templates/${values.id}`, payload)
    : await api.post('/api/templates', payload);
  return data.template;
}

export async function duplicateTemplate(id) {
  const data = await api.post(`/api/templates/${id}/duplicate`, {});
  return data.template;
}

export async function deleteTemplate(id) {
  await api.del(`/api/templates/${id}`);
  return true;
}

// ============================================================
// CERTIFICATES
// ============================================================
export async function fetchCertificates({
  organizationId, search = '', status = 'all', templateId = '', from = '', to = '',
  page = 1, pageSize = 10, sort = 'newest',
} = {}) {
  const data = await api.get(
    `/api/certificates${query({
      search, status, template_id: templateId, issued_from: from, issued_to: to,
      page, page_size: pageSize, sort,
    })}`
  );
  return { rows: data.rows || [], total: data.total || 0 };
}

export async function getCertificate(id) {
  const data = await api.get(`/api/certificates/${id}`);
  return data.certificate;
}

export async function createCertificate(values) {
  const data = await api.post('/api/certificates', {
    student_id: values.student_id,
    template_id: values.template_id || null,
    title: values.title,
    course_name: values.course_name || null,
    grade: values.grade || null,
    issue_date: values.issue_date,
    expiry_date: values.expiry_date || null,
    description: values.description || null,
  });
  return data.certificate;
}

export async function revokeCertificate(id, reason) {
  const data = await api.post(`/api/certificates/${id}/revoke`, { reason });
  return data.result;
}

export async function reinstateCertificate(id, note = '') {
  const data = await api.post(`/api/certificates/${id}/reinstate`, { note: note || null });
  return data.result;
}

export async function fetchRevocations() {
  const data = await api.get('/api/certificates/revocations');
  return data.revocations || [];
}

export async function fetchCertificateAudit(certificateId) {
  const data = await api.get(`/api/certificates/${certificateId}/audit`);
  return data.entries || [];
}

export async function recordDownload(certificateId) {
  await api.post(`/api/certificates/${certificateId}/downloads`, {});
  return true;
}

export async function countDownloads() {
  const data = await api.get('/api/certificates/downloads/count');
  return data.count || 0;
}

export async function fetchMyCertificates(email) {
  const data = await api.get('/api/certificates/mine');
  const rows = data.certificates || [];
  if (!email) return rows;
  return rows.filter(
    (row) => (recipientOf(row)?.email || '').toLowerCase() === email.toLowerCase()
  );
}

// ============================================================
// PUBLIC VERIFICATION
// ============================================================
export async function verifyCertificate(code) {
  const clean = (code || '').trim();
  if (!clean) throw new Error('Please enter a certificate ID or verification ID.');
  return api.get(`/api/verify/${encodeURIComponent(clean)}`);
}

// ============================================================
// DASHBOARD + ANALYTICS
// ============================================================
export async function fetchDashboardStats() {
  const data = await api.get('/api/dashboard');
  const stats = data.stats || {};
  return {
    totalCertificates: stats.totalCertificates ?? 0,
    activeCertificates: stats.activeCertificates ?? 0,
    revokedCertificates: stats.revokedCertificates ?? 0,
    expiredCertificates: stats.expiredCertificates ?? 0,
    totalStudents: stats.totalStudents ?? 0,
    totalTemplates: stats.totalTemplates ?? 0,
    recentCertificates: data.recentCertificates || [],
    activity: data.activity || [],
    byMonth: stats.byMonth || [],
    byCourse: stats.byCourse || [],
  };
}

export async function countStudents() {
  const data = await api.get('/api/students/count');
  return data.count || 0;
}

export async function fetchCertificateStats({ from = '', to = '' } = {}) {
  return api.get(`/api/reports/stats${query({ from, to })}`);
}

export async function fetchCertificatesByDepartment({ from = '', to = '' } = {}) {
  const data = await api.get(`/api/reports/by-department${query({ from, to })}`);
  return data.rows || [];
}

// Accepts (limit) or (organizationId, limit): the organization is always
// derived from the token on the server, never trusted from the client.
export async function fetchCertificateActivity(first = 8, second) {
  const limit = typeof first === 'number' ? first : typeof second === 'number' ? second : 8;
  const data = await api.get(`/api/reports/activity${query({ limit })}`);
  return data.activity || [];
}

export async function fetchAuditLogs(limit = 50) {
  const data = await api.get(`/api/audit${query({ limit })}`);
  return data.entries || [];
}

// ============================================================
// NOTIFICATIONS
// ============================================================
export async function fetchNotifications() {
  const data = await api.get('/api/notifications');
  return data.notifications || [];
}

export async function createNotification({ title, body, link, kind = 'info' }) {
  const data = await api.post('/api/notifications', { title, body: body || null, link: link || null, kind });
  return data.notification;
}

export async function markNotificationRead(id) {
  await api.post(`/api/notifications/${id}/read`, {});
  return true;
}

export async function markAllNotificationsRead() {
  await api.post('/api/notifications/read-all', {});
  return true;
}

// ============================================================
// STORAGE
// ============================================================
export async function uploadImage(file, bucket = 'organization-logos') {
  if (!file) return null;
  if (!/^image\/(png|jpe?g|webp|svg\+xml)$/i.test(file.type)) {
    throw new Error('Please upload a PNG, JPG, WEBP or SVG image.');
  }
  if (file.size > 2 * 1024 * 1024) throw new Error('That image is larger than 2 MB.');

  const form = new FormData();
  form.append('file', file);
  form.append('bucket', bucket);
  const data = await api.upload('/api/uploads', form);
  return data.url;
}

export async function uploadCertificatePdf(certificate, blob) {
  if (!certificate?.id || !blob) return null;
  const form = new FormData();
  form.append('file', new File([blob], `${certificate.certificate_number}.pdf`, { type: 'application/pdf' }));
  const data = await api.upload(`/api/certificates/${certificate.id}/pdf`, form);
  return data.path || null;
}

export async function getPdfSignedUrl() {
  // Certificates are rendered and downloaded in the browser, so a signed
  // URL is only needed when you add server-side storage browsing.
  return null;
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

export { apiRequest };
