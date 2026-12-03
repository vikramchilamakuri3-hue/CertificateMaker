// Small shared validation helpers.

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((value || '').trim());

export const isPhone = (value) =>
  !value || /^[+]?[\d\s()-]{7,18}$/.test(value.trim());

export const required = (value) => !!(value && String(value).trim());

export function todayIso() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}

export function formatDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function statusOf(certificate) {
  if (!certificate) return 'NOT_FOUND';
  if (certificate.status === 'revoked') return 'REVOKED';
  if (
    certificate.status === 'expired' ||
    (certificate.expiry_date && new Date(certificate.expiry_date) < new Date(new Date().toDateString()))
  ) {
    return 'EXPIRED';
  }
  return 'VALID';
}
