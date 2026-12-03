import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Spinner from './Spinner';

/**
 * Guards a route.
 *   staffOnly  - organization staff and above
 *   adminOnly  - organization admins and super admins
 *   superOnly  - super admins only
 */
export default function ProtectedRoute({ children, staffOnly = false, adminOnly = false, superOnly = false }) {
  const { user, loading, caps, isSuperAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-bg">
        <Spinner label="Checking your session…" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const denied =
    (superOnly && !isSuperAdmin) ||
    (adminOnly && !caps.revokeCertificates) ||
    (staffOnly && !caps.viewDashboard);

  if (denied) {
    return <Navigate to="/app/forbidden" replace />;
  }

  return children;
}
