import { expect, test } from '@playwright/test';
import { attachGatewayBridge, signInNewClaimant } from './e2eCloudHelper';

test('US1: Welcome Page gate, authenticated logging, reload persistence, SIN block, and no local/offline UI', async ({
  page,
}) => {
  const bridge = await attachGatewayBridge(page);

  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: /Keep an audit-ready record of your job search activities/i }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: /Log Job Search Activity/i })).toHaveCount(0);
  await expect(page.getByText(/Local-Only/i)).toHaveCount(0);
  await expect(page.getByText(/Offline Mode/i)).toHaveCount(0);

  await signInNewClaimant(page, bridge, 'us1.e2e@example.ca');
  await expect(page.getByRole('heading', { name: /Log Job Search Activity/i })).toBeVisible();

  // Log a Job Application
  await page.getByLabel(/Employer \/ Organization/i).fill('Pacific Rail Corp');
  await page.getByLabel(/Position Sought/i).fill('Operations Clerk');
  await page.getByLabel(/Notes/i).fill('Applied through company portal');
  await page.getByRole('button', { name: /Save Activity/i }).click();

  await expect(page.getByText('Pacific Rail Corp — Operations Clerk')).toBeVisible();

  // Reload browser and confirm cloud persistence
  await page.reload();
  await expect(page.getByText('Pacific Rail Corp — Operations Clerk')).toBeVisible();

  // SIN privacy guardrail blocks saving
  await page.getByLabel(/Employer \/ Organization/i).fill('Test Co');
  await page.getByLabel(/Position Sought/i).fill('Analyst');
  await page.getByLabel(/Notes/i).fill('123-456-789');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByRole('alert').first()).toContainText('Social Insurance Number');
});
