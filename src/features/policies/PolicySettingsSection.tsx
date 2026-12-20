import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, Info, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { formatHours } from '@/domain/hours';
import {
  INCIDENT_CATEGORY_META,
  INCIDENT_TYPE_LIST,
  resolveEffectivePolicy,
} from '@/domain/policy';
import { useAuth } from '@/features/auth/AuthContext';
import { useSync } from '@/features/offline/SyncContext';
import {
  getUserSettings,
  listPolicyTemplatesWithRules,
  recalculateUserIncidents,
  upsertUserSettings,
  type RecalculateUserIncidentsResult,
} from '@/services/policies';
import type { IncidentType } from '@/types/database';

type CustomMultiplierInputs = Record<IncidentType, string>;

const EMPTY_MULTIPLIER_INPUTS: CustomMultiplierInputs = {
  EA: '',
  UEA: '',
  LATE_10M: '',
  LATE_1H: '',
  FTP: '',
  UT: '',
};

function parseCustomMultiplierInputs(
  inputs: CustomMultiplierInputs,
): Partial<Record<IncidentType, number | null>> {
  const result: Partial<Record<IncidentType, number | null>> = {};
  for (const type of INCIDENT_TYPE_LIST) {
    const raw = inputs[type].trim();
    if (raw === '') continue;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      result[type] = parsed;
    }
  }
  return result;
}

export function PolicySettingsSection() {
  const { user } = useAuth();
  const { isOnline } = useSync();
  const queryClient = useQueryClient();

  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('');
  const [multiplierInputs, setMultiplierInputs] =
    useState<CustomMultiplierInputs>(EMPTY_MULTIPLIER_INPUTS);
  const [conversionRatioInput, setConversionRatioInput] = useState<string>('1');
  const [semesterStart, setSemesterStart] = useState<string>('');
  const [semesterEnd, setSemesterEnd] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [confirmRecalculate, setConfirmRecalculate] = useState(false);
  const [recalcResult, setRecalcResult] = useState<RecalculateUserIncidentsResult | null>(null);

  const hydratedSettingsRef = useRef<unknown>(undefined);
  const hydratedEmptyRef = useRef(false);
  const [initialDefaultPolicyId, setInitialDefaultPolicyId] = useState<string>('');

  const templatesQuery = useQuery({
    queryKey: ['policy-templates'],
    queryFn: () => listPolicyTemplatesWithRules(),
    enabled: Boolean(user?.id),
  });

  const settingsQuery = useQuery({
    queryKey: ['user-settings', user?.id],
    queryFn: () => getUserSettings(user!.id),
    enabled: Boolean(user?.id),
  });

  useEffect(() => {
    const templates = templatesQuery.data ?? [];
    const settings = settingsQuery.data;

    if (settings === undefined) {
      return;
    }

    if (settings === null) {
      if (!hydratedEmptyRef.current && templates.length > 0) {
        const defaultId = templates[0].id;
        setSelectedPolicyId(defaultId);
        setInitialDefaultPolicyId(defaultId);
        hydratedEmptyRef.current = true;
      }
      return;
    }

    if (hydratedSettingsRef.current === settings) {
      return;
    }
    hydratedSettingsRef.current = settings;

    setSelectedPolicyId(settings.selected_policy_id ?? '');
    const nextInputs: CustomMultiplierInputs = { ...EMPTY_MULTIPLIER_INPUTS };
    for (const type of INCIDENT_TYPE_LIST) {
      const val = settings.custom_multipliers?.[type];
      nextInputs[type] = typeof val === 'number' && Number.isFinite(val) ? String(val) : '';
    }
    setMultiplierInputs(nextInputs);
    setConversionRatioInput(String(settings.overtime_conversion_ratio ?? 1));
    setSemesterStart(settings.semester_start ?? '');
    setSemesterEnd(settings.semester_end ?? '');
  }, [settingsQuery.data, templatesQuery.data]);

  const activeTemplate = useMemo(() => {
    const templates = templatesQuery.data ?? [];
    return templates.find((t) => t.id === selectedPolicyId) ?? null;
  }, [templatesQuery.data, selectedPolicyId]);

  const parsedCustomMultipliers = useMemo(
    () => parseCustomMultiplierInputs(multiplierInputs),
    [multiplierInputs],
  );

  const isDirty = useMemo(() => {
    const settings = settingsQuery.data;
    if (settings === undefined) return false;

    const baselinePolicyId = settings ? (settings.selected_policy_id ?? '') : initialDefaultPolicyId;
    if (selectedPolicyId !== baselinePolicyId) return true;

    for (const type of INCIDENT_TYPE_LIST) {
      const raw = multiplierInputs[type].trim();
      const savedVal = settings?.custom_multipliers?.[type];
      const hasSaved = typeof savedVal === 'number' && Number.isFinite(savedVal);
      if (raw === '' && !hasSaved) continue;
      if (raw === '' || !hasSaved) return true;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed !== savedVal) return true;
    }

    const savedRatio = settings?.overtime_conversion_ratio ?? 1;
    const parsedRatioVal = Number(conversionRatioInput);
    if (!Number.isFinite(parsedRatioVal) || parsedRatioVal !== savedRatio) return true;

    if (semesterStart !== (settings?.semester_start ?? '')) return true;
    if (semesterEnd !== (settings?.semester_end ?? '')) return true;

    return false;
  }, [
    settingsQuery.data,
    initialDefaultPolicyId,
    selectedPolicyId,
    multiplierInputs,
    conversionRatioInput,
    semesterStart,
    semesterEnd,
  ]);

  const effectivePolicy = useMemo(
    () =>
      resolveEffectivePolicy({
        template: activeTemplate,
        presetRules: activeTemplate?.rules ?? [],
        customMultipliers: parsedCustomMultipliers,
      }),
    [activeTemplate, parsedCustomMultipliers],
  );

  const saveMutation = useMutation({
    mutationFn: () => {
      const ratio = Number(conversionRatioInput);
      return upsertUserSettings({
        userId: user!.id,
        selectedPolicyId: selectedPolicyId || null,
        customMultipliers: parsedCustomMultipliers,
        overtimeConversionRatio: ratio,
        semesterStart: semesterStart || null,
        semesterEnd: semesterEnd || null,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['user-settings', user?.id], updated);
      setSaveSuccess(true);
    },
  });

  const recalcMutation = useMutation({
    mutationFn: () => recalculateUserIncidents(user!.id, effectivePolicy),
    onSuccess: (result) => {
      setRecalcResult(result);
      setConfirmRecalculate(false);
      void queryClient.invalidateQueries({ queryKey: ['incidents', user?.id] });
    },
  });

  if (!user) {
    return null;
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    setSaveSuccess(false);

    for (const type of INCIDENT_TYPE_LIST) {
      const raw = multiplierInputs[type].trim();
      if (raw !== '') {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
          setValidationError(
            `Multiplier for "${INCIDENT_CATEGORY_META[type].shortLabel}" must be between 0 and 100 hours.`,
          );
          return;
        }
      }
    }

    const ratio = Number(conversionRatioInput);
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 10) {
      setValidationError('Overtime conversion ratio must be between 0.01 and 10.');
      return;
    }

    if (semesterStart && semesterEnd && semesterEnd < semesterStart) {
      setValidationError('Semester end date must be on or after semester start date.');
      return;
    }

    saveMutation.mutate();
  }

  const queryError = templatesQuery.error ?? settingsQuery.error;
  const parsedRatio = Number(conversionRatioInput);
  const ratioPreview =
    Number.isFinite(parsedRatio) && parsedRatio > 0 ? formatHours(parsedRatio) : '—';

  return (
    <Card
      role="region"
      aria-labelledby="policy-settings-heading"
      className="p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="policy-settings-heading"
                className="text-base font-semibold tracking-tight text-foreground"
              >
                Policy &amp; Calculation Rules
              </h2>
              {isDirty ? <Badge variant="warning">Unsaved changes</Badge> : null}
            </div>
            <p className="text-xs text-muted-foreground">
              Set your semester dates, overtime conversion, and incident hour rules
            </p>
          </div>
        </div>
      </div>

      <Alert variant="info" className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          Department presets are provisional reference templates, not officially verified policies.
          Categories marked <strong>Unconfirmed</strong> require a configured multiplier before
          logging or calculating penalties.
        </p>
      </Alert>

      {queryError ? (
        <Alert variant="destructive">
          {queryError instanceof Error
            ? queryError.message
            : 'Unable to load policy presets and settings.'}
        </Alert>
      ) : null}

      {validationError ? <Alert variant="destructive">{validationError}</Alert> : null}

      {saveMutation.error ? (
        <Alert variant="destructive">
          {saveMutation.error instanceof Error
            ? saveMutation.error.message
            : 'Unable to save policy settings.'}
        </Alert>
      ) : null}

      {saveSuccess ? (
        <Alert variant="success">
          Policy settings saved. Previously recorded incidents retain their original calculated
          values.
        </Alert>
      ) : null}

      {templatesQuery.isLoading || settingsQuery.isLoading ? (
        <div className="space-y-4">
          <span className="sr-only">Loading policy configuration...</span>
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="space-y-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            ))}
          </div>
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6" noValidate>
          {/* Everyday settings: semester dates & conversion ratio */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">
              Semester &amp; Overtime Conversion
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="semester-start">Semester start (optional)</Label>
                <Input
                  id="semester-start"
                  type="date"
                  value={semesterStart}
                  onChange={(e) => {
                    setSaveSuccess(false);
                    setSemesterStart(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="semester-end">Semester end (optional)</Label>
                <Input
                  id="semester-end"
                  type="date"
                  value={semesterEnd}
                  onChange={(e) => {
                    setSaveSuccess(false);
                    setSemesterEnd(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="overtime-conversion-ratio">Overtime conversion ratio</Label>
                <Input
                  id="overtime-conversion-ratio"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="10"
                  step="0.05"
                  value={conversionRatioInput}
                  onChange={(e) => {
                    setSaveSuccess(false);
                    setConversionRatioInput(e.target.value);
                  }}
                />
                <p className="text-xs text-muted-foreground tabular-nums">
                  1h overtime = {ratioPreview}h make-up credit
                </p>
              </div>
            </div>
          </div>

          <Separator />

          {/* Policy template & incident multipliers */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="policy-template-select">Department preset</Label>
              <Select
                id="policy-template-select"
                value={selectedPolicyId}
                onChange={(e) => {
                  setSelectedPolicyId(e.target.value);
                  setSaveSuccess(false);
                }}
              >
                <option value="">No preset (custom only)</option>
                {(templatesQuery.data ?? []).map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.department_name ? `${tpl.department_name} — ${tpl.name}` : tpl.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Incident Multipliers (Hours)
                </h3>
                <span className="text-xs text-muted-foreground">Leave blank to use preset</span>
              </div>

              <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                {INCIDENT_TYPE_LIST.map((type) => {
                  const meta = INCIDENT_CATEGORY_META[type];
                  const effective = effectivePolicy.rules[type];

                  return (
                    <div
                      key={type}
                      className="flex flex-col gap-2.5 bg-surface p-3.5 transition-colors duration-150 hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Label htmlFor={`multiplier-${type}`} className="text-sm font-medium">
                            {meta.label}
                          </Label>
                          {effective.source === 'custom' ? (
                            <Badge variant="default">
                              Custom: {formatHours(effective.multiplierHours!)}h
                            </Badge>
                          ) : effective.source === 'preset' ? (
                            <Badge variant="secondary">
                              Preset: {formatHours(effective.multiplierHours!)}h
                            </Badge>
                          ) : (
                            <Badge variant="warning">Unconfirmed</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {effective.presetHours !== null
                            ? `Preset default: ${formatHours(effective.presetHours)} hours`
                            : 'Preset default: Unconfirmed'}
                        </p>
                      </div>

                      <div className="w-full sm:w-32 shrink-0">
                        <Input
                          id={`multiplier-${type}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          max="100"
                          step="0.25"
                          placeholder={
                            effective.presetHours !== null
                              ? formatHours(effective.presetHours)
                              : 'Set hours'
                          }
                          value={multiplierInputs[type]}
                          onChange={(e) => {
                            setSaveSuccess(false);
                            setMultiplierInputs((prev) => ({
                              ...prev,
                              [type]: e.target.value,
                            }));
                          }}
                          aria-label={`${meta.label} custom hours`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {!isOnline ? (
            <p className="text-xs text-muted-foreground">
              You are offline. Reconnect to save changes.
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={!isOnline || saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save policy settings'}
            </Button>
          </div>
        </form>
      )}

      {/* Advanced / Rare Action */}
      <div className="rounded-lg border border-border bg-surface-subtle p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Recalculate Existing Incidents
              </h3>
              <Badge variant="outline">Advanced</Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Policy changes apply only to future incidents by default. Use this only if you want
              to overwrite past incident snapshots using your current multipliers above.
            </p>
          </div>
        </div>

        {recalcMutation.error ? (
          <Alert variant="destructive">
            {recalcMutation.error instanceof Error
              ? recalcMutation.error.message
              : 'Recalculation failed.'}
          </Alert>
        ) : null}

        {recalcResult ? (
          <Alert variant="success">
            {recalcResult.totalCount === 0
              ? 'No existing incidents found to recalculate.'
              : `Recalculated ${recalcResult.updatedCount} of ${recalcResult.totalCount} incident(s).` +
                (recalcResult.skippedCount > 0
                  ? ` Skipped ${recalcResult.skippedCount} with unconfirmed multipliers (${recalcResult.skippedCategories.join(', ')}).`
                  : '')}
          </Alert>
        ) : null}

        {isDirty ? (
          <p className="text-xs text-muted-foreground">
            Save your policy changes first before recalculating existing incidents.
          </p>
        ) : null}

        {confirmRecalculate && !isDirty ? (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-destructive-border bg-destructive-surface p-1.5 animate-fade-in">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={recalcMutation.isPending}
              onClick={() => recalcMutation.mutate()}
            >
              <RefreshCw
                className={`h-4 w-4 ${recalcMutation.isPending ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{recalcMutation.isPending ? 'Recalculating...' : 'Confirm Recalculate'}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={recalcMutation.isPending}
              onClick={() => setConfirmRecalculate(false)}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isOnline || isDirty}
              onClick={() => {
                setRecalcResult(null);
                setConfirmRecalculate(true);
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Recalculate Existing Incidents</span>
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
