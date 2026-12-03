import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import { Button, Field, Input } from '../components/ui';
import { forgotSchema } from '../lib/schemas';
import * as db from '../lib/db';

export default function ForgotPassword() {
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async ({ email }) => {
    setError('');
    try {
      setSent(await db.sendPasswordReset(email));
    } catch (err) {
      setError(err.message || 'Could not send the reset email.');
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We will email you a secure reset link."
      footer={<Link to="/login" className="link">Back to sign in</Link>}
    >
      {sent ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          {sent}
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label="Email" error={errors.email?.message} required>
            <Input type="email" placeholder="you@university.edu" autoComplete="email" {...register('email')} error={errors.email} />
          </Field>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Button type="submit" loading={isSubmitting} icon={Mail} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
