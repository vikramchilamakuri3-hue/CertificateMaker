import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, KeyRound, Monitor, Moon, Save, Sun } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { passwordSchema } from '../lib/schemas';
import { roleLabel } from '../lib/permissions';

export default function Settings() {
  const { user, organizationId, roleLabel: role, organizationName } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const [prefs, setPrefs] = useState({ notify_on_generation: true, notify_on_revocation: true, notify_on_bulk: true });
  const [savingPrefs, setSavingPrefs] = useState(false);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  useEffect(() => {
    (async () => {
      try {
        const settings = await db.fetchOrgSettings(organizationId);
        setPrefs({
          notify_on_generation: settings.notify_on_generation !== false,
          notify_on_revocation: settings.notify_on_revocation !== false,
          notify_on_bulk: settings.notify_on_bulk !== false,
        });
      } catch {
        /* keep defaults */
      }
    })();
  }, [organizationId]);

  const savePrefs = async () => {
    setSavingPrefs(true);
    try {
      const current = await db.fetchOrgSettings(organizationId);
      await db.saveOrgSettings(organizationId, { ...current, ...prefs });
      toast.success('Notification preferences saved.');
    } catch (err) {
      toast.error(err.message || 'Could not save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const changePassword = async ({ password }) => {
    try {
      await db.updatePassword(password);
      toast.success('Password updated.');
      reset();
    } catch (err) {
      toast.error(err.message || 'Could not update the password.');
    }
  };

  return (
    <div>
      <PageHeader title="Settings" description="Appearance, notifications and account security." />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Appearance" description="Applies to this browser." />
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'system', label: 'System', icon: Monitor },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTheme(id)}
                className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-sm font-medium transition ${
                  theme === id ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted hover:bg-surface2'
                }`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Account" description="Your identity in this workspace." />
          <dl className="space-y-2 text-sm">
            {[
              ['Name', user?.full_name],
              ['Email', user?.email],
              ['Role', role || roleLabel(user?.role)],
              ['Organization', organizationName || '—'],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 border-b border-line pb-1.5 last:border-0">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-medium text-ink">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <CardHeader title="Notifications" description="In-app notifications for certificate events." />
          <div className="space-y-2">
            {[
              ['notify_on_generation', 'When a certificate is generated'],
              ['notify_on_revocation', 'When a certificate is revoked'],
              ['notify_on_bulk', 'When a bulk generation finishes'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
                <span className="flex items-center gap-2 text-ink"><Bell className="h-4 w-4 text-muted" /> {label}</span>
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-line"
                  checked={Boolean(prefs[key])}
                  onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <Button className="mt-3" size="sm" icon={Save} loading={savingPrefs} onClick={savePrefs}>
            Save preferences
          </Button>
        </Card>

        <Card>
          <CardHeader title="Change password" description="At least 8 characters." />
          <form onSubmit={handleSubmit(changePassword)} className="space-y-3" noValidate>
            <Field label="New password" error={errors.password?.message} required>
              <Input type="password" autoComplete="new-password" {...register('password')} error={errors.password} />
            </Field>
            <Field label="Confirm new password" error={errors.confirmPassword?.message} required>
              <Input type="password" autoComplete="new-password" {...register('confirmPassword')} error={errors.confirmPassword} />
            </Field>
            <Button type="submit" icon={KeyRound} loading={isSubmitting}>Update password</Button>
          </form>
        </Card>

      </div>
    </div>
  );
}
