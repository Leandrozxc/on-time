-- 0004_table_grants.sql
-- Explicit least-privilege PostgreSQL grants for DutyTrack tables.
-- Required because tables created via SQL Editor do not automatically grant access to `authenticated`.

GRANT USAGE ON SCHEMA public TO authenticated;

-- Revoke any implicit public/anon privileges on DutyTrack tables
REVOKE ALL ON
  public.departments,
  public.policy_templates,
  public.policy_rules,
  public.profiles,
  public.user_settings,
  public.duty_schedules,
  public.incidents,
  public.overtime_entries,
  public.makeup_duty_entries
FROM PUBLIC, anon;

-- Shared reference presets: read-only (SELECT) for authenticated students
REVOKE ALL ON
  public.departments,
  public.policy_templates,
  public.policy_rules
FROM authenticated;

GRANT SELECT ON
  public.departments,
  public.policy_templates,
  public.policy_rules
TO authenticated;

-- Student-owned tables: CRUD granted to authenticated role (row isolation enforced by RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.user_settings,
  public.duty_schedules,
  public.incidents,
  public.overtime_entries,
  public.makeup_duty_entries
TO authenticated;
