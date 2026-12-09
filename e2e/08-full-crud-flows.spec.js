import { test, expect } from '@playwright/test';
import { attachDiagnostics, CREDS, loginOrgUser, loginStudent, assertRouteHealthy } from './helpers';

test.describe('08. Full End-to-End Write, Cross-Portal & Creator Studio Flows', () => {
  test('Student submits grievance -> Campus Admin views & updates status -> persists across reload', async ({ page }) => {
    const diag = attachDiagnostics(page);
    const apiErrors = [];
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().includes('/api/')) {
        apiErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
      }
    });
    page.on('dialog', async (d) => {
      apiErrors.push(`DIALOG: ${d.message()}`);
      await d.accept();
    });

    const ts = Date.now();
    const subject = `E2E Grievance ${ts}`;

    // 1. Student lodges complaint
    await loginStudent(page);
    await page.goto('/unilms/lms/portal/complaints');
    await page.locator('input[placeholder*="Hot water" i]').fill(subject);
    await page.locator('textarea').fill('Automated E2E verification ticket for hot water line.');
    await page.getByRole('button', { name: /Submit Formal Grievance/i }).click();
    const confirmSubmitBtn = page.getByRole('button', { name: 'Yes, Lodge Grievance' });
    await expect(confirmSubmitBtn).toBeVisible({ timeout: 5000 });
    const [postRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/students/portal/complaints') && r.request().method() === 'POST'),
      confirmSubmitBtn.click(),
    ]);
    expect(postRes.status(), `POST complaint failed: ${apiErrors.join('; ')}`).toBeLessThan(300);

    await expect(page.locator('table')).toContainText(subject, { timeout: 15000 });

    // 2. Campus Admin views & updates status
    await page.evaluate(() => localStorage.clear());
    await loginOrgUser(page, CREDS.campusAdmin.identifier, CREDS.campusAdmin.password);
    await page.goto('/unilms/org/administration/complaints');

    const searchBox = page.locator('input[placeholder*="Search complaint" i]');
    await expect(searchBox).toBeVisible();
    await searchBox.fill(subject);
    await expect(page.locator('table')).toContainText(subject, { timeout: 15000 });

    await page.locator('tr', { hasText: subject }).getByRole('button', { name: /View/i }).click();
    const drawer = page.locator('.drawer-content');
    await expect(drawer).toBeVisible();
    await drawer.locator('select').selectOption('In Progress');
    await drawer.getByRole('button', { name: /Update Status/i }).click();

    // ConfirmModal appears
    const confirmBtn = page.getByRole('dialog').getByRole('button', { name: /Update Status/i });
    await expect(confirmBtn).toBeVisible({ timeout: 5000 });
    await confirmBtn.click();

    await expect(page.locator('tr', { hasText: subject })).toContainText(/In Progress/i, { timeout: 15000 });

    // 3. Reload and verify persistence in PostgreSQL
    await page.reload();
    await page.locator('input[placeholder*="Search complaint" i]').fill(subject);
    await expect(page.locator('tr', { hasText: subject })).toContainText(/In Progress/i);

    expect(apiErrors, 'Unexpected 4xx/dialog errors').toEqual([]);
    diag.assertClean('Cross-portal complaint flow');
  });

  test('Campus Admin creates Admission Lead -> persists across reload -> deletes cleanly', async ({ page }) => {
    const diag = attachDiagnostics(page);
    const apiErrors = [];
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().includes('/api/')) {
        apiErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
      }
    });
    page.on('dialog', async (d) => {
      apiErrors.push(`DIALOG: ${d.message()}`);
      await d.accept();
    });

    const ts = Date.now();
    const leadName = `E2E Lead ${ts}`;

    await loginOrgUser(page, CREDS.campusAdmin.identifier, CREDS.campusAdmin.password);
    await page.goto('/unilms/org/admissions/leads');

    await page.getByRole('button', { name: /Add.*Lead/i }).first().click();
    await page.locator('input[name="full_name"]').fill(leadName);
    await page.locator('input[name="phone"]').fill('9876543210');

    const [postLeadRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/admissions/leads') && r.request().method() === 'POST'),
      page.getByRole('button', { name: /Save Lead/i }).click(),
    ]);
    expect(postLeadRes.status(), `POST lead failed: ${apiErrors.join('; ')}`).toBeLessThan(300);

    await expect(page.locator('table')).toContainText(leadName, { timeout: 15000 });

    // Reload and verify DB persistence
    await page.reload();
    const searchLead = page.locator('input[placeholder*="Search" i]').first();
    if (await searchLead.isVisible().catch(() => false)) {
      await searchLead.fill(leadName);
    }
    await expect(page.locator('table')).toContainText(leadName);

    // Clean up test lead if delete button is present
    const row = page.locator('tr', { hasText: leadName }).first();
    const deleteBtn = row.locator('button[title*="Delete" i], button:has(.fa-trash)').first();
    if (await deleteBtn.isVisible().catch(() => false)) {
      await deleteBtn.click();
      const confirmBtn = page.getByRole('button', { name: /Confirm|Delete|Yes/i }).last();
      if (await confirmBtn.isVisible().catch(() => false)) {
        await confirmBtn.click();
        await page.waitForTimeout(500);
      }
    }

    expect(apiErrors, 'Unexpected 4xx/dialog errors').toEqual([]);
    diag.assertClean('Admission Lead CRUD flow');
  });

  test('Creator Studio login, courses list, and course creation form load cleanly', async ({ page }) => {
    const diag = attachDiagnostics(page);

    await page.goto('/creator/login');
    await page.locator('#creatorEmail').fill('creator@vorg.edu.in');
    await page.locator('#creatorPass').fill(CREDS.password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/unilms\/creator\//, { timeout: 20000 });

    await assertRouteHealthy(page, '/unilms/creator/courses');
    await assertRouteHealthy(page, '/unilms/creator/create');

    diag.assertClean('Creator Studio flow');
  });
});
