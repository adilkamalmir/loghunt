import { expect, test } from '@playwright/test';
import { attachGatewayBridge, signInNewClaimant } from './e2eCloudHelper';

test('US2: generate Service Canada audit PDF and CSV with date-range filtering', async ({
  page,
}) => {
  const bridge = await attachGatewayBridge(page);
  await page.goto('/');
  await signInNewClaimant(page, bridge, 'us2.e2e@example.ca');

  // Log one entry
  await page.getByLabel(/Employer \/ Organization/i).fill('Harbour Freight Canada');
  await page.getByLabel(/Position Sought/i).fill('Dispatch Coordinator');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByText('Harbour Freight Canada — Dispatch Coordinator')).toBeVisible();

  // Open Audit Export modal
  await page.getByRole('button', { name: /Audit Export/i }).click();
  await expect(
    page.getByRole('heading', { name: /Service Canada Audit Template Export/i }),
  ).toBeVisible();

  // Empty range blocks export
  await page.getByLabel(/Start Date/i).fill('2020-01-01');
  await page.getByLabel(/End Date/i).fill('2020-01-02');
  await page.getByRole('button', { name: /Download Audit PDF/i }).click();
  await expect(page.getByRole('alert')).toContainText('No matching job search activities');

  // Clear dates and download PDF + CSV
  await page.getByLabel(/Start Date/i).fill('');
  await page.getByLabel(/End Date/i).fill('');

  const [pdfDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Download Audit PDF/i }).click(),
  ]);
  expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/);

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Download CSV/i }).click(),
  ]);
  expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/);
});
