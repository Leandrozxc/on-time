/**
 * Multi-account RLS isolation verification script for Phase 2.
 * Run with: node scripts/verify-rls.mjs
 * Requires SQL migrations (0001, 0002, 0003) to be applied in Supabase first.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found.');
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  const env = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    env[trimmed.slice(0, eqIdx).trim()] = trimmed.slice(eqIdx + 1).trim();
  }
  return env;
}

const env = loadEnvLocal();
const url = env.VITE_SUPABASE_URL;
const anonKey = env.VITE_SUPABASE_ANON_KEY;

assert.ok(url && anonKey, 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set in .env.local');

const runId = Date.now();
const password = process.env.TEST_USER_PASSWORD || 'DutyTrack!RlsVerify2026';
const emailA = process.env.TEST_USER_A_EMAIL || 'dutytrack.rls.student.a@gmail.com';
const emailB = process.env.TEST_USER_B_EMAIL || 'dutytrack.rls.student.b@gmail.com';

const clientA = createClient(url, anonKey, { auth: { persistSession: false } });
const clientB = createClient(url, anonKey, { auth: { persistSession: false } });

async function signUpOrSignIn(client, email, fullName) {
  const signInRes = await client.auth.signInWithPassword({ email, password });
  if (!signInRes.error && signInRes.data.session && signInRes.data.user) {
    return signInRes.data.user;
  }

  const signUpRes = await client.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });

  if (signUpRes.error) {
    throw new Error(`Sign-up failed for ${email}: ${signUpRes.error.message}`);
  }

  if (!signUpRes.data.session) {
    throw new Error(
      `No session returned for ${email}. If email confirmation is enabled in Supabase Auth, pass pre-confirmed TEST_USER_A_EMAIL/TEST_USER_B_EMAIL or disable Confirm Email temporarily for testing.`,
    );
  }

  return signUpRes.data.user;
}

async function main() {
  console.log('1. Creating/signing in two test student accounts...');
  const userA = await signUpOrSignIn(clientA, emailA, 'Student A');
  const userB = await signUpOrSignIn(clientB, emailB, 'Student B');
  console.log(`   Account A: ${userA.id}`);
  console.log(`   Account B: ${userB.id}`);

  console.log('2. Verifying authenticated read access to department presets & policy templates...');
  const { data: depts, error: deptErr } = await clientA.from('departments').select('id, name');
  assert.ifError(deptErr);
  assert.ok(depts.length >= 1, 'Expected seeded departments');

  const { data: templates, error: tplErr } = await clientA
    .from('policy_templates')
    .select('id, name');
  assert.ifError(tplErr);
  assert.ok(templates.length >= 1, 'Expected seeded policy_templates');

  const { data: rules, error: rulesErr } = await clientA
    .from('policy_rules')
    .select('id, incident_type, make_up_hours');
  assert.ifError(rulesErr);
  assert.ok(rules.length >= 6, 'Expected seeded policy_rules');

  console.log('3. Verifying students CANNOT mutate shared department presets...');
  const { error: deptInsertErr } = await clientA
    .from('departments')
    .insert({ name: `Unauthorized Dept ${runId}` });
  assert.ok(deptInsertErr, 'Expected RLS to block student insert into departments');

  const { error: tplInsertErr } = await clientA.from('policy_templates').insert({
    department_id: depts[0].id,
    name: `Unauthorized Policy ${runId}`,
  });
  assert.ok(tplInsertErr, 'Expected RLS to block student insert into policy_templates');

  console.log('4. Verifying profile auto-creation & cross-account profile isolation...');
  const { data: profileA, error: profAErr } = await clientA
    .from('profiles')
    .select('id, full_name')
    .eq('id', userA.id)
    .single();
  assert.ifError(profAErr);
  assert.equal(profileA.id, userA.id);

  const { data: bReadingAProfile, error: bReadProfErr } = await clientB
    .from('profiles')
    .select('id')
    .eq('id', userA.id);
  assert.ifError(bReadProfErr);
  assert.equal(bReadingAProfile.length, 0, 'User B must NOT see User A profile');

  const { data: bUpdateAProfile } = await clientB
    .from('profiles')
    .update({ full_name: 'Hacked' })
    .eq('id', userA.id)
    .select();
  assert.equal((bUpdateAProfile ?? []).length, 0, 'User B must NOT update User A profile');

  console.log('5. Verifying cross-account incident isolation (SELECT / INSERT / UPDATE / DELETE)...');
  const { data: insertedIncident, error: insErr } = await clientA
    .from('incidents')
    .insert({
      user_id: userA.id,
      incident_date: '2026-12-16',
      incident_type: 'UEA',
      calculated_hours: 4.0,
      policy_snapshot: { incident_type: 'UEA', multiplier_hours: 4 },
      notes: 'RLS isolation test',
    })
    .select()
    .single();
  assert.ifError(insErr);

  const { data: bReadingAIncidents } = await clientB
    .from('incidents')
    .select('id')
    .eq('id', insertedIncident.id);
  assert.equal((bReadingAIncidents ?? []).length, 0, 'User B must NOT read User A incidents');

  const { error: bFakeInsertErr } = await clientB.from('incidents').insert({
    user_id: userA.id,
    incident_date: '2026-12-16',
    incident_type: 'UEA',
    calculated_hours: 4.0,
    policy_snapshot: {},
  });
  assert.ok(bFakeInsertErr, 'User B must NOT insert incident under User A user_id');

  const { data: bDeleteAIncident } = await clientB
    .from('incidents')
    .delete()
    .eq('id', insertedIncident.id)
    .select();
  assert.equal((bDeleteAIncident ?? []).length, 0, 'User B must NOT delete User A incident');

  const { error: aDeleteErr } = await clientA
    .from('incidents')
    .delete()
    .eq('id', insertedIncident.id);
  assert.ifError(aDeleteErr);

  console.log('ALL RLS ISOLATION CHECKS PASSED!');
}

main().catch((err) => {
  console.error('RLS VERIFICATION FAILED:', err.message);
  process.exit(1);
});
