import type { PolicyTemplateWithRules } from '@/services/policies';
import type {
  Incident,
  MakeupDutyEntry,
  OvertimeEntry,
  UserSettings,
} from '@/types/database';

export interface CachedDutyRecords {
  incidents: Incident[];
  overtimeEntries: OvertimeEntry[];
  makeupDutyEntries: MakeupDutyEntry[];
  policyTemplates: PolicyTemplateWithRules[];
  userSettings: UserSettings | null;
  lastSyncedAt: string;
}

const CACHE_KEY_PREFIX = 'dutytrack:cache:';

function cacheKey(userId: string): string {
  return `${CACHE_KEY_PREFIX}${userId}`;
}

export function saveRecordsCache(userId: string, snapshot: CachedDutyRecords): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or private-browsing failures
  }
}

export function loadRecordsCache(userId: string): CachedDutyRecords | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDutyRecords>;
    if (!Array.isArray(parsed.incidents)) return null;
    return {
      incidents: parsed.incidents,
      overtimeEntries: Array.isArray(parsed.overtimeEntries) ? parsed.overtimeEntries : [],
      makeupDutyEntries: Array.isArray(parsed.makeupDutyEntries)
        ? parsed.makeupDutyEntries
        : [],
      policyTemplates: Array.isArray(parsed.policyTemplates) ? parsed.policyTemplates : [],
      userSettings: parsed.userSettings ?? null,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : '',
    };
  } catch {
    return null;
  }
}

export function clearRecordsCache(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(cacheKey(userId));
  } catch {
    // Ignore storage errors
  }
}
