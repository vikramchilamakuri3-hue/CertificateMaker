import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, UserRound } from 'lucide-react';
import {
  Avatar, Badge, Button, Card, CardHeader, Field, Input, PageHeader,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { profileSchema } from '../lib/schemas';
import { ROLE_DESCRIPTIONS, roleLabel } from '../lib/permissions';
import { formatDate } from '../lib/format';

export default function Profile() {
  const { user, refresh, role, organizationName, organization } = useAuth();
  const toast = useToast();
  const [error, setError] = useState('');

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: '', email: '' },
  });

  useEffect(() => {
    if (user) reset({ full_name: user.full_name || '', email: user.email || '' });
  }, [user, reset]);

  const submit = async (values) => {
    setError('');
    try {
      await db.updateProfile(user.id, { full_name: values.full_name.trim() });
      await refresh();
      toast.success('Profile updated.');
    } catch (err) {
      setError(err.message || 'Could not update your profile.');
    }
  };

  return (
    <div>
      <PageHeader title="My profile" description="Your name and contact details." />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <Avatar name={user?.full_name} className="h-20 w-20 text-2xl" />
            <div>
              <p className="text-base font-semibold text-ink">{user?.full_name}</p>
              <p className="text-sm text-muted">{user?.email}</p>
            </div>
            <Badge tone={role === 'super_admin' ? 'amber' : 'brand'}>{roleLabel(user?.role)}</Badge>
            <p className="text-xs text-muted">{ROLE_DESCRIPTIONS[user?.role] || ''}</p>
          </div>
          <div className="divider" />
          <dl className="space-y-2 text-sm">
            {[
              ['Organization', organizationName || 'Not linked'],
              ['Member since', formatDate(user?.created_at)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-medium text-ink">{value || '—'}</dd>
              </div>
            ))}
          </dl>
          {organization?.logo_url && (
            <img src={organization.logo_url} alt="" className="mx-auto mt-4 max-h-16 object-contain" />
          )}
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Profile details" description="Your email address is managed by your sign-in account." />
          <form onSubmit={handleSubmit(submit)} className="space-y-3" noValidate>
            <Field label="Full name" error={errors.full_name?.message} required>
              <Input {...register('full_name')} error={errors.full_name} />
            </Field>
            <Field label="Email" error={errors.email?.message} hint="Contact a super admin to change your sign-in email.">
              <Input type="email" {...register('email')} disabled />
            </Field>
            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}
            <Button type="submit" loading={isSubmitting} icon={Save}>Save profile</Button>
          </form>

          <div className="divider" />
          <div className="flex items-start gap-2 text-xs text-muted">
            <UserRound className="mt-0.5 h-4 w-4" />
            <p>
              Your role decides what you can do: Organization Admins manage everything in this organization, Staff
              issue certificates, and Viewers see only their own certificates.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
