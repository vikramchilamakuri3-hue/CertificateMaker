import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Award, CheckCircle2, Clock3, FilePlus2, LayoutTemplate, ShieldAlert, Upload, UserPlus,
  Users, XCircle, QrCode, Award as AwardIcon,
} from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, PageHeader, Skeleton, StatCard, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import * as db from '../lib/db';
import { formatDate, formatDateTime, monthLabel } from '../lib/format';
import { certificateState } from '../lib/format';

const ACTIONS = [
  { to: '/app/certificates/new', label: 'Create certificate', icon: FilePlus2, tone: 'bg-brand text-white' },
  { to: '/app/students?new=1', label: 'Add student', icon: UserPlus, tone: 'bg-surface2 text-ink' },
  { to: '/app/students?import=1', label: 'Upload student CSV', icon: Upload, tone: 'bg-surface2 text-ink' },
  { to: '/app/templates', label: 'Manage templates', icon: LayoutTemplate, tone: 'bg-surface2 text-ink' },
  { to: '/app/certificates', label: 'View certificates', icon: Award, tone: 'bg-surface2 text-ink' },
  { to: '/verify', label: 'Verify certificate', icon: QrCode, tone: 'bg-surface2 text-ink' },
];

function Chart({ data }) {
  if (!data?.length) {
    return <EmptyState icon={AwardIcon} title="No certificates yet" description="Issue your first certificate and this chart will start filling in." />;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="certGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#1e40af" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#1e40af" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" vertical={false} />
          <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
          <Tooltip
            formatter={(value) => [`${value} certificate(s)`, 'Issued']}
            labelFormatter={monthLabel}
            contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
          />
          <Area type="monotone" dataKey="count" stroke="#1e40af" strokeWidth={2} fill="url(#certGradient)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Dashboard() {
  const { user, organizationId, organizationName, organization, caps } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const data = await db.fetchDashboardStats(organizationId);
        if (alive) setStats(data);
      } catch (err) {
        if (alive) setError(err.message || 'Could not load the dashboard.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [organizationId]);

  const chartData = useMemo(() => (stats?.byMonth || []).slice(-12), [stats]);

  const firstName = (user?.full_name || '').split(' ')[0] || 'there';

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={organizationName ? `Certificate operations for ${organizationName}.` : 'Your certificate workspace.'}
        actions={
          caps.issueCertificates && (
            <Link to="/app/certificates/new" className="btn btn-primary">
              <FilePlus2 className="h-4 w-4" /> Create certificate
            </Link>
          )
        }
      />

      {error && (
        <Card className="mb-4 border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/60">
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Certificates" value={stats?.totalCertificates ?? 0} icon={Award} loading={loading} hint="All time" />
        <StatCard label="Active" value={stats?.activeCertificates ?? 0} icon={CheckCircle2} tone="green" loading={loading} hint="Currently valid" />
        <StatCard label="Revoked" value={stats?.revokedCertificates ?? 0} icon={ShieldAlert} tone="red" loading={loading} hint="Never deleted" />
        <StatCard label="Students" value={stats?.totalStudents ?? 0} icon={Users} tone="brand" loading={loading} hint="In your organization" />
        <StatCard label="Templates" value={stats?.totalTemplates ?? 0} icon={LayoutTemplate} tone="gold" loading={loading} hint="Designs available" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Certificates issued per month" description="Live count from the certificates table." />
          {loading ? <Skeleton className="h-64 w-full" /> : <Chart data={chartData} />}
        </Card>

        <Card>
          <CardHeader title="Quick actions" description="Jump straight to the task." />
          <div className="grid grid-cols-2 gap-2">
            {ACTIONS.map(({ to, label, icon: Icon, tone }) => (
              <Link
                key={to}
                to={to}
                className={`flex flex-col items-start gap-2 rounded-xl border border-line p-3 text-sm font-medium transition hover:-translate-y-0.5 hover:shadow-card ${tone}`}
              >
                <Icon className="h-4 w-4" />
                <span className="leading-tight">{label}</span>
              </Link>
            ))}
          </div>
          {!organization?.logo_url && caps.manageOrganization && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              Add your organization logo in{' '}
              <Link to="/app/organization" className="font-semibold underline">Organization</Link> so it appears on
              every certificate.
            </p>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" pad={false}>
          <div className="p-4">
            <CardHeader
              title="Recently generated certificates"
              description="Newest first."
              action={<Link to="/app/certificates" className="text-sm font-semibold text-brand hover:underline">View all</Link>}
            />
          </div>
          {loading ? (
            <div className="space-y-2 px-4 pb-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10" />)}
            </div>
          ) : stats?.recentCertificates?.length ? (
            <div className="overflow-x-auto">
              <table className="tbl min-w-[560px]">
                <thead>
                  <tr>
                    <th>Certificate</th>
                    <th>Student</th>
                    <th>Issued</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recentCertificates.map((cert) => (
                    <tr key={cert.id}>
                      <td>
                        <Link to={`/app/certificates?cert=${cert.id}`} className="font-mono text-xs font-semibold text-brand hover:underline">
                          {cert.certificate_number}
                        </Link>
                        <p className="max-w-[220px] truncate text-xs text-muted">{cert.title}</p>
                      </td>
                      <td className="text-sm">{db.recipientName(cert)}</td>
                      <td className="whitespace-nowrap text-sm text-muted">{formatDate(cert.issue_date)}</td>
                      <td><StatusBadge status={certificateState(cert)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Award}
              title="No certificates yet"
              description="Generate your first certificate to see it here."
              action={<Link to="/app/certificates/new" className="btn btn-primary btn-sm">Create certificate</Link>}
            />
          )}
        </Card>

        <Card>
          <CardHeader title="Certificate activity" description="From the audit trail." />
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9" />)}
            </div>
          ) : stats?.activity?.length ? (
            <ol className="space-y-3">
              {stats.activity.map((item) => {
                const revoked = item.action === 'revoked';
                const Icon = revoked ? XCircle : item.action === 'issued' ? CheckCircle2 : Clock3;
                return (
                  <li key={item.id} className="flex gap-2.5">
                    <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${revoked ? 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-300' : 'bg-brand-soft text-brand'}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm text-ink">
                        <span className="font-semibold capitalize">{item.action.replace(':', ' ')}</span>{' '}
                        <span className="font-mono text-xs text-muted">{item.certificate?.certificate_number || ''}</span>
                      </p>
                      <p className="truncate text-xs text-muted">
                        {item.certificate?.student?.full_name || item.detail || ''} · {formatDateTime(item.created_at)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <EmptyState icon={Clock3} title="No activity yet" description="Certificate actions will be listed here." />
          )}
        </Card>
      </div>
    </div>
  );
}
