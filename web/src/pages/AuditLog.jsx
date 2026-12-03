import { useEffect, useMemo, useState } from 'react';
import { History, ScrollText, Search } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import * as db from '../lib/db';
import { formatDateTime } from '../lib/format';

const TABS = [
  { id: 'certificates', label: 'Certificate activity' },
  { id: 'general', label: 'General activity' },
];

export default function AuditLog() {
  const { organizationId } = useAuth();
  const [tab, setTab] = useState('certificates');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(100);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const data =
          tab === 'certificates'
            ? await db.fetchCertificateActivity(organizationId, limit)
            : await db.fetchAuditLogs(limit);
        if (alive) setRows(data);
      } catch (err) {
        if (alive) setError(err.message || 'Could not load the audit log.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [tab, organizationId, limit]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.action, row.detail, row.actor_email, row.certificate?.certificate_number, row.certificate?.student?.full_name, row.entity_type, row.entity_id]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [rows, search]);

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="An append-only record of who did what, written by database triggers."
      />

      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-surface2 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${tab === t.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search action, actor or certificate" className="pl-9" aria-label="Search audit log" />
          </div>
          <Select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="w-auto" aria-label="Rows">
            {[50, 100, 250].map((n) => <option key={n} value={n}>Last {n}</option>)}
          </Select>
        </div>
      </Card>

      <Card pad={false}>
        {error ? (
          <div className="p-6 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setTab(tab)}>Try again</Button>
          </div>
        ) : loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={tab === 'certificates' ? History : ScrollText}
            title="Nothing recorded yet"
            description="Actions are recorded automatically once you start issuing certificates."
          />
        ) : (
          <div className="table-wrap border-0">
            <table className="tbl">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Detail</th>
                  <th>Certificate</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(row.created_at)}</td>
                    <td><Badge tone={row.action?.startsWith('revoked') || row.action === 'status:revoked' ? 'red' : 'brand'}>{String(row.action || '').replace(':', ' ')}</Badge></td>
                    <td className="max-w-[260px] truncate text-sm">{row.detail || '—'}</td>
                    <td className="font-mono text-xs">{row.certificate?.certificate_number || row.entity_id || '—'}</td>
                    <td className="text-xs text-muted">{row.actor_email || row.user_id || 'system'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
