// ============================================================
// Bulk certificate generation from a CSV, with a per-row report
// and ZIP download. Invalid rows are reported, never skipped.
// ============================================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import JSZip from 'jszip';
import {
  AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Layers, Play, Upload, XCircle,
} from 'lucide-react';
import {
  Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Textarea,
} from '../components/ui';
import CertificateDocument from '../components/certificate/CertificateDocument';
import { certificateValues } from '../components/certificate/CertificatePreview';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { parseCsvFile, SAMPLE_STUDENT_CSV } from '../lib/csv';
import { downloadBlob, formatDate, slugify, todayIso } from '../lib/format';
import { normaliseConfig } from '../lib/designPresets';
import { makeQrDataUrl, verificationUrl } from '../lib/qr';
import { nodeToPdfBlob } from '../lib/pdf';

const BULK_TEMPLATE = `student_number,title,course_name,grade,issue_date
STU-2026-001,Certificate of Completion,Web Development Bootcamp,A+,2026-12-04
STU-2026-002,Certificate of Participation,Data Science Workshop,,2026-12-04
`;

export default function BulkGenerate() {
  const { organizationId, organizationName, organization, user, caps } = useAuth();
  const toast = useToast();

  const [templates, setTemplates] = useState([]);
  const [students, setStudents] = useState([]);
  const [templateId, setTemplateId] = useState('');
  const [defaults, setDefaults] = useState({ title: '', course_name: '', grade: '', issue_date: todayIso() });
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState(null);
  const [zipping, setZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState({ done: 0, total: 0 });
  const [renderCert, setRenderCert] = useState(null);
  const docRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const [templateRows, studentRows] = await Promise.all([
          db.fetchTemplates(organizationId),
          db.fetchAllStudents(organizationId),
        ]);
        setTemplates(templateRows);
        setStudents(studentRows);
        if (templateRows.length) setTemplateId(templateRows[0].id);
      } catch (err) {
        toast.error(err.message || 'Could not load templates and students.');
      }
    })();
  }, [organizationId]);

  const studentByNumber = useMemo(() => {
    const map = new Map();
    students.forEach((s) => map.set(String(s.student_number).toUpperCase(), s));
    return map;
  }, [students]);

  const template = templates.find((t) => t.id === templateId) || null;
  const config = template ? normaliseConfig(template.design_config) : null;

  const validated = useMemo(
    () =>
      rows.map((row, index) => {
        const number = String(row.student_number || '').trim().toUpperCase();
        const student = studentByNumber.get(number);
        const problems = [];
        if (!number) problems.push('missing student_number');
        else if (!student) problems.push(`no student with ID "${row.student_number}"`);
        const title = (row.title || defaults.title || config?.texts?.title || '').trim();
        if (!title) problems.push('missing title');
        const issueDate = (row.issue_date || defaults.issue_date || '').trim();
        if (!issueDate) problems.push('missing issue_date');
        return {
          line: index + 2,
          raw: row,
          student,
          title,
          course_name: (row.course_name || defaults.course_name || student?.course || '').trim(),
          grade: (row.grade || defaults.grade || '').trim(),
          issue_date: issueDate,
          problems,
        };
      }),
    [rows, studentByNumber, defaults, config]
  );

  const valid = validated.filter((r) => r.problems.length === 0);
  const invalid = validated.filter((r) => r.problems.length > 0);

  const pick = async (file) => {
    setParseError('');
    setResults(null);
    try {
      const { rows: parsed } = await parseCsvFile(file);
      setRows(parsed);
      setFileName(file.name);
    } catch (err) {
      setParseError(err.message || 'Could not read that CSV.');
    }
  };

  const generate = async () => {
    if (!templateId) {
      toast.error('Choose a template first.');
      return;
    }
    if (!valid.length) {
      toast.error('There are no valid rows to generate.');
      return;
    }
    setRunning(true);
    setProgress({ done: 0, total: valid.length });
    const succeeded = [];
    const failed = invalid.map((r) => ({ line: r.line, student: r.raw.student_number || '—', reason: r.problems.join(', ') }));

    for (let i = 0; i < valid.length; i += 1) {
      const row = valid[i];
      try {
        const created = await db.createCertificate(
          {
            student_id: row.student.id,
            template_id: templateId,
            title: row.title,
            course_name: row.course_name,
            grade: row.grade,
            issue_date: row.issue_date,
          },
          { organizationId, organizationName, userId: user?.id }
        );
        succeeded.push({ ...created, student: row.student, template });
      } catch (err) {
        failed.push({ line: row.line, student: row.student?.full_name || '—', reason: err.message || 'Generation failed' });
      }
      setProgress({ done: i + 1, total: valid.length });
    }

    setResults({ succeeded, failed });
    setRunning(false);
    if (succeeded.length) toast.success(`${succeeded.length} certificate(s) generated.`);
    if (failed.length) toast.warning(`${failed.length} row(s) failed — see the report below.`);
    if (user?.id && succeeded.length) {
      db.createNotification({
        userId: user.id,
        organizationId,
        title: 'Bulk generation finished',
        body: `${succeeded.length} certificate(s) created, ${failed.length} failed.`,
        link: '/app/certificates',
        kind: failed.length ? 'warning' : 'success',
      }).catch(() => {});
    }
  };

  const capture = async (cert) => {
    const qr = await makeQrDataUrl(verificationUrl(cert.verification_id), 320);
    setRenderCert({ cert, qr });
    await new Promise((resolve) => setTimeout(resolve, 320));
    const node = docRef.current;
    if (!node) throw new Error('Certificate renderer was not ready.');
    return nodeToPdfBlob(node, config?.page?.orientation || 'landscape');
  };

  const downloadOne = async (cert) => {
    try {
      const blob = await capture(cert);
      downloadBlob(blob, `${cert.certificate_number}-${slugify(db.recipientName(cert))}.pdf`);
      setRenderCert(null);
    } catch (err) {
      setRenderCert(null);
      toast.error(err.message || 'Could not create that PDF.');
    }
  };

  const downloadZip = async () => {
    if (!results?.succeeded?.length) return;
    setZipping(true);
    setZipProgress({ done: 0, total: results.succeeded.length });
    try {
      const zip = new JSZip();
      for (let i = 0; i < results.succeeded.length; i += 1) {
        const cert = results.succeeded[i];
        const blob = await capture(cert);
        zip.file(`${cert.certificate_number}-${slugify(db.recipientName(cert))}.pdf`, blob);
        setZipProgress({ done: i + 1, total: results.succeeded.length });
      }
      setRenderCert(null);
      const archive = await zip.generateAsync({ type: 'blob' });
      downloadBlob(archive, `certificates-${todayIso()}.zip`);
      toast.success('ZIP downloaded.');
    } catch (err) {
      setRenderCert(null);
      toast.error(err.message || 'Could not build the ZIP file.');
    } finally {
      setZipping(false);
    }
  };

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div>
      <PageHeader
        title="Bulk generate certificates"
        description="Upload a CSV, review every row, then generate. Failed rows are always reported."
        actions={<Link to="/app/certificates" className="btn btn-secondary">All certificates</Link>}
      />

      {!templates.length ? (
        <Card>
          <EmptyState
            icon={Layers}
            title="Create a template first"
            description="Bulk generation needs a design to print."
            action={<Link to="/app/templates/new" className="btn btn-primary btn-sm">New template</Link>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="1. Template and defaults" description="Row values override these defaults." />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Template" required className="sm:col-span-2">
                <Select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.category}</option>)}
                </Select>
              </Field>
              <Field label="Default title" hint="Used when a row has no title.">
                <Input value={defaults.title} onChange={(e) => setDefaults({ ...defaults, title: e.target.value })} placeholder={config?.texts?.title || 'Certificate of Completion'} />
              </Field>
              <Field label="Default course">
                <Input value={defaults.course_name} onChange={(e) => setDefaults({ ...defaults, course_name: e.target.value })} placeholder="Falls back to the student's course" />
              </Field>
              <Field label="Default grade">
                <Input value={defaults.grade} onChange={(e) => setDefaults({ ...defaults, grade: e.target.value })} placeholder="Optional" />
              </Field>
              <Field label="Default issue date" required>
                <Input type="date" value={defaults.issue_date} onChange={(e) => setDefaults({ ...defaults, issue_date: e.target.value })} />
              </Field>
            </div>

            <div className="divider" />

            <CardHeader
              title="2. Upload the CSV"
              description="Columns: student_number (required), title, course_name, grade, issue_date."
              action={
                <Button variant="ghost" size="sm" icon={Download} onClick={() => downloadBlob(new Blob([BULK_TEMPLATE], { type: 'text/csv' }), 'bulk-certificates-sample.csv')}>
                  Sample
                </Button>
              }
            />
            <div
              className="rounded-xl border-2 border-dashed border-line bg-surface2 p-5 text-center"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) pick(file);
              }}
            >
              <FileSpreadsheet className="mx-auto h-7 w-7 text-muted" />
              <p className="mt-2 text-sm font-medium text-ink">{fileName || 'Drop a CSV here or choose a file'}</p>
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
              <Button variant="secondary" size="sm" className="mt-3" icon={Upload} onClick={() => fileRef.current?.click()}>
                Choose CSV
              </Button>
            </div>
            {parseError && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{parseError}</p>}

            {rows.length > 0 && (
              <>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{validated.length} rows</Badge>
                  <Badge tone="green">{valid.length} ready</Badge>
                  {invalid.length > 0 && <Badge tone="red">{invalid.length} with problems</Badge>}
                </div>
                <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-line">
                  <table className="tbl min-w-[720px]">
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Student ID</th>
                        <th>Student</th>
                        <th>Title</th>
                        <th>Course</th>
                        <th>Issue date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {validated.map((r) => (
                        <tr key={r.line} className={r.problems.length ? 'bg-red-50 dark:bg-red-950/40' : ''}>
                          <td className="text-xs text-muted">{r.line}</td>
                          <td className="font-mono text-xs">{r.raw.student_number || '—'}</td>
                          <td className="text-sm">{r.student?.full_name || '—'}</td>
                          <td className="max-w-[180px] truncate text-sm">{r.title || '—'}</td>
                          <td className="max-w-[160px] truncate text-xs">{r.course_name || '—'}</td>
                          <td className="whitespace-nowrap text-xs">{r.issue_date || '—'}</td>
                          <td>
                            {r.problems.length ? (
                              <span className="text-xs font-medium text-red-700 dark:text-red-300">{r.problems.join('; ')}</span>
                            ) : (
                              <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Ready</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 space-y-2">
                  {running && (
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-muted">
                        <span>Generating…</span>
                        <span>{progress.done} / {progress.total}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface2">
                        <div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}
                  <Button onClick={generate} loading={running} disabled={!valid.length || !caps.bulkGenerate} icon={Play}>
                    Generate {valid.length} certificate{valid.length === 1 ? '' : 's'}
                  </Button>
                </div>
              </>
            )}
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Live preview" description="First ready row." />
              {config && valid[0] ? (
                <CertificateDocument
                  config={config}
                  values={certificateValues(
                    {
                      student: valid[0].student,
                      title: valid[0].title,
                      course_name: valid[0].course_name,
                      grade: valid[0].grade,
                      issue_date: valid[0].issue_date,
                      organization: organizationName,
                      certificate_number: 'CERT-YYYY-NNNNNN',
                    },
                    organizationName
                  )}
                  logoUrl={config.logoUrl || organization?.logo_url}
                  signatureUrl={config.signatureUrl}
                  width={360}
                />
              ) : (
                <p className="text-sm text-muted">Upload a CSV to see the preview.</p>
              )}
            </Card>

            {results && (
              <Card>
                <CardHeader title="Generation report" description="Every row is accounted for." />
                <div className="flex flex-wrap gap-2">
                  <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> {results.succeeded.length} created</Badge>
                  <Badge tone={results.failed.length ? 'red' : 'neutral'}>
                    <XCircle className="h-3 w-3" /> {results.failed.length} failed
                  </Badge>
                </div>

                {results.failed.length > 0 && (
                  <div className="mt-3 max-h-40 overflow-auto rounded-lg border border-red-200 bg-red-50 p-2 text-xs dark:border-red-900 dark:bg-red-950/60">
                    <ul className="space-y-1">
                      {results.failed.map((f, i) => (
                        <li key={i} className="text-red-700 dark:text-red-300">Row {f.line} ({f.student}): {f.reason}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {results.succeeded.length > 0 && (
                  <>
                    <div className="mt-3 max-h-48 space-y-1 overflow-auto">
                      {results.succeeded.map((cert) => (
                        <div key={cert.id} className="flex items-center justify-between gap-2 rounded-lg border border-line px-2 py-1.5">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-ink">{db.recipientName(cert)}</p>
                            <p className="truncate font-mono text-[11px] text-muted">{cert.certificate_number}</p>
                          </div>
                          <Button variant="ghost" size="sm" icon={Download} onClick={() => downloadOne(cert)} aria-label={`Download ${cert.certificate_number}`} />
                        </div>
                      ))}
                    </div>
                    <Button className="mt-3 w-full" onClick={downloadZip} loading={zipping} icon={Download}>
                      {zipping ? `Building ZIP ${zipProgress.done}/${zipProgress.total}` : 'Download all as ZIP'}
                    </Button>
                  </>
                )}
              </Card>
            )}

            <Card>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Before you generate
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-muted">
                <li>Every student_number must already exist in Students.</li>
                <li>Each certificate gets a unique ID from the database sequence.</li>
                <li>Rows with problems are never generated and never hidden.</li>
              </ul>
            </Card>
          </div>
        </div>
      )}

      {/* off-screen renderer used for PDF capture */}
      {renderCert && config && (
        <div style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }} aria-hidden="true">
          <CertificateDocument
            ref={docRef}
            config={config}
            values={certificateValues(renderCert.cert, organizationName)}
            logoUrl={config.logoUrl || organization?.logo_url}
            signatureUrl={config.signatureUrl}
            qrDataUrl={renderCert.qr}
            width={1122}
          />
        </div>
      )}
    </div>
  );
}
