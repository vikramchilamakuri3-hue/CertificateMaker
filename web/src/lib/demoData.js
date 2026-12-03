// ============================================================
// Demo data
// ------------------------------------------------------------
// Used only when the app runs in DEMO MODE (no .env / Supabase).
// Everything is stored in your browser's localStorage, so you can
// add, edit and delete records freely - they are yours to change.
// ============================================================

export function makeId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const now = () => new Date().toISOString();

// The same five designs that supabase/schema.sql inserts.
export const DEFAULT_TEMPLATES = [
  {
    name: 'Classic Navy & Gold',
    category: 'Course Completion',
    description: 'Formal double border, navy serif text with gold accents.',
    design_config: {
      primaryColor: '#14233F',
      accentColor: '#B78F41',
      orientation: 'landscape',
      fontFamily: 'serif',
      borderStyle: 'classic',
      signatureName: 'Dr. A. Sharma',
      signatureTitle: 'Director',
    },
  },
  {
    name: 'Royal Blue Modern',
    category: 'Achievement',
    description: 'Bold royal blue frame with a clean modern layout.',
    design_config: {
      primaryColor: '#1E3A8A',
      accentColor: '#3B82F6',
      orientation: 'landscape',
      fontFamily: 'sans',
      borderStyle: 'modern',
      signatureName: 'Priya Menon',
      signatureTitle: 'Programme Head',
    },
  },
  {
    name: 'Minimal Emerald',
    category: 'Participation',
    description: 'Thin emerald rule, lots of white space, very clean.',
    design_config: {
      primaryColor: '#065F46',
      accentColor: '#10B981',
      orientation: 'landscape',
      fontFamily: 'sans',
      borderStyle: 'minimal',
      signatureName: 'R. Iyer',
      signatureTitle: 'Coordinator',
    },
  },
  {
    name: 'Elegant Burgundy',
    category: 'Workshop',
    description: 'Ornamental corners in deep burgundy with gold trim.',
    design_config: {
      primaryColor: '#6B1F2A',
      accentColor: '#C9A227',
      orientation: 'landscape',
      fontFamily: 'serif',
      borderStyle: 'elegant',
      signatureName: 'S. Nair',
      signatureTitle: 'Dean',
    },
  },
  {
    name: 'Gold Prestige Portrait',
    category: 'Internship',
    description: 'Portrait A4 layout with a wide gold band header.',
    design_config: {
      primaryColor: '#1B1B1B',
      accentColor: '#C8A24A',
      orientation: 'portrait',
      fontFamily: 'serif',
      borderStyle: 'royal',
      signatureName: 'V. Rao',
      signatureTitle: 'Head of HR',
    },
  },
];

// Builds a fresh, ready-to-explore demo database.
export function createSeed() {
  const orgId = makeId();
  const adminId = makeId();
  const superId = makeId();
  const studentId = makeId();

  const profiles = [
    {
      id: superId,
      full_name: 'Vikram Chowdary',
      email: 'super@demo.com',
      role: 'super_admin',
      created_at: now(),
    },
    {
      id: adminId,
      full_name: 'Ananya Verma',
      email: 'admin@demo.com',
      role: 'admin',
      created_at: now(),
    },
    {
      id: studentId,
      full_name: 'Rahul Kumar',
      email: 'student@demo.com',
      role: 'user',
      created_at: now(),
    },
  ];

  const organizations = [
    {
      id: orgId,
      name: 'Sunrise Institute of Technology',
      logo_url: '',
      website: 'https://example.edu',
      address: 'MG Road, Bengaluru, Karnataka',
      created_by: adminId,
      created_at: now(),
    },
  ];

  const templates = DEFAULT_TEMPLATES.map((t) => ({
    id: makeId(),
    ...t,
    background_url: '',
    created_by: adminId,
    created_at: now(),
  }));

  const people = [
    ['Aarav Sharma', 'aarav.sharma@example.com', '+91 98765 43210', 'Web Development Bootcamp'],
    ['Diya Patel', 'diya.patel@example.com', '+91 91234 56780', 'Web Development Bootcamp'],
    ['Kabir Reddy', 'kabir.reddy@example.com', '', 'Data Science Workshop'],
    ['Meera Nair', 'meera.nair@example.com', '+91 90000 11122', 'UI/UX Design Sprint'],
    ['Rahul Kumar', 'student@demo.com', '+91 99887 76655', 'Python for Beginners'],
    ['Sana Khan', 'sana.khan@example.com', '', 'Cloud Fundamentals'],
  ];

  const participants = people.map(([full_name, email, phone, course_name]) => ({
    id: makeId(),
    full_name,
    email,
    phone,
    organization: 'Sunrise Institute of Technology',
    course_name,
    created_by: adminId,
    created_at: now(),
  }));

  const year = new Date().getFullYear();
  const certificates = [
    {
      id: makeId(),
      certificate_number: `CERT-${year}-000001`,
      verification_id: 'VRF-8K2M4Q7P1X',
      participant_id: participants[0].id,
      template_id: templates[0].id,
      organization: 'Sunrise Institute of Technology',
      title: 'Certificate of Completion',
      description:
        'has successfully completed the 12-week Web Development Bootcamp with distinction, demonstrating excellent command of modern front-end development.',
      course_name: 'Web Development Bootcamp',
      issue_date: new Date().toISOString().slice(0, 10),
      expiry_date: null,
      pdf_url: null,
      status: 'active',
      created_by: adminId,
      created_at: now(),
      updated_at: now(),
    },
    {
      id: makeId(),
      certificate_number: `CERT-${year}-000002`,
      verification_id: 'VRF-3T9W6B2N5L',
      participant_id: participants[3].id,
      template_id: templates[2].id,
      organization: 'Sunrise Institute of Technology',
      title: 'Certificate of Participation',
      description:
        'participated actively in the two-day UI/UX Design Sprint and contributed to the final product prototype.',
      course_name: 'UI/UX Design Sprint',
      issue_date: new Date().toISOString().slice(0, 10),
      expiry_date: null,
      pdf_url: null,
      status: 'active',
      created_by: adminId,
      created_at: now(),
      updated_at: now(),
    },
    {
      id: makeId(),
      certificate_number: `CERT-${year}-000003`,
      verification_id: 'VRF-5H1C8D3R9V',
      participant_id: participants[2].id,
      template_id: templates[3].id,
      organization: 'Sunrise Institute of Technology',
      title: 'Certificate of Achievement',
      description: 'was awarded this certificate for outstanding performance in the Data Science Workshop.',
      course_name: 'Data Science Workshop',
      issue_date: new Date().toISOString().slice(0, 10),
      expiry_date: null,
      pdf_url: null,
      status: 'revoked',
      created_by: adminId,
      created_at: now(),
      updated_at: now(),
    },
  ];

  return {
    profiles,
    organizations,
    templates,
    participants,
    certificates,
    certificate_downloads: [],
    audit_logs: [
      {
        id: makeId(),
        user_id: adminId,
        action: 'seeded demo data',
        entity_type: 'system',
        entity_id: null,
        created_at: now(),
      },
    ],
  };
}
