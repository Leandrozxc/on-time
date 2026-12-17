-- 0003_seed_department_presets.sql
-- Idempotent provisional department presets and policy templates.
-- Multipliers with NULL are unconfirmed and require student configuration before use.

INSERT INTO public.departments (name)
VALUES
  ('General / Working Student'),
  ('Library'),
  ('Registrar''s Office'),
  ('IT / Computer Laboratory'),
  ('Administrative Office')
ON CONFLICT (name) DO NOTHING;

-- Create a default provisional policy template per department
INSERT INTO public.policy_templates (department_id, name, description, is_default)
SELECT
  d.id,
  'Provisional Standard Policy',
  'Provisional reference template (not an official department policy). Unconfirmed categories require student configuration.',
  true
FROM public.departments d
ON CONFLICT (department_id, name) DO NOTHING;

-- Seed the 6 incident policy rules per template
-- UEA = 4.00 hours, LATE_10M = 2.00 hours; EA, LATE_1H, FTP, UT = NULL (unconfirmed)
INSERT INTO public.policy_rules (policy_template_id, incident_type, make_up_hours)
SELECT
  pt.id,
  r.incident_type,
  r.make_up_hours
FROM public.policy_templates pt
CROSS JOIN (
  VALUES
    ('EA', NULL::numeric(6,2)),
    ('UEA', 4.00::numeric(6,2)),
    ('LATE_10M', 2.00::numeric(6,2)),
    ('LATE_1H', NULL::numeric(6,2)),
    ('FTP', NULL::numeric(6,2)),
    ('UT', NULL::numeric(6,2))
) AS r(incident_type, make_up_hours)
ON CONFLICT (policy_template_id, incident_type) DO NOTHING;
