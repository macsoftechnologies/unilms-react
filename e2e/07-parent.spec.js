import { test, expect } from '@playwright/test';
import { attachDiagnostics, loginParent, assertRouteHealthy, clickVisibleTabs } from './helpers';

test.describe('07. Parent Portal Complete Flow', () => {
  test('All Parent Portal pages, tabs, and student metrics load cleanly', async ({ page }) => {
    const diag = attachDiagnostics(page);
    await loginParent(page);

    const parentRoutes = [
      '/unilms/parent/dashboard',
      '/unilms/parent/attendance',
      '/unilms/parent/fees',
      '/unilms/parent/marks',
      '/unilms/parent/homework',
      '/unilms/parent/timetable',
    ];

    for (const r of parentRoutes) {
      await assertRouteHealthy(page, r);
      await clickVisibleTabs(page);
    }

    diag.assertClean('Parent Portal');
  });
});
