-- 0001_initial_schema.sql
-- Core normalized PostgreSQL schema for DutyTrack

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Policy templates (provisional department presets)
CREATE TABLE IF NOT EXISTS public.policy_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (department_id, name)
);

-- Policy rules (make_up_hours is NULL when unconfirmed)
CREATE TABLE IF NOT EXISTS public.policy_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_template_id uuid NOT NULL REFERENCES public.policy_templates(id) ON DELETE CASCADE,
  incident_type text NOT NULL CHECK (
    incident_type IN ('EA', 'UEA', 'LATE_10M', 'LATE_1H', 'FTP', 'UT')
  ),
  make_up_hours numeric(6,2) NULL CHECK (make_up_hours IS NULL OR make_up_hours >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (policy_template_id, incident_type)
);

-- User profiles (1-to-1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  department_id uuid NULL REFERENCES public.departments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Per-user settings & custom multipliers
CREATE TABLE IF NOT EXISTS public.user_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  selected_policy_id uuid NULL REFERENCES public.policy_templates(id) ON DELETE SET NULL,
  custom_multipliers jsonb NOT NULL DEFAULT '{}'::jsonb,
  overtime_conversion_ratio numeric(6,4) NOT NULL DEFAULT 1.0000 CHECK (overtime_conversion_ratio > 0),
  semester_start date NULL,
  semester_end date NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (semester_end IS NULL OR semester_start IS NULL OR semester_end >= semester_start)
);

-- Weekly duty schedules
CREATE TABLE IF NOT EXISTS public.duty_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

-- Attendance incidents (lates, absences, FTP, undertime)
CREATE TABLE IF NOT EXISTS public.incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  incident_date date NOT NULL,
  incident_type text NOT NULL CHECK (
    incident_type IN ('EA', 'UEA', 'LATE_10M', 'LATE_1H', 'FTP', 'UT')
  ),
  calculated_hours numeric(6,2) NOT NULL CHECK (calculated_hours >= 0),
  policy_snapshot jsonb NOT NULL,
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Overtime rendered
CREATE TABLE IF NOT EXISTS public.overtime_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  duty_date date NOT NULL,
  start_time time NULL,
  end_time time NULL,
  hours_rendered numeric(6,2) NOT NULL CHECK (hours_rendered > 0),
  credited_hours numeric(6,2) NOT NULL CHECK (credited_hours >= 0),
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Completed make-up duty sessions
CREATE TABLE IF NOT EXISTS public.makeup_duty_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  duty_date date NOT NULL,
  hours_rendered numeric(6,2) NOT NULL CHECK (hours_rendered > 0),
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for user-scoped queries
CREATE INDEX IF NOT EXISTS idx_policy_templates_department_id ON public.policy_templates(department_id);
CREATE INDEX IF NOT EXISTS idx_policy_rules_template_id ON public.policy_rules(policy_template_id);
CREATE INDEX IF NOT EXISTS idx_duty_schedules_user_id ON public.duty_schedules(user_id);
CREATE INDEX IF NOT EXISTS idx_incidents_user_date ON public.incidents(user_id, incident_date DESC);
CREATE INDEX IF NOT EXISTS idx_overtime_entries_user_date ON public.overtime_entries(user_id, duty_date DESC);
CREATE INDEX IF NOT EXISTS idx_makeup_duty_entries_user_date ON public.makeup_duty_entries(user_id, duty_date DESC);

-- Automatic updated_at triggers
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_incidents_updated_at ON public.incidents;
CREATE TRIGGER trg_incidents_updated_at
  BEFORE UPDATE ON public.incidents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_overtime_entries_updated_at ON public.overtime_entries;
CREATE TRIGGER trg_overtime_entries_updated_at
  BEFORE UPDATE ON public.overtime_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_makeup_duty_entries_updated_at ON public.makeup_duty_entries;
CREATE TRIGGER trg_makeup_duty_entries_updated_at
  BEFORE UPDATE ON public.makeup_duty_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile and user_settings on auth.users sign-up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_department_id uuid := NULL;
  v_default_policy_id uuid := NULL;
  v_full_name text := '';
BEGIN
  v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''), '');

  IF NEW.raw_user_meta_data ? 'department_id'
     AND NULLIF(TRIM(NEW.raw_user_meta_data ->> 'department_id'), '') IS NOT NULL THEN
    BEGIN
      SELECT id INTO v_department_id
      FROM public.departments
      WHERE id = (NEW.raw_user_meta_data ->> 'department_id')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      v_department_id := NULL;
    END;
  END IF;

  IF v_department_id IS NOT NULL THEN
    SELECT id INTO v_default_policy_id
    FROM public.policy_templates
    WHERE department_id = v_department_id AND is_default = true
    LIMIT 1;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, department_id)
  VALUES (NEW.id, COALESCE(NEW.email, ''), v_full_name, v_department_id)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id, selected_policy_id)
  VALUES (NEW.id, v_default_policy_id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
