import { useEffect, useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Award, BarChart3, Download, FileText, ShieldAlert, Users } from 'lucide-react';
import {
  Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Skeleton, StatCard,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { downloadCsv } from '../lib/csv';
import { tablePdf } from '../lib/pdf';
import { formatDate, monthLabel, todayIso } from '../lib/format';

const COLORS = ['#1e40af', '#b78f41', '#0f9f6e', '#9f1239', '#0ea5e9', '#7c3aed', '#f59e0b'];

function monthsBack(n) {
  const d = new Date();
  d.setMonth(d.getMonth() - n + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function Reports() {
  const { organizationId, organizationName } = useAuth();
  const toast = useToast();
  const [from, setFrom] = useState(monthsBack(12));
  const [to, setTo] = useState(todayIso());
  const [stats, setStats] = useState(null);
  const [byDepartment, setByDepartment] = useState([]);
  const [students, setStudents] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [certStats, deptRows, studentCount] = await Promise.all([
          db.fetchCertificateStats({ organizationId, from, to }),
          db.fetchCertificatesByDepartment({ organizationId, from, to }),
          db.countStudents(organizationId),
        ]);
        if (!alive) return;
        setStats(certStats);
        setByDepartment(deptRows);
        setStudents(studentCount);
      } catch (err) {
        if (alive) setError(err.message || 'Could not load the report.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [organizationId, from, to]);

  const monthData = useMemo(() => (stats?.by_month || []).slice(-12), [stats]);
  const courseData = useMemo(() => (stats?.by_course || []).slice(0, 7), [stats]);
  const deptData = useMemo(() => byDepartment.slice(0, 8), [byDepartment]);

  const courseRows = useMemo(
    () =>
      (stats?.by_course || []).map((row) => ({
        course: row.name,
        certificates: row.count,
        share: stats.total ? `${Math.round((row.count / stats.total) * 100)}%` : '0%',
      })),
    [stats]
  );

  const exportCsv = () => {
    if (!courseRows.length) {
      toast.info('Nothing to export for this range.');
      return;
    }
    downloadCsv(courseRows, ['course', 'certificates', 'share'], `certificates-by-course-${from}-to-${to}.csv`);
    toast.success('CSV exported.');
  };

  const exportPdf = () => {
    if (!courseRows.length) {
      toast.info('Nothing to export for this range.');
      return;
    }
    tablePdf({
      title: 'Certificate report',
      subtitle: `${organizationName || 'Organization'} · ${formatDate(from)} to ${formatDate(to)} · ${stats?.total || 0} certificates`,
      columns: [
        { key: 'course', label: 'Course' },
        { key: 'certificates', label: 'Certificates' },
        { key: 'share', label: 'Share' },
      ],
      rows: courseRows,
      filename: `certificate-report-${from}-to-${to}`,
    });
    toast.success('PDF report downloaded.');
  };

  return (
    <div>
      <PageHeader
        title="Reports & analytics"
        description="Every number below is counted from your certificates table, not sampled."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportCsv}>CSV</Button>
            <Button variant="secondary" icon={FileText} onClick={exportPdf}>PDF report</Button>
          </>
        }
      />

      <Card className="mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="From">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <div className="flex items-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => { setFrom(monthsBack(12)); setTo(todayIso()); }}>Last 12 months</Button>
            <Button variant="secondary" size="sm" onClick={() => { setFrom(monthsBack(1)); setTo(todayIso()); }}>This month</Button>
          </div>
        </div>
      </Card>

      {error && (
        <Card className="mb-4 border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/60">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Certificates in range" value={stats?.total ?? 0} icon={Award} loading={loading} />
        <StatCard label="Active" value={stats?.active ?? 0} icon={BarChart3} tone="green" loading={loading} />
        <StatCard label="Revoked" value={stats?.revoked ?? 0} icon={ShieldAlert} tone="red" loading={loading} />
        <StatCard label="Students" value={students} icon={Users} tone="brand" loading={loading} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Certificates by month" description="Issue date, last 12 months in range." />
          {loading ? (
            <Skeleton className="h-64" />
          ) : monthData.length === 0 ? (
            <EmptyState icon={BarChart3} title="No data in this range" description="Try widening the dates." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip labelFormatter={monthLabel} formatter={(v) => [`${v} certificates`, '']} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                  <Bar dataKey="count" fill="#1e40af" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Certificates by course" description="Top courses in the selected range." />
          {loading ? (
            <Skeleton className="h-64" />
          ) : courseData.length === 0 ? (
            <EmptyState icon={Award} title="No courses yet" description="Certificates need a course name to appear here." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={courseData} dataKey="count" nameKey="name" innerRadius={45} outerRadius={85} paddingAngle={2}>
                    {courseData.map((entry, index) => (
                      <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Tooltip formatter={(v, n) => [`${v} certificates`, n]} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Certificates by department" description="Department comes from the student record." />
          {loading ? (
            <Skeleton className="h-56" />
          ) : deptData.length === 0 ? (
            <EmptyState icon={Users} title="No departments yet" description="Add a department to your student records." />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptData} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => [`${v} certificates`, '']} contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                  <Bar dataKey="count" fill="#b78f41" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card pad={false}>
          <div className="p-4">
            <CardHeader title="Course breakdown" description="Active vs revoked is counted across the same range." />
          </div>
          {loading ? (
            <div className="space-y-2 px-4 pb-4"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></div>
          ) : courseRows.length === 0 ? (
            <EmptyState icon={Award} title="Nothing to show" description="No certificates in this date range." />
          ) : (
            <div className="table-wrap border-0">
              <table className="tbl min-w-[420px]">
                <thead>
                  <tr><th>Course</th><th>Certificates</th><th>Share</th></tr>
                </thead>
                <tbody>
                  {courseRows.map((row) => (
                    <tr key={row.course}>
                      <td className="text-sm">{row.course}</td>
                      <td className="text-sm font-semibold text-ink">{row.certificates}</td>
                      <td><Badge tone="brand">{row.share}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
