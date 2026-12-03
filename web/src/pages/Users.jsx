import { useEffect, useMemo, useState } from 'react';
import { Search, ShieldCheck, UserCog, Users as UsersIcon } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { ROLE_DESCRIPTIONS, roleLabel } from '../lib/permissions';
import { formatDate } from '../lib/format';

const ROLE_OPTIONS = [
  { value: 'university_admin', label: 'Organization Admin' },
  { value: 'user', label: 'Staff' },
  { value: 'student', label: 'Viewer (own certificates only)' },
];

export default function Users() {
  const { user, caps, isSuperAdmin, organization } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await db.listProfiles());
    } catch (err) {
      setError(err.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.full_name, r.email, roleLabel(r.role)].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
    );
  }, [rows, search]);

  const changeRole = async (profile, role) => {
    setSavingId(profile.id);
    try {
      await db.setUserRole(profile.id, role);
      toast.success(`${profile.full_name} is now ${roleLabel(role)}.`);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not change the role.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Users & roles"
        description="Who can sign in and what they are allowed to do. Only a super admin can change roles."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {ROLE_OPTIONS.concat([{ value: 'super_admin', label: 'Super Admin' }]).map((role) => (
          <Card key={role.value} className="py-3">
            <p className="text-sm font-semibold text-ink">{role.label}</p>
            <p className="mt-0.5 text-xs text-muted">{ROLE_DESCRIPTIONS[role.value]}</p>
            <p className="mt-1 text-xs font-semibold text-brand">
              {rows.filter((r) => r.role === role.value).length} user(s)
            </p>
          </Card>
        ))}
      </div>

      <Card className="mb-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users by name, email or role" className="pl-9" aria-label="Search users" />
        </div>
      </Card>

      {error && (
        <Card className="mb-4 border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/60">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        </Card>
      )}

      <Card pad={false}>
        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            title="No users found"
            description="Staff join by registering with their work email; a super admin then assigns their role."
          />
        ) : (
          <div className="table-wrap border-0">
            <table className="tbl">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Organization</th>
                  <th>Joined</th>
                  <th className="text-right">Change role</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((profile) => {
                  const isSelf = profile.id === user?.id;
                  return (
                    <tr key={profile.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <Avatar name={profile.full_name} className="h-8 w-8 text-[10px]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              {profile.full_name} {isSelf && <span className="text-xs text-muted">(you)</span>}
                            </p>
                            <p className="truncate text-xs text-muted">{profile.email}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge tone={profile.role === 'super_admin' ? 'amber' : profile.role === 'student' ? 'neutral' : 'brand'}>
                          <ShieldCheck className="h-3 w-3" /> {roleLabel(profile.role)}
                        </Badge>
                      </td>
                      <td className="text-xs text-muted">
                        {profile.organization_id
                          ? profile.organization_id === organization?.id
                            ? organization?.name
                            : 'Another organization'
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap text-xs text-muted">{formatDate(profile.created_at)}</td>
                      <td>
                        <div className="flex justify-end">
                          {isSuperAdmin && !isSelf && profile.role !== 'super_admin' ? (
                            <Select
                              className="h-8 w-auto py-1 text-xs"
                              value={profile.role}
                              disabled={savingId === profile.id}
                              onChange={(e) => changeRole(profile, e.target.value)}
                              aria-label={`Role for ${profile.full_name}`}
                            >
                              {ROLE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                              ))}
                            </Select>
                          ) : (
                            <span className="text-xs text-muted">
                              {isSelf ? 'Your own account' : 'Super admin only'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <div className="flex items-start gap-2">
          <UserCog className="mt-0.5 h-4 w-4 text-muted" />
          <div className="text-xs text-muted">
            <p className="font-semibold text-ink">How staff get access</p>
            <p className="mt-1">
              Ask your colleague to register at <code className="font-mono">/register</code> with their work email.
              They start as a Viewer; a super admin then promotes them to Staff or Organization Admin here. Role
              changes are protected by a database trigger, not just the UI.
            </p>
            {!caps.manageUsers && <p className="mt-1 font-medium text-amber-700 dark:text-amber-300">You do not have permission to change roles.</p>}
          </div>
        </div>
      </Card>
    </div>
  );
}
