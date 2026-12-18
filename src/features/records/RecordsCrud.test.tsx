import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/features/auth/AuthContext';
import { IncidentsPage } from '@/features/incidents/IncidentsPage';
import { MakeupPage } from '@/features/makeup/MakeupPage';
import { OvertimePage } from '@/features/overtime/OvertimePage';
import * as incidentService from '@/services/incidents';
import * as makeupService from '@/services/makeup';
import * as overtimeService from '@/services/overtime';
import * as policyService from '@/services/policies';
import type { Incident, MakeupDutyEntry, OvertimeEntry } from '@/types/database';

vi.mock('@/services/incidents', () => ({
  listIncidents: vi.fn(),
  createIncident: vi.fn(),
  updateIncident: vi.fn(),
  deleteIncident: vi.fn(),
}));

vi.mock('@/services/overtime', () => ({
  listOvertimeEntries: vi.fn(),
  createOvertimeEntry: vi.fn(),
  updateOvertimeEntry: vi.fn(),
  deleteOvertimeEntry: vi.fn(),
}));

vi.mock('@/services/makeup', () => ({
  listMakeupDutyEntries: vi.fn(),
  createMakeupDutyEntry: vi.fn(),
  updateMakeupDutyEntry: vi.fn(),
  deleteMakeupDutyEntry: vi.fn(),
}));

vi.mock('@/services/policies', () => ({
  listPolicyTemplatesWithRules: vi.fn(),
  getUserSettings: vi.fn(),
  upsertUserSettings: vi.fn(),
  recalculateUserIncidents: vi.fn(),
}));

const mockUser = {
  id: 'user-1',
  email: 'student@university.edu',
} as unknown as User;

let incidentsStore: Incident[] = [];
let overtimeStore: OvertimeEntry[] = [];
let makeupStore: MakeupDutyEntry[] = [];

function renderPage(ui: React.ReactElement) {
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
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Phase 4 CRUD modules & live balance updates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    incidentsStore = [];
    overtimeStore = [];
    makeupStore = [];

    vi.mocked(policyService.listPolicyTemplatesWithRules).mockResolvedValue([
      {
        id: 'tpl-1',
        department_id: 'dept-1',
        department_name: 'General',
        name: 'Provisional Standard Policy',
        description: null,
        is_default: true,
        created_at: '2026-12-17T00:00:00.000Z',
        rules: [
          {
            id: 'r-ea',
            policy_template_id: 'tpl-1',
            incident_type: 'EA',
            make_up_hours: null,
            created_at: '2026-12-17T00:00:00.000Z',
          },
          {
            id: 'r-uea',
            policy_template_id: 'tpl-1',
            incident_type: 'UEA',
            make_up_hours: 4,
            created_at: '2026-12-17T00:00:00.000Z',
          },
          {
            id: 'r-l10',
            policy_template_id: 'tpl-1',
            incident_type: 'LATE_10M',
            make_up_hours: 2,
            created_at: '2026-12-17T00:00:00.000Z',
          },
        ],
      },
    ]);

    vi.mocked(policyService.getUserSettings).mockResolvedValue({
      id: 'set-1',
      user_id: 'user-1',
      selected_policy_id: 'tpl-1',
      custom_multipliers: {},
      overtime_conversion_ratio: 1.5,
      semester_start: null,
      semester_end: null,
      created_at: '2026-12-17T00:00:00.000Z',
      updated_at: '2026-12-17T00:00:00.000Z',
    });

    vi.mocked(incidentService.listIncidents).mockImplementation(async () => [...incidentsStore]);
    vi.mocked(incidentService.createIncident).mockImplementation(async (input) => {
      const created: Incident = {
        id: `inc-${incidentsStore.length + 1}`,
        user_id: input.userId,
        incident_date: input.incidentDate,
        incident_type: input.incidentType,
        calculated_hours: input.calculatedHours,
        policy_snapshot: input.policySnapshot,
        notes: input.notes ?? null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T00:00:00.000Z',
      };
      incidentsStore = [created, ...incidentsStore];
      return created;
    });
    vi.mocked(incidentService.updateIncident).mockImplementation(async (input) => {
      const updated: Incident = {
        id: input.id,
        user_id: input.userId,
        incident_date: input.incidentDate,
        incident_type: input.incidentType,
        calculated_hours: input.calculatedHours,
        policy_snapshot: input.policySnapshot,
        notes: input.notes ?? null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T01:00:00.000Z',
      };
      incidentsStore = incidentsStore.map((item) => (item.id === input.id ? updated : item));
      return updated;
    });
    vi.mocked(incidentService.deleteIncident).mockImplementation(async (_userId, id) => {
      incidentsStore = incidentsStore.filter((item) => item.id !== id);
    });

    vi.mocked(overtimeService.listOvertimeEntries).mockImplementation(async () => [
      ...overtimeStore,
    ]);
    vi.mocked(overtimeService.createOvertimeEntry).mockImplementation(async (input) => {
      const created: OvertimeEntry = {
        id: `ot-${overtimeStore.length + 1}`,
        user_id: input.userId,
        duty_date: input.dutyDate,
        start_time: input.startTime ?? null,
        end_time: input.endTime ?? null,
        hours_rendered: input.hoursRendered,
        credited_hours: input.creditedHours,
        notes: input.notes ?? null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T00:00:00.000Z',
      };
      overtimeStore = [created, ...overtimeStore];
      return created;
    });
    vi.mocked(overtimeService.updateOvertimeEntry).mockImplementation(async (input) => {
      const updated: OvertimeEntry = {
        id: input.id,
        user_id: input.userId,
        duty_date: input.dutyDate,
        start_time: input.startTime ?? null,
        end_time: input.endTime ?? null,
        hours_rendered: input.hoursRendered,
        credited_hours: input.creditedHours,
        notes: input.notes ?? null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T01:00:00.000Z',
      };
      overtimeStore = overtimeStore.map((item) => (item.id === input.id ? updated : item));
      return updated;
    });
    vi.mocked(overtimeService.deleteOvertimeEntry).mockImplementation(async (_userId, id) => {
      overtimeStore = overtimeStore.filter((item) => item.id !== id);
    });

    vi.mocked(makeupService.listMakeupDutyEntries).mockImplementation(async () => [
      ...makeupStore,
    ]);
    vi.mocked(makeupService.createMakeupDutyEntry).mockImplementation(async (input) => {
      const created: MakeupDutyEntry = {
        id: `mk-${makeupStore.length + 1}`,
        user_id: input.userId,
        duty_date: input.dutyDate,
        hours_rendered: input.hoursRendered,
        notes: input.notes ?? null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T00:00:00.000Z',
      };
      makeupStore = [created, ...makeupStore];
      return created;
    });
  });

  it('blocks unconfirmed categories, logs UEA, preserves snapshot on edit, and deletes incident', async () => {
    const user = userEvent.setup();
    renderPage(<IncidentsPage />);

    await screen.findByText('No incidents recorded yet');

    // Unconfirmed category blocks logging and links to Settings
    await user.selectOptions(screen.getByLabelText('Category'), 'EA');
    expect(screen.getByRole('link', { name: 'Configure in Settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log incident' })).toBeDisabled();

    // Confirmed category UEA logs 4h and updates BalanceStrip
    await user.selectOptions(screen.getByLabelText('Category'), 'UEA');
    await user.type(screen.getByLabelText('Notes or reason (optional)'), 'Missed morning shift');
    await user.click(screen.getByRole('button', { name: 'Log incident' }));

    expect(await screen.findByText('Incident logged.')).toBeInTheDocument();
    const balanceRegion = screen.getByRole('region', { name: 'Current duty balance' });
    expect(within(balanceRegion).getByText(/4h penalties.*= 4h remaining/i)).toBeInTheDocument();

    // Editing notes preserves original calculated_hours & snapshot
    await user.click(screen.getByRole('button', { name: /edit unexcused absence/i }));
    const notesInput = screen.getByLabelText('Notes or reason (optional)');
    await user.clear(notesInput);
    await user.type(notesInput, 'Updated note');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(incidentService.updateIncident).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'inc-1',
          calculatedHours: 4,
          notes: 'Updated note',
        }),
      );
    });

    // Two-step delete updates balance back to 0h
    await user.click(screen.getByRole('button', { name: /delete unexcused absence/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('Incident deleted.')).toBeInTheDocument();
    expect(within(balanceRegion).getByText(/0h penalties.*= 0h remaining/i)).toBeInTheDocument();
  });

  it('computes overtime from start/end times with 1.5x ratio and updates balance', async () => {
    incidentsStore = [
      {
        id: 'inc-1',
        user_id: 'user-1',
        incident_date: '2026-12-16',
        incident_type: 'UEA',
        calculated_hours: 4,
        policy_snapshot: {
          policy_template_id: 'tpl-1',
          policy_name: 'Provisional Standard Policy',
          incident_type: 'UEA',
          multiplier_hours: 4,
          source: 'preset',
          snapshot_at: '2026-12-16T00:00:00.000Z',
        },
        notes: null,
        created_at: '2026-12-16T00:00:00.000Z',
        updated_at: '2026-12-16T00:00:00.000Z',
      },
    ];

    const user = userEvent.setup();
    renderPage(<OvertimePage />);

    await screen.findByText('No overtime logged yet');

    await user.type(screen.getByLabelText('Start time (optional)'), '13:00');
    await user.type(screen.getByLabelText('End time (optional)'), '15:00');

    expect(screen.getByLabelText('Total hours rendered')).toHaveValue(2);
    expect(screen.getByText(/3h/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add overtime' }));

    expect(await screen.findByText('Overtime logged.')).toBeInTheDocument();
    const balanceRegion = screen.getByRole('region', { name: 'Current duty balance' });
    expect(within(balanceRegion).getByText(/4h penalties - 3h overtime credits.*= 1h remaining/i)).toBeInTheDocument();

    // Delete overtime entry
    await user.click(screen.getByRole('button', { name: /delete overtime/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Overtime entry deleted.')).toBeInTheDocument();
  });

  it('enforces duplicate-crediting safeguard when overtime exists on same date', async () => {
    incidentsStore = [
      {
        id: 'inc-1',
        user_id: 'user-1',
        incident_date: '2026-12-15',
        incident_type: 'UEA',
        calculated_hours: 4,
        policy_snapshot: {
          policy_template_id: 'tpl-1',
          policy_name: 'Provisional Standard Policy',
          incident_type: 'UEA',
          multiplier_hours: 4,
          source: 'preset',
          snapshot_at: '2026-12-15T00:00:00.000Z',
        },
        notes: null,
        created_at: '2026-12-15T00:00:00.000Z',
        updated_at: '2026-12-15T00:00:00.000Z',
      },
    ];
    overtimeStore = [
      {
        id: 'ot-1',
        user_id: 'user-1',
        duty_date: '2026-12-17',
        start_time: null,
        end_time: null,
        hours_rendered: 1,
        credited_hours: 1.5,
        notes: null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T00:00:00.000Z',
      },
    ];

    const user = userEvent.setup();
    renderPage(<MakeupPage />);

    await screen.findByText('No make-up duties recorded yet');

    const dateInput = screen.getByLabelText('Date completed');
    await user.clear(dateInput);
    await user.type(dateInput, '2026-12-17');
    await user.type(screen.getByLabelText('Hours rendered'), '2');

    // Safeguard warning disables submit until explicitly confirmed
    expect(await screen.findByText(/duplicate-crediting check/i)).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: 'Record make-up duty' });
    expect(submitBtn).toBeDisabled();

    await user.click(
      screen.getByRole('checkbox', {
        name: /i confirm this is a separate make-up duty session/i,
      }),
    );
    expect(submitBtn).toBeEnabled();

    await user.click(submitBtn);
    expect(await screen.findByText('Completed make-up duty recorded.')).toBeInTheDocument();

    const balanceRegion = screen.getByRole('region', { name: 'Current duty balance' });
    expect(
      within(balanceRegion).getByText(
        /4h penalties - 1.5h overtime credits - 2h completed make-up = 0.5h remaining/i,
      ),
    ).toBeInTheDocument();
  });

  it('preserves historical overtime credit on edit and clears mismatched times on manual hours edit', async () => {
    overtimeStore = [
      {
        id: 'ot-1',
        user_id: 'user-1',
        duty_date: '2026-12-15',
        start_time: null,
        end_time: null,
        hours_rendered: 2,
        credited_hours: 2, // Originally logged under 1.0x ratio; current settings ratio is 1.5x
        notes: 'Original note',
        created_at: '2026-12-15T00:00:00.000Z',
        updated_at: '2026-12-15T00:00:00.000Z',
      },
    ];

    const user = userEvent.setup();
    renderPage(<OvertimePage />);

    await screen.findByText(/Original note/i);

    // Edit notes without changing hours_rendered -> preserves 2h credited_hours
    await user.click(screen.getByRole('button', { name: /edit overtime on 2026-12-15/i }));
    expect(screen.getByText(/retaining original make-up credit:/i)).toBeInTheDocument();

    const notesInput = screen.getByLabelText('Description (optional)');
    await user.clear(notesInput);
    await user.type(notesInput, 'Edited note');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(overtimeService.updateOvertimeEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'ot-1',
          hoursRendered: 2,
          creditedHours: 2,
          notes: 'Edited note',
        }),
      );
    });

    // Setting start/end times then manually overriding hours clears startTime/endTime
    const startInput = screen.getByLabelText('Start time (optional)');
    const endInput = screen.getByLabelText('End time (optional)');
    const hoursInput = screen.getByLabelText('Total hours rendered');

    await user.type(startInput, '09:00');
    await user.type(endInput, '11:00');
    expect(hoursInput).toHaveValue(2);

    await user.clear(hoursInput);
    await user.type(hoursInput, '3.5');
    expect(startInput).toHaveValue('');
    expect(endInput).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Add overtime' }));

    await waitFor(() => {
      expect(overtimeService.createOvertimeEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          startTime: null,
          endTime: null,
          hoursRendered: 3.5,
          creditedHours: 5.25,
        }),
      );
    });
  });

  it('rejects overtime and make-up entries exceeding 24 hours per shift', async () => {
    const user = userEvent.setup();
    const overtimeView = renderPage(<OvertimePage />);

    await screen.findByText('No overtime logged yet');
    await user.type(screen.getByLabelText('Total hours rendered'), '25');
    await user.click(screen.getByRole('button', { name: 'Add overtime' }));

    expect(
      await screen.findByText(/total hours rendered cannot exceed 24 hours per entry/i),
    ).toBeInTheDocument();
    expect(overtimeService.createOvertimeEntry).not.toHaveBeenCalled();

    overtimeView.unmount();
    renderPage(<MakeupPage />);

    await screen.findByText('No make-up duties recorded yet');
    await user.type(screen.getByLabelText('Hours rendered'), '25');
    await user.click(screen.getByRole('button', { name: 'Record make-up duty' }));

    expect(
      await screen.findByText(/hours rendered cannot exceed 24 hours per session/i),
    ).toBeInTheDocument();
    expect(makeupService.createMakeupDutyEntry).not.toHaveBeenCalled();
  });

  it('filters incidents by category/search, clears filter, and cancels edit with Escape', async () => {
    incidentsStore = [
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
        notes: 'Missed morning shift',
        created_at: '2026-12-10T00:00:00.000Z',
        updated_at: '2026-12-10T00:00:00.000Z',
      },
      {
        id: 'inc-2',
        user_id: 'user-1',
        incident_date: '2026-12-12',
        incident_type: 'LATE_10M',
        calculated_hours: 2,
        policy_snapshot: {
          policy_template_id: 'tpl-1',
          policy_name: 'Provisional Standard Policy',
          incident_type: 'LATE_10M',
          multiplier_hours: 2,
          source: 'preset',
          snapshot_at: '2026-12-12T00:00:00.000Z',
        },
        notes: 'Traffic delay',
        created_at: '2026-12-12T00:00:00.000Z',
        updated_at: '2026-12-12T00:00:00.000Z',
      },
    ];

    const user = userEvent.setup();
    renderPage(<IncidentsPage />);

    expect(await screen.findByText(/Missed morning shift/i)).toBeInTheDocument();
    expect(screen.getByText(/Traffic delay/i)).toBeInTheDocument();

    // Filter by category
    await user.selectOptions(screen.getByLabelText('Filter incidents by category'), 'LATE_10M');
    expect(screen.queryByText(/Missed morning shift/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Traffic delay/i)).toBeInTheDocument();

    // Combine with unmatched search -> No matching records -> Clear filter restores all
    await user.type(screen.getByLabelText('Search incidents'), 'nonexistent');
    expect(screen.getByText('No matching records')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filter' }));

    expect(screen.getByText(/Missed morning shift/i)).toBeInTheDocument();
    expect(screen.getByText(/Traffic delay/i)).toBeInTheDocument();

    // Enter edit mode and cancel with Escape inside the form
    await user.click(screen.getByRole('button', { name: /edit unexcused absence on 2026-12-10/i }));
    expect(screen.getByRole('heading', { name: 'Edit Incident' })).toBeInTheDocument();
    expect(screen.getByText('Editing')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.getByRole('heading', { name: 'Log an Incident' })).toBeInTheDocument();
    expect(screen.queryByText('Editing')).not.toBeInTheDocument();
  });
});
