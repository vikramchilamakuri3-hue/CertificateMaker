// ============================================================
// Signed-in application shell: sidebar + top bar.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award, BarChart3, Bell, Building2, CheckCheck, ChevronDown, FilePlus2, LayoutDashboard,
  LayoutTemplate, LogOut, Menu, Moon, ScrollText, Settings, ShieldAlert, Sun, Upload,
  User, UserCog, Users, X, BadgeCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import * as db from '../../lib/db';
import { Avatar, Badge } from '../ui';
import { formatDateTime } from '../../lib/format';

const STAFF_NAV = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true, cap: 'viewDashboard' },
  { to: '/app/students', label: 'Students', icon: Users, cap: 'manageStudents' },
  { to: '/app/templates', label: 'Templates', icon: LayoutTemplate, cap: 'manageTemplates' },
  { to: '/app/certificates', label: 'Certificates', icon: Award, cap: 'viewAllCertificates' },
  { to: '/app/certificates/new', label: 'Create certificate', icon: FilePlus2, cap: 'issueCertificates' },
  { to: '/app/bulk', label: 'Bulk generate', icon: Upload, cap: 'bulkGenerate' },
  { to: '/app/revocations', label: 'Revocations', icon: ShieldAlert, cap: 'viewAllCertificates' },
  { to: '/app/reports', label: 'Reports', icon: BarChart3, cap: 'viewReports' },
  { to: '/app/audit', label: 'Audit log', icon: ScrollText, cap: 'viewAudit' },
  { to: '/app/users', label: 'Users', icon: UserCog, cap: 'manageUsers' },
  { to: '/app/organization', label: 'Organization', icon: Building2, cap: 'manageOrganization' },
  { to: '/app/settings', label: 'Settings', icon: Settings, cap: 'viewDashboard' },
  { to: '/app/profile', label: 'My profile', icon: User, cap: 'viewOwnCertificates' },
];

const VIEWER_NAV = [
  { to: '/me', label: 'My certificates', icon: Award, end: true },
  { to: '/me/profile', label: 'My profile', icon: User },
];

function Sidebar({ open, onClose, items }) {
  const { user, organizationName, roleLabel, organization } = useAuth();
  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-slate-950/50 lg:hidden ${open ? 'block' : 'hidden'}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-line bg-surface transition-transform lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-4">
          <Link to="/app" className="flex items-center gap-2.5" onClick={onClose}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white">
              <BadgeCheck className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-bold leading-tight text-ink">CertificateMaker</span>
              <span className="block truncate text-[11px] text-muted">{organizationName || 'No organization'}</span>
            </span>
          </Link>
          <button type="button" className="btn btn-ghost btn-icon lg:hidden" onClick={onClose} aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2.5 rounded-lg bg-surface2 px-3 py-2.5">
            <Avatar name={user?.full_name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{user?.full_name || 'User'}</p>
              <p className="truncate text-[11px] text-muted">{roleLabel}</p>
            </div>
            {organization?.logo_url ? (
              <img src={organization.logo_url} alt="" className="h-6 w-6 rounded object-contain" />
            ) : null}
          </div>
        </div>
      </aside>
    </>
  );
}

function Notifications() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);

  const load = async () => {
    if (!user?.id) return;
    setItems(await db.fetchNotifications(user.id));
  };

  useEffect(() => {
    load();
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [user?.id]);

  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="btn btn-ghost btn-icon relative"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 animate-slide-up overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={async () => {
                  await db.markAllNotificationsRead(user.id);
                  load();
                }}
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted">Nothing yet.</p>
            ) : (
              items.map((n) => (
                <div key={n.id} className={`border-b border-line px-3 py-2.5 last:border-0 ${n.read_at ? '' : 'bg-brand-soft/40'}`}>
                  <p className="text-sm font-medium text-ink">{n.title}</p>
                  {n.body && <p className="text-xs text-muted">{n.body}</p>}
                  <p className="mt-1 text-[11px] text-muted">{formatDateTime(n.created_at)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const { user, caps, logout, roleLabel, isSuperAdmin } = useAuth();
  const { theme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const navigate = useNavigate();
  const menuRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setUserMenu(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const staff = caps.viewDashboard;
  const items = staff ? STAFF_NAV.filter((i) => !i.cap || caps[i.cap]) : VIEWER_NAV;

  const nextTheme = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
  const ThemeIcon = theme === 'dark' ? Moon : Sun;

  return (
    <div className="flex min-h-screen bg-bg">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} items={items} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-line bg-surface/90 px-3 backdrop-blur sm:px-5">
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-ghost btn-icon lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
              <Menu className="h-4 w-4" />
            </button>
            <Badge tone={isSuperAdmin ? 'amber' : 'brand'}>{isSuperAdmin ? 'Super Admin' : roleLabel}</Badge>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setTheme(nextTheme)}
              title={`Theme: ${theme} (click to change)`}
              aria-label="Change theme"
            >
              <ThemeIcon className="h-4 w-4" />
            </button>
            <Notifications />
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                className="btn btn-ghost gap-2 px-2"
                onClick={() => setUserMenu((v) => !v)}
                aria-label="Account menu"
              >
                <Avatar name={user?.full_name} className="h-7 w-7 text-[10px]" />
                <ChevronDown className="hidden h-3.5 w-3.5 sm:block" />
              </button>
              {userMenu && (
                <div className="absolute right-0 z-50 mt-2 w-56 animate-slide-up overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
                  <div className="border-b border-line px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-ink">{user?.full_name}</p>
                    <p className="truncate text-xs text-muted">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-surface2"
                    onClick={() => {
                      setUserMenu(false);
                      navigate(staff ? '/app/profile' : '/me/profile');
                    }}
                  >
                    <User className="h-4 w-4" /> Profile
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    onClick={async () => {
                      await logout();
                      navigate('/login');
                    }}
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-3 py-5 sm:px-5 lg:px-8">
          <Outlet />
        </main>

        <footer className="border-t border-line px-4 py-3 text-center text-xs text-muted">
          CertificateMaker ·{' '}
          <Link to="/verify" className="link">Public verification</Link>
        </footer>
      </div>
    </div>
  );
}
