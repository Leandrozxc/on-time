-- 0002_rls_policies.sql
-- Strict Row Level Security policies for DutyTrack

-- Enable RLS on all tables
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duty_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.overtime_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.makeup_duty_entries ENABLE ROW LEVEL SECURITY;

-- Shared department presets & policy templates: read-only for authenticated users
DROP POLICY IF EXISTS "departments_select_authenticated" ON public.departments;
CREATE POLICY "departments_select_authenticated"
  ON public.departments
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "policy_templates_select_authenticated" ON public.policy_templates;
CREATE POLICY "policy_templates_select_authenticated"
  ON public.policy_templates
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "policy_rules_select_authenticated" ON public.policy_rules;
CREATE POLICY "policy_rules_select_authenticated"
  ON public.policy_rules
  FOR SELECT
  TO authenticated
  USING (true);

-- Profiles: strict owner isolation via auth.uid() = id
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own"
  ON public.profiles FOR DELETE TO authenticated
  USING (auth.uid() = id);

-- User settings: strict owner isolation via auth.uid() = user_id
DROP POLICY IF EXISTS "user_settings_select_own" ON public.user_settings;
CREATE POLICY "user_settings_select_own"
  ON public.user_settings FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_settings_insert_own" ON public.user_settings;
CREATE POLICY "user_settings_insert_own"
  ON public.user_settings FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_settings_update_own" ON public.user_settings;
CREATE POLICY "user_settings_update_own"
  ON public.user_settings FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_settings_delete_own" ON public.user_settings;
CREATE POLICY "user_settings_delete_own"
  ON public.user_settings FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Duty schedules: strict owner isolation via auth.uid() = user_id
DROP POLICY IF EXISTS "duty_schedules_select_own" ON public.duty_schedules;
CREATE POLICY "duty_schedules_select_own"
  ON public.duty_schedules FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "duty_schedules_insert_own" ON public.duty_schedules;
CREATE POLICY "duty_schedules_insert_own"
  ON public.duty_schedules FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "duty_schedules_update_own" ON public.duty_schedules;
CREATE POLICY "duty_schedules_update_own"
  ON public.duty_schedules FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "duty_schedules_delete_own" ON public.duty_schedules;
CREATE POLICY "duty_schedules_delete_own"
  ON public.duty_schedules FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Incidents: strict owner isolation via auth.uid() = user_id
DROP POLICY IF EXISTS "incidents_select_own" ON public.incidents;
CREATE POLICY "incidents_select_own"
  ON public.incidents FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "incidents_insert_own" ON public.incidents;
CREATE POLICY "incidents_insert_own"
  ON public.incidents FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "incidents_update_own" ON public.incidents;
CREATE POLICY "incidents_update_own"
  ON public.incidents FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "incidents_delete_own" ON public.incidents;
CREATE POLICY "incidents_delete_own"
  ON public.incidents FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Overtime entries: strict owner isolation via auth.uid() = user_id
DROP POLICY IF EXISTS "overtime_entries_select_own" ON public.overtime_entries;
CREATE POLICY "overtime_entries_select_own"
  ON public.overtime_entries FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "overtime_entries_insert_own" ON public.overtime_entries;
CREATE POLICY "overtime_entries_insert_own"
  ON public.overtime_entries FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "overtime_entries_update_own" ON public.overtime_entries;
CREATE POLICY "overtime_entries_update_own"
  ON public.overtime_entries FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "overtime_entries_delete_own" ON public.overtime_entries;
CREATE POLICY "overtime_entries_delete_own"
  ON public.overtime_entries FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Make-up duty entries: strict owner isolation via auth.uid() = user_id
DROP POLICY IF EXISTS "makeup_duty_entries_select_own" ON public.makeup_duty_entries;
CREATE POLICY "makeup_duty_entries_select_own"
  ON public.makeup_duty_entries FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "makeup_duty_entries_insert_own" ON public.makeup_duty_entries;
CREATE POLICY "makeup_duty_entries_insert_own"
  ON public.makeup_duty_entries FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "makeup_duty_entries_update_own" ON public.makeup_duty_entries;
CREATE POLICY "makeup_duty_entries_update_own"
  ON public.makeup_duty_entries FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "makeup_duty_entries_delete_own" ON public.makeup_duty_entries;
CREATE POLICY "makeup_duty_entries_delete_own"
  ON public.makeup_duty_entries FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
