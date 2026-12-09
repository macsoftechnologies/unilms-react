import { test, expect } from '@playwright/test';
import { attachDiagnostics, loginSuperAdmin, assertRouteHealthy, clickVisibleTabs } from './helpers';

test.describe('02. Super Admin Complete Portal Flow', () => {
  test('All Super Admin pages, tabs, search, and org/plan modals work', async ({ page }) => {
    const diag = attachDiagnostics(page);
    await loginSuperAdmin(page);

    const routes = [
      '/unilms/superadmin/dashboard',
      '/unilms/superadmin/organizations',
      '/unilms/superadmin/plans',
      '/unilms/superadmin/payments',
      '/unilms/superadmin/expiring',
      '/unilms/superadmin/creators',
      '/unilms/superadmin/courses',
      '/unilms/superadmin/settings',
      '/unilms/superadmin/activity_logs',
      '/unilms/superadmin/users',
    ];

    for (const r of routes) {
      await assertRouteHealthy(page, r);
      await clickVisibleTabs(page);
    }

    // Check Organizations page search & View Organization button
    await page.goto('/unilms/superadmin/organizations');
    await expect(page.locator('body')).toContainText(/VORG|VOrganization/i);
    const searchInput = page.locator('input[placeholder*="Search" i]').first();
    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.fill('VORG');
      await expect(page.locator('body')).toContainText(/VORG/i);
    }

    // Check Create Organization form inputs & checkboxes
    await page.goto('/unilms/superadmin/org_form');
    await expect(page.locator('input[name="cms_enabled"]')).toBeVisible();
    await expect(page.locator('input[name="lms_enabled"]')).toBeVisible();
    await expect(page.locator('text=Enable LMS & Classroom Engine')).toBeVisible();
    await page.locator('input[name="lms_enabled"]').uncheck();
    await expect(page.locator('input[name="lms_enabled"]')).not.toBeChecked();
    await page.locator('input[name="lms_enabled"]').check();
    await expect(page.locator('input[name="lms_enabled"]')).toBeChecked();

    // Check View Organization for VORG by clicking its View link
    await page.goto('/unilms/superadmin/organizations');
    const viewOrgLink = page.locator('a[href*="view_organization"]').first();
    if (await viewOrgLink.isVisible().catch(() => false)) {
      await viewOrgLink.click();
      await page.waitForURL(/view_organization/, { timeout: 15000 });
      await expect(page.locator('body')).toContainText(/Organization|Plan|Status|Modules/i);
    }

    diag.assertClean('Super Admin Portal');
  });
});
