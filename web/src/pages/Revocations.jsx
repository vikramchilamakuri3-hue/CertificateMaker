import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, Search, ShieldAlert } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { formatDate, formatDateTime } from '../lib/format';

export default function Revocations() {
  const { organizationId, caps } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('active');
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await db.fetchRevocations(organizationId));
    } catch (err) {
      setError(err.message || 'Could not load revocations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [organizationId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesQuery =
        !q ||
        [row.certificate?.certificate_number, row.certificate?.student?.full_name, row.reason, row.revoked_by_email]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      const matchesFilter =
        filter === 'all' || (filter === 'active' ? !row.reinstated_at : Boolean(row.reinstated_at));
      return matchesQuery && matchesFilter;
    });
  }, [rows, search, filter]);

  const reinstate = async (row) => {
    setBusyId(row.id);
    try {
      await db.reinstateCertificate(row.certificate_id, 'Reinstated from revocations list');
      toast.success('Certificate reinstated.');
      load();
    } catch (err) {
      toast.error(err.message || 'Could not reinstate the certificate.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Revocations"
        description="Revoked certificates stay in the register for verification and auditing. Nothing is deleted."
        actions={<Link to="/app/certificates" className="btn btn-secondary">All certificates</Link>}
      />

      <Card className="mb-4">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search certificate ID, student or reason" className="pl-9" aria-label="Search revocations" />
          </div>
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter revocations">
            <option value="active">Currently revoked</option>
            <option value="reinstated">Reinstated</option>
            <option value="all">All</option>
          </Select>
        </div>
      </Card>

      <Card pad={false}>
        {error ? (
          <div className="p-6 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={load}>Try again</Button>
          </div>
        ) : loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title="No revocations"
            description="When a certificate is revoked, the reason, the administrator and the date are recorded here."
          />
        ) : (
          <div className="table-wrap border-0">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Certificate</th>
                  <th>Student</th>
                  <th>Reason</th>
                  <th>Revoked by</th>
                  <th>Revoked on</th>
                  <th>State</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap font-mono text-xs font-semibold text-ink">
                      {row.certificate?.certificate_number || '—'}
                    </td>
                    <td className="text-sm">{row.certificate?.student?.full_name || '—'}</td>
                    <td className="max-w-[240px] text-sm">{row.reason}</td>
                    <td className="text-xs text-muted">{row.revoked_by_email || 'Administrator'}</td>
                    <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(row.revoked_at)}</td>
                    <td>
                      {row.reinstated_at ? (
                        <Badge tone="green">Reinstated {formatDate(row.reinstated_at)}</Badge>
                      ) : (
                        <Badge tone="red"><ShieldAlert className="h-3 w-3" /> Revoked</Badge>
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end">
                        {!row.reinstated_at && caps.revokeCertificates && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={RotateCcw}
                            loading={busyId === row.id}
                            onClick={() => reinstate(row)}
                          >
                            Reinstate
                          </Button>
                        )}
                      </div>
                    </td>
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
