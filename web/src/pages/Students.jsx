import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Download, FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload, Users, X,
} from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Pagination, Select, TableSkeleton,
} from '../components/ui';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { studentSchema } from '../lib/schemas';
import { downloadCsv, downloadSampleCsv, parseCsvFile, STUDENT_COLUMNS } from '../lib/csv';
import { formatDate } from '../lib/format';

const EMPTY = {
  student_number: '', full_name: '', email: '', phone: '', department: '',
  course: '', institution: '', academic_year: '', enrollment_date: '',
};

function StudentForm({ open, onClose, student, onSaved }) {
  const { organizationId, user, organizationName } = useAuth();
  const toast = useToast();
  const [error, setError] = useState('');

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(studentSchema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      student
        ? {
            student_number: student.student_number || '',
            full_name: student.full_name || '',
            email: student.email || '',
            phone: student.phone || '',
            department: student.department || '',
            course: student.course || '',
            institution: student.institution || organizationName || '',
            academic_year: student.academic_year || '',
            enrollment_date: student.enrollment_date || '',
          }
        : { ...EMPTY, institution: organizationName || '' }
    );
    setError('');
  }, [open, student, reset, organizationName]);

  const submit = async (values) => {
    setError('');
    try {
      await db.saveStudent({ ...values, id: student?.id }, { organizationId, userId: user?.id });
      toast.success(student ? 'Student updated.' : 'Student added.');
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save the student.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={student ? 'Edit student' : 'Add student'}
      description="Student ID must be unique inside your organization."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit(submit)} loading={isSubmitting}>
            {student ? 'Save changes' : 'Add student'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(submit)} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="Student ID" error={errors.student_number?.message} required>
          <Input placeholder="STU-2026-001" {...register('student_number')} error={errors.student_number} />
        </Field>
        <Field label="Full name" error={errors.full_name?.message} required>
          <Input placeholder="Aarav Sharma" {...register('full_name')} error={errors.full_name} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" placeholder="aarav@example.com" {...register('email')} error={errors.email} />
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          <Input placeholder="+91 98765 43210" {...register('phone')} error={errors.phone} />
        </Field>
        <Field label="Department" error={errors.department?.message}>
          <Input placeholder="Computer Science" {...register('department')} error={errors.department} />
        </Field>
        <Field label="Course" error={errors.course?.message}>
          <Input placeholder="B.Tech Computer Science" {...register('course')} error={errors.course} />
        </Field>
        <Field label="Institution" error={errors.institution?.message}>
          <Input placeholder="Sunrise Institute of Technology" {...register('institution')} error={errors.institution} />
        </Field>
        <Field label="Academic year" error={errors.academic_year?.message} hint="e.g. 2022-2026">
          <Input placeholder="2022-2026" {...register('academic_year')} error={errors.academic_year} />
        </Field>
        <Field label="Enrollment date" error={errors.enrollment_date?.message}>
          <Input type="date" {...register('enrollment_date')} error={errors.enrollment_date} />
        </Field>

        {error && (
          <p role="alert" className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

function ImportModal({ open, onClose, onImported }) {
  const { organizationId, user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const reset = () => {
    setRows([]);
    setFileName('');
    setError('');
    setResult(null);
  };

  const pick = async (file) => {
    setError('');
    setResult(null);
    try {
      const { rows: parsed } = await parseCsvFile(file);
      const cleaned = parsed.map((r) => ({
        student_number: r.student_number || r.student_id || r.id || '',
        full_name: r.full_name || r.name || '',
        email: r.email || '',
        phone: r.phone || '',
        department: r.department || '',
        course: r.course || r.course_name || '',
        institution: r.institution || '',
        academic_year: r.academic_year || r.year || '',
        enrollment_date: r.enrollment_date || '',
      }));
      setRows(cleaned);
      setFileName(file.name);
    } catch (err) {
      setError(err.message || 'Could not read that CSV.');
    }
  };

  const problems = rows
    .map((r, i) => (!r.full_name ? { row: i + 2, reason: 'missing full_name' } : !r.student_number ? { row: i + 2, reason: 'missing student_number' } : null))
    .filter(Boolean);

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const outcome = await db.importStudents(rows, { organizationId, userId: user?.id });
      setResult(outcome);
      if (outcome.created.length) {
        toast.success(`${outcome.created.length} student(s) imported.`);
        onImported();
      }
      if (outcome.failed.length) toast.warning(`${outcome.failed.length} row(s) could not be imported.`);
    } catch (err) {
      setError(err.message || 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      size="xl"
      title="Import students from CSV"
      description="Required columns: student_number, full_name. Optional: email, phone, department, course, institution, academic_year, enrollment_date."
      footer={
        <>
          <Button variant="secondary" onClick={downloadSampleCsv} icon={Download}>Sample CSV</Button>
          <Button variant="secondary" onClick={() => { reset(); onClose(); }}>Close</Button>
          <Button onClick={run} loading={busy} disabled={!rows.length} icon={Upload}>
            Import {rows.length ? `${rows.length} row(s)` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div
          className="rounded-xl border-2 border-dashed border-line bg-surface2 p-6 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) pick(file);
          }}
        >
          <FileSpreadsheet className="mx-auto h-8 w-8 text-muted" />
          <p className="mt-2 text-sm font-medium text-ink">{fileName || 'Drop a CSV here, or choose a file'}</p>
          <p className="text-xs text-muted">Up to 5 MB. Invalid rows are reported, never silently skipped.</p>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
          />
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => inputRef.current?.click()}>
            Choose file
          </Button>
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

        {rows.length > 0 && !result && (
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
              <Badge tone="brand">{rows.length} rows read</Badge>
              {problems.length ? <Badge tone="red">{problems.length} need attention</Badge> : <Badge tone="green">All rows look valid</Badge>}
            </div>
            <div className="max-h-64 overflow-auto rounded-lg border border-line">
              <table className="tbl min-w-[720px]">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Student ID</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Department</th>
                    <th>Course</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 100).map((r, i) => {
                    const bad = !r.full_name || !r.student_number;
                    return (
                      <tr key={i} className={bad ? 'bg-red-50 dark:bg-red-950/40' : ''}>
                        <td className="text-xs text-muted">{i + 2}</td>
                        <td className="font-mono text-xs">{r.student_number || <span className="text-red-600">missing</span>}</td>
                        <td>{r.full_name || <span className="text-red-600">missing</span>}</td>
                        <td className="text-xs">{r.email || '—'}</td>
                        <td className="text-xs">{r.department || '—'}</td>
                        <td className="text-xs">{r.course || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Badge tone="green">{result.created.length} imported</Badge>
              <Badge tone={result.failed.length ? 'red' : 'neutral'}>{result.failed.length} failed</Badge>
            </div>
            {result.failed.length > 0 && (
              <div className="max-h-48 overflow-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs dark:border-red-900 dark:bg-red-950/60">
                <p className="mb-1 font-semibold text-red-800 dark:text-red-200">Rows that were not imported</p>
                <ul className="space-y-1">
                  {result.failed.map((f, i) => (
                    <li key={i} className="text-red-700 dark:text-red-300">
                      Row {f.row}: {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function Students() {
  const { organizationId, user, caps } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [course, setCourse] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [facets, setFacets] = useState({ departments: [], courses: [], years: [] });
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { rows: data, total: count } = await db.fetchStudents({
        organizationId, search, department, course, academicYear, page, pageSize, sort,
      });
      setRows(data);
      setTotal(count);
    } catch (err) {
      setError(err.message || 'Could not load students.');
    } finally {
      setLoading(false);
    }
  }, [organizationId, search, department, course, academicYear, page, pageSize, sort]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load, reloadKey]);

  useEffect(() => {
    (async () => {
      try {
        const all = await db.fetchAllStudents(organizationId);
        setFacets({
          departments: [...new Set(all.map((s) => s.department).filter(Boolean))].sort(),
          courses: [...new Set(all.map((s) => s.course).filter(Boolean))].sort(),
          years: [...new Set(all.map((s) => s.academic_year).filter(Boolean))].sort(),
        });
      } catch {
        /* facets are a convenience only */
      }
    })();
  }, [organizationId, reloadKey]);

  useEffect(() => {
    if (params.get('new') === '1' && caps.manageStudents) {
      setEditing(null);
      setFormOpen(true);
      params.delete('new');
      setParams(params, { replace: true });
    }
    if (params.get('import') === '1' && caps.manageStudents) {
      setImportOpen(true);
      params.delete('import');
      setParams(params, { replace: true });
    }
  }, [params, setParams, caps.manageStudents]);

  const reload = () => setReloadKey((k) => k + 1);

  const remove = async () => {
    setBusy(true);
    try {
      await db.deleteStudent(deleting.id);
      toast.success('Student deleted.');
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not delete the student.');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      const all = await db.fetchAllStudents(organizationId);
      if (!all.length) {
        toast.info('There are no students to export yet.');
        return;
      }
      downloadCsv(
        all.map((s) => ({ ...s, enrollment_date: s.enrollment_date || '' })),
        STUDENT_COLUMNS,
        'students.csv'
      );
      toast.success(`${all.length} student(s) exported.`);
    } catch (err) {
      toast.error(err.message || 'Could not export students.');
    }
  };

  const activeFilters = useMemo(
    () => [search, department, course, academicYear].filter(Boolean).length,
    [search, department, course, academicYear]
  );

  return (
    <div>
      <PageHeader
        title="Students"
        description="The people you issue certificates to. Student IDs are unique per organization."
        actions={
          caps.manageStudents && (
            <>
              <Button variant="secondary" icon={Upload} onClick={() => setImportOpen(true)}>Import CSV</Button>
              <Button variant="secondary" icon={Download} onClick={exportCsv}>Export</Button>
              <Button icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add student</Button>
            </>
          )
        }
      />

      <Card className="mb-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              placeholder="Search name, ID, email, department…"
              className="pl-9"
              aria-label="Search students"
            />
          </div>
          <Select value={department} onChange={(e) => { setPage(1); setDepartment(e.target.value); }} aria-label="Filter by department">
            <option value="">All departments</option>
            {facets.departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
          <Select value={course} onChange={(e) => { setPage(1); setCourse(e.target.value); }} aria-label="Filter by course">
            <option value="">All courses</option>
            {facets.courses.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select value={academicYear} onChange={(e) => { setPage(1); setAcademicYear(e.target.value); }} aria-label="Filter by academic year">
            <option value="">All academic years</option>
            {facets.years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            {total} student{total === 1 ? '' : 's'}
            {activeFilters ? ` · ${activeFilters} filter(s) active` : ''}
          </span>
          <div className="flex items-center gap-2">
            {activeFilters > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => { setSearch(''); setDepartment(''); setCourse(''); setAcademicYear(''); setPage(1); }}
              >
                <X className="h-3 w-3" /> Clear filters
              </button>
            )}
            <Select value={sort} onChange={(e) => setSort(e.target.value)} className="h-8 w-auto py-1 text-xs" aria-label="Sort students">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
            </Select>
            <Select value={pageSize} onChange={(e) => { setPage(1); setPageSize(Number(e.target.value)); }} className="h-8 w-auto py-1 text-xs" aria-label="Rows per page">
              {[10, 25, 50].map((n) => <option key={n} value={n}>{n} / page</option>)}
            </Select>
          </div>
        </div>
      </Card>

      <Card pad={false}>
        {error ? (
          <div className="p-6 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={load}>Try again</Button>
          </div>
        ) : loading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={activeFilters ? 'No students match those filters' : 'No students yet'}
            description={activeFilters ? 'Try clearing the search or filters.' : 'Add students individually or import a CSV to get started.'}
            action={
              caps.manageStudents && (
                <div className="flex gap-2">
                  <Button size="sm" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add student</Button>
                  <Button size="sm" variant="secondary" icon={Upload} onClick={() => setImportOpen(true)}>Import CSV</Button>
                </div>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap border-0">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Course</th>
                    <th>Academic year</th>
                    <th>Enrolled</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((student) => (
                    <tr key={student.id}>
                      <td className="whitespace-nowrap font-mono text-xs font-semibold text-ink">{student.student_number}</td>
                      <td>
                        <p className="font-medium text-ink">{student.full_name}</p>
                        <p className="text-xs text-muted">{student.email || 'No email'}</p>
                      </td>
                      <td className="text-sm">{student.department || '—'}</td>
                      <td className="max-w-[220px] truncate text-sm">{student.course || '—'}</td>
                      <td className="text-sm">{student.academic_year || '—'}</td>
                      <td className="whitespace-nowrap text-sm text-muted">{formatDate(student.enrollment_date)}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" icon={Pencil} onClick={() => { setEditing(student); setFormOpen(true); }} aria-label={`Edit ${student.full_name}`} />
                          <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setDeleting(student)} aria-label={`Delete ${student.full_name}`} className="text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" />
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

      <StudentForm
        open={formOpen}
        student={editing}
        onClose={() => setFormOpen(false)}
        onSaved={reload}
      />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} onImported={reload} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        busy={busy}
        danger
        confirmLabel="Delete student"
        title="Delete this student?"
        description={
          deleting
            ? `${deleting.full_name} (${deleting.student_number}) will be removed. Any certificates issued to them are deleted too — revoke instead if you need to keep the record.`
            : ''
        }
      />
    </div>
  );
}
