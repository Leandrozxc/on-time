import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/features/auth/AuthContext';
import { ForecastPage } from '@/features/forecast/ForecastPage';
import * as incidentService from '@/services/incidents';
import * as makeupService from '@/services/makeup';
import * as overtimeService from '@/services/overtime';
import * as policyService from '@/services/policies';

vi.mock('@/services/incidents', () => ({
  listIncidents: vi.fn(),
}));
vi.mock('@/services/overtime', () => ({
  listOvertimeEntries: vi.fn(),
}));
vi.mock('@/services/makeup', () => ({
  listMakeupDutyEntries: vi.fn(),
}));
vi.mock('@/services/policies', () => ({
  listPolicyTemplatesWithRules: vi.fn(),
  getUserSettings: vi.fn(),
}));

const mockUser = {
  id: 'user-1',
  email: 'student@university.edu',
} as unknown as User;

function renderForecast() {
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
          <ForecastPage />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('ForecastPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(policyService.listPolicyTemplatesWithRules).mockResolvedValue([
      {
        id: 'tpl-1',
        department_id: 'dept-1',
        department_name: 'General',
        name: 'Provisional Standard Policy',
        description: null,
        is_default: true,
        created_at: '2026-12-01T00:00:00.000Z',
        rules: [
          {
            id: 'r-uea',
            policy_template_id: 'tpl-1',
            incident_type: 'UEA',
            make_up_hours: 4,
            created_at: '2026-12-01T00:00:00.000Z',
          },
          {
            id: 'r-l10',
            policy_template_id: 'tpl-1',
            incident_type: 'LATE_10M',
            make_up_hours: 2,
            created_at: '2026-12-01T00:00:00.000Z',
          },
        ],
      },
    ]);

    vi.mocked(policyService.getUserSettings).mockResolvedValue({
      id: 'set-1',
      user_id: 'user-1',
      selected_policy_id: 'tpl-1',
      custom_multipliers: {},
      overtime_conversion_ratio: 1,
      semester_start: null,
      semester_end: null,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
    });

    vi.mocked(incidentService.listIncidents).mockResolvedValue([
      {
        id: 'inc-1',
        user_id: 'user-1',
        incident_date: '2026-12-10',
        incident_type: 'UEA',
        calculated_hours: 4,
        policy_snapshot: {
          policy_template_id: 'tpl-1',
          policy_name: 'Provisional Standard Policy',
          incident_type: 'UEA',
          multiplier_hours: 4,
          source: 'preset',
          snapshot_at: '2026-12-10T00:00:00.000Z',
        },
        notes: null,
        created_at: '2026-12-10T00:00:00.000Z',
        updated_at: '2026-12-10T00:00:00.000Z',
      },
    ]);
    vi.mocked(overtimeService.listOvertimeEntries).mockResolvedValue([]);
    vi.mocked(makeupService.listMakeupDutyEntries).mockResolvedValue([]);
  });

  it('separates actual records from hypothetical projections and updates simulation cleanly', async () => {
    const user = userEvent.setup();
    renderForecast();

    expect(screen.getByText(/hypothetical estimates/i)).toBeInTheDocument();
    expect(await screen.findByText(/set a future semester end date in/i)).toBeInTheDocument();
    expect(screen.getByTestId('simulated-remaining-hours')).toHaveTextContent('4h');

    // Simulate +1 late (+2h) and +3h overtime (-3h) => 4 + 2 - 3 = 3h
    const latesInput = screen.getByLabelText(/additional lates/i);
    await user.clear(latesInput);
    await user.type(latesInput, '1');

    const otInput = screen.getByLabelText(/additional overtime hours/i);
    await user.clear(otInput);
    await user.type(otInput, '3');

    expect(screen.getByTestId('simulated-remaining-hours')).toHaveTextContent('3h');
    // Actual balance remains untouched at 4h
    expect(screen.getByText('Verified from logged records').previousElementSibling).toHaveTextContent(
      '4h',
    );
  });
});
