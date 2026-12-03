import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2 } from 'lucide-react';
import { Button, Card, Field, Input } from '../components/ui';
import { onboardingSchema } from '../lib/schemas';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';

export default function Onboarding() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [error, setError] = useState('');

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(onboardingSchema),
    defaultValues: { name: '', address: '', website: '' },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      await db.createOrganizationForMe(values);
      await refresh();
      toast.success('Organization created. You are its administrator.');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create the organization.');
    }
  };

  return (
    <div className="mx-auto max-w-xl py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-white">
          <Building2 className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-ink">Set up your organization</h1>
          <p className="text-sm text-muted">Hi {user?.full_name?.split(' ')[0] || 'there'} — one step before your dashboard.</p>
        </div>
      </div>

      <Card>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Organization name" error={errors.name?.message} hint="Appears on every certificate you issue." required>
            <Input placeholder="Sunrise Institute of Technology" {...register('name')} error={errors.name} />
          </Field>
          <Field label="Address" error={errors.address?.message}>
            <Input placeholder="MG Road, Bengaluru 560001" {...register('address')} error={errors.address} />
          </Field>
          <Field label="Website" error={errors.website?.message} hint="Optional, include https://">
            <Input placeholder="https://example.edu" {...register('website')} error={errors.website} />
          </Field>

          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
              {error}
            </p>
          )}

          <Button type="submit" loading={isSubmitting} icon={Building2} className="w-full">
            Create organization and continue
          </Button>
          <p className="text-center text-xs text-muted">
            You become the Organization Admin and can invite staff afterwards.
          </p>
        </form>
      </Card>
    </div>
  );
}
