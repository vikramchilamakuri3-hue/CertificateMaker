import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlignCenter, ArrowLeft, Image as ImageIcon, LayoutTemplate, Save, Sparkles, Upload, X,
} from 'lucide-react';
import {
  Badge, Button, Card, CardHeader, Field, Input, Select, Skeleton, Textarea,
} from '../components/ui';
import CertificateDocument from '../components/certificate/CertificateDocument';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import {
  BORDER_STYLES, DEFAULT_TEXTS, DESIGN_PRESETS, ELEMENT_LABELS, FONT_CHOICES,
  normaliseConfig, presetById,
} from '../lib/designPresets';

const SAMPLE = {
  student_name: 'Aarav Sharma',
  student_id: 'STU-2026-001',
  course_name: 'B.Tech Computer Science',
  certificate_title: 'Certificate of Achievement',
  organization_name: 'Your Organization',
  issue_date: '04 Dec 2026',
  certificate_id: 'CERT-2026-000001',
  grade: 'A+',
};

const TABS = [
  { id: 'design', label: 'Design' },
  { id: 'content', label: 'Text' },
  { id: 'layout', label: 'Layout' },
];

function setIn(object, path, value) {
  const keys = path.split('.');
  const clone = { ...object };
  let cursor = clone;
  keys.forEach((key, index) => {
    if (index === keys.length - 1) cursor[key] = value;
    else {
      cursor[key] = { ...(cursor[key] || {}) };
      cursor = cursor[key];
    }
  });
  return clone;
}

export default function TemplateEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { organizationId, organization, caps } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('design');
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Achievement');
  const [description, setDescription] = useState('');
  const [config, setConfig] = useState(() => normaliseConfig(presetById('achievement').config));
  const logoInput = useRef(null);
  const signatureInput = useRef(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    (async () => {
      try {
        const template = await db.getTemplate(id);
        if (!alive) return;
        if (!template) {
          setError('That template no longer exists.');
        } else {
          setName(template.name);
          setCategory(template.category || 'Achievement');
          setDescription(template.description || '');
          setConfig(normaliseConfig(template.design_config));
        }
      } catch (err) {
        if (alive) setError(err.message || 'Could not load the template.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  const update = (path, value) => setConfig((current) => setIn(current, path, value));

  const applyPreset = (presetId) => {
    const preset = presetById(presetId);
    setConfig((current) => ({
      ...normaliseConfig(preset.config),
      logoUrl: current.logoUrl || '',
      signatureUrl: current.signatureUrl || '',
    }));
    setCategory(preset.category);
    toast.info(`${preset.label} design applied.`);
  };

  const upload = async (file, kind) => {
    try {
      const url = await db.uploadImage(file, 'certificate-templates');
      update(kind, url);
      toast.success(kind === 'logoUrl' ? 'Logo uploaded.' : 'Signature uploaded.');
    } catch (err) {
      toast.error(err.message || 'Upload failed.');
    }
  };

  const save = async () => {
    setError('');
    if (!name.trim()) {
      setError('Template name is required.');
      setTab('design');
      return;
    }
    setSaving(true);
    try {
      const saved = await db.saveTemplate(
        { id: id || undefined, name, category, description, design_config: config },
        { organizationId, userId: undefined }
      );
      toast.success('Template saved.');
      navigate('/app/templates');
      return saved;
    } catch (err) {
      setError(err.message || 'Could not save the template.');
    } finally {
      setSaving(false);
    }
  };

  const previewValues = useMemo(
    () => ({ ...SAMPLE, organization_name: organization?.name || SAMPLE.organization_name }),
    [organization]
  );

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const elements = config.elements || {};
  const textFields = [
    { key: 'title', label: 'Certificate title' },
    { key: 'intro', label: 'Intro line' },
    { key: 'body', label: 'Body text' },
    { key: 'meta', label: 'Course / grade line' },
    { key: 'footer', label: 'Footer (ID and date)' },
    { key: 'seal', label: 'Seal text' },
    { key: 'signatureName', label: 'Signatory name' },
    { key: 'signatureRole', label: 'Signatory role' },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate('/app/templates')}>
            Templates
          </Button>
          <Badge tone="brand">{id ? 'Editing' : 'New template'}</Badge>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/app/templates')}>Cancel</Button>
          <Button onClick={save} loading={saving} icon={Save} disabled={!caps.manageTemplates}>
            Save template
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Basics" description="How this template appears in your library." />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Template name" required>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Achievement — Navy & Gold" />
              </Field>
              <Field label="Category">
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {['Achievement', 'Course Completion', 'Participation', 'Internship', 'Appreciation', 'Excellence', 'Workshop', 'Other'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Used for the annual coding bootcamp." />
              </Field>
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex gap-1 rounded-lg bg-surface2 p-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-sm font-semibold transition ${
                    tab === t.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'design' && (
              <div className="space-y-4">
                <div>
                  <p className="label">Start from a preset</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {DESIGN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.id)}
                        className="rounded-lg border border-line p-2 text-left transition hover:border-brand hover:shadow-card"
                      >
                        <span
                          className="mb-1 block h-8 rounded"
                          style={{
                            background: preset.config.theme.background,
                            border: `2px solid ${preset.config.theme.borderColor}`,
                          }}
                        />
                        <span className="block text-[11px] font-semibold leading-tight text-ink">{preset.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Background colour">
                    <div className="flex gap-2">
                      <input type="color" value={config.theme.background} onChange={(e) => update('theme.background', e.target.value)} className="h-9 w-12 rounded border border-line" />
                      <Input value={config.theme.background} onChange={(e) => update('theme.background', e.target.value)} />
                    </div>
                  </Field>
                  <Field label="Text colour">
                    <div className="flex gap-2">
                      <input type="color" value={config.theme.ink} onChange={(e) => update('theme.ink', e.target.value)} className="h-9 w-12 rounded border border-line" />
                      <Input value={config.theme.ink} onChange={(e) => update('theme.ink', e.target.value)} />
                    </div>
                  </Field>
                  <Field label="Accent colour">
                    <div className="flex gap-2">
                      <input type="color" value={config.theme.accent} onChange={(e) => update('theme.accent', e.target.value)} className="h-9 w-12 rounded border border-line" />
                      <Input value={config.theme.accent} onChange={(e) => update('theme.accent', e.target.value)} />
                    </div>
                  </Field>
                  <Field label="Border style">
                    <Select value={config.theme.border} onChange={(e) => update('theme.border', e.target.value)}>
                      {BORDER_STYLES.map((b) => <option key={b} value={b}>{b}</option>)}
                    </Select>
                  </Field>
                  <Field label="Font family">
                    <Select value={config.theme.font} onChange={(e) => update('theme.font', e.target.value)}>
                      {FONT_CHOICES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Page orientation">
                    <Select value={config.page.orientation} onChange={(e) => update('page.orientation', e.target.value)}>
                      <option value="landscape">Landscape</option>
                      <option value="portrait">Portrait</option>
                    </Select>
                  </Field>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Watermark text" hint="Leave empty to hide the watermark.">
                    <Input value={config.theme.watermark.text} onChange={(e) => update('theme.watermark.text', e.target.value)} placeholder="CERTIFIED" />
                  </Field>
                  <Field label="Watermark opacity">
                    <input
                      type="range" min="0" max="0.25" step="0.01"
                      value={config.theme.watermark.opacity}
                      onChange={(e) => update('theme.watermark.opacity', Number(e.target.value))}
                      className="w-full"
                    />
                  </Field>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" checked={config.theme.showLogo} onChange={(e) => update('theme.showLogo', e.target.checked)} className="h-4 w-4 rounded" />
                    Show organization logo
                  </label>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" checked={config.theme.showQr} onChange={(e) => update('theme.showQr', e.target.checked)} className="h-4 w-4 rounded" />
                    Show verification QR code
                  </label>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" checked={config.theme.seal.enabled} onChange={(e) => update('theme.seal.enabled', e.target.checked)} className="h-4 w-4 rounded" />
                    Show seal
                  </label>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" checked={config.theme.signature.enabled} onChange={(e) => update('theme.signature.enabled', e.target.checked)} className="h-4 w-4 rounded" />
                    Show signature block
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="label">Logo image</p>
                    <input ref={logoInput} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'logoUrl')} />
                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="sm" icon={Upload} onClick={() => logoInput.current?.click()}>Upload logo</Button>
                      {config.logoUrl && (
                        <>
                          <img src={config.logoUrl} alt="Logo" className="h-8 w-8 rounded object-contain" />
                          <Button variant="ghost" size="sm" icon={X} onClick={() => update('logoUrl', '')} aria-label="Remove logo" />
                        </>
                      )}
                    </div>
                    <p className="help">PNG or SVG under 2 MB. Falls back to the organization logo.</p>
                  </div>
                  <div>
                    <p className="label">Signature image</p>
                    <input ref={signatureInput} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'signatureUrl')} />
                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="sm" icon={Upload} onClick={() => signatureInput.current?.click()}>Upload signature</Button>
                      {config.signatureUrl && (
                        <>
                          <img src={config.signatureUrl} alt="Signature" className="h-8 rounded object-contain" />
                          <Button variant="ghost" size="sm" icon={X} onClick={() => update('signatureUrl', '')} aria-label="Remove signature" />
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'content' && (
              <div className="space-y-3">
                <p className="rounded-lg bg-brand-soft px-3 py-2 text-xs text-brand">
                  Use placeholders: <code>{'{{student_name}}'}</code>, <code>{'{{student_id}}'}</code>,{' '}
                  <code>{'{{course_name}}'}</code>, <code>{'{{certificate_title}}'}</code>,{' '}
                  <code>{'{{organization_name}}'}</code>, <code>{'{{issue_date}}'}</code>,{' '}
                  <code>{'{{certificate_id}}'}</code>, <code>{'{{grade}}'}</code>
                </p>
                {textFields.map((field) => (
                  <Field key={field.key} label={field.label}>
                    {['body', 'footer'].includes(field.key) ? (
                      <Textarea
                        rows={field.key === 'body' ? 3 : 2}
                        value={config.texts[field.key] ?? ''}
                        onChange={(e) => update(`texts.${field.key}`, e.target.value)}
                      />
                    ) : (
                      <Input value={config.texts[field.key] ?? ''} onChange={(e) => update(`texts.${field.key}`, e.target.value)} />
                    )}
                  </Field>
                ))}
                <Button variant="ghost" size="sm" onClick={() => setConfig((c) => setIn(c, 'texts', { ...DEFAULT_TEXTS }))}>
                  Reset text to defaults
                </Button>
              </div>
            )}

            {tab === 'layout' && (
              <div className="space-y-4">
                <p className="text-xs text-muted">
                  Positions are percentages of the page. Font sizes are in points on a full A4 page.
                </p>
                {Object.keys(ELEMENT_LABELS).map((key) => {
                  const element = elements[key] || { x: 50, y: 50 };
                  const isText = 'fontSize' in element;
                  return (
                    <div key={key} className="rounded-lg border border-line p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-sm font-semibold text-ink">{ELEMENT_LABELS[key]}</p>
                        <AlignCenter className="h-3.5 w-3.5 text-muted" />
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="text-xs text-muted">
                          Horizontal ({element.x}%)
                          <input type="range" min="0" max="100" value={element.x} onChange={(e) => update(`elements.${key}.x`, Number(e.target.value))} className="w-full" />
                        </label>
                        <label className="text-xs text-muted">
                          Vertical ({element.y}%)
                          <input type="range" min="0" max="100" value={element.y} onChange={(e) => update(`elements.${key}.y`, Number(e.target.value))} className="w-full" />
                        </label>
                        {isText ? (
                          <label className="text-xs text-muted">
                            Font size ({element.fontSize}pt)
                            <input type="range" min="6" max="64" value={element.fontSize} onChange={(e) => update(`elements.${key}.fontSize`, Number(e.target.value))} className="w-full" />
                          </label>
                        ) : (
                          <label className="text-xs text-muted">
                            Size ({element.size}px)
                            <input type="range" min="24" max="200" value={element.size || 60} onChange={(e) => update(`elements.${key}.size`, Number(e.target.value))} className="w-full" />
                          </label>
                        )}
                        {'width' in element && (
                          <label className="text-xs text-muted">
                            Text width ({element.width}%)
                            <input type="range" min="30" max="95" value={element.width} onChange={(e) => update(`elements.${key}.width`, Number(e.target.value))} className="w-full" />
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="xl:sticky xl:top-20 xl:self-start">
          <Card>
            <CardHeader
              title="Live preview"
              description="Exactly what the PDF will look like."
              action={<Badge tone="brand"><Sparkles className="h-3 w-3" /> Sample data</Badge>}
            />
            <div className="overflow-hidden rounded-lg border border-line bg-surface2 p-2">
              <CertificateDocument
                config={config}
                values={previewValues}
                logoUrl={config.logoUrl || organization?.logo_url}
                signatureUrl={config.signatureUrl}
                qrDataUrl={config.theme.showQr ? 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="%23e2e8f0"/><text x="32" y="36" font-size="9" text-anchor="middle" fill="%2364748b">QR</text></svg>' : null}
                width={520}
              />
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
              <LayoutTemplate className="h-3.5 w-3.5" /> The real QR code is generated per certificate when issued.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
