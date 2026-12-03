import { Link } from 'react-router-dom';
import {
  Award, BadgeCheck, BarChart3, Building2, CheckCircle2, FileSpreadsheet, LayoutTemplate,
  Lock, QrCode, Search, ShieldCheck, Sparkles, Users,
} from 'lucide-react';

const FEATURES = [
  { icon: LayoutTemplate, title: 'Six professional designs', text: 'Achievement, completion, participation, internship, appreciation and excellence — all editable.' },
  { icon: Users, title: 'Student management', text: 'Add students one by one or import a CSV. Duplicate student IDs are blocked at the database level.' },
  { icon: QrCode, title: 'QR verification', text: 'Every certificate carries a unique ID, a verification ID and a QR code that opens a public check page.' },
  { icon: ShieldCheck, title: 'Revocation with audit trail', text: 'Revoke a certificate with a reason. It stays in the database, marked revoked, forever.' },
  { icon: BarChart3, title: 'Real analytics', text: 'Certificates by month, course and department, straight from your database — never sample numbers.' },
  { icon: Lock, title: 'Row level security', text: 'Organization data is isolated in Postgres with RLS policies, not just hidden in the UI.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-ink">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white">
              <BadgeCheck className="h-5 w-5" />
            </span>
            CertificateMaker
          </Link>
          <nav className="flex items-center gap-2">
            <Link to="/verify" className="btn btn-ghost hidden sm:inline-flex">
              <Search className="h-4 w-4" /> Verify
            </Link>
            <Link to="/login" className="btn btn-secondary">Sign in</Link>
            <Link to="/register" className="btn btn-primary">Get started</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-14 pt-14 sm:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <span className="badge bg-brand-soft text-brand">
              <Sparkles className="h-3 w-3" /> Certificate platform for institutions
            </span>
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-ink sm:text-5xl">
              Certificates your students can prove are real.
            </h1>
            <p className="mt-4 max-w-xl text-base text-muted">
              CertificateMaker gives universities, colleges, schools and training institutes one place to manage
              students, design templates, issue certificates in bulk, download PDFs and let anyone verify a
              certificate online in seconds.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/register" className="btn btn-primary">
                <Building2 className="h-4 w-4" /> Create your organization
              </Link>
              <Link to="/verify" className="btn btn-secondary">
                <QrCode className="h-4 w-4" /> Verify a certificate
              </Link>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              {['No card required', 'Role-based access', 'Public verification page'].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <div className="card overflow-hidden p-3">
              <div className="rounded-lg border border-line bg-gradient-to-br from-[#fffdf8] to-[#fbf3e2] p-6 text-center">
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#b78f41]">Sunrise Institute</p>
                <p className="mt-3 text-xl font-bold text-[#14233f]">Certificate of Achievement</p>
                <p className="mt-3 text-xs text-[#14233f]/70">This certificate is proudly presented to</p>
                <p className="mt-2 text-2xl font-bold text-[#14233f]">Aarav Sharma</p>
                <div className="mx-auto mt-1 h-px w-40 bg-[#b78f41]/60" />
                <p className="mx-auto mt-3 max-w-xs text-[11px] leading-relaxed text-[#14233f]/75">
                  for outstanding achievement in B.Tech Computer Science at Sunrise Institute of Technology.
                </p>
                <div className="mt-5 flex items-end justify-between text-[9px] text-[#14233f]/70">
                  <div className="text-left">
                    <div className="h-4 w-20 border-b border-[#14233f]/40" />
                    <p className="mt-1 font-semibold">Dr. A. Sharma</p>
                    <p>Registrar</p>
                  </div>
                  <div className="grid h-12 w-12 place-items-center rounded-full border-2 border-[#b78f41] text-[6px] font-bold uppercase text-[#b78f41]">
                    Seal
                  </div>
                  <div className="text-right">
                    <p className="font-mono">CERT-2026-000001</p>
                    <p>Issued 04 Dec 2026</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-4 -left-4 hidden rounded-xl border border-line bg-surface px-3 py-2 shadow-card sm:flex sm:items-center sm:gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-ink">Verified authentic</p>
                <p className="text-[11px] text-muted">Checked in 0.3 s</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-bold text-ink">Everything the certificate office needs</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-muted">
            Built on React, Vite and Supabase — with PostgreSQL row level security doing the real access control.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="card card-pad">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Award, title: '1. Design', text: 'Pick a design, set fonts, colors, signatures and the watermark.' },
            { icon: FileSpreadsheet, title: '2. Issue', text: 'One student or a whole CSV — validated before anything is generated.' },
            { icon: QrCode, title: '3. Verify', text: 'Anyone can check a certificate at /verify, with no account needed.' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="card card-pad">
              <Icon className="h-5 w-5 text-gold" />
              <h3 className="mt-2 text-sm font-bold text-ink">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 rounded-2xl bg-brand px-6 py-10 text-center text-white">
          <h2 className="text-2xl font-bold">Ready to issue your first certificate?</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-white/80">
            Create an organization, add a student, choose a design and download a verifiable PDF.
          </p>
          <Link to="/register" className="btn mt-5 bg-white text-brand hover:bg-white/90">
            Get started free
          </Link>
        </div>
      </section>

      <footer className="border-t border-line bg-surface py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-sm text-muted">
          <p className="flex items-center gap-2"><BadgeCheck className="h-4 w-4" /> CertificateMaker</p>
          <div className="flex gap-4">
            <Link to="/verify" className="hover:text-ink">Verify a certificate</Link>
            <Link to="/login" className="hover:text-ink">Sign in</Link>
            <Link to="/register" className="hover:text-ink">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
