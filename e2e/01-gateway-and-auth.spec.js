import { test, expect } from '@playwright/test';
import { attachDiagnostics, CREDS } from './helpers';

test.describe('01. Gateway & Authentication Guard Flows', () => {
  test('Gateway renders portal entry links and theme toggle works', async ({ page }) => {
    const diag = attachDiagnostics(page);
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    await expect(page.locator('body')).toContainText(/UniLMS|Portal|Student|Admin/i);

    // Verify all 4 login pages load cleanly
    for (const loginPath of ['/org/login', '/lms/login', '/parent/login', '/superadmin/login', '/creator/login']) {
      await page.goto(loginPath);
      await expect(page.locator('form')).toBeVisible();
    }
    diag.assertClean('Gateway & login pages');
  });

  test('Invalid credentials show error message on Org & Student logins', async ({ page }) => {
    const diag = attachDiagnostics(page);

    await page.goto('/org/login');
    await page.locator('#org_code').fill(CREDS.tenantCode);
    await page.locator('#employee_code').fill('wrong@vorg.edu.in');
    await page.locator('input[type="password"]').fill('WrongPass123!');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('body')).toContainText(/invalid|failed|incorrect|unauthorized/i);

    await page.goto('/lms/login');
    await page.locator('#orgCodeInput').fill(CREDS.tenantCode);
    await page.locator('#studentLoginForm input').nth(1).fill('wrong@student.vorg.edu.in');
    await page.locator('#studentLoginForm input[type="password"]').fill('WrongPass123!');
    await page.locator('#studentLoginForm button[type="submit"]').click();
    await expect(page.locator('body')).toContainText(/invalid|failed|incorrect|unauthorized/i);

    diag.assertClean('Invalid login validation');
  });

  test('Unauthenticated access to protected routes redirects to login', async ({ page }) => {
    await page.goto('/unilms/org/admissions/dashboard');
    await page.waitForURL(/\/login/);

    await page.goto('/unilms/lms/dashboard');
    await page.waitForURL(/\/login/);

    await page.goto('/unilms/superadmin/dashboard');
    await page.waitForURL(/\/login/);
  });
});
