import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { calculateDutyBalance, type BalanceBreakdown } from '@/domain/calculator';
import { resolveEffectivePolicy, type EffectivePolicy } from '@/domain/policy';
import { useAuth } from '@/features/auth/AuthContext';
import { useSync } from '@/features/offline/SyncContext';
import { loadRecordsCache, saveRecordsCache } from '@/lib/offlineCache';
import { listIncidents } from '@/services/incidents';
import { listMakeupDutyEntries } from '@/services/makeup';
import { listOvertimeEntries } from '@/services/overtime';
import { getUserSettings, listPolicyTemplatesWithRules } from '@/services/policies';
import type {
  Incident,
  MakeupDutyEntry,
  OvertimeEntry,
  UserSettings,
} from '@/types/database';

export interface DutyRecordsState {
  incidents: Incident[];
  overtimeEntries: OvertimeEntry[];
  makeupDutyEntries: MakeupDutyEntry[];
  userSettings: UserSettings | null;
  effectivePolicy: EffectivePolicy;
  conversionRatio: number;
  balance: BalanceBreakdown;
  isLoading: boolean;
  error: Error | null;
}

export function useDutyRecords(): DutyRecordsState {
  const { user } = useAuth();
  const { isOnline, markSynced } = useSync();
  const userId = user?.id;

  const cached = useMemo(
    () => (userId ? loadRecordsCache(userId) : null),
    [userId],
  );

  const incidentsQuery = useQuery({
    queryKey: ['incidents', userId],
    queryFn: () => listIncidents(userId!),
    enabled: Boolean(userId) && isOnline,
    initialData: cached?.incidents,
    initialDataUpdatedAt: 0,
  });

  const overtimeQuery = useQuery({
    queryKey: ['overtime', userId],
    queryFn: () => listOvertimeEntries(userId!),
    enabled: Boolean(userId) && isOnline,
    initialData: cached?.overtimeEntries,
    initialDataUpdatedAt: 0,
  });

  const makeupQuery = useQuery({
    queryKey: ['makeup', userId],
    queryFn: () => listMakeupDutyEntries(userId!),
    enabled: Boolean(userId) && isOnline,
    initialData: cached?.makeupDutyEntries,
    initialDataUpdatedAt: 0,
  });

  const templatesQuery = useQuery({
    queryKey: ['policy-templates'],
    queryFn: () => listPolicyTemplatesWithRules(),
    enabled: Boolean(userId) && isOnline,
    initialData: cached?.policyTemplates,
    initialDataUpdatedAt: 0,
  });

  const settingsQuery = useQuery({
    queryKey: ['user-settings', userId],
    queryFn: () => getUserSettings(userId!),
    enabled: Boolean(userId) && isOnline,
    initialData: cached ? cached.userSettings : undefined,
    initialDataUpdatedAt: 0,
  });

  const allQueriesFetched =
    isOnline &&
    incidentsQuery.isFetched &&
    overtimeQuery.isFetched &&
    makeupQuery.isFetched &&
    templatesQuery.isFetched &&
    settingsQuery.isFetched &&
    !incidentsQuery.isError &&
    !overtimeQuery.isError &&
    !makeupQuery.isError;

  useEffect(() => {
    if (!userId || !allQueriesFetched) return;
    const syncedAt = new Date().toISOString();
    saveRecordsCache(userId, {
      incidents: incidentsQuery.data ?? [],
      overtimeEntries: overtimeQuery.data ?? [],
      makeupDutyEntries: makeupQuery.data ?? [],
      policyTemplates: templatesQuery.data ?? [],
      userSettings: settingsQuery.data ?? null,
      lastSyncedAt: syncedAt,
    });
    markSynced(syncedAt);
  }, [
    userId,
    allQueriesFetched,
    incidentsQuery.data,
    overtimeQuery.data,
    makeupQuery.data,
    templatesQuery.data,
    settingsQuery.data,
    markSynced,
  ]);

  const activeTemplate = useMemo(() => {
    const templates = templatesQuery.data ?? [];
    if (settingsQuery.data) {
      if (!settingsQuery.data.selected_policy_id) {
        return null;
      }
      return templates.find((t) => t.id === settingsQuery.data?.selected_policy_id) ?? null;
    }
    return templates[0] ?? null;
  }, [templatesQuery.data, settingsQuery.data]);

  const effectivePolicy = useMemo(
    () =>
      resolveEffectivePolicy({
        template: activeTemplate,
        presetRules: activeTemplate?.rules ?? [],
        customMultipliers: settingsQuery.data?.custom_multipliers ?? null,
      }),
    [activeTemplate, settingsQuery.data?.custom_multipliers],
  );

  const conversionRatio = settingsQuery.data?.overtime_conversion_ratio ?? 1;

  const incidents = incidentsQuery.data ?? [];
  const overtimeEntries = overtimeQuery.data ?? [];
  const makeupDutyEntries = makeupQuery.data ?? [];

  const balance = useMemo(
    () =>
      calculateDutyBalance({
        incidents,
        overtimeEntries,
        makeupDutyEntries,
      }),
    [incidents, overtimeEntries, makeupDutyEntries],
  );

  const rawError =
    incidentsQuery.error ??
    overtimeQuery.error ??
    makeupQuery.error ??
    templatesQuery.error ??
    settingsQuery.error ??
    null;

  const error = !isOnline && cached ? null : rawError;

  return {
    incidents,
    overtimeEntries,
    makeupDutyEntries,
    userSettings: settingsQuery.data ?? null,
    effectivePolicy,
    conversionRatio,
    balance,
    isLoading:
      isOnline &&
      !cached &&
      (incidentsQuery.isLoading ||
        overtimeQuery.isLoading ||
        makeupQuery.isLoading ||
        templatesQuery.isLoading ||
        settingsQuery.isLoading),
    error: error instanceof Error ? error : error ? new Error(String(error)) : null,
  };
}
