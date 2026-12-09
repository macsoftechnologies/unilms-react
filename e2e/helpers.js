import { expect } from '@playwright/test';

export const CREDS = {
  tenantCode: 'VORG',
  password: 'Welcome@2026',
  superAdmin: {
    email: 'e2e.superadmin@unilms.local',
    password: 'E2ePass@2026!',
  },
  campusAdmin: {
    identifier: 'e2e.admin@vorg.edu.in',
    password: 'Welcome@2026',
  },
  hodFaculty: {
    identifier: 'hod.cse@vorg.edu.in',
    password: 'Welcome@2026',
  },
  classTeacher: {
    identifier: 'sneha.k@vorg.edu.in',
    password: 'Welcome@2026',
  },
  tpo: {
    identifier: 'tpo@vorg.edu.in',
    password: 'Welcome@2026',
  },
  student: {
    identifier: 'meera.25vt1a05b08@student.vorg.edu.in',
    password: 'Welcome@2026',
  },
  parent: {
    identifier: 'parent.25vt1a0402@gmail.com',
    password: 'Welcome@2026',
  },
};

export function attachDiagnostics(page) {
  const pageErrors = [];
  const serverErrors = [];
  const consoleErrors = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('Download the React DevTools') && !txt.includes('favicon')) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 500 && res.url().includes('/api/')) {
      serverErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  return {
    pageErrors,
    serverErrors,
    consoleErrors,
    assertClean(contextLabel = 'page') {
      expect(pageErrors, `Uncaught page errors on ${contextLabel}`).toEqual([]);
      expect(serverErrors, `5xx API errors on ${contextLabel}`).toEqual([]);
    },
  };
}

export async function loginSuperAdmin(page) {
  await page.goto('/superadmin/login');
  await page.locator('input[name="email"]').fill(CREDS.superAdmin.email);
  await page.locator('input[type="password"]').fill(CREDS.superAdmin.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/unilms\/superadmin\/dashboard/, { timeout: 20000 });
}

export async function loginOrgUser(page, identifier, password = CREDS.password) {
  await page.goto('/org/login');
  await page.locator('#org_code').fill(CREDS.tenantCode);
  await page.locator('#employee_code').fill(identifier);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/unilms\/(org|faculty)\//, { timeout: 20000 });
}

export async function loginStudent(page) {
  await page.goto('/lms/login');
  await page.locator('#orgCodeInput').fill(CREDS.tenantCode);
  await page.locator('#studentLoginForm input').nth(1).fill(CREDS.student.identifier);
  await page.locator('#studentLoginForm input[type="password"]').fill(CREDS.student.password);
  await page.locator('#studentLoginForm button[type="submit"]').click();
  await page.waitForURL(/\/unilms\/lms\/dashboard/, { timeout: 20000 });
}

export async function loginParent(page) {
  await page.goto('/parent/login');
  await page.locator('input[name="org_code"]').fill(CREDS.tenantCode);
  await page.locator('input[name="parent_identifier"]').fill(CREDS.parent.identifier);
  await page.locator('input[type="password"]').fill(CREDS.parent.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/unilms\/parent\//, { timeout: 20000 });
}

export async function assertRouteHealthy(page, routePath) {
  await page.goto(routePath);
  await page.waitForLoadState('domcontentloaded');
  await expect(page.locator('#root')).toContainText(/\S{3,}/, { timeout: 15000 });
  const bodyText = await page.locator('body').innerText();
  expect(bodyText).not.toMatch(/Something went wrong|Application Error|Cannot read properties of/i);
}

export async function clickVisibleTabs(page) {
  const tabSelectors = [
    'button[role="tab"]',
    '.tab-btn:not(a)',
    '.nav-tabs button',
    '.filter-tab:not(a)',
    '.sub-tab:not(a)',
  ];
  for (const sel of tabSelectors) {
    const tabs = page.locator(sel);
    const count = await tabs.count();
    for (let i = 0; i < Math.min(count, 8); i++) {
      const tab = tabs.nth(i);
      if (await tab.isVisible().catch(() => false)) {
        await tab.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(150);
      }
    }
  }
}
