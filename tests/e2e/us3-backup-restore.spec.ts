import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { attachGatewayBridge, signInNewClaimant } from './e2eCloudHelper';

test('US3: download backup, clear all data, restore backup, and idempotent merge', async ({
  page,
}) => {
  const bridge = await attachGatewayBridge(page);
  await page.goto('/');
  await signInNewClaimant(page, bridge, 'us3.e2e@example.ca');

  await page.getByLabel(/Employer \/ Organization/i).fill('Northern Logistics');
  await page.getByLabel(/Position Sought/i).fill('Dispatcher');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByText('Northern Logistics — Dispatcher')).toBeVisible();

  await page.getByRole('button', { name: /Backup & Restore/i }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('dialog').getByRole('button', { name: /Download Backup/i }).click(),
  ]);
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();
  const backupContent = await readFile(backupPath!, 'utf8');

  // Clear all data
  await page.getByRole('button', { name: /Clear All Local Data/i }).click();
  await page
    .getByRole('dialog', { name: /Clear All Local Data\?/i })
    .getByRole('button', { name: /Clear All Local Data/i })
    .click();

  await expect(page.getByText(/Entries on this device:\s*0/i)).toBeVisible();

  // Restore via file input
  const fileInput = page.getByLabel(/Restore or Import Portable Backup/i);
  await fileInput.setInputFiles({
    name: 'loghunt-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backupContent, 'utf8'),
  });
  await page.getByRole('button', { name: /Merge \(Skip Duplicates\)/i }).click();
  await expect(page.getByText(/1 added, 0 duplicate/i)).toBeVisible();

  // Re-import idempotently
  await fileInput.setInputFiles({
    name: 'loghunt-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backupContent, 'utf8'),
  });
  await page.getByRole('button', { name: /Merge \(Skip Duplicates\)/i }).click();
  await expect(page.getByText(/0 added, 1 duplicate/i)).toBeVisible();
});
