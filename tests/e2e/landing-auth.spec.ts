import { expect, test } from '@playwright/test';
import { attachGatewayBridge } from './e2eCloudHelper';

test('Landing page with source code link, no magic link, email verification, and password change', async ({
  page,
}) => {
  const { harness } = await attachGatewayBridge(page);

  await page.goto('/');

  // Welcome page renders Gov-Canada-style header, disclaimer, and working source code link
  await expect(
    page.getByRole('heading', { name: /Keep an audit-ready record of your job search activities/i }),
  ).toBeVisible();
  const sourceLink = page.getByRole('link', { name: /View Source Code/i });
  await expect(sourceLink).toHaveAttribute('href', 'https://github.com/adilkamalmir/loghunt');

  // Open AuthModal and verify Magic Link option is removed
  await page.getByRole('button', { name: 'Sign In / Create Account' }).click();
  await expect(page.getByRole('button', { name: /Magic Link/i })).toHaveCount(0);

  // Create account -> stays pending until email verification
  const email = 'landing-e2e@example.ca';
  const initialPassword = 'InitialStrongPass123!';
  const newPassword = 'UpdatedStrongPass456!';

  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await page.locator('#auth-register-email').fill(email);
  await page.locator('#auth-register-password').fill(initialPassword);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create Cloud Account' }).click();
  await expect(page.getByLabel('Email Verification Token')).toBeVisible();

  // Attempt sign-in before verification -> denied
  await page.getByRole('dialog').getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.locator('#auth-signin-email').fill(email);
  await page.locator('#auth-signin-password').fill(initialPassword);
  await page.getByRole('button', { name: /Sign In with Email/i }).click();
  await expect(page.getByRole('alert')).toContainText(/verify your email/i);
  await expect(page.getByRole('button', { name: 'Resend Verification Email' })).toBeVisible();

  // Verify email via issued token
  const verifyMail = harness.mailer.sent.filter((m) => m.to === email).pop();
  expect(verifyMail?.actionUrl).toBeTruthy();
  const verifyToken = new URL(verifyMail!.actionUrl!).searchParams.get('verifyEmailToken')!;
  await page.goto(`/?verifyEmailToken=${encodeURIComponent(verifyToken)}`);
  await page.getByRole('button', { name: 'Verify Email' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('You can now sign in');

  // Sign in with verified account
  await page.locator('#auth-signin-email').fill(email);
  await page.locator('#auth-signin-password').fill(initialPassword);
  await page.getByRole('button', { name: /Sign In with Email/i }).click();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();

  // Change password in AccountDrawer
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.locator('#account-current-password').fill(initialPassword);
  await page.locator('#account-new-password').fill(newPassword);
  await page.locator('#account-confirm-new-password').fill(newPassword);
  await page.getByRole('button', { name: 'Update Password' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText(
    'Password updated successfully.',
  );

  // Sign out and verify old password fails while new password succeeds
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await page.getByRole('button', { name: 'Sign In / Create Account' }).click();
  await page.locator('#auth-signin-email').fill(email);
  await page.locator('#auth-signin-password').fill(initialPassword);
  await page.getByRole('button', { name: /Sign In with Email/i }).click();
  await expect(page.getByRole('alert')).toContainText(/Invalid email or password/i);

  await page.locator('#auth-signin-password').fill(newPassword);
  await page.getByRole('button', { name: /Sign In with Email/i }).click();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();
});
