import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/features/auth/AuthContext';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import * as incidentService from '@/services/incidents';
import * as makeupService from '@/services/makeup';
import * as overtimeService from '@/services/overtime';
import * as policyService from '@/services/policies';

vi.mock('@/services/incidents', () => ({ listIncidents: vi.fn() }));
vi.mock('@/services/overtime', () => ({ listOvertimeEntries: vi.fn() }));
vi.mock('@/services/makeup', () => ({ listMakeupDutyEntries: vi.fn() }));
vi.mock('@/services/policies', () => ({
  listPolicyTemplatesWithRules: vi.fn(),
  getUserSettings: vi.fn(),
}));

const mockUser = {
  id: 'user-cal',
  email: 'student@university.edu',
} as unknown as User;

function renderCalendar() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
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
        <MemoryRouter>
          <CalendarPage />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('CalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(policyService.listPolicyTemplatesWithRules).mockResolvedValue([]);
    vi.mocked(policyService.getUserSettings).mockResolvedValue(null);
    vi.mocked(incidentService.listIncidents).mockResolvedValue([]);
    vi.mocked(overtimeService.listOvertimeEntries).mockResolvedValue([]);
    vi.mocked(makeupService.listMakeupDutyEntries).mockResolvedValue([]);
  });

  it('renders legend, coming-soon schedule upload card, and entries on selected day', async () => {
    const todayIso = format(new Date(), 'yyyy-MM-dd');
    vi.mocked(makeupService.listMakeupDutyEntries).mockResolvedValue([
      {
        id: 'mk-1',
        user_id: 'user-cal',
        duty_date: todayIso,
        hours_rendered: 2,
        notes: 'Library make-up shift',
        created_at: `${todayIso}T09:00:00.000Z`,
        updated_at: `${todayIso}T09:00:00.000Z`,
      },
    ]);

    renderCalendar();

    expect(screen.getByRole('heading', { name: 'Calendar' })).toBeInTheDocument();
    expect(screen.getByText('Completed make-up')).toBeInTheDocument();
    expect(screen.getByText('Classes (coming soon)')).toBeInTheDocument();
    expect(screen.getByText('Open slots (coming soon)')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /upload your class schedule/i })).toBeInTheDocument();

    expect(await screen.findByText('Library make-up shift')).toBeInTheDocument();
    expect(screen.getByText('Cleared 2h')).toBeInTheDocument();
  });

  it('updates day details when selecting a different date', async () => {
    const user = userEvent.setup();
    renderCalendar();

    await screen.findByText('Nothing logged on this day');
    const dayButtons = screen.getAllByRole('button', { pressed: false });
    const otherDay = dayButtons.find((btn) =>
      btn.getAttribute('aria-label')?.includes(','),
    );
    expect(otherDay).toBeTruthy();

    await user.click(otherDay!);
    expect(otherDay).toHaveAttribute('aria-pressed', 'true');
  });
});
