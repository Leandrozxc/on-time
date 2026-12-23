import { expect, test } from '@playwright/test';

const TEST_EMAIL = process.env.E2E_EMAIL || 'dutytrack.rls.student.a@gmail.com';
const TEST_PASSWORD = process.env.E2E_PASSWORD || 'DutyTrack!RlsVerify2026';

test.describe('DutyTrack E2E (360px Mobile Viewport)', () => {
  test('redirects unauthenticated root to /login without horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in to On-Time' })).toBeVisible();

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(360);
  });

  test('serves valid PWA manifest, icons, and service worker', async ({ request }) => {
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as { name?: string; display?: string };
    expect(manifest.name).toBe('On-Time');
    expect(manifest.display).toBe('standalone');

    expect((await request.get('/icons/icon-192.png')).status()).toBe(200);
    expect((await request.get('/icons/icon-512.png')).status()).toBe(200);
    expect((await request.get('/sw.js')).status()).toBe(200);
  });

  test('authenticates, navigates all mobile views cleanly, and signs out', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(TEST_EMAIL);
    await page.getByLabel('Password', { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Hours you still owe' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );

    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });

    await mobileNav.getByRole('link', { name: 'Calendar' }).click();
    await expect(page.getByRole('heading', { name: 'Calendar', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );

    await mobileNav.getByRole('link', { name: 'Log' }).click();
    await expect(page.getByRole('heading', { name: 'Make-Up Duties', exact: true })).toBeVisible();

    await page.getByRole('navigation', { name: 'Log entry type' }).getByRole('link', { name: /extra duty/i }).click();
    await expect(page.getByRole('heading', { name: 'Overtime', exact: true })).toBeVisible();

    await page.getByRole('navigation', { name: 'Log entry type' }).getByRole('link', { name: /lates/i }).click();
    await expect(page.getByRole('heading', { name: 'Incidents', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );

    await mobileNav.getByRole('link', { name: 'Estimate' }).click();
    await expect(page.getByRole('heading', { name: 'Estimate', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );

    // Mobile top header Settings link
    await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Student Profile' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Policy & Calculation Rules' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
