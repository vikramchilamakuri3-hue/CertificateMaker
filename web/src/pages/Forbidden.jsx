import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Card } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function Forbidden() {
  const { roleLabel } = useAuth();
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
        <ShieldAlert className="h-7 w-7" />
      </span>
      <h1 className="mt-4 text-2xl font-bold text-ink">You do not have access</h1>
      <p className="mt-1 text-sm text-muted">
        Your role ({roleLabel || 'Viewer'}) cannot open this page. Ask an organization administrator if you need
        access.
      </p>
      <Card className="mt-6 text-left">
        <p className="text-sm text-muted">
          Access is enforced twice: the interface hides what you cannot use, and PostgreSQL row level security
          refuses the query itself. Signing in as a different user is the only way to see more.
        </p>
      </Card>
      <div className="mt-4 flex justify-center gap-2">
        <Link to="/app" className="btn btn-secondary">Dashboard</Link>
        <Link to="/me" className="btn btn-primary">My certificates</Link>
      </div>
    </div>
  );
}
