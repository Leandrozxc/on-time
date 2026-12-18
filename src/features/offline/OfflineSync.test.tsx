import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/features/auth/AuthContext';
import { IncidentsPage } from '@/features/incidents/IncidentsPage';
import { MakeupPage } from '@/features/makeup/MakeupPage';
import { OfflineSyncSection } from '@/features/offline/OfflineSyncSection';
import { SyncProvider } from '@/features/offline/SyncContext';
import { SyncStatusBanner } from '@/features/offline/SyncStatusBanner';
import { saveRecordsCache } from '@/lib/offlineCache';
import { enqueueOfflineItem } from '@/lib/offlineQueue';
import * as incidentService from '@/services/incidents';
import * as makeupService from '@/services/makeup';
import * as overtimeService from '@/services/overtime';
import * as policyService from '@/services/policies';

vi.mock('@/services/incidents', () => ({
  listIncidents: vi.fn(),
  createIncident: vi.fn(),
  updateIncident: vi.fn(),
  deleteIncident: vi.fn(),
}));

vi.mock('@/services/overtime', () => ({
  listOvertimeEntries: vi.fn(),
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
}));

const mockUser = {
  id: 'user-offline-1',
  email: 'student@university.edu',
} as unknown as User;

function setNavigatorOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

function renderOfflineApp() {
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
        <SyncProvider>
          <MemoryRouter>
            <SyncStatusBanner />
            <IncidentsPage />
          </MemoryRouter>
        </SyncProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Offline viewing, queueing, and reconnection sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setNavigatorOnline(false);

    saveRecordsCache(mockUser.id, {
      incidents: [],
      overtimeEntries: [],
      makeupDutyEntries: [],
      policyTemplates: [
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
              id: 'r-uea',
              policy_template_id: 'tpl-1',
              incident_type: 'UEA',
              make_up_hours: 4,
              created_at: '2026-12-17T00:00:00.000Z',
            },
          ],
        },
      ],
      userSettings: {
        id: 'set-1',
        user_id: mockUser.id,
        selected_policy_id: 'tpl-1',
        custom_multipliers: {},
        overtime_conversion_ratio: 1,
        semester_start: null,
        semester_end: null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T00:00:00.000Z',
      },
      lastSyncedAt: '2026-12-17T08:00:00.000Z',
    });

    vi.mocked(incidentService.listIncidents).mockResolvedValue([]);
    vi.mocked(overtimeService.listOvertimeEntries).mockResolvedValue([]);
    vi.mocked(makeupService.listMakeupDutyEntries).mockResolvedValue([]);
    vi.mocked(policyService.listPolicyTemplatesWithRules).mockResolvedValue([]);
    vi.mocked(policyService.getUserSettings).mockResolvedValue(null);
  });

  afterEach(() => {
    setNavigatorOnline(true);
  });

  it('queues entries offline without claiming cloud save and syncs automatically on reconnect', async () => {
    vi.mocked(incidentService.createIncident).mockResolvedValue({
      id: 'queued-uuid',
      user_id: mockUser.id,
      incident_date: '2026-12-17',
      incident_type: 'UEA',
      calculated_hours: 4,
      policy_snapshot: {
        policy_template_id: 'tpl-1',
        policy_name: 'Provisional Standard Policy',
        incident_type: 'UEA',
        multiplier_hours: 4,
        source: 'preset',
        snapshot_at: '2026-12-17T00:00:00.000Z',
      },
      notes: 'Offline note',
      created_at: '2026-12-17T00:00:00.000Z',
      updated_at: '2026-12-17T00:00:00.000Z',
    });

    const user = userEvent.setup();
    renderOfflineApp();

    expect(await screen.findByText(/viewing cached records/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Notes or reason (optional)'), 'Offline note');
    await user.click(screen.getByRole('button', { name: 'Log incident' }));

    // Must truthfully inform user it is saved locally, NOT confirmed on server
    expect(await screen.findByText(/saved locally \(offline\)/i)).toBeInTheDocument();
    expect(screen.queryByText('Incident logged.')).not.toBeInTheDocument();
    expect(screen.getByText(/1 local entry\(s\) queued to sync/i)).toBeInTheDocument();
    expect(screen.getByText('Pending sync')).toBeInTheDocument();
    expect(incidentService.createIncident).not.toHaveBeenCalled();

    // Simulate reconnection
    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(incidentService.createIncident).toHaveBeenCalledWith(
        expect.objectContaining({
          id: expect.any(String),
          userId: mockUser.id,
          incidentType: 'UEA',
          calculatedHours: 4,
          notes: 'Offline note',
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByText(/queued/i)).not.toBeInTheDocument();
    });
  });

  it('preserves failed sync items and allows manual retry', async () => {
    vi.mocked(incidentService.createIncident)
      .mockRejectedValueOnce(new Error('Temporary server timeout'))
      .mockResolvedValueOnce({
        id: 'queued-uuid',
        user_id: mockUser.id,
        incident_date: '2026-12-17',
        incident_type: 'UEA',
        calculated_hours: 4,
        policy_snapshot: {
          policy_template_id: 'tpl-1',
          policy_name: 'Provisional Standard Policy',
          incident_type: 'UEA',
          multiplier_hours: 4,
          source: 'preset',
          snapshot_at: '2026-12-17T00:00:00.000Z',
        },
        notes: null,
        created_at: '2026-12-17T00:00:00.000Z',
        updated_at: '2026-12-17T00:00:00.000Z',
      });

    const user = userEvent.setup();
    renderOfflineApp();

    await user.click(screen.getByRole('button', { name: 'Log incident' }));
    expect(await screen.findByText(/saved locally \(offline\)/i)).toBeInTheDocument();

    // First reconnect attempt fails
    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event('online'));
    });

    expect(await screen.findByText(/1 queued entry\(s\) failed to sync/i)).toBeInTheDocument();

    // Manual retry succeeds
    await user.click(screen.getByRole('button', { name: 'Retry sync' }));

    await waitFor(() => {
      expect(incidentService.createIncident).toHaveBeenCalledTimes(2);
      expect(screen.queryByText(/failed to sync/i)).not.toBeInTheDocument();
    });
  });

  it('triggers duplicate-crediting check on MakeupPage when overtime is queued offline on same date', async () => {
    enqueueOfflineItem(mockUser.id, {
      kind: 'overtime',
      payload: {
        dutyDate: '2026-12-17',
        hoursRendered: 2,
        creditedHours: 2,
        notes: 'Offline OT',
      },
    });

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

    const user = userEvent.setup();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <SyncProvider>
            <MemoryRouter>
              <MakeupPage />
            </MemoryRouter>
          </SyncProvider>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    const dateInput = await screen.findByLabelText('Date completed');
    await user.clear(dateInput);
    await user.type(dateInput, '2026-12-17');

    expect(await screen.findByText(/duplicate-crediting check/i)).toBeInTheDocument();
    expect(screen.getByText(/1 overtime entry \(2h\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record make-up duty' })).toBeDisabled();
  });

  it('requires two-step confirmation before discarding a queued offline entry', async () => {
    enqueueOfflineItem(mockUser.id, {
      kind: 'incident',
      payload: {
        incidentDate: '2026-12-17',
        incidentType: 'UEA',
        calculatedHours: 4,
        policySnapshot: {
          policy_template_id: 'tpl-1',
          policy_name: 'Provisional Standard Policy',
          incident_type: 'UEA',
          multiplier_hours: 4,
          source: 'preset',
          snapshot_at: '2026-12-17T00:00:00.000Z',
        },
        notes: 'Queued offline item',
      },
    });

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

    const user = userEvent.setup();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <SyncProvider>
            <OfflineSyncSection />
          </SyncProvider>
        </AuthContext.Provider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/Incident \(UEA\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard queued incident' }));

    // Item must still be present until confirmed
    expect(screen.getByText(/Incident \(UEA\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm discard queued incident' }));

    await waitFor(() => {
      expect(screen.queryByText(/Incident \(UEA\)/i)).not.toBeInTheDocument();
    });
  });
});
