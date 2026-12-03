// ============================================================
// AuthContext - who is signed in, what they may do, and which
// organization their data belongs to.
// ============================================================
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as db from '../lib/db';
import { capabilities, isOrgAdmin, isStaff, isSuperAdmin, roleLabel } from '../lib/permissions';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    let profile = null;
    try {
      profile = await db.getCurrentUser();
    } catch {
      // The API is unreachable or the session is stale: stay signed out.
      profile = null;
    }
    setUser(profile);
    if (profile?.organization_id) {
      try {
        setOrganization(await db.fetchOrganization(profile.organization_id));
      } catch {
        setOrganization(null);
      }
    } else {
      setOrganization(null);
    }
    return profile;
  }, []);

  const refresh = useCallback(async () => load(), [load]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await load();
      } finally {
        if (alive) setLoading(false);
      }
    })();

    const unsubscribe = db.onAuthChange(async () => {
      if (!alive) return;
      await load();
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [load]);

  const login = useCallback(
    async (email, password) => {
      await db.signIn(email, password);
      return await load();
    },
    [load]
  );

  const register = useCallback(
    async (values) => {
      const result = await db.signUp(values);
      if (!result.needsEmailConfirm) await load();
      return result;
    },
    [load]
  );

  const logout = useCallback(async () => {
    await db.signOut();
    setUser(null);
    setOrganization(null);
  }, []);

  const value = useMemo(() => {
    const role = user?.role || null;
    return {
      user,
      organization,
      loading,
      login,
      register,
      logout,
      refresh,
      role,
      roleLabel: role ? roleLabel(role) : '',
      caps: capabilities(role),
      isSuperAdmin: isSuperAdmin(role),
      isOrgAdmin: isOrgAdmin(role),
      isStaff: isStaff(role),
      needsOnboarding: Boolean(user && !user.organization_id && !isSuperAdmin(role)),
      organizationId: user?.organization_id || null,
      organizationName: organization?.name || '',
    };
  }, [user, organization, loading, login, register, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
