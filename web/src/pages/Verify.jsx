// ============================================================
// Public certificate verification - no sign-in required.
// Shows only what is safe to show publicly: never email, phone,
// student ID or internal administration data.
// ============================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, BadgeCheck, Camera, CheckCircle2, Loader2, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { Badge, Button, Card, Field, Input, StatusBadge } from '../components/ui';
import { formatDate } from '../lib/format';
import * as db from '../lib/db';

const RESULT_STYLE = {
  VALID: {
    wrap: 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/60',
    icon: CheckCircle2, iconClass: 'bg-emerald-600 text-white',
    title: 'Certificate is valid', tone: 'text-emerald-800 dark:text-emerald-200',
  },
  REVOKED: {
    wrap: 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/60',
    icon: ShieldAlert, iconClass: 'bg-red-600 text-white',
    title: 'Certificate has been revoked', tone: 'text-red-800 dark:text-red-200',
  },
  EXPIRED: {
    wrap: 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/60',
    icon: AlertCircle, iconClass: 'bg-amber-500 text-white',
    title: 'Certificate has expired', tone: 'text-amber-800 dark:text-amber-200',
  },
  INVALID: {
    wrap: 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900',
    icon: XCircle, iconClass: 'bg-slate-600 text-white',
    title: 'Certificate is not valid', tone: 'text-slate-800 dark:text-slate-200',
  },
  NOT_FOUND: {
    wrap: 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900',
    icon: XCircle, iconClass: 'bg-slate-500 text-white',
    title: 'No certificate found', tone: 'text-slate-800 dark:text-slate-200',
  },
};

function ScanDialog({ onClose, onCode }) {
  const videoRef = useRef(null);
  const [error, setError] = useState('');
  const [supported] = useState(() => 'BarcodeDetector' in window && !!navigator.mediaDevices);

  useEffect(() => {
    let stream;
    let timer;
    let stopped = false;

    const start = async () => {
      if (!supported) {
        setError('This browser cannot scan QR codes. Use your phone camera on the QR code instead — it opens this page directly.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        timer = setInterval(async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length) {
              const raw = codes[0].rawValue || '';
              const match = raw.match(/verify\/([^/?#]+)/i);
              const code = match ? decodeURIComponent(match[1]) : raw.trim();
              if (code) {
                stopped = true;
                onCode(code);
              }
            }
          } catch {
            /* keep scanning */
          }
        }, 700);
      } catch (err) {
        setError(err?.name === 'NotAllowedError' ? 'Camera permission was denied.' : 'Could not start the camera.');
      }
    };

    start();
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [supported, onCode]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold text-ink">Scan a certificate QR code</p>
          <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
        </div>
        {error ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{error}</p>
        ) : (
          <video ref={videoRef} className="aspect-square w-full rounded-xl bg-black object-cover" muted playsInline />
        )}
        <p className="mt-2 text-xs text-muted">Point the camera at the QR code printed on the certificate.</p>
      </div>
    </div>
  );
}

export default function Verify() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [value, setValue] = useState(code || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  const run = useCallback(async (raw) => {
    const clean = (raw || '').trim();
    if (!clean) {
      setError('Enter a certificate ID or verification ID.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const data = await db.verifyCertificate(clean);
      setResult(data);
    } catch (err) {
      setError(err.message || 'Verification failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (code) {
      setValue(code);
      run(code);
    }
  }, [code, run]);

  const submit = (event) => {
    event.preventDefault();
    navigate(`/verify/${encodeURIComponent(value.trim())}`, { replace: false });
    run(value);
  };

  const style = result ? RESULT_STYLE[result.status] || RESULT_STYLE.NOT_FOUND : null;
  const Icon = style?.icon;

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-ink">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white">
              <BadgeCheck className="h-5 w-5" />
            </span>
            CertificateMaker
          </Link>
          <Link to="/login" className="btn btn-secondary btn-sm">Sign in</Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="text-center">
          <span className="badge bg-brand-soft text-brand"><ShieldCheck className="h-3 w-3" /> Public verification</span>
          <h1 className="mt-3 text-2xl font-bold text-ink sm:text-3xl">Verify a certificate</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
            Enter the certificate ID or verification ID printed on the certificate, or scan its QR code.
            No account is needed.
          </p>
        </div>

        <Card className="mt-6">
          <form onSubmit={submit} className="space-y-3">
            <Field label="Certificate ID or verification ID" error={error}>
              <Input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="CERT-2026-000001 or VRF-XXXXXXXXXX"
                autoFocus
                error={error}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={busy} icon={Search} className="flex-1">
                Verify certificate
              </Button>
              <Button variant="secondary" icon={Camera} onClick={() => setScanning(true)}>
                Scan QR
              </Button>
            </div>
          </form>
        </Card>

        {busy && (
          <Card className="mt-5">
            <div className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking the register…
            </div>
          </Card>
        )}

        {result && !busy && (
          <div className={`mt-5 animate-slide-up rounded-xl border p-5 ${style.wrap}`}>
            <div className="flex items-start gap-3">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${style.iconClass}`}>
                <Icon className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className={`text-lg font-bold ${style.tone}`}>{style.title}</h2>
                  <StatusBadge status={result.status} />
                </div>
                <p className={`mt-1 text-sm ${style.tone} opacity-90`}>{result.message}</p>

                {result.status !== 'NOT_FOUND' && (
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Recipient</dt>
                      <dd className="font-semibold text-ink">{result.recipient_name || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Certificate</dt>
                      <dd className="font-semibold text-ink">{result.title || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Issued by</dt>
                      <dd className="font-semibold text-ink">{result.organization || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Issue date</dt>
                      <dd className="font-semibold text-ink">{formatDate(result.issue_date)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Certificate ID</dt>
                      <dd className="font-mono text-xs font-semibold text-ink">{result.certificate_number || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Verification ID</dt>
                      <dd className="font-mono text-xs font-semibold text-ink">{result.verification_id || '—'}</dd>
                    </div>
                    {result.course_name && (
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Course</dt>
                        <dd className="font-semibold text-ink">{result.course_name}</dd>
                      </div>
                    )}
                    {result.revoked_at && (
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide opacity-70">Revoked on</dt>
                        <dd className="font-semibold text-ink">{formatDate(result.revoked_at)}</dd>
                      </div>
                    )}
                  </dl>
                )}

                {result.status === 'REVOKED' && (
                  <p className="mt-4 rounded-lg bg-red-600/10 px-3 py-2 text-xs font-medium text-red-800 dark:text-red-200">
                    This certificate must not be accepted. Contact the issuing organization if you believe this is
                    a mistake.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="mt-8 rounded-xl border border-line bg-surface2 p-4 text-xs text-muted">
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            <ShieldCheck className="h-3.5 w-3.5" /> What this page shows
          </p>
          <p className="mt-1">
            Only the information needed to confirm authenticity: recipient name, certificate title, issuing
            organization, issue date and current status. Personal contact details and student records are never
            exposed here.
          </p>
        </div>

        <p className="mt-6 text-center text-sm text-muted">
          Need to manage certificates? <Link to="/login" className="link">Sign in</Link>
        </p>
      </main>

      {scanning && (
        <ScanDialog
          onClose={() => setScanning(false)}
          onCode={(scanned) => {
            setScanning(false);
            setValue(scanned);
            navigate(`/verify/${encodeURIComponent(scanned)}`);
            run(scanned);
          }}
        />
      )}
    </div>
  );
}
