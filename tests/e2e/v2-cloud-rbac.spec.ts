import { expect, test, type Page } from '@playwright/test';
import { hashPassword } from '../../services/identity-service/src/crypto';
import { createCloudTestHarness } from '../integration/cloudHarness';

async function attachGatewayBridge(page: Page) {
  const harness = await createCloudTestHarness();
  const cookies = new Map<string, string>();

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers: Record<string, string> = {};
    const authHeader = req.headers()['authorization'];
    if (authHeader) {
      headers['authorization'] = authHeader;
    }
    const contentType = req.headers()['content-type'];
    if (contentType) {
      headers['content-type'] = contentType;
    }
    if (cookies.size > 0) {
      headers['cookie'] = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }

    const res = await harness.gatewayApp.inject({
      method: req.method(),
      url: `${url.pathname}${url.search}`,
      headers,
      payload: req.postData() ?? undefined,
    });

    const setCookieHeader = res.headers['set-cookie'];
    const cookieList = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : setCookieHeader
        ? [setCookieHeader]
        : [];
    for (const raw of cookieList) {
      const [pair] = raw.split(';');
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (val === '' || raw.includes('Max-Age=0')) {
          cookies.delete(name);
        } else {
          cookies.set(name, val);
        }
      }
    }

    const responseHeaders: Record<string, string> = {};
    if (typeof res.headers['content-type'] === 'string') {
      responseHeaders['content-type'] = res.headers['content-type'];
    }
    await route.fulfill({
      status: res.statusCode,
      headers: responseHeaders,
      body: res.body,
    });
  });

  return { harness, clearCookies: () => cookies.clear() };
}

test('v2 Cloud Sync: consent gate, signup/verify/login, local-to-cloud migration, admin RBAC isolation, and account deletion', async ({
  page,
}) => {
  const { harness, clearCookies } = await attachGatewayBridge(page);

  // 1. Local-first logging before opting into Cloud Sync
  await page.goto('/');
  await expect(page.getByText('Local-Only & Private')).toBeVisible();

  await page.getByLabel(/Employer \/ Organization/i).fill('Maple Logistics Ltd');
  await page.getByLabel(/Position Sought/i).fill('Dispatcher');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByText('Maple Logistics Ltd — Dispatcher')).toBeVisible();

  // 2. Open Cloud Sync modal -> verify consent is required before registration
  await page.getByRole('button', { name: 'Cloud Sync' }).click();
  await page.getByRole('button', { name: 'Create Account' }).click();
  await page.locator('#auth-register-email').fill('claimant.e2e@example.ca');
  await page.locator('#auth-register-password').fill('ClaimantStrongPass123!');
  await page.getByRole('button', { name: 'Create Cloud Account' }).click();
  await expect(page.getByRole('alert')).toContainText('Explicit privacy consent is required');

  // Accept unbundled consent & register
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create Cloud Account' }).click();
  await expect(page.getByLabel('Email Verification Token')).toBeVisible();

  const verifyMail = harness.mailer.sent
    .filter((m) => m.to === 'claimant.e2e@example.ca')
    .pop();
  expect(verifyMail).toBeDefined();
  const verifyToken = new URL(verifyMail!.actionUrl!).searchParams.get('verifyEmailToken')!;
  await page.getByLabel('Email Verification Token').fill(verifyToken);
  await page.getByRole('button', { name: 'Verify Email' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('You can now sign in');

  // Sign in
  await page.locator('#auth-signin-email').fill('claimant.e2e@example.ca');
  await page.locator('#auth-signin-password').fill('ClaimantStrongPass123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();

  // 3. Migrate local entry to cloud & verify persistence across reload
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Migrate Local Entries to Cloud' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('1 added');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByText('Maple Logistics Ltd — Dispatcher')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();
  await expect(page.getByText('Maple Logistics Ltd — Dispatcher')).toBeVisible();

  // 4. Sign out claimant and sign in as privacy-restricted admin
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(page.getByText('Local-Only & Private')).toBeVisible();
  clearCookies();

  const adminPasswordHash = await hashPassword('AdminStrongPass123!');
  await harness.identityRepo.createUser({
    id: crypto.randomUUID(),
    email: 'admin.e2e@example.ca',
    emailVerified: true,
    passwordHash: adminPasswordHash,
    googleSub: null,
    roles: ['admin'],
    status: 'active',
  });

  await page.getByRole('button', { name: 'Cloud Sync' }).click();
  await page.locator('#auth-signin-email').fill('admin.e2e@example.ca');
  await page.locator('#auth-signin-password').fill('AdminStrongPass123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();

  await expect(page.getByText('Admin Console')).toBeVisible();
  await expect(page.getByText('Privacy-Restricted Administrator Console')).toBeVisible();
  await page.getByRole('button', { name: 'Verify Hash Chain' }).click();
  await expect(page.getByText(/Hash chain verified intact/)).toBeVisible();
  // Claimant entries must not be visible in Admin Console
  await expect(page.getByText('Maple Logistics Ltd — Dispatcher')).toHaveCount(0);

  // Sign out admin, sign back in as claimant, and permanently delete account
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  clearCookies();

  await page.getByRole('button', { name: 'Cloud Sync' }).click();
  await page.locator('#auth-signin-email').fill('claimant.e2e@example.ca');
  await page.locator('#auth-signin-password').fill('ClaimantStrongPass123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();

  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Delete My Cloud Account & Data' }).click();
  await page.getByRole('button', { name: 'Yes, Permanently Delete' }).click();
  await expect(page.getByText('Local-Only & Private')).toBeVisible();

  const deletedClaimant = await harness.identityRepo.findUserByEmail('claimant.e2e@example.ca');
  expect(deletedClaimant).toBeNull();
  await expect
    .poll(async () => {
      const auditEvents = await harness.auditRepo.listAllOrdered();
      return auditEvents.some((ev) => ev.eventType === 'account.deleted');
    })
    .toBe(true);
});
