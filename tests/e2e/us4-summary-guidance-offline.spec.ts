import { expect, test } from '@playwright/test';

test('US4: live summary, EI guide & disclaimers, 360px mobile layout, and offline logging/export', async ({
  page,
  context,
}) => {
  await page.goto('/');

  // Log an activity and check live summary
  await page.getByLabel(/Employer \/ Organization/i).fill('Metro Health');
  await page.getByLabel(/Position Sought/i).fill('Intake Clerk');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByText('Metro Health — Intake Clerk')).toBeVisible();

  // Open EI Guide & verify key content and disclaimers
  await page.getByRole('button', { name: /EI Guide/i }).click();
  await expect(
    page.getByRole('heading', { name: /Service Canada EI Job Search Record-Keeping Guide/i }),
  ).toBeVisible();
  await expect(page.getByRole('dialog').getByText(/not affiliated with Service Canada/i)).toBeVisible();
  await expect(page.getByText(/Keep records for 6 years/i)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /Close/i }).click();

  // Check zero horizontal overflow at current viewport (covers 360px in mobile project)
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);

  // Simulate offline mode and verify logging + CSV export still work locally
  await context.setOffline(true);
  await page.getByLabel(/Employer \/ Organization/i).fill('Offline Employer');
  await page.getByLabel(/Position Sought/i).fill('Technician');
  await page.getByRole('button', { name: /Save Activity/i }).click();
  await expect(page.getByText('Offline Employer — Technician')).toBeVisible();

  await page.getByRole('button', { name: /Audit Export/i }).click();
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Download CSV/i }).click(),
  ]);
  expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/);
  await context.setOffline(false);
});
