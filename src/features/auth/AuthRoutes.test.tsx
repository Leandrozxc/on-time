import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import {
  AuthContext,
  AuthProvider,
  useAuth,
  type AuthContextValue,
} from '@/features/auth/AuthContext';

function renderWithAuth(initialEntry: string, authOverrides: Partial<AuthContextValue> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const authValue: AuthContextValue = {
    user: null,
    session: null,
    loading: false,
    isPasswordRecovery: false,
    signOut: vi.fn().mockResolvedValue(undefined),
    ...authOverrides,
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Auth routes and guards', () => {
  it('redirects unauthenticated users from protected routes to /login', () => {
    renderWithAuth('/');
    expect(screen.getByRole('heading', { name: 'Sign in to On-Time' })).toBeInTheDocument();
  });

  it('shows validation errors on empty login submission', async () => {
    const user = userEvent.setup();
    renderWithAuth('/login');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 6 characters.')).toBeInTheDocument();
  });

  it('validates password confirmation on registration', async () => {
    const user = userEvent.setup();
    renderWithAuth('/register');

    await user.type(screen.getByLabelText('Full name'), 'Juan Dela Cruz');
    await user.type(screen.getByLabelText('Email'), 'juan@university.edu');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.type(screen.getByLabelText('Confirm password'), 'wrongpass123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
  });

  it('validates email on forgot password page', async () => {
    const user = userEvent.setup();
    renderWithAuth('/forgot-password');

    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
  });

  it('allows authenticated users to access /settings and see Student Profile', () => {
    const mockUser = {
      id: '00000000-0000-0000-0000-000000000001',
      email: 'student@university.edu',
      user_metadata: { full_name: 'Student One' },
    } as unknown as User;

    renderWithAuth('/settings', { user: mockUser });

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Student Profile' })).toBeInTheDocument();
    expect(screen.getAllByText('student@university.edu').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /sign out/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('clears cached QueryClient data when signing out through AuthProvider', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(['incidents', 'user-1'], [{ id: 'inc-1' }]);

    function SignOutTrigger() {
      const { signOut } = useAuth();
      return (
        <button type="button" onClick={() => void signOut()}>
          Trigger sign out
        </button>
      );
    }

    const user = userEvent.setup();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SignOutTrigger />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(queryClient.getQueryData(['incidents', 'user-1'])).toEqual([{ id: 'inc-1' }]);
    await user.click(screen.getByRole('button', { name: 'Trigger sign out' }));

    await waitFor(() => {
      expect(queryClient.getQueryData(['incidents', 'user-1'])).toBeUndefined();
    });
  });
});
