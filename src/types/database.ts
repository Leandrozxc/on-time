export type IncidentType = 'EA' | 'UEA' | 'LATE_10M' | 'LATE_1H' | 'FTP' | 'UT';

export interface Department {
  id: string;
  name: string;
  created_at: string;
}

export interface PolicyTemplate {
  id: string;
  department_id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  created_at: string;
}

export interface PolicyRule {
  id: string;
  policy_template_id: string;
  incident_type: IncidentType;
  make_up_hours: number | null;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  department_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  selected_policy_id: string | null;
  custom_multipliers: Partial<Record<IncidentType, number | null>>;
  overtime_conversion_ratio: number;
  semester_start: string | null;
  semester_end: string | null;
  created_at: string;
  updated_at: string;
}

export interface DutySchedule {
  id: string;
  user_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  created_at: string;
}

export interface PolicySnapshot {
  policy_template_id: string | null;
  policy_name: string;
  incident_type: IncidentType;
  multiplier_hours: number;
  source: 'preset' | 'custom';
  snapshot_at: string;
}

export interface Incident {
  id: string;
  user_id: string;
  incident_date: string;
  incident_type: IncidentType;
  calculated_hours: number;
  policy_snapshot: PolicySnapshot;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OvertimeEntry {
  id: string;
  user_id: string;
  duty_date: string;
  start_time: string | null;
  end_time: string | null;
  hours_rendered: number;
  credited_hours: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MakeupDutyEntry {
  id: string;
  user_id: string;
  duty_date: string;
  hours_rendered: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
