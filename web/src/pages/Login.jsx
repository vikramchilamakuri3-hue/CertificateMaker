import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import { Button, Field, Input } from '../components/ui';
import { loginSchema } from '../lib/schemas';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { hasSupabase } from '../lib/supabase';
import { API_URL } from '../lib/api';
import { isStaff } from '../lib/permissions';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      const profile = await login(values.email, values.password);
      toast.success('Welcome back.');
      const from = location.state?.from;
      if (from) navigate(from, { replace: true });
      else navigate(isStaff(profile?.role) ? '/app' : '/me', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign you in.');
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Access your certificate workspace."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="link">Create an account</Link>
          {' · '}
          <Link to="/verify" className="link">Verify a certificate</Link>
        </>
      }
    >
      {!hasSupabase && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Supabase is not configured. Copy <code className="font-mono">.env.example</code> to{' '}
          <code className="font-mono">.env</code>, add your project URL and anon key, then restart the dev server.
        </div>
      )}
      <div className="mb-4 rounded-lg border border-line bg-surface2 p-3 text-xs text-muted">
        API: <code className="font-mono text-ink">{API_URL}</code> — if sign-in fails to reach it, start the FastAPI
        server and check <code className="font-mono">VITE_API_URL</code>.
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email?.message} required>
          <Input type="email" autoComplete="email" placeholder="you@university.edu" {...register('email')} error={errors.email} />
        </Field>

        <Field label="Password" error={errors.password?.message} required>
          <div className="relative">
            <Input
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              className="pr-10"
              {...register('password')}
              error={errors.password}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-ink"
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>

        <div className="flex items-center justify-between">
          <Link to="/forgot-password" className="text-sm font-medium text-brand hover:underline">
            Forgot password?
          </Link>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <Button type="submit" loading={isSubmitting} icon={LogIn} className="w-full">
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
