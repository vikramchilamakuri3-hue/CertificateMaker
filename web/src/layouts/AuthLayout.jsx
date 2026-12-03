import { Link } from 'react-router-dom';
import { BadgeCheck, ShieldCheck, Sparkles } from 'lucide-react';

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand p-10 text-white lg:flex">
        <div className="absolute inset-0 opacity-25" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, #ffffff55, transparent 45%), radial-gradient(circle at 80% 70%, #b78f41aa, transparent 45%)' }} />
        <Link to="/" className="relative flex items-center gap-2 text-lg font-bold">
          <BadgeCheck className="h-6 w-6" /> CertificateMaker
        </Link>
        <div className="relative space-y-6">
          <h2 className="max-w-md text-3xl font-bold leading-tight">
            Issue, manage and verify certificates your institution can trust.
          </h2>
          <ul className="space-y-3 text-sm text-white/85">
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Unique certificate and verification IDs</li>
            <li className="flex items-center gap-2"><Sparkles className="h-4 w-4" /> Six professional certificate designs</li>
            <li className="flex items-center gap-2"><BadgeCheck className="h-4 w-4" /> Public QR verification, no login needed</li>
          </ul>
        </div>
        <p className="relative text-xs text-white/60">Built for universities, colleges, schools and training institutes.</p>
      </div>

      <div className="flex items-center justify-center bg-bg px-4 py-10">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-6 flex items-center gap-2 text-base font-bold text-ink lg:hidden">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white">
              <BadgeCheck className="h-4 w-4" />
            </span>
            CertificateMaker
          </Link>
          <h1 className="text-2xl font-bold text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-sm text-muted">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
