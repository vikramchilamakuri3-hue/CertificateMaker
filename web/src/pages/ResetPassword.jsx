import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import { Button, Field, Input } from '../components/ui';
import { resetSchema } from '../lib/schemas';
import * as db from '../lib/db';
import { useToast } from '../context/ToastContext';

export default function ResetPassword() {
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const toast = useToast();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async ({ password }) => {
    setError('');
    try {
      await db.updatePassword(password);
      toast.success('Password updated. Please sign in.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not update the password.');
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Use at least 8 characters."
      footer={<Link to="/login" className="link">Back to sign in</Link>}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="New password" error={errors.password?.message} required>
          <Input type="password" autoComplete="new-password" {...register('password')} error={errors.password} />
        </Field>
        <Field label="Confirm new password" error={errors.confirmPassword?.message} required>
          <Input type="password" autoComplete="new-password" {...register('confirmPassword')} error={errors.confirmPassword} />
        </Field>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <Button type="submit" loading={isSubmitting} icon={KeyRound} className="w-full">
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
