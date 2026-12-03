// Zod schemas - one source of truth for form validation.
import { z } from 'zod';

const email = z.string().trim().min(1, 'Email is required').email('Enter a valid email address');
const phone = z
  .string()
  .trim()
  .regex(/^[+]?[\d\s()-]{7,18}$/, 'Enter a valid phone number')
  .optional()
  .or(z.literal(''));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(120),
    email,
    password: z.string().min(8, 'Use at least 8 characters'),
    confirmPassword: z.string().min(1, 'Repeat your password'),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the terms' }) }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const forgotSchema = z.object({ email });

export const resetSchema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters'),
    confirmPassword: z.string().min(1, 'Repeat your password'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const studentSchema = z.object({
  student_number: z.string().trim().min(1, 'Student ID is required').max(60),
  full_name: z.string().trim().min(2, 'Full name is required').max(160),
  email: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  phone,
  department: z.string().trim().max(120).optional().or(z.literal('')),
  course: z.string().trim().max(160).optional().or(z.literal('')),
  institution: z.string().trim().max(160).optional().or(z.literal('')),
  academic_year: z.string().trim().max(40).optional().or(z.literal('')),
  enrollment_date: z.string().optional().or(z.literal('')),
});

export const certificateSchema = z.object({
  student_id: z.string().uuid('Choose a student'),
  template_id: z.string().uuid('Choose a template'),
  title: z.string().trim().min(3, 'Certificate title is required').max(160),
  course_name: z.string().trim().max(160).optional().or(z.literal('')),
  grade: z.string().trim().max(40).optional().or(z.literal('')),
  issue_date: z.string().min(1, 'Issue date is required'),
  expiry_date: z.string().optional().or(z.literal('')),
  description: z.string().trim().max(600).optional().or(z.literal('')),
});

export const templateSchema = z.object({
  name: z.string().trim().min(2, 'Template name is required').max(120),
  category: z.string().trim().min(2, 'Category is required').max(60),
  description: z.string().trim().max(400).optional().or(z.literal('')),
});

export const organizationSchema = z.object({
  name: z.string().trim().min(2, 'Organization name is required').max(160),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  website: z.string().trim().url('Enter a full URL, e.g. https://example.edu').optional().or(z.literal('')),
});

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, 'Your name is required').max(120),
  email: z.string().trim().email('Enter a valid email address'),
});

export const passwordSchema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters'),
    confirmPassword: z.string().min(1, 'Repeat your password'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const revokeSchema = z.object({
  reason: z.string().trim().min(6, 'Give a clear reason (at least 6 characters)').max(500),
});

export const onboardingSchema = z.object({
  name: z.string().trim().min(2, 'Organization name is required').max(160),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  website: z.string().trim().url('Enter a full URL, e.g. https://example.edu').optional().or(z.literal('')),
});
