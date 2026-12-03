// ============================================================
// The certificate itself. Pure inline styles (no Tailwind) so
// html2canvas can rasterise it exactly for the PDF.
// ============================================================
import { forwardRef, useMemo } from 'react';
import { fontStack, fillPlaceholders, normaliseConfig } from '../../lib/designPresets';

const LANDSCAPE_W = 1122; // A4 landscape at 96 dpi
const PORTRAIT_W = 794;

function Border({ style, color, soft }) {
  const base = { position: 'absolute', pointerEvents: 'none' };
  if (style === 'none') return null;

  if (style === 'single') {
    return <div style={{ ...base, inset: 22, border: `2px solid ${color}` }} />;
  }
  if (style === 'ribbon') {
    return (
      <>
        <div style={{ ...base, left: 0, right: 0, top: 0, height: 16, background: color }} />
        <div style={{ ...base, left: 0, right: 0, bottom: 0, height: 6, background: color }} />
        <div style={{ ...base, inset: 30, border: `1px solid ${color}` }} />
      </>
    );
  }
  if (style === 'corners') {
    const corner = { ...base, width: 70, height: 70, borderColor: color, borderStyle: 'solid', borderWidth: 0 };
    return (
      <>
        <div style={{ ...corner, top: 20, left: 20, borderTopWidth: 4, borderLeftWidth: 4 }} />
        <div style={{ ...corner, top: 20, right: 20, borderTopWidth: 4, borderRightWidth: 4 }} />
        <div style={{ ...corner, bottom: 20, left: 20, borderBottomWidth: 4, borderLeftWidth: 4 }} />
        <div style={{ ...corner, bottom: 20, right: 20, borderBottomWidth: 4, borderRightWidth: 4 }} />
      </>
    );
  }
  if (style === 'ornate') {
    const diamond = (pos) => (
      <div
        style={{
          ...base, width: 14, height: 14, background: color,
          transform: 'rotate(45deg)', ...pos,
        }}
      />
    );
    return (
      <>
        <div style={{ ...base, inset: 16, border: `3px solid ${color}` }} />
        <div style={{ ...base, inset: 28, border: `1px solid ${color}` }} />
        <div style={{ ...base, inset: 34, border: `1px dashed ${soft}` }} />
        {diamond({ top: 10, left: 10 })}
        {diamond({ top: 10, right: 10 })}
        {diamond({ bottom: 10, left: 10 })}
        {diamond({ bottom: 10, right: 10 })}
      </>
    );
  }
  // double (default)
  return (
    <>
      <div style={{ ...base, inset: 16, border: `4px solid ${color}` }} />
      <div style={{ ...base, inset: 26, border: `1px solid ${color}` }} />
    </>
  );
}

function Seal({ text, color, size }) {
  return (
    <div
      style={{
        width: size, height: size, borderRadius: '50%',
        border: `3px double ${color}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `radial-gradient(circle at 30% 25%, #ffffff, ${color}22)`,
        boxShadow: `inset 0 0 0 4px #ffffff, inset 0 0 0 5px ${color}55`,
      }}
    >
      <div
        style={{
          width: size * 0.72, height: size * 0.72, borderRadius: '50%',
          border: `1px dashed ${color}`, display: 'flex', alignItems: 'center',
          justifyContent: 'center', textAlign: 'center', padding: 4,
          fontSize: Math.max(7, size * 0.11), fontWeight: 700, letterSpacing: 1,
          color, textTransform: 'uppercase', lineHeight: 1.2,
        }}
      >
        {text}
      </div>
    </div>
  );
}

const CertificateDocument = forwardRef(function CertificateDocument(
  { config, values = {}, logoUrl, signatureUrl, qrDataUrl, width = 900, showWatermark = true },
  ref
) {
  const cfg = useMemo(() => normaliseConfig(config), [config]);
  const { theme, texts, elements } = cfg;
  const portrait = cfg.page?.orientation === 'portrait';
  const baseW = portrait ? PORTRAIT_W : LANDSCAPE_W;
  const height = portrait ? width * 1.4142 : width / 1.4142;
  const k = width / baseW;
  const accent = theme.accent;
  const ink = theme.ink;
  const soft = theme.accentSoft;

  const pos = (el) => ({
    position: 'absolute',
    left: `${el.x}%`,
    top: `${el.y}%`,
    transform: 'translate(-50%, -50%)',
    textAlign: 'center',
  });
  const fs = (el, fallback = 14) => Math.max(6, (el.fontSize || fallback) * k);

  const value = (key) => fillPlaceholders(`{{${key}}}`, values);

  return (
    <div
      ref={ref}
      style={{
        position: 'relative',
        width,
        height,
        background: theme.background,
        color: ink,
        fontFamily: fontStack(theme.font),
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <Border style={theme.border} color={theme.borderColor} soft={soft} />

      {showWatermark && theme.watermark?.enabled && theme.watermark.text ? (
        <div
          style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', pointerEvents: 'none',
          }}
        >
          <span
            style={{
              fontSize: width * 0.16,
              fontWeight: 800,
              letterSpacing: width * 0.01,
              color: ink,
              opacity: theme.watermark.opacity ?? 0.05,
              transform: `rotate(${theme.watermark.rotate ?? -28}deg)`,
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
            }}
          >
            {theme.watermark.text}
          </span>
        </div>
      ) : null}

      {/* logo */}
      {theme.showLogo && logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          crossOrigin="anonymous"
          style={{ ...pos(elements.logo), width: elements.logo.size * k, height: elements.logo.size * k, objectFit: 'contain' }}
        />
      ) : null}

      {/* organization name */}
      <div
        style={{
          ...pos(elements.org),
          fontSize: fs(elements.org, 15),
          letterSpacing: Math.max(1, 3 * k),
          textTransform: 'uppercase',
          fontWeight: 700,
          color: ink,
          width: '70%',
        }}
      >
        {value('organization_name')}
      </div>

      {/* certificate title */}
      <div
        style={{
          ...pos(elements.title),
          fontSize: fs(elements.title, 40),
          fontWeight: 700,
          color: accent,
          letterSpacing: 1 * k,
          width: '84%',
          lineHeight: 1.1,
        }}
      >
        {fillPlaceholders(texts.title, values)}
      </div>

      {/* intro */}
      <div style={{ ...pos(elements.intro), fontSize: fs(elements.intro, 14), color: ink, opacity: 0.8, width: '76%' }}>
        {fillPlaceholders(texts.intro, values)}
      </div>

      {/* student name */}
      <div style={{ ...pos(elements.name), width: '80%' }}>
        <div
          style={{
            fontSize: fs(elements.name, 44),
            fontWeight: 700,
            color: ink,
            lineHeight: 1.15,
            paddingBottom: 6 * k,
          }}
        >
          {value('student_name')}
        </div>
        <div style={{ height: 2, width: '58%', margin: '0 auto', background: accent, opacity: 0.6 }} />
      </div>

      {/* body */}
      <div
        style={{
          ...pos(elements.body),
          width: `${elements.body.width || 66}%`,
          fontSize: fs(elements.body, 14),
          lineHeight: 1.55,
          color: ink,
          opacity: 0.86,
          whiteSpace: 'pre-line',
        }}
      >
        {fillPlaceholders(texts.body, values)}
      </div>

      {/* meta: course + grade */}
      <div
        style={{
          ...pos(elements.meta),
          fontSize: fs(elements.meta, 12),
          fontWeight: 600,
          color: accent,
          letterSpacing: 0.6 * k,
          textTransform: 'uppercase',
          width: '80%',
        }}
      >
        {fillPlaceholders(texts.meta, values)}
      </div>

      {/* signature */}
      {theme.signature?.enabled ? (
        <div style={{ ...pos(elements.signature), width: elements.signature.size * k * 2.4 }}>
          {signatureUrl ? (
            <img
              src={signatureUrl}
              alt=""
              crossOrigin="anonymous"
              style={{ height: 34 * k, margin: '0 auto', objectFit: 'contain', display: 'block' }}
            />
          ) : (
            <div style={{ height: 34 * k, fontSize: 22 * k, fontStyle: 'italic', color: ink, opacity: 0.85 }}>
              {fillPlaceholders(texts.signatureName, values)}
            </div>
          )}
          <div style={{ borderTop: `1px solid ${ink}`, opacity: 0.5, marginTop: 2 }} />
          <div style={{ fontSize: 11 * k, fontWeight: 700, marginTop: 4 * k, color: ink }}>
            {fillPlaceholders(texts.signatureName, values)}
          </div>
          <div style={{ fontSize: 10 * k, color: ink, opacity: 0.7 }}>
            {fillPlaceholders(texts.signatureRole, values)}
          </div>
        </div>
      ) : null}

      {/* seal */}
      {theme.seal?.enabled ? (
        <div style={{ ...pos(elements.seal) }}>
          <Seal text={fillPlaceholders(texts.seal || theme.seal.text, values)} color={theme.seal.color || accent} size={elements.seal.size * k} />
        </div>
      ) : null}

      {/* QR code */}
      {theme.showQr && qrDataUrl ? (
        <div style={{ ...pos(elements.qr) }}>
          <img
            src={qrDataUrl}
            alt="Verification QR code"
            style={{ width: elements.qr.size * k, height: elements.qr.size * k, display: 'block', margin: '0 auto' }}
          />
          <div style={{ fontSize: 6.5 * k, marginTop: 2 * k, color: ink, opacity: 0.7, letterSpacing: 0.3 }}>
            SCAN TO VERIFY
          </div>
        </div>
      ) : null}

      {/* certificate id line */}
      <div
        style={{
          ...pos(elements.certId),
          fontSize: fs(elements.certId, 10),
          color: ink,
          opacity: 0.7,
          letterSpacing: 0.4 * k,
          width: '86%',
        }}
      >
        {fillPlaceholders(texts.footer, values)}
      </div>
    </div>
  );
});

export default CertificateDocument;
