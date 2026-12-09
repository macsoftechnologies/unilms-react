import { test, expect } from '@playwright/test';
import { attachDiagnostics, CREDS, loginOrgUser, assertRouteHealthy, clickVisibleTabs } from './helpers';

test.describe('04. Faculty, HOD & Class Teacher Portal Flow', () => {
  test('HOD & Faculty workbench pages, persona switcher, tabs, and modals work', async ({ page }) => {
    const diag = attachDiagnostics(page);
    await loginOrgUser(page, CREDS.hodFaculty.identifier, CREDS.hodFaculty.password);

    const facultyRoutes = [
      '/unilms/faculty/dashboard',
      '/unilms/faculty/subjects',
      '/unilms/faculty/attendance',
      '/unilms/faculty/assignments',
      '/unilms/faculty/materials',
      '/unilms/faculty/marks',
      '/unilms/faculty/timetable',
      '/unilms/faculty/po_setup',
      '/unilms/faculty/co_po_matrix',
      '/unilms/faculty/attainment',
      '/unilms/faculty/leaves',
      '/unilms/org/internships/faculty_mentorship',
    ];

    for (const r of facultyRoutes) {
      await assertRouteHealthy(page, r);
      await clickVisibleTabs(page);
    }

    // Test Assignments modal open
    await page.goto('/unilms/faculty/assignments');
    const createAssignBtn = page.getByRole('button', { name: /create|new assignment|add/i }).first();
    if (await createAssignBtn.isVisible().catch(() => false)) {
      await createAssignBtn.click();
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
    }

    // Test Materials modal open
    await page.goto('/unilms/faculty/materials');
    const createMatBtn = page.getByRole('button', { name: /add|upload|create|new/i }).first();
    if (await createMatBtn.isVisible().catch(() => false)) {
      await createMatBtn.click();
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
    }

    diag.assertClean('Faculty/HOD Portal');
  });

  test('Class Teacher Monitor & Attendance flow works', async ({ page }) => {
    const diag = attachDiagnostics(page);
    await loginOrgUser(page, CREDS.classTeacher.identifier, CREDS.classTeacher.password);

    await assertRouteHealthy(page, '/unilms/faculty/dashboard');
    await assertRouteHealthy(page, '/unilms/faculty/class_teacher_monitor');
    await clickVisibleTabs(page);

    diag.assertClean('Class Teacher Portal');
  });
});
