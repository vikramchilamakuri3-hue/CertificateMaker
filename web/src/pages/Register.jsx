import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import { Button, Field, Input } from '../components/ui';
import { registerSchema } from '../lib/schemas';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Register() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [error, setError] = useState('');
  const [needsConfirm, setNeedsConfirm] = useState(false);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      const result = await createAccount({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
      });
      if (result?.needsEmailConfirm) {
        setNeedsConfirm(true);
        return;
      }
      toast.success('Account created. Set up your organization next.');
      navigate('/app/onboarding', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create the account.');
    }
  };

  if (needsConfirm) {
    return (
      <AuthLayout title="Confirm your email" subtitle="One more step.">
        <div className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          <p className="font-semibold text-ink">Check your inbox</p>
          <p className="mt-1">
            We sent a confirmation link to your email address. Open it, then sign in to finish setting up your
            organization.
          </p>
          <Link to="/login" className="btn btn-primary mt-4 w-full">Go to sign in</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start issuing verifiable certificates in minutes."
      footer={<>Already registered? <Link to="/login" className="link">Sign in</Link></>}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Full name" error={errors.fullName?.message} required>
          <Input placeholder="Dr. Anita Sharma" autoComplete="name" {...register('fullName')} error={errors.fullName} />
        </Field>
        <Field label="Work email" error={errors.email?.message} required>
          <Input type="email" placeholder="you@university.edu" autoComplete="email" {...register('email')} error={errors.email} />
        </Field>
        <Field label="Password" error={errors.password?.message} hint="At least 8 characters." required>
          <Input type="password" autoComplete="new-password" {...register('password')} error={errors.password} />
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword?.message} required>
          <Input type="password" autoComplete="new-password" {...register('confirmPassword')} error={errors.confirmPassword} />
        </Field>

        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-line" {...register('acceptTerms')} />
          <span>
            I agree to the terms of use and confirm that I am authorized to issue certificates for my
            organization.
          </span>
        </label>
        {errors.acceptTerms && <p className="error-text">{errors.acceptTerms.message}</p>}

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <Button type="submit" loading={isSubmitting} icon={UserPlus} className="w-full">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
