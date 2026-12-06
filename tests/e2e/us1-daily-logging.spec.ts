import { expect, test } from '@playwright/test';

test('US1: zero-account daily logging, reload persistence, SIN block, and zero network exfiltration', async ({
  page,
}) => {
  const externalRequests: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1:4173') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Log Job Search Activity/i })).toBeVisible();

  // Log a Job Application
  await page.getByLabel(/Employer \/ Organization/i).fill('Pacific Rail Corp');
  await page.getByLabel(/Position Sought/i).fill('Operations Clerk');
  await page.getByLabel(/Notes/i).fill('Applied through company portal');
  await page.getByRole('button', { name: /Save Activity/i }).click();

  await expect(page.getByText('Pacific Rail Corp — Operations Clerk')).toBeVisible();

  // Reload browser and confirm IndexedDB persistence
  await page.reload();
  await expect(page.getByText('Pacific Rail Corp — Operations Clerk')).toBeVisible();

  // SIN privacy guardrail blocks saving
  await page.getByLabel(/Employer \/ Organization/i).fill('Test Co');
  await page.getByLabel(/Position Sought/i).fill('Analyst');
  await page.getByLabel(/Notes/i).fill('123-456-789');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByRole('alert').first()).toContainText('Social Insurance Number');

  expect(externalRequests).toEqual([]);
});
