import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award, Download, Eye, ExternalLink, RotateCcw, Search, ShieldAlert, X,
} from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Pagination, Select,
  StatusBadge, TableSkeleton,
} from '../components/ui';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import CertificatePreview from '../components/certificate/CertificatePreview';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { certificateState, formatDate, formatDateTime } from '../lib/format';
import { normaliseConfig } from '../lib/designPresets';
import { downloadCsv } from '../lib/csv';

function DetailModal({ certificate, open, onClose, onChanged }) {
  const { organizationName, organization, caps, user } = useAuth();
  const toast = useToast();
  const [audit, setAudit] = useState([]);
  const [revoking, setRevoking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !certificate?.id) return;
    let alive = true;
    db.fetchCertificateAudit(certificate.id).then((rows) => {
      if (alive) setAudit(rows);
    });
    return () => {
      alive = false;
    };
  }, [open, certificate?.id]);

  if (!certificate) return null;
  const config = normaliseConfig(certificate.template?.design_config);
  const state = certificateState(certificate);

  const revoke = async (reason) => {
    setBusy(true);
    try {
      await db.revokeCertificate(certificate.id, reason);
      toast.success('Certificate revoked. It stays in the register as revoked.');
      setRevoking(false);
      onChanged();
      onClose();
    } catch (err) {
      toast.error(err.message || 'Could not revoke the certificate.');
    } finally {
      setBusy(false);
    }
  };

  const reinstate = async () => {
    setBusy(true);
    try {
      await db.reinstateCertificate(certificate.id, 'Reinstated by administrator');
      toast.success('Certificate reinstated.');
      onChanged();
      onClose();
    } catch (err) {
      toast.error(err.message || 'Could not reinstate the certificate.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="xl"
        title={certificate.certificate_number}
        description={certificate.title}
        footer={
          <>
            {state === 'VALID' && caps.revokeCertificates && (
              <Button variant="danger" icon={ShieldAlert} onClick={() => setRevoking(true)}>Revoke</Button>
            )}
            {state === 'REVOKED' && caps.revokeCertificates && (
              <Button variant="secondary" icon={RotateCcw} onClick={reinstate} loading={busy}>Reinstate</Button>
            )}
            <a
              href={`/verify/${encodeURIComponent(certificate.verification_id)}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
            >
              <ExternalLink className="h-4 w-4" /> Public page
            </a>
            <Button variant="secondary" onClick={onClose}>Close</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={state} />
            <Badge tone="neutral">{certificate.template?.name || 'No template'}</Badge>
            <Badge tone="brand">{db.recipientName(certificate)}</Badge>
          </div>

          <CertificatePreview
            certificate={certificate}
            config={config}
            organizationName={organizationName}
            logoUrl={config.logoUrl || organization?.logo_url}
            signatureUrl={config.signatureUrl}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="mb-2 text-sm font-semibold text-ink">Certificate details</h4>
              <dl className="space-y-1.5 text-sm">
                {[
                  ['Verification ID', certificate.verification_id],
                  ['Student', db.recipientName(certificate)],
                  ['Student ID', certificate.student?.student_number || '—'],
                  ['Course', certificate.course_name || '—'],
                  ['Grade', certificate.grade || '—'],
                  ['Issued', formatDate(certificate.issue_date)],
                  ['Expires', certificate.expiry_date ? formatDate(certificate.expiry_date) : 'Never'],
                  ['Created', formatDateTime(certificate.created_at)],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3 border-b border-line pb-1 last:border-0">
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-right font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <h4 className="mb-2 text-sm font-semibold text-ink">Audit history</h4>
              {audit.length === 0 ? (
                <p className="text-sm text-muted">No audit entries recorded yet.</p>
              ) : (
                <ol className="space-y-2">
                  {audit.map((entry) => (
                    <li key={entry.id} className="rounded-lg border border-line px-3 py-2">
                      <p className="text-sm font-medium capitalize text-ink">{entry.action.replace(':', ' ')}</p>
                      {entry.detail && <p className="text-xs text-muted">{entry.detail}</p>}
                      <p className="mt-0.5 text-[11px] text-muted">
                        {formatDateTime(entry.created_at)}
                        {entry.actor_email ? ` · ${entry.actor_email}` : ''}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={revoking}
        onClose={() => setRevoking(false)}
        onConfirm={revoke}
        busy={busy}
        danger
        requireReason
        reasonLabel="Revocation reason"
        confirmLabel="Revoke certificate"
        title="Revoke this certificate"
        description="The certificate stays in the register but will show as REVOKED on the public verification page. This is recorded with your name, the reason and the date."
      />
    </>
  );
}

export default function Certificates() {
  const { organizationId, organizationName, organization, caps } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [templateId, setTemplateId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [templates, setTemplates] = useState([]);
  const [selected, setSelected] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { rows: data, total: count } = await db.fetchCertificates({
        organizationId, search, status, templateId, from, to, page, pageSize, sort,
      });
      setRows(data);
      setTotal(count);
    } catch (err) {
      setError(err.message || 'Could not load certificates.');
    } finally {
      setLoading(false);
    }
  }, [organizationId, search, status, templateId, from, to, page, pageSize, sort]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load, reloadKey]);

  useEffect(() => {
    db.fetchTemplates(organizationId).then(setTemplates).catch(() => {});
  }, [organizationId]);

  useEffect(() => {
    const id = params.get('cert');
    if (!id) return;
    db.getCertificate(id)
      .then((cert) => cert && setSelected(cert))
      .catch(() => toast.error('Could not open that certificate.'));
    params.delete('cert');
    setParams(params, { replace: true });
  }, [params, setParams]);

  const reload = () => setReloadKey((k) => k + 1);

  const exportCsv = async () => {
    try {
      const { rows: all } = await db.fetchCertificates({ organizationId, pageSize: 5000, page: 1, sort });
      if (!all.length) {
        toast.info('No certificates to export.');
        return;
      }
      downloadCsv(
        all.map((c) => ({
          certificate_id: c.certificate_number,
          verification_id: c.verification_id,
          student: db.recipientName(c),
          student_id: c.student?.student_number || '',
          title: c.title,
          course: c.course_name || '',
          grade: c.grade || '',
          issue_date: c.issue_date,
          status: certificateState(c),
          template: c.template?.name || '',
        })),
        ['certificate_id', 'verification_id', 'student', 'student_id', 'title', 'course', 'grade', 'issue_date', 'status', 'template'],
        'certificates.csv'
      );
      toast.success(`${all.length} certificate(s) exported.`);
    } catch (err) {
      toast.error(err.message || 'Could not export certificates.');
    }
  };

  const activeFilters = [search, status !== 'all', templateId, from, to].filter(Boolean).length;

  return (
    <div>
      <PageHeader
        title="Certificates"
        description="Every certificate ever issued, with its current status."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportCsv}>Export CSV</Button>
            {caps.issueCertificates && (
              <Link to="/app/certificates/new" className="btn btn-primary">
                <Award className="h-4 w-4" /> Create certificate
              </Link>
            )}
          </>
        }
      />

      <Card className="mb-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              placeholder="Search certificate ID, student, title…"
              className="pl-9"
              aria-label="Search certificates"
            />
          </div>
          <Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="revoked">Revoked</option>
            <option value="expired">Expired</option>
          </Select>
          <Select value={templateId} onChange={(e) => { setPage(1); setTemplateId(e.target.value); }} aria-label="Filter by template">
            <option value="">All templates</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Field label="Issued from" className="text-xs">
            <Input type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} />
          </Field>
          <Field label="Issued to">
            <Input type="date" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} />
          </Field>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort certificates">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
          </Select>
          <Select value={pageSize} onChange={(e) => { setPage(1); setPageSize(Number(e.target.value)); }} aria-label="Rows per page">
            {[10, 25, 50].map((n) => <option key={n} value={n}>{n} / page</option>)}
          </Select>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>{total} certificate{total === 1 ? '' : 's'}{activeFilters ? ` · ${activeFilters} filter(s)` : ''}</span>
          {activeFilters > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => { setSearch(''); setStatus('all'); setTemplateId(''); setFrom(''); setTo(''); setPage(1); }}
            >
              <X className="h-3 w-3" /> Clear filters
            </button>
          )}
        </div>
      </Card>

      <Card pad={false}>
        {error ? (
          <div className="p-6 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={load}>Try again</Button>
          </div>
        ) : loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Award}
            title={activeFilters ? 'No certificates match those filters' : 'No certificates yet'}
            description={activeFilters ? 'Try a different search or clear the filters.' : 'Generate your first certificate to see it here.'}
            action={caps.issueCertificates && <Link to="/app/certificates/new" className="btn btn-primary btn-sm">Create certificate</Link>}
          />
        ) : (
          <>
            <div className="table-wrap border-0">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Certificate ID</th>
                    <th>Student</th>
                    <th>Title</th>
                    <th>Template</th>
                    <th>Issued</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((cert) => (
                    <tr key={cert.id}>
                      <td className="whitespace-nowrap font-mono text-xs font-semibold text-ink">{cert.certificate_number}</td>
                      <td>
                        <p className="font-medium text-ink">{db.recipientName(cert)}</p>
                        <p className="text-xs text-muted">{cert.student?.student_number || '—'}</p>
                      </td>
                      <td className="max-w-[220px]">
                        <p className="truncate text-sm">{cert.title}</p>
                        <p className="truncate text-xs text-muted">{cert.course_name || '—'}</p>
                      </td>
                      <td className="text-xs text-muted">{cert.template?.name || '—'}</td>
                      <td className="whitespace-nowrap text-sm text-muted">{formatDate(cert.issue_date)}</td>
                      <td><StatusBadge status={certificateState(cert)} /></td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" icon={Eye} onClick={() => setSelected(cert)}>View</Button>
                          {certificateState(cert) === 'VALID' && caps.revokeCertificates && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={ShieldAlert}
                              className="text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              onClick={() => setSelected(cert)}
                              aria-label={`Revoke ${cert.certificate_number}`}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={pageSize} total={total} onChange={setPage} />
          </>
        )}
      </Card>

      {selected && (
        <DetailModal
          certificate={selected}
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}
