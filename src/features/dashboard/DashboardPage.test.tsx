import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/features/auth/AuthContext';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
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

function renderDashboard() {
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
          <DashboardPage />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('DashboardPage (Home)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(policyService.listPolicyTemplatesWithRules).mockResolvedValue([]);
    vi.mocked(policyService.getUserSettings).mockResolvedValue(null);
    vi.mocked(incidentService.listIncidents).mockResolvedValue([]);
    vi.mocked(overtimeService.listOvertimeEntries).mockResolvedValue([]);
    vi.mocked(makeupService.listMakeupDutyEntries).mockResolvedValue([]);
  });

  it('renders Quick Setup onboarding, empty state, and plain-language links', async () => {
    renderDashboard();

    expect(await screen.findByText('All caught up')).toBeInTheDocument();
    expect(screen.getByText('Quick Setup')).toBeInTheDocument();
    expect(screen.getByText('No activity yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /check open time/i })).toHaveAttribute(
      'href',
      '/calendar',
    );
    expect(screen.getByRole('link', { name: /log make-up duty/i })).toHaveAttribute(
      'href',
      '/makeup',
    );
    expect(screen.getByRole('link', { name: /log extra duty/i })).toHaveAttribute(
      'href',
      '/overtime',
    );
    expect(screen.getByRole('link', { name: /record late \/ absence/i })).toHaveAttribute(
      'href',
      '/incidents',
    );
    expect(screen.getByRole('link', { name: /check estimate/i })).toHaveAttribute(
      'href',
      '/forecast',
    );
  });

  it('shows basic summary first and reveals detailed breakdown via progressive disclosure', async () => {
    const user = userEvent.setup();
    vi.mocked(policyService.getUserSettings).mockResolvedValue({
      id: 'set-1',
      user_id: 'user-1',
      selected_policy_id: null,
      custom_multipliers: {},
      overtime_conversion_ratio: 1.5,
      semester_start: '2026-08-01',
      semester_end: '2099-12-31',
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
          policy_template_id: null,
          policy_name: 'Standard',
          incident_type: 'UEA',
          multiplier_hours: 4,
          source: 'preset',
          snapshot_at: '2026-12-10T00:00:00.000Z',
        },
        notes: null,
        created_at: '2026-12-10T08:00:00.000Z',
        updated_at: '2026-12-10T08:00:00.000Z',
      },
      {
        id: 'inc-2',
        user_id: 'user-1',
        incident_date: '2026-12-12',
        incident_type: 'LATE_10M',
        calculated_hours: 2,
        policy_snapshot: {
          policy_template_id: null,
          policy_name: 'Standard',
          incident_type: 'LATE_10M',
          multiplier_hours: 2,
          source: 'preset',
          snapshot_at: '2026-12-12T00:00:00.000Z',
        },
        notes: 'Bus delay',
        created_at: '2026-12-12T08:00:00.000Z',
        updated_at: '2026-12-12T08:00:00.000Z',
      },
    ]);

    vi.mocked(overtimeService.listOvertimeEntries).mockResolvedValue([
      {
        id: 'ot-1',
        user_id: 'user-1',
        duty_date: '2026-12-14',
        start_time: null,
        end_time: null,
        hours_rendered: 1,
        credited_hours: 1.5,
        notes: null,
        created_at: '2026-12-14T08:00:00.000Z',
        updated_at: '2026-12-14T08:00:00.000Z',
      },
    ]);

    vi.mocked(makeupService.listMakeupDutyEntries).mockResolvedValue([
      {
        id: 'mk-1',
        user_id: 'user-1',
        duty_date: '2026-12-15',
        hours_rendered: 2,
        notes: 'Afternoon duty',
        created_at: '2026-12-15T08:00:00.000Z',
        updated_at: '2026-12-15T08:00:00.000Z',
      },
    ]);

    renderDashboard();

    expect(await screen.findByText('Hours left')).toBeInTheDocument();
    expect(screen.getByText('2.5h')).toBeInTheDocument();
    expect(screen.getByText('58% completed')).toBeInTheDocument();
    expect(screen.getByText(/will clear everything before/i)).toBeInTheDocument();

    // Detailed breakdown stays collapsed initially
    expect(screen.queryByText('Extra duty worked')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show full breakdown/i }));
    expect(screen.getByText('Extra duty worked')).toBeInTheDocument();
    expect(screen.getByText('6h')).toBeInTheDocument();
    expect(screen.getByText('1h')).toBeInTheDocument();
    expect(screen.getByText('1.5h')).toBeInTheDocument();
    expect(screen.getByText('2h')).toBeInTheDocument();
  });

  it('displays extra credit separately when credits exceed owed hours', async () => {
    vi.mocked(incidentService.listIncidents).mockResolvedValue([
      {
        id: 'inc-1',
        user_id: 'user-1',
        incident_date: '2026-12-10',
        incident_type: 'LATE_10M',
        calculated_hours: 2,
        policy_snapshot: {
          policy_template_id: null,
          policy_name: 'Standard',
          incident_type: 'LATE_10M',
          multiplier_hours: 2,
          source: 'preset',
          snapshot_at: '2026-12-10T00:00:00.000Z',
        },
        notes: null,
        created_at: '2026-12-10T08:00:00.000Z',
        updated_at: '2026-12-10T08:00:00.000Z',
      },
    ]);
    vi.mocked(overtimeService.listOvertimeEntries).mockResolvedValue([
      {
        id: 'ot-1',
        user_id: 'user-1',
        duty_date: '2026-12-11',
        start_time: null,
        end_time: null,
        hours_rendered: 3.5,
        credited_hours: 3.5,
        notes: null,
        created_at: '2026-12-11T08:00:00.000Z',
        updated_at: '2026-12-11T08:00:00.000Z',
      },
    ]);

    renderDashboard();

    expect(await screen.findByText('Extra credit')).toBeInTheDocument();
    expect(screen.getByText('+1.5h extra credit')).toBeInTheDocument();
  });

  it('shows accurate messaging when term end date has already passed', async () => {
    vi.mocked(policyService.getUserSettings).mockResolvedValue({
      id: 'set-1',
      user_id: 'user-1',
      selected_policy_id: null,
      custom_multipliers: {},
      overtime_conversion_ratio: 1,
      semester_start: '2026-01-10',
      semester_end: '2026-05-15',
      created_at: '2026-01-10T00:00:00.000Z',
      updated_at: '2026-01-10T00:00:00.000Z',
    });

    vi.mocked(incidentService.listIncidents).mockResolvedValue([
      {
        id: 'inc-1',
        user_id: 'user-1',
        incident_date: '2026-04-01',
        incident_type: 'UEA',
        calculated_hours: 4,
        policy_snapshot: {
          policy_template_id: null,
          policy_name: 'Standard',
          incident_type: 'UEA',
          multiplier_hours: 4,
          source: 'preset',
          snapshot_at: '2026-04-01T00:00:00.000Z',
        },
        notes: null,
        created_at: '2026-04-01T08:00:00.000Z',
        updated_at: '2026-04-01T08:00:00.000Z',
      },
    ]);

    renderDashboard();

    expect(
      await screen.findByText(/your term end date \(May 15, 2026\) has passed with 4h left/i),
    ).toBeInTheDocument();
  });
});
