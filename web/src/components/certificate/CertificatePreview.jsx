// Renders a certificate at a responsive width and can export it to PDF.
import { useEffect, useRef, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import CertificateDocument from './CertificateDocument';
import { makeQrDataUrl, verificationUrl } from '../../lib/qr';
import { exportNodeToPdf } from '../../lib/pdf';
import { formatDate, slugify } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui';
import * as db from '../../lib/db';

export function certificateValues(cert, organizationName) {
  const recipient = cert?.student || cert?.participant || {};
  return {
    student_name: recipient.full_name || '',
    student_id: recipient.student_number || '',
    course_name: cert?.course_name || recipient.course || '',
    certificate_title: cert?.title || '',
    organization_name: organizationName || cert?.organization || '',
    issue_date: formatDate(cert?.issue_date),
    certificate_id: cert?.certificate_number || '',
    grade: cert?.grade || '—',
  };
}

export default function CertificatePreview({
  certificate,
  config,
  organizationName,
  logoUrl,
  signatureUrl,
  width,
  actions = true,
  onDownloaded,
}) {
  const wrapRef = useRef(null);
  const docRef = useRef(null);
  const [qr, setQr] = useState(null);
  const [scaleWidth, setScaleWidth] = useState(width || 820);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    const code = certificate?.verification_id || certificate?.certificate_number;
    if (!code) return undefined;
    makeQrDataUrl(verificationUrl(code), 320).then((url) => {
      if (alive) setQr(url);
    });
    return () => {
      alive = false;
    };
  }, [certificate?.verification_id, certificate?.certificate_number]);

  useEffect(() => {
    if (width) {
      setScaleWidth(width);
      return undefined;
    }
    const measure = () => {
      const available = wrapRef.current?.clientWidth || 820;
      setScaleWidth(Math.min(Math.max(available, 320), 900));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [width]);

  const download = async () => {
    if (!certificate) return;
    setBusy(true);
    try {
      await exportNodeToPdf(
        docRef.current,
        `${certificate.certificate_number}-${certificate.student?.full_name || 'certificate'}`,
        config?.page?.orientation || 'landscape'
      );
      if (certificate.id) {
        await db.recordDownload(certificate.id, {
          organizationId: certificate.organization_id,
        });
      }
      toast.success('PDF downloaded.', 'Certificate ready');
      onDownloaded?.();
    } catch (error) {
      toast.error(error.message || 'Could not create the PDF.');
    } finally {
      setBusy(false);
    }
  };

  const cfg = config || certificate?.template?.design_config;

  return (
    <div className="space-y-3">
      <div ref={wrapRef} className="overflow-hidden rounded-xl border border-line bg-surface2 p-2 sm:p-3">
        <div className="mx-auto w-full" style={{ maxWidth: scaleWidth }}>
          <CertificateDocument
            ref={docRef}
            config={cfg}
            values={certificateValues(certificate, organizationName)}
            logoUrl={logoUrl}
            signatureUrl={signatureUrl}
            qrDataUrl={qr}
            width={scaleWidth}
          />
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">
            {certificate?.certificate_number ? (
              <>Certificate ID <span className="font-mono text-ink">{certificate.certificate_number}</span></>
            ) : (
              'Preview'
            )}
          </p>
          <Button onClick={download} loading={busy} icon={busy ? Loader2 : Download}>
            Download PDF
          </Button>
        </div>
      )}
    </div>
  );
}

export { slugify };
