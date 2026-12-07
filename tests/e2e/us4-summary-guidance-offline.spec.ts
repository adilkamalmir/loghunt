import { expect, test } from '@playwright/test';
import { attachGatewayBridge, signInNewClaimant } from './e2eCloudHelper';

test('US4: Welcome Page, EI guide & disclaimers, 360px mobile layout, and cloud connectivity error', async ({
  page,
  context,
}) => {
  const bridge = await attachGatewayBridge(page);
  await page.goto('/');

  // Open EI Guide from Welcome Page & verify key content and disclaimers
  await page.getByRole('button', { name: /EI Guide/i }).click();
  await expect(
    page.getByRole('heading', { name: /Service Canada EI Job Search Record-Keeping Guide/i }),
  ).toBeVisible();
  await expect(page.getByRole('dialog').getByText(/not affiliated with Service Canada/i)).toBeVisible();
  await expect(page.getByText(/Keep records for 6 years/i)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /Close/i }).click();

  // Sign in and log an activity
  await signInNewClaimant(page, bridge, 'us4.e2e@example.ca');
  await page.getByLabel(/Employer \/ Organization/i).fill('Metro Health');
  await page.getByLabel(/Position Sought/i).fill('Intake Clerk');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByText('Metro Health — Intake Clerk')).toBeVisible();

  // Check zero horizontal overflow at current viewport (covers 360px in mobile project)
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);

  // Simulate network loss and verify cloud connectivity warning (no Offline Mode) + form preservation
  await context.setOffline(true);
  await page.route('**/api/v1/entries', (route) => route.abort('internetdisconnected'));
  await expect(page.getByText(/Connection Lost:/i)).toBeVisible();
  await expect(page.getByText(/Offline Mode/i)).toHaveCount(0);

  await page.getByLabel(/Employer \/ Organization/i).fill('Unsaved Employer');
  await page.getByLabel(/Position Sought/i).fill('Technician');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByRole('alert')).toContainText('Unable to reach Cloud Sync');
  await expect(page.getByLabel(/Employer \/ Organization/i)).toHaveValue('Unsaved Employer');

  await page.unroute('**/api/v1/entries');
  await context.setOffline(false);
});
