import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound({ code = '404', title = 'Page not found', description = 'The page you are looking for does not exist or has moved.' }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
        <Compass className="h-7 w-7" />
      </span>
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-muted">{code}</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">{title}</h1>
        <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      </div>
      <div className="flex gap-2">
        <Link to="/" className="btn btn-secondary">Home</Link>
        <Link to="/app" className="btn btn-primary">Dashboard</Link>
      </div>
    </div>
  );
}
