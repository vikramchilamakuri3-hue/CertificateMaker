// ============================================================
// Routes
//   public:    /  /login  /register  /forgot-password
//              /reset-password  /verify  /verify/:code
//   staff:     /app/*      (dashboard, students, certificates…)
//   everyone:  /me/*       (own certificates, own profile)
// ============================================================
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Verify from './pages/Verify';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import Templates from './pages/Templates';
import TemplateEditor from './pages/TemplateEditor';
import CreateCertificate from './pages/CreateCertificate';
import Certificates from './pages/Certificates';
import BulkGenerate from './pages/BulkGenerate';
import Revocations from './pages/Revocations';
import Reports from './pages/Reports';
import Users from './pages/Users';
import Organization from './pages/Organization';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import AuditLog from './pages/AuditLog';
import MyCertificates from './pages/MyCertificates';
import Forbidden from './pages/Forbidden';
import NotFound from './pages/NotFound';

/** Sends new users to organization setup, and viewers to their own area. */
function RequireOrganization({ children }) {
  const { needsOnboarding } = useAuth();
  if (needsOnboarding) return <Navigate to="/app/onboarding" replace />;
  return children;
}

function HomeRedirect() {
  const { caps } = useAuth();
  return caps.viewDashboard ? <Dashboard /> : <Navigate to="/me" replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              {/* public */}
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/verify" element={<Verify />} />
              <Route path="/verify/:code" element={<Verify />} />

              {/* signed in */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/app" element={<RequireOrganization><HomeRedirect /></RequireOrganization>} />
                <Route path="/app/onboarding" element={<Onboarding />} />
                <Route path="/app/forbidden" element={<Forbidden />} />

                <Route
                  path="/app/students"
                  element={<ProtectedRoute staffOnly><RequireOrganization><Students /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/templates"
                  element={<ProtectedRoute staffOnly><RequireOrganization><Templates /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/templates/new"
                  element={<ProtectedRoute staffOnly><RequireOrganization><TemplateEditor /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/templates/:id"
                  element={<ProtectedRoute staffOnly><RequireOrganization><TemplateEditor /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/certificates"
                  element={<ProtectedRoute staffOnly><RequireOrganization><Certificates /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/certificates/new"
                  element={<ProtectedRoute staffOnly><RequireOrganization><CreateCertificate /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/bulk"
                  element={<ProtectedRoute staffOnly><RequireOrganization><BulkGenerate /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/revocations"
                  element={<ProtectedRoute staffOnly><RequireOrganization><Revocations /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/reports"
                  element={<ProtectedRoute staffOnly><RequireOrganization><Reports /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/audit"
                  element={<ProtectedRoute staffOnly><RequireOrganization><AuditLog /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/users"
                  element={<ProtectedRoute adminOnly><RequireOrganization><Users /></RequireOrganization></ProtectedRoute>}
                />
                <Route
                  path="/app/organization"
                  element={<ProtectedRoute adminOnly><RequireOrganization><Organization /></RequireOrganization></ProtectedRoute>}
                />
                <Route path="/app/settings" element={<Settings />} />
                <Route path="/app/profile" element={<Profile />} />

                {/* participant area */}
                <Route path="/me" element={<MyCertificates />} />
                <Route path="/me/profile" element={<Profile />} />

                {/* legacy paths keep working */}
                <Route path="/app/participants" element={<Navigate to="/app/students" replace />} />
                <Route path="/app/create" element={<Navigate to="/app/certificates/new" replace />} />
                <Route path="/app/verify" element={<Navigate to="/verify" replace />} />
              </Route>

              <Route path="/dashboard" element={<Navigate to="/app" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
