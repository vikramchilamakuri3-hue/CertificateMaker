import { useEffect, useMemo, useState } from 'react';
import { Award, Download, Eye, Search, ShieldCheck } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Pagination, Select, Skeleton,
  StatusBadge,
} from '../components/ui';
import CertificatePreview from '../components/certificate/CertificatePreview';
import { useAuth } from '../context/AuthContext';
import * as db from '../lib/db';
import { certificateState, formatDate } from '../lib/format';
import { normaliseConfig } from '../lib/designPresets';

export default function MyCertificates() {
  const { user, organizationName, organization } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const data = await db.fetchMyCertificates(user?.email);
        if (alive) setRows(data);
      } catch (err) {
        if (alive) setError(err.message || 'Could not load your certificates.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.email]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((c) => {
      const matchesQuery =
        !q ||
        [c.certificate_number, c.title, c.course_name, c.organization]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      const state = certificateState(c);
      const matchesStatus =
        status === 'all' ||
        (status === 'valid' && state === 'VALID') ||
        (status === 'revoked' && state === 'REVOKED') ||
        (status === 'expired' && state === 'EXPIRED');
      return matchesQuery && matchesStatus;
    });
    list = [...list].sort((a, b) => {
      if (sort === 'oldest') return String(a.issue_date).localeCompare(String(b.issue_date));
      if (sort === 'title') return String(a.title).localeCompare(String(b.title));
      return String(b.issue_date).localeCompare(String(a.issue_date));
    });
    return list;
  }, [rows, search, status, sort]);

  const total = filtered.length;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div>
      <PageHeader
        title="My certificates"
        description="Every certificate issued to your email address, with PDF download and public verification."
      />

      <Card className="mb-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Search by title, course or certificate ID" className="pl-9" aria-label="Search my certificates" />
          </div>
          <Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="valid">Valid</option>
            <option value="revoked">Revoked</option>
            <option value="expired">Expired</option>
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
          </Select>
        </div>
      </Card>

      {error && (
        <Card className="mb-4 border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/60">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        </Card>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36" />)}
        </div>
      ) : pageRows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Award}
            title={rows.length ? 'No certificates match that search' : 'No certificates yet'}
            description={
              rows.length
                ? 'Try a different search term or status.'
                : 'Certificates issued to your email address will appear here. Ask your institution to use the same email on your student record.'
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pageRows.map((cert) => (
              <Card key={cert.id} className="flex flex-col justify-between">
                <div>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <Badge tone="brand">{cert.template?.name || cert.title}</Badge>
                    <StatusBadge status={certificateState(cert)} />
                  </div>
                  <h3 className="text-sm font-semibold text-ink">{cert.title}</h3>
                  <p className="mt-0.5 text-xs text-muted">{cert.organization}</p>
                  <dl className="mt-3 space-y-1 text-xs">
                    <div className="flex justify-between"><dt className="text-muted">Certificate ID</dt><dd className="font-mono text-ink">{cert.certificate_number}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Issued</dt><dd className="text-ink">{formatDate(cert.issue_date)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Course</dt><dd className="max-w-[60%] truncate text-ink">{cert.course_name || '—'}</dd></div>
                  </dl>
                </div>
                <div className="mt-3 flex gap-1">
                  <Button variant="secondary" size="sm" icon={Eye} onClick={() => setSelected(cert)}>View</Button>
                  <a
                    href={`/verify/${encodeURIComponent(cert.verification_id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Verify
                  </a>
                </div>
              </Card>
            ))}
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} onChange={setPage} />
        </>
      )}

      {selected && (
        <Modal
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          size="xl"
          title={selected.title}
          description={`${selected.certificate_number} · ${formatDate(selected.issue_date)}`}
          footer={<Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>}
        >
          <CertificatePreview
            certificate={selected}
            config={normaliseConfig(selected.template?.design_config)}
            organizationName={organizationName}
            logoUrl={normaliseConfig(selected.template?.design_config).logoUrl || organization?.logo_url}
            signatureUrl={normaliseConfig(selected.template?.design_config).signatureUrl}
          />
        </Modal>
      )}
    </div>
  );
}
