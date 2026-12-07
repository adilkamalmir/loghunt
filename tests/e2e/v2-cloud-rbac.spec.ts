import { expect, test } from '@playwright/test';
import { hashPassword } from '../../services/identity-service/src/crypto';
import { attachGatewayBridge } from './e2eCloudHelper';

test('v2 Cloud Sync: Welcome gate, consent, mandatory email verification, RBAC admin isolation, and account deletion', async ({
  page,
}) => {
  const { harness, clearCookies } = await attachGatewayBridge(page);

  // 1. Unauthenticated visitor lands on Gov-Canada styled Welcome Page
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: /Keep an audit-ready record of your job search activities/i }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: /Log Job Search Activity/i })).toHaveCount(0);

  // 2. Open AuthModal -> verify consent is required before registration
  await page.getByRole('button', { name: 'Sign In / Create Account' }).click();
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await page.locator('#auth-register-email').fill('claimant.e2e@example.ca');
  await page.locator('#auth-register-password').fill('ClaimantStrongPass123!');
  await page.getByRole('button', { name: 'Create Cloud Account' }).click();
  await expect(page.getByRole('alert')).toContainText('Explicit privacy consent is required');

  // Accept unbundled consent & register
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create Cloud Account' }).click();
  await expect(page.getByLabel('Email Verification Token')).toBeVisible();

  // Attempt sign-in BEFORE email verification -> must be blocked
  await page.getByRole('dialog').getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.locator('#auth-signin-email').fill('claimant.e2e@example.ca');
  await page.locator('#auth-signin-password').fill('ClaimantStrongPass123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByRole('alert')).toBeVisible();

  // Complete email verification using issued token
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  const verifyMail = harness.mailer.sent
    .filter((m) => m.to === 'claimant.e2e@example.ca')
    .pop();
  expect(verifyMail).toBeDefined();
  const verifyToken = new URL(verifyMail!.actionUrl!).searchParams.get('verifyEmailToken')!;

  // Navigate directly with ?verifyEmailToken= link to verify URL prefill + activation
  await page.goto(`/?verifyEmailToken=${encodeURIComponent(verifyToken)}`);
  await expect(page.getByLabel('Email Verification Token')).toHaveValue(verifyToken);
  await page.getByRole('button', { name: 'Verify Email' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('You can now sign in');

  // Sign in after verification
  await page.locator('#auth-signin-email').fill('claimant.e2e@example.ca');
  await page.locator('#auth-signin-password').fill('ClaimantStrongPass123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();

  // 3. Log an entry in cloud mode & verify persistence across reload
  await page.getByLabel(/Employer \/ Organization/i).fill('Maple Logistics Ltd');
  await page.getByLabel(/Position Sought/i).fill('Dispatcher');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByText('Maple Logistics Ltd — Dispatcher')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();
  await expect(page.getByText('Maple Logistics Ltd — Dispatcher')).toBeVisible();

  // 4. Sign out returns immediately to Welcome Page; sign in as privacy-restricted admin
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: /Keep an audit-ready record of your job search activities/i }),
  ).toBeVisible();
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

  await page.getByRole('button', { name: 'Sign In / Create Account' }).click();
  await page.locator('#auth-signin-email').fill('admin.e2e@example.ca');
  await page.locator('#auth-signin-password').fill('AdminStrongPass123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();

  await expect(page.getByText('Admin Console')).toBeVisible();
  await expect(page.getByText('Privacy-Restricted Administrator Console')).toBeVisible();
  await page.getByRole('button', { name: 'Verify Hash Chain' }).click();
  await expect(page.getByText(/Hash chain verified intact/)).toBeVisible();
  await expect(page.getByText('Maple Logistics Ltd — Dispatcher')).toHaveCount(0);

  // 5. Sign out admin, sign back in as claimant, and permanently delete account
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  clearCookies();

  await page.getByRole('button', { name: 'Sign In / Create Account' }).click();
  await page.locator('#auth-signin-email').fill('claimant.e2e@example.ca');
  await page.locator('#auth-signin-password').fill('ClaimantStrongPass123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();

  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.getByRole('button', { name: 'Delete My Cloud Account & Data' }).click();
  await page.getByRole('button', { name: 'Yes, Permanently Delete' }).click();
  await expect(
    page.getByRole('heading', { name: /Keep an audit-ready record of your job search activities/i }),
  ).toBeVisible();

  const deletedClaimant = await harness.identityRepo.findUserByEmail('claimant.e2e@example.ca');
  expect(deletedClaimant).toBeNull();
  await expect
    .poll(async () => {
      const auditEvents = await harness.auditRepo.listAllOrdered();
      return auditEvents.some((ev) => ev.eventType === 'account.deleted');
    })
    .toBe(true);
});
