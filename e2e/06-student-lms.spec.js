import { test, expect } from '@playwright/test';
import { attachDiagnostics, loginStudent, assertRouteHealthy, clickVisibleTabs } from './helpers';

test.describe('06. Student Portal & LMS Cloud Complete Flow', () => {
  test('All Student Portal sidebar routes, tabs, and Next-Gen LMS Cloud pages work', async ({ page }) => {
    const diag = attachDiagnostics(page);
    await loginStudent(page);

    const studentRoutes = [
      '/unilms/lms/dashboard',
      '/unilms/lms/timetable',
      '/unilms/lms/attendance',
      '/unilms/lms/assignments',
      '/unilms/lms/assessments',
      '/unilms/lms/materials',
      '/unilms/lms/obe',
      '/unilms/lms/internships',
      '/unilms/lms/placements',
      '/unilms/lms/fees',
      '/unilms/lms/portal/self_service',
      '/unilms/lms/portal/certificate_requests',
      '/unilms/lms/portal/exam_applications',
      '/unilms/lms/portal/leaves',
      '/unilms/lms/portal/diary',
      '/unilms/lms/portal/hostel',
      '/unilms/lms/portal/transport',
      '/unilms/lms/portal/complaints',
      '/unilms/lms/portal/feedback',
      '/unilms/lms/portal/grade_card',
      // Next-Gen LMS Cloud
      '/unilms/lms/learn',
      '/unilms/lms/career',
      '/unilms/lms/career/resume',
      '/unilms/lms/career/portfolio',
    ];

    for (const r of studentRoutes) {
      await assertRouteHealthy(page, r);
      await clickVisibleTabs(page);
    }

    // Check Career Hub & Resume inputs
    await page.goto('/unilms/lms/career/resume');
    await expect(page.locator('body')).toContainText(/Resume/i);

    diag.assertClean('Student & LMS Portal');
  });
});
