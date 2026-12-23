import type { User } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/features/auth/AuthContext';
import { PolicySettingsSection } from '@/features/policies/PolicySettingsSection';
import * as policyService from '@/services/policies';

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

const mockTemplates: policyService.PolicyTemplateWithRules[] = [
  {
    id: 'tpl-1',
    department_id: 'dept-1',
    department_name: 'General / Working Student',
    name: 'Provisional Standard Policy',
    description: 'Provisional reference template',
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
      {
        id: 'r-l1h',
        policy_template_id: 'tpl-1',
        incident_type: 'LATE_1H',
        make_up_hours: null,
        created_at: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'r-ftp',
        policy_template_id: 'tpl-1',
        incident_type: 'FTP',
        make_up_hours: null,
        created_at: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'r-ut',
        policy_template_id: 'tpl-1',
        incident_type: 'UT',
        make_up_hours: null,
        created_at: '2026-12-17T00:00:00.000Z',
      },
    ],
  },
];

function renderSection() {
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
        <PolicySettingsSection />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('PolicySettingsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(policyService.listPolicyTemplatesWithRules).mockResolvedValue(mockTemplates);
    vi.mocked(policyService.getUserSettings).mockResolvedValue({
      id: 'settings-1',
      user_id: 'user-1',
      selected_policy_id: 'tpl-1',
      custom_multipliers: {},
      overtime_conversion_ratio: 1,
      semester_start: null,
      semester_end: null,
      created_at: '2026-12-17T00:00:00.000Z',
      updated_at: '2026-12-17T00:00:00.000Z',
    });
    vi.mocked(policyService.upsertUserSettings).mockResolvedValue({
      id: 'settings-1',
      user_id: 'user-1',
      selected_policy_id: 'tpl-1',
      custom_multipliers: { EA: 1.5 },
      overtime_conversion_ratio: 1.5,
      semester_start: null,
      semester_end: null,
      created_at: '2026-12-17T00:00:00.000Z',
      updated_at: '2026-12-17T00:00:00.000Z',
    });
    vi.mocked(policyService.recalculateUserIncidents).mockResolvedValue({
      totalCount: 2,
      updatedCount: 2,
      skippedCount: 0,
      skippedCategories: [],
    });
  });

  it('displays preset and unconfirmed badges cleanly', async () => {
    renderSection();

    expect(await screen.findByText('Preset: 4h')).toBeInTheDocument();
    expect(screen.getByText('Preset: 2h')).toBeInTheDocument();
    expect(screen.getAllByText('Unconfirmed', { selector: 'span' })).toHaveLength(4);
  });

  it('saves custom multiplier and overtime conversion ratio', async () => {
    const user = userEvent.setup();
    renderSection();

    const eaInput = await screen.findByLabelText('Excused Absence (EA) custom hours');
    await user.type(eaInput, '1.5');

    const ratioInput = screen.getByLabelText('Overtime conversion ratio');
    await user.clear(ratioInput);
    await user.type(ratioInput, '1.5');

    await user.click(screen.getByRole('button', { name: 'Save policy settings' }));

    await waitFor(() => {
      expect(policyService.upsertUserSettings).toHaveBeenCalledWith({
        userId: 'user-1',
        selectedPolicyId: 'tpl-1',
        customMultipliers: { EA: 1.5 },
        overtimeConversionRatio: 1.5,
        semesterStart: null,
        semesterEnd: null,
      });
    });

    expect(
      await screen.findByText(/previously recorded incidents retain their original/i),
    ).toBeInTheDocument();
  });

  it('requires explicit confirmation before recalculating existing incidents', async () => {
    const user = userEvent.setup();
    renderSection();

    await screen.findByText('Preset: 4h');

    await user.click(screen.getByRole('button', { name: /advanced: recalculate past records/i }));
    await user.click(screen.getByRole('button', { name: 'Recalculate Existing Incidents' }));
    expect(policyService.recalculateUserIncidents).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirm Recalculate' }));

    await waitFor(() => {
      expect(policyService.recalculateUserIncidents).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/recalculated 2 of 2 incident\(s\)/i)).toBeInTheDocument();
  });

  it('switches department presets without wiping unsaved edits and supports custom-only', async () => {
    vi.mocked(policyService.listPolicyTemplatesWithRules).mockResolvedValueOnce([
      ...mockTemplates,
      {
        id: 'tpl-2',
        department_id: 'dept-2',
        department_name: 'Library',
        name: 'Library Standard Policy',
        description: null,
        is_default: true,
        created_at: '2026-12-17T00:00:00.000Z',
        rules: [
          {
            id: 'r2-uea',
            policy_template_id: 'tpl-2',
            incident_type: 'UEA',
            make_up_hours: 6,
            created_at: '2026-12-17T00:00:00.000Z',
          },
        ],
      },
    ]);

    const user = userEvent.setup();
    renderSection();

    const eaInput = await screen.findByLabelText('Excused Absence (EA) custom hours');
    await user.type(eaInput, '3');

    const presetSelect = screen.getByLabelText('Department preset');
    await user.selectOptions(presetSelect, 'tpl-2');
    expect(presetSelect).toHaveValue('tpl-2');
    expect(eaInput).toHaveValue(3);
    expect(screen.getByText('Preset: 6h')).toBeInTheDocument();

    await user.selectOptions(presetSelect, '');
    expect(presetSelect).toHaveValue('');
    expect(eaInput).toHaveValue(3);
  });

  it('rejects out-of-range multipliers and conversion ratio', async () => {
    const user = userEvent.setup();
    renderSection();

    const eaInput = await screen.findByLabelText('Excused Absence (EA) custom hours');
    await user.type(eaInput, '150');
    await user.click(screen.getByRole('button', { name: 'Save policy settings' }));

    expect(
      await screen.findByText(/multiplier for "excused absence" must be between 0 and 100 hours/i),
    ).toBeInTheDocument();
    expect(policyService.upsertUserSettings).not.toHaveBeenCalled();

    await user.clear(eaInput);
    const ratioInput = screen.getByLabelText('Overtime conversion ratio');
    await user.clear(ratioInput);
    await user.type(ratioInput, '12');
    await user.click(screen.getByRole('button', { name: 'Save policy settings' }));

    expect(
      await screen.findByText(/overtime conversion ratio must be between 0\.01 and 10/i),
    ).toBeInTheDocument();
    expect(policyService.upsertUserSettings).not.toHaveBeenCalled();
  });

  it('disables recalculation while unsaved changes exist and re-enables after saving', async () => {
    const user = userEvent.setup();
    renderSection();

    const eaInput = await screen.findByLabelText('Excused Absence (EA) custom hours');
    await user.click(screen.getByRole('button', { name: /advanced: recalculate past records/i }));
    const recalcBtn = screen.getByRole('button', { name: 'Recalculate Existing Incidents' });
    expect(recalcBtn).toBeEnabled();

    await user.type(eaInput, '1.5');
    expect(recalcBtn).toBeDisabled();
    expect(
      screen.getByText(/save your policy changes first before recalculating existing incidents/i),
    ).toBeInTheDocument();

    const ratioInput = screen.getByLabelText('Overtime conversion ratio');
    await user.clear(ratioInput);
    await user.type(ratioInput, '1.5');

    await user.click(screen.getByRole('button', { name: 'Save policy settings' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Recalculate Existing Incidents' })).toBeEnabled();
    });
  });
});
