// ============================================================
// Certificate generation workflow:
// 1 template → 2 student → 3 details → 4 review & generate
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Award, CheckCircle2, Download, FilePlus2, Search, UserRound,
} from 'lucide-react';
import {
  Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Skeleton, Textarea,
} from '../components/ui';
import CertificateDocument from '../components/certificate/CertificateDocument';
import CertificatePreview, { certificateValues } from '../components/certificate/CertificatePreview';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { certificateSchema } from '../lib/schemas';
import { normaliseConfig } from '../lib/designPresets';
import { formatDate, todayIso } from '../lib/format';
import { makeQrDataUrl, verificationUrl } from '../lib/qr';

const STEPS = ['Template', 'Student', 'Details', 'Review'];

export default function CreateCertificate() {
  const { organizationId, organizationName, organization, user, caps } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [step, setStep] = useState(0);
  const [templates, setTemplates] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [details, setDetails] = useState({
    title: '', course_name: '', grade: '', issue_date: todayIso(), expiry_date: '', description: '',
  });
  const [errors, setErrors] = useState({});
  const [generating, setGenerating] = useState(false);
  const [created, setCreated] = useState(null);
  const [qr, setQr] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [templateRows, studentResult] = await Promise.all([
          db.fetchTemplates(organizationId),
          db.fetchStudents({ organizationId, pageSize: 200, sort: 'name' }),
        ]);
        if (!alive) return;
        setTemplates(templateRows);
        setStudents(studentResult.rows);
        if (templateRows.length) setTemplateId(templateRows[0].id);
      } catch (err) {
        if (alive) setLoadError(err.message || 'Could not load templates and students.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [organizationId]);

  const template = useMemo(() => templates.find((t) => t.id === templateId) || null, [templates, templateId]);
  const student = useMemo(() => students.find((s) => s.id === studentId) || null, [students, studentId]);

  const config = useMemo(() => (template ? normaliseConfig(template.design_config) : null), [template]);

  useEffect(() => {
    if (!template || details.title) return;
    setDetails((current) => ({
      ...current,
      title: config?.texts?.title || 'Certificate of Completion',
      course_name: student?.course || '',
    }));
  }, [template, student, config, details.title]);

  useEffect(() => {
    if (!created) return;
    let alive = true;
    makeQrDataUrl(verificationUrl(created.verification_id), 320).then((url) => {
      if (alive) setQr(url);
    });
    return () => {
      alive = false;
    };
  }, [created]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students.slice(0, 60);
    return students
      .filter((s) =>
        [s.full_name, s.student_number, s.email].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
      )
      .slice(0, 60);
  }, [students, studentQuery]);

  const validateStep = () => {
    if (step === 0 && !templateId) {
      toast.error('Choose a template to continue.');
      return false;
    }
    if (step === 1 && !studentId) {
      toast.error('Choose the student who receives this certificate.');
      return false;
    }
    if (step === 2) {
      const parsed = certificateSchema.safeParse({
        student_id: studentId,
        template_id: templateId,
        title: details.title,
        course_name: details.course_name,
        grade: details.grade,
        issue_date: details.issue_date,
        expiry_date: details.expiry_date,
        description: details.description,
      });
      if (!parsed.success) {
        const map = {};
        parsed.error.issues.forEach((issue) => {
          map[issue.path[0]] = issue.message;
        });
        setErrors(map);
        toast.error('Please fix the highlighted fields.');
        return false;
      }
      setErrors({});
    }
    return true;
  };

  const next = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const generate = async () => {
    if (!validateStep()) return;
    setGenerating(true);
    try {
      const row = await db.createCertificate(
        {
          student_id: studentId,
          template_id: templateId,
          title: details.title,
          course_name: details.course_name || student?.course || '',
          grade: details.grade,
          issue_date: details.issue_date,
          expiry_date: details.expiry_date || null,
          description: details.description,
        },
        { organizationId, organizationName, userId: user?.id }
      );
      setCreated(row);
      toast.success(`Certificate ${row.certificate_number} generated.`);
      if (user?.id) {
        db.createNotification({
          userId: user.id,
          organizationId,
          title: 'Certificate generated',
          body: `${row.certificate_number} issued to ${student?.full_name || 'a student'}.`,
          link: `/app/certificates?cert=${row.id}`,
          kind: 'success',
        }).catch(() => {});
      }
    } catch (err) {
      toast.error(err.message || 'Could not generate the certificate.');
    } finally {
      setGenerating(false);
    }
  };

  const reset = () => {
    setCreated(null);
    setQr(null);
    setStudentId('');
    setStep(0);
    setDetails({
      title: '', course_name: '', grade: '', issue_date: todayIso(), expiry_date: '', description: '',
    });
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <Card>
        <p className="text-sm text-red-600">{loadError}</p>
      </Card>
    );
  }

  if (!templates.length) {
    return (
      <Card>
        <EmptyState
          icon={Award}
          title="Create a template first"
          description="A certificate needs a design. Create a template, then come back to issue certificates."
          action={<Link to="/app/templates/new" className="btn btn-primary btn-sm">New template</Link>}
        />
      </Card>
    );
  }

  if (created) {
    return (
      <div>
        <PageHeader
          title="Certificate generated"
          description={`${created.certificate_number} · issued to ${student?.full_name || 'student'}`}
          actions={
            <>
              <Button variant="secondary" icon={FilePlus2} onClick={reset}>Create another</Button>
              <Link to="/app/certificates" className="btn btn-primary">View all certificates</Link>
            </>
          }
        />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card>
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4" /> Saved to the database. Download the PDF or hand it to the student.
            </div>
            <CertificatePreview
              certificate={{ ...created, student, template }}
              config={config}
              organizationName={organizationName}
              logoUrl={config?.logoUrl || organization?.logo_url}
              signatureUrl={config?.signatureUrl}
            />
          </Card>
          <Card>
            <CardHeader title="Certificate record" />
            <dl className="space-y-2 text-sm">
              {[
                ['Certificate ID', created.certificate_number],
                ['Verification ID', created.verification_id],
                ['Student', student?.full_name],
                ['Student ID', student?.student_number],
                ['Title', created.title],
                ['Course', created.course_name || '—'],
                ['Grade', created.grade || '—'],
                ['Issue date', formatDate(created.issue_date)],
                ['Status', 'Active'],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 border-b border-line pb-1.5 last:border-0">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-medium text-ink">{value || '—'}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted">
              Public verification URL:{' '}
              <span className="break-all font-mono">{verificationUrl(created.verification_id)}</span>
            </p>
            {qr && (
              <div className="mt-3 flex items-center gap-3 rounded-lg border border-line p-2">
                <img src={qr} alt="Verification QR code" className="h-20 w-20" />
                <p className="text-xs text-muted">Print this QR on the certificate so anyone can verify it.</p>
              </div>
            )}
          </Card>
        </div>
      </div>
    );
  }

  const previewCertificate = {
    certificate_number: 'CERT-YYYY-NNNNNN',
    verification_id: 'VRF-PREVIEW',
    title: details.title || config?.texts?.title || 'Certificate',
    course_name: details.course_name,
    grade: details.grade,
    issue_date: details.issue_date,
    organization: organizationName,
    student,
    template,
  };

  return (
    <div>
      <PageHeader
        title="Create certificate"
        description="Four short steps, with a live preview before anything is saved."
        actions={<Link to="/app/certificates" className="btn btn-secondary">All certificates</Link>}
      />

      <ol className="mb-4 flex flex-wrap items-center gap-2">
        {STEPS.map((label, index) => (
          <li key={label} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => index < step && setStep(index)}
              className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                index === step
                  ? 'bg-brand text-white'
                  : index < step
                  ? 'bg-brand-soft text-brand'
                  : 'bg-surface2 text-muted'
              }`}
            >
              <span className="grid h-4 w-4 place-items-center rounded-full bg-white/25 text-[10px]">{index + 1}</span>
              {label}
            </button>
            {index < STEPS.length - 1 && <span className="text-muted">›</span>}
          </li>
        ))}
      </ol>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card>
          {step === 0 && (
            <>
              <CardHeader title="1. Choose a template" description="The design that will be printed." />
              <div className="grid gap-2 sm:grid-cols-2">
                {templates.map((t) => {
                  const selected = t.id === templateId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplateId(t.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selected ? 'border-brand ring-2 ring-brand/20' : 'border-line hover:border-brand/50'
                      }`}
                    >
                      <div
                        className="mb-2 h-16 rounded"
                        style={{
                          background: normaliseConfig(t.design_config).theme.background,
                          border: `2px solid ${normaliseConfig(t.design_config).theme.borderColor}`,
                        }}
                      />
                      <p className="text-sm font-semibold text-ink">{t.name}</p>
                      <p className="text-xs text-muted">{t.category}</p>
                      {selected && <Badge tone="brand" className="mt-1">Selected</Badge>}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <CardHeader
                title="2. Choose the student"
                description="Only students in your organization are listed."
                action={<Link to="/app/students?new=1" className="text-sm font-semibold text-brand hover:underline">Add student</Link>}
              />
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input value={studentQuery} onChange={(e) => setStudentQuery(e.target.value)} placeholder="Search by name, student ID or email" className="pl-9" />
              </div>
              {students.length === 0 ? (
                <EmptyState icon={UserRound} title="No students yet" description="Add a student before issuing a certificate." action={<Link to="/app/students?new=1" className="btn btn-primary btn-sm">Add student</Link>} />
              ) : (
                <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
                  {filteredStudents.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStudentId(s.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition ${
                        s.id === studentId ? 'border-brand bg-brand-soft' : 'border-line hover:bg-surface2'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{s.full_name}</span>
                        <span className="block truncate text-xs text-muted">
                          {s.student_number} · {s.department || 'No department'}
                        </span>
                      </span>
                      {s.id === studentId && <CheckCircle2 className="h-4 w-4 shrink-0 text-brand" />}
                    </button>
                  ))}
                  {filteredStudents.length === 0 && <p className="py-6 text-center text-sm text-muted">No student matches that search.</p>}
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <CardHeader title="3. Certificate details" description="These values fill the placeholders on the certificate." />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Certificate title" error={errors.title} required className="sm:col-span-2">
                  <Input value={details.title} onChange={(e) => setDetails({ ...details, title: e.target.value })} error={errors.title} />
                </Field>
                <Field label="Course name" error={errors.course_name}>
                  <Input value={details.course_name} onChange={(e) => setDetails({ ...details, course_name: e.target.value })} placeholder={student?.course || 'B.Tech Computer Science'} />
                </Field>
                <Field label="Grade" error={errors.grade} hint="Optional, e.g. A+, 92%">
                  <Input value={details.grade} onChange={(e) => setDetails({ ...details, grade: e.target.value })} />
                </Field>
                <Field label="Issue date" error={errors.issue_date} required>
                  <Input type="date" value={details.issue_date} onChange={(e) => setDetails({ ...details, issue_date: e.target.value })} error={errors.issue_date} />
                </Field>
                <Field label="Expiry date" error={errors.expiry_date} hint="Leave empty for a certificate that never expires.">
                  <Input type="date" value={details.expiry_date} onChange={(e) => setDetails({ ...details, expiry_date: e.target.value })} error={errors.expiry_date} />
                </Field>
                <Field label="Internal description" error={errors.description} className="sm:col-span-2" hint="Not printed on the certificate.">
                  <Textarea value={details.description} onChange={(e) => setDetails({ ...details, description: e.target.value })} rows={2} />
                </Field>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <CardHeader title="4. Review and generate" description="Check every value before saving." />
              <dl className="space-y-2 text-sm">
                {[
                  ['Template', template?.name],
                  ['Student', student?.full_name],
                  ['Student ID', student?.student_number],
                  ['Title', details.title],
                  ['Course', details.course_name || student?.course || '—'],
                  ['Grade', details.grade || '—'],
                  ['Issue date', formatDate(details.issue_date)],
                  ['Expiry date', details.expiry_date ? formatDate(details.expiry_date) : 'No expiry'],
                  ['Organization', organizationName],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3 border-b border-line pb-1.5 last:border-0">
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-right font-medium text-ink">{value || '—'}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 rounded-lg bg-surface2 px-3 py-2 text-xs text-muted">
                On save, the database assigns a unique certificate ID (<code>CERT-YEAR-NNNNNN</code>) and a
                verification ID. Duplicate IDs are impossible: a sequence and a unique constraint enforce it.
              </div>
            </>
          )}

          <div className="mt-5 flex items-center justify-between gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={next}>
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={generate} loading={generating} icon={Award} disabled={!caps.issueCertificates}>
                Generate certificate
              </Button>
            )}
          </div>
        </Card>

        <div className="xl:sticky xl:top-20 xl:self-start">
          <Card>
            <CardHeader title="Live preview" description="Placeholders filled with the values you chose." />
            <div className="overflow-hidden rounded-lg border border-line bg-surface2 p-2">
              {config ? (
                <CertificateDocument
                  config={config}
                  values={certificateValues(previewCertificate, organizationName)}
                  logoUrl={config.logoUrl || organization?.logo_url}
                  signatureUrl={config.signatureUrl}
                  qrDataUrl={null}
                  width={480}
                />
              ) : (
                <Skeleton className="h-64 w-full" />
              )}
            </div>
            <p className="mt-2 text-xs text-muted">
              The QR code is generated when the certificate is saved, so it points at the real verification URL.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
