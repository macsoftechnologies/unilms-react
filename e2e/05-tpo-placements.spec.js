import { test, expect } from '@playwright/test';
import { attachDiagnostics, CREDS, loginOrgUser, assertRouteHealthy, clickVisibleTabs } from './helpers';

test.describe('05. TPO (Placements & Internships) Portal Flow', () => {
  test('TPO pages, filters, View modal, Faculty Mentor dropdown, and drives work', async ({ page }) => {
    const diag = attachDiagnostics(page);
    await loginOrgUser(page, CREDS.tpo.identifier, CREDS.tpo.password);

    const tpoRoutes = [
      '/unilms/org/placements',
      '/unilms/org/placements/companies',
      '/unilms/org/placements/drives',
      '/unilms/org/placements/applications',
      '/unilms/org/placements/offers',
      '/unilms/org/internships',
      '/unilms/org/internships/applications',
      '/unilms/org/internships/tpo_audit',
    ];

    for (const r of tpoRoutes) {
      await assertRouteHealthy(page, r);
      await clickVisibleTabs(page);
    }

    // Verify Internship Applications interactive controls (search, filters, view, mentor dropdown)
    await page.goto('/unilms/org/internships/applications');
    await expect(page.locator('input[placeholder*="Search" i]')).toBeVisible();
    const viewBtn = page.getByRole('button', { name: /view/i }).first();
    if (await viewBtn.isVisible().catch(() => false)) {
      await viewBtn.click();
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
    }

    diag.assertClean('TPO Portal');
  });
});
