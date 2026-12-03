// ============================================================
// Certificate design model + six professional presets.
// A template's design_config is plain JSON, so it can be edited
// in the UI, stored in Postgres (jsonb) and rendered identically
// in the browser preview and in the exported PDF.
// ============================================================

export const PLACEHOLDERS = [
  { token: '{{student_name}}', label: 'Student name' },
  { token: '{{student_id}}', label: 'Student ID' },
  { token: '{{course_name}}', label: 'Course name' },
  { token: '{{certificate_title}}', label: 'Certificate title' },
  { token: '{{organization_name}}', label: 'Organization name' },
  { token: '{{issue_date}}', label: 'Issue date' },
  { token: '{{certificate_id}}', label: 'Certificate ID' },
  { token: '{{grade}}', label: 'Grade' },
];

export const FONT_CHOICES = [
  { id: 'serif', label: 'Serif — classic', stack: 'Georgia, "Times New Roman", Times, serif' },
  { id: 'sans', label: 'Sans — modern', stack: 'Inter, "Segoe UI", Arial, Helvetica, sans-serif' },
  { id: 'display', label: 'Display — elegant', stack: '"Palatino Linotype", Palatino, "Book Antiqua", serif' },
  { id: 'mono', label: 'Mono — technical', stack: '"Courier New", Courier, monospace' },
];

export const BORDER_STYLES = ['double', 'single', 'ribbon', 'corners', 'ornate', 'none'];

export function fontStack(id) {
  return (FONT_CHOICES.find((f) => f.id === id) || FONT_CHOICES[0]).stack;
}

export const ELEMENT_LABELS = {
  logo: 'Logo',
  org: 'Organization name',
  title: 'Certificate title',
  intro: 'Intro line',
  name: 'Student name',
  body: 'Body text',
  meta: 'Course / grade line',
  signature: 'Signature block',
  seal: 'Seal',
  qr: 'QR code',
  certId: 'Certificate ID line',
};

export const DEFAULT_ELEMENTS = {
  logo: { x: 50, y: 11, size: 74 },
  org: { x: 50, y: 18, fontSize: 15 },
  title: { x: 50, y: 29, fontSize: 40 },
  intro: { x: 50, y: 39, fontSize: 14 },
  name: { x: 50, y: 49, fontSize: 44 },
  body: { x: 50, y: 60, fontSize: 14, width: 66 },
  meta: { x: 50, y: 67, fontSize: 12 },
  signature: { x: 23, y: 82, size: 96 },
  seal: { x: 77, y: 81, size: 92 },
  qr: { x: 91, y: 88, size: 74 },
  certId: { x: 50, y: 93, fontSize: 10 },
};

export const DEFAULT_TEXTS = {
  title: 'Certificate of Achievement',
  intro: 'This certificate is proudly presented to',
  body: 'for the successful completion of {{course_name}} at {{organization_name}}, in recognition of dedication, effort and outstanding performance.',
  meta: '{{course_name}}   ·   Grade: {{grade}}',
  footer: 'Certificate ID: {{certificate_id}}   ·   Issued on {{issue_date}}',
  seal: 'OFFICIAL SEAL',
  signatureName: 'Dr. A. Sharma',
  signatureRole: 'Registrar',
};

function preset(id, label, category, theme, texts) {
  return {
    id,
    label,
    category,
    config: {
      version: 2,
      page: { orientation: 'landscape', size: 'a4' },
      theme: {
        background: '#fffdf8',
        ink: '#14233f',
        accent: '#b78f41',
        accentSoft: '#fbf3e2',
        borderColor: '#b78f41',
        border: 'double',
        font: 'serif',
        showLogo: true,
        showQr: true,
        watermark: { enabled: true, text: 'CERTIFIED', opacity: 0.05, rotate: -28 },
        seal: { enabled: true, text: 'OFFICIAL SEAL', color: '#b78f41' },
        signature: { enabled: true },
        ...theme,
      },
      texts: { ...DEFAULT_TEXTS, ...texts },
      elements: JSON.parse(JSON.stringify(DEFAULT_ELEMENTS)),
    },
  };
}

export const DESIGN_PRESETS = [
  preset('achievement', 'Achievement Certificate', 'Achievement',
    { background: '#fffdf8', ink: '#14233f', accent: '#b78f41', accentSoft: '#fbf3e2', borderColor: '#b78f41', border: 'double', font: 'serif', watermark: { enabled: true, text: 'ACHIEVEMENT', opacity: 0.05, rotate: -28 } },
    { title: 'Certificate of Achievement', intro: 'This certificate is proudly presented to', body: 'for outstanding achievement in {{course_name}} at {{organization_name}}. Your commitment and excellence set a standard worth celebrating.' }),

  preset('completion', 'Course Completion Certificate', 'Course Completion',
    { background: '#f8fafc', ink: '#0f172a', accent: '#1e40af', accentSoft: '#e8eefc', borderColor: '#1e40af', border: 'ribbon', font: 'sans', watermark: { enabled: true, text: 'COMPLETED', opacity: 0.04, rotate: -28 }, seal: { enabled: true, text: 'VERIFIED', color: '#1e40af' } },
    { title: 'Certificate of Completion', intro: 'This is to certify that', body: 'has successfully completed the {{course_name}} programme conducted by {{organization_name}}, fulfilling all requirements of the curriculum.' }),

  preset('participation', 'Participation Certificate', 'Participation',
    { background: '#f7fefb', ink: '#064e3b', accent: '#0f9f6e', accentSoft: '#e7f8f1', borderColor: '#0f9f6e', border: 'single', font: 'sans', watermark: { enabled: true, text: 'PARTICIPATION', opacity: 0.045, rotate: -28 }, seal: { enabled: false, text: 'SEAL', color: '#0f9f6e' } },
    { title: 'Certificate of Participation', intro: 'Awarded to', body: 'for active participation in {{course_name}} organised by {{organization_name}}. Thank you for your enthusiasm and contribution.' }),

  preset('internship', 'Internship Certificate', 'Internship',
    { background: '#fffaf9', ink: '#4c1d24', accent: '#9f1239', accentSoft: '#fdeef1', borderColor: '#9f1239', border: 'double', font: 'display', watermark: { enabled: true, text: 'INTERNSHIP', opacity: 0.05, rotate: -28 }, seal: { enabled: true, text: 'COMPANY SEAL', color: '#9f1239' } },
    { title: 'Certificate of Internship', intro: 'This is to certify that', body: 'completed an internship in {{course_name}} with {{organization_name}}. During this period the intern showed professionalism, initiative and strong technical ability.' }),

  preset('appreciation', 'Appreciation Certificate', 'Appreciation',
    { background: '#f8fdff', ink: '#0c4a6e', accent: '#0ea5e9', accentSoft: '#e5f6fe', borderColor: '#0ea5e9', border: 'corners', font: 'serif', watermark: { enabled: true, text: 'THANK YOU', opacity: 0.045, rotate: -28 }, seal: { enabled: true, text: 'GRATITUDE', color: '#0ea5e9' } },
    { title: 'Certificate of Appreciation', intro: 'With sincere gratitude to', body: 'for valuable contribution to {{course_name}} at {{organization_name}}. Your support made a real difference.' }),

  preset('excellence', 'Excellence Certificate', 'Excellence',
    { background: '#fffef7', ink: '#111111', accent: '#c9a227', accentSoft: '#fbf6e3', borderColor: '#c9a227', border: 'ornate', font: 'display', watermark: { enabled: true, text: 'EXCELLENCE', opacity: 0.05, rotate: -28 }, seal: { enabled: true, text: 'EXCELLENCE', color: '#c9a227' } },
    { title: 'Certificate of Excellence', intro: 'Presented in recognition of excellence to', body: 'for exceptional performance in {{course_name}} at {{organization_name}}, standing out among peers through dedication and results.' }),
];

export function presetById(id) {
  return DESIGN_PRESETS.find((p) => p.id === id) || DESIGN_PRESETS[0];
}

/** Fill {{placeholders}} in a string. Unknown tokens are left blank. */
export function fillPlaceholders(text, values = {}) {
  return String(text ?? '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, key) => {
    const value = values[key];
    return value === undefined || value === null || value === '' ? '' : String(value);
  });
}

/** Deep-merge a stored config over a preset so old templates keep working. */
export function mergeConfig(base, override) {
  const out = JSON.parse(JSON.stringify(base || {}));
  const merge = (target, source) => {
    Object.keys(source || {}).forEach((key) => {
      const value = source[key];
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        target[key] = merge(target[key] || {}, value);
      } else if (value !== undefined) {
        target[key] = value;
      }
    });
    return target;
  };
  return merge(out, override || {});
}

export function normaliseConfig(config) {
  const merged = mergeConfig(DESIGN_PRESETS[0].config, config);
  merged.elements = mergeConfig(DEFAULT_ELEMENTS, merged.elements || {});
  merged.texts = mergeConfig(DEFAULT_TEXTS, merged.texts || {});
  merged.theme = mergeConfig(DESIGN_PRESETS[0].config.theme, merged.theme || {});
  return merged;
}
