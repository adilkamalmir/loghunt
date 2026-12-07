import { expect, test } from '@playwright/test';
import { attachGatewayBridge } from './e2eCloudHelper';

test('Email Confirmation Forwarding: enable alias, auto-log complete forward, and review/confirm staged draft', async ({
  page,
}) => {
  const { harness } = await attachGatewayBridge(page);
  const claimant = await harness.registerAndLoginClaimant('e2e.forward@example.ca');

  // Sign in via UI
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign In / Create Account' }).click();
  await page.locator('#auth-signin-email').fill('e2e.forward@example.ca');
  await page.locator('#auth-signin-password').fill('StrongPassword123!');
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByRole('heading', { name: /Log Job Search Activity/i })).toBeVisible();

  // Open Account Drawer and enable forwarding alias
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Enable Forwarding Address' }).click();
  const aliasInput = page.getByLabel('Your LogHunt forwarding address');
  await expect(aliasInput).toBeVisible();
  const forwardingAddress = await aliasInput.inputValue();
  const aliasToken = forwardingAddress.split('+')[1].split('@')[0];

  // Send an incomplete inbound forward so it stages a draft
  const inboundRes = await harness.gatewayApp.inject({
    method: 'POST',
    url: '/api/v1/inbound/email',
    headers: {
      'content-type': 'application/json',
      'x-loghunt-inbound-secret': harness.inboundSecret,
    },
    payload: JSON.stringify({
      recipientAlias: aliasToken,
      senderEmail: 'e2e.forward@example.ca',
      spfPass: true,
      dkimPass: true,
      subject: 'Application received',
      receivedAt: '2026-12-06T12:00:00Z',
      textBody: 'Company: Civic Works\nThank you for applying.',
    }),
  });
  expect(inboundRes.statusCode).toBe(202);

  // Reload to view staged draft, complete missing position, and confirm
  await page.reload();
  await expect(page.getByText(/Forwarded Emails Needing Review \(1\)/i)).toBeVisible();
  await page.getByRole('button', { name: 'Review & Save' }).click();
  await page.getByLabel('Position *').fill('Policy Analyst');
  await page.getByRole('button', { name: 'Confirm & Save Entry' }).click();

  await expect(page.getByText(/Forwarded Emails Needing Review/i)).toHaveCount(0);
  await expect(page.getByText('Civic Works')).toBeVisible();
  await expect(page.getByText('Policy Analyst')).toBeVisible();

  expect(claimant.user.roles).toContain('claimant');
});
