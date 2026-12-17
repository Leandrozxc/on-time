import { describe, expect, it } from 'vitest';
import {
  forgotPasswordSchema,
  loginSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
} from '@/features/auth/schemas';

describe('auth & profile Zod schemas', () => {
  it('validates loginSchema', () => {
    expect(
      loginSchema.safeParse({ email: 'student@uni.edu', password: 'secret12' }).success,
    ).toBe(true);
    expect(loginSchema.safeParse({ email: 'not-an-email', password: '123' }).success).toBe(
      false,
    );
  });

  it('validates registerSchema and rejects mismatched passwords', () => {
    expect(
      registerSchema.safeParse({
        fullName: 'Maria Santos',
        email: 'maria@uni.edu',
        password: 'password123',
        confirmPassword: 'password123',
      }).success,
    ).toBe(true);

    const mismatch = registerSchema.safeParse({
      fullName: 'Maria Santos',
      email: 'maria@uni.edu',
      password: 'password123',
      confirmPassword: 'differentPassword',
    });
    expect(mismatch.success).toBe(false);
  });

  it('validates forgotPasswordSchema', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'maria@uni.edu' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'bad' }).success).toBe(false);
  });

  it('validates resetPasswordSchema and rejects mismatched passwords', () => {
    expect(
      resetPasswordSchema.safeParse({
        password: 'newPassword1',
        confirmPassword: 'newPassword1',
      }).success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        password: 'newPassword1',
        confirmPassword: 'mismatchPassword',
      }).success,
    ).toBe(false);
  });

  it('validates profileSchema', () => {
    expect(profileSchema.safeParse({ fullName: 'Maria Santos', departmentId: '' }).success).toBe(
      true,
    );
    expect(profileSchema.safeParse({ fullName: 'A' }).success).toBe(false);
  });
});
