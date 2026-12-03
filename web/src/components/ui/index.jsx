// Shared UI primitives. One import path:  import { Button, Card } from '../components/ui'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, ShieldAlert, ShieldCheck, X, XCircle } from 'lucide-react';

/* ------------------------------------------------------------------ Button */
const VARIANTS = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
};

export function Button({
  children, variant = 'primary', size = 'md', loading = false, icon: Icon,
  className = '', type = 'button', ...rest
}) {
  return (
    <button
      type={type}
      className={`btn ${VARIANTS[variant] || VARIANTS.primary} ${size === 'sm' ? 'btn-sm' : ''} ${className}`}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------- Field */
export function Field({ label, error, hint, required, children, className = '' }) {
  return (
    <div className={className}>
      {label && (
        <label className="label">
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="error-text">
          <AlertCircle className="h-3.5 w-3.5" /> {error}
        </p>
      ) : hint ? (
        <p className="help">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ error, className = '', ...rest }) {
  return <input className={`input ${error ? 'input-error' : ''} ${className}`} {...rest} />;
}

export function Select({ error, children, className = '', ...rest }) {
  return (
    <select className={`input ${error ? 'input-error' : ''} ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ error, className = '', rows = 3, ...rest }) {
  return <textarea rows={rows} className={`input ${error ? 'input-error' : ''} ${className}`} {...rest} />;
}

/* -------------------------------------------------------------------- Card */
export function Card({ children, className = '', pad = true }) {
  return <div className={`card ${pad ? 'card-pad' : ''} ${className}`}>{children}</div>;
}

export function CardHeader({ title, description, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------- Badge */
const BADGE_TONES = {
  neutral: 'bg-surface2 text-muted',
  brand: 'bg-brand-soft text-brand',
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  slate: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return <span className={`badge ${BADGE_TONES[tone] || BADGE_TONES.neutral} ${className}`}>{children}</span>;
}

const STATUS_MAP = {
  VALID: { tone: 'green', icon: CheckCircle2, label: 'Valid' },
  REVOKED: { tone: 'red', icon: ShieldAlert, label: 'Revoked' },
  EXPIRED: { tone: 'amber', icon: AlertCircle, label: 'Expired' },
  INVALID: { tone: 'slate', icon: XCircle, label: 'Invalid' },
  NOT_FOUND: { tone: 'slate', icon: XCircle, label: 'Not found' },
  active: { tone: 'green', icon: CheckCircle2, label: 'Active' },
  revoked: { tone: 'red', icon: ShieldAlert, label: 'Revoked' },
  expired: { tone: 'amber', icon: AlertCircle, label: 'Expired' },
  pending: { tone: 'amber', icon: AlertCircle, label: 'Pending' },
};

export function StatusBadge({ status }) {
  const conf = STATUS_MAP[status] || STATUS_MAP.INVALID;
  const Icon = conf.icon;
  return (
    <Badge tone={conf.tone}>
      <Icon className="h-3 w-3" />
      {conf.label}
    </Badge>
  );
}

/* ------------------------------------------------------------------- Modal */
export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', full: 'max-w-6xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className={`relative z-10 max-h-[92vh] w-full ${widths[size] || widths.md} animate-slide-up overflow-y-auto rounded-t-2xl border border-line bg-surface shadow-pop sm:rounded-2xl`}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-ink">{title}</h3>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Close dialog">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Skeleton */
export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`skeleton ${className}`} />;
}

export function TableSkeleton({ rows = 5, cols = 4 }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className="h-4" />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Pagination */
export function Pagination({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-3 text-sm text-muted">
      <p>
        Showing <span className="font-semibold text-ink">{from}–{to}</span> of{' '}
        <span className="font-semibold text-ink">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <Button variant="secondary" size="sm" onClick={() => onChange(Math.max(1, page - 1))} disabled={page <= 1}>
          <ChevronLeft className="h-4 w-4" /> Prev
        </Button>
        <span className="px-2 text-xs font-semibold text-ink">
          Page {page} / {pages}
        </span>
        <Button variant="secondary" size="sm" onClick={() => onChange(Math.min(pages, page + 1))} disabled={page >= pages}>
          Next <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- Page header */
export function PageHeader({ title, description, actions, breadcrumb }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {breadcrumb && <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{breadcrumb}</p>}
        <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* --------------------------------------------------------------- Stat card */
export function StatCard({ label, value, icon: Icon, tone = 'brand', hint, loading = false }) {
  const tones = {
    brand: 'bg-brand-soft text-brand',
    green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    red: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    gold: 'bg-gold/15 text-gold',
  };
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
          {loading ? (
            <Skeleton className="mt-2 h-7 w-16" />
          ) : (
            <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{value}</p>
          )}
          {hint && <p className="mt-1 truncate text-xs text-muted">{hint}</p>}
        </div>
        {Icon && (
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tones[tone] || tones.brand}`}>
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
    </div>
  );
}

export function Avatar({ name, className = 'h-9 w-9 text-xs' }) {
  const text = String(name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('');
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand ${className}`}>
      {text || '?'}
    </span>
  );
}

/* --------------------------------------------------------------- EmptyState */
export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {Icon && (
        <span className="grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-brand">
          <Icon className="h-6 w-6" />
        </span>
      )}
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export { ShieldCheck };
