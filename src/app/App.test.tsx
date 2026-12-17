import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { AuthContext, type AuthContextValue } from '@/features/auth/AuthContext';

const mockUser = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'student@university.edu',
  user_metadata: { full_name: 'Test Student' },
} as unknown as User;

function renderAt(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const authValue: AuthContextValue = {
    user: mockUser,
    session: null,
    loading: false,
    isPasswordRecovery: false,
    signOut: vi.fn().mockResolvedValue(undefined),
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

describe('AppShell and routing', () => {
  it('renders Dashboard by default with navigation links', () => {
    renderAt('/');

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Mobile navigation' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
  });

  it('navigates to Incidents and Settings views', async () => {
    const user = userEvent.setup();
    renderAt('/');

    const incidentsLinks = screen.getAllByRole('link', { name: /incidents/i });
    await user.click(incidentsLinks[0]);
    expect(screen.getByRole('heading', { name: 'Lates & Absences' })).toBeInTheDocument();

    const settingsLinks = screen.getAllByRole('link', { name: /settings/i });
    await user.click(settingsLinks[0]);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Backend Connection' })).toBeInTheDocument();
    expect(screen.getByText(/^(Configured|Pending Setup)$/)).toBeInTheDocument();
  });

  it('redirects unknown routes to Dashboard', () => {
    renderAt('/unknown-route');
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });
});
