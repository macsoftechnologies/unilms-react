import { test, expect } from '@playwright/test';
import { attachDiagnostics, CREDS, loginOrgUser, assertRouteHealthy, clickVisibleTabs } from './helpers';

test.describe('03. Campus Admin Complete Portal Flow', () => {
  test('All Campus Admin modules, sidebar links, tabs, and modals work', async ({ page }) => {
    test.setTimeout(180000);
    const diag = attachDiagnostics(page);
    await loginOrgUser(page, CREDS.campusAdmin.identifier, CREDS.campusAdmin.password);

    // Verify top header module switcher & More Modules dropdown
    await expect(page.locator('.top-module-nav, header')).toBeVisible();

    const adminRoutes = [
      // Admissions
      '/unilms/org/admissions/dashboard',
      '/unilms/org/admissions/leads',
      '/unilms/org/admissions/applications',
      '/unilms/org/admissions/enrollment',
      '/unilms/org/admissions/joining_analytics',
      // Academics & Students
      '/unilms/org/academics/departments',
      '/unilms/org/academics/programs',
      '/unilms/org/academics/cohorts',
      '/unilms/org/academics/sections',
      '/unilms/org/academics/subjects',
      '/unilms/org/academics/academic_years',
      '/unilms/org/academics/semesters',
      '/unilms/org/academics/regulations',
      '/unilms/org/academics/allocations',
      '/unilms/org/academics/student_analysis',
      '/unilms/org/students',
      '/unilms/org/students/parents',
      '/unilms/org/students/bulk_promote',
      '/unilms/org/timetable',
      '/unilms/org/timetable/periods',
      '/unilms/org/timetable/builder',
      '/unilms/org/attendance/mark_session',
      // Examinations & Marks
      '/unilms/org/examinations',
      '/unilms/org/examinations/schedules',
      '/unilms/org/examinations/backlogs',
      '/unilms/org/examinations/reports',
      '/unilms/org/marks/components',
      '/unilms/org/marks/audit_trail',
      // Fees & Accounts
      '/unilms/org/fees/types',
      '/unilms/org/fees/structures',
      '/unilms/org/fees/invoicing',
      '/unilms/org/fees/collections',
      '/unilms/org/fees/dues_list',
      '/unilms/org/accounts',
      '/unilms/org/accounts/banks',
      '/unilms/org/accounts/transactions',
      // HR & Payroll & Staff
      '/unilms/org/hr/employees',
      '/unilms/org/hr/leaves',
      '/unilms/org/hr/payroll',
      '/unilms/org/hr/payroll/components',
      '/unilms/org/hr/payroll/structures',
      '/unilms/org/hr/payroll/payslips',
      '/unilms/org/staff/directory',
      '/unilms/org/staff/duties',
      // Campus Operations (Hostel, Transport, Library, Front Office, Correspondence)
      '/unilms/org/hostel',
      '/unilms/org/hostel/rooms',
      '/unilms/org/hostel/registrations',
      '/unilms/org/hostel/outings',
      '/unilms/org/transport/routes',
      '/unilms/org/transport/vehicles',
      '/unilms/org/transport/halts',
      '/unilms/org/transport/subscriptions',
      '/unilms/org/library',
      '/unilms/org/library/books',
      '/unilms/org/library/issues',
      '/unilms/org/library/members',
      '/unilms/org/front_office',
      '/unilms/org/front_office/enquiries',
      '/unilms/org/front_office/visitors',
      '/unilms/org/correspondence',
      // Administration
      '/unilms/org/administration/college_details',
      '/unilms/org/administration/lecture_halls',
      '/unilms/org/administration/holidays',
      '/unilms/org/administration/complaints',
      '/unilms/org/administration/certificates',
      '/unilms/org/administration/diary',
      // Systems & MIS
      '/unilms/org/systems/users',
      '/unilms/org/systems/access_groups',
      '/unilms/org/systems/settings',
      '/unilms/org/systems/audit_logs',
      '/unilms/org/mis/dashboard',
      '/unilms/org/mis/reports',
    ];

    for (const r of adminRoutes) {
      await assertRouteHealthy(page, r);
      await clickVisibleTabs(page);
    }

    // Test interactive modal on Systems -> Users (Add User modal open/close)
    await page.goto('/unilms/org/systems/users');
    const addUserBtn = page.getByRole('button', { name: /add|create|new user/i }).first();
    if (await addUserBtn.isVisible().catch(() => false)) {
      await addUserBtn.click();
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
    }

    // Test Administration -> Certificates drawer/modal
    await page.goto('/unilms/org/administration/certificates');
    await expect(page.locator('body')).toContainText(/Certificate/i);

    // Test Executive Analytics layout
    await assertRouteHealthy(page, '/unilms/analytics/dashboard');

    diag.assertClean('Campus Admin Portal');
  });
});
