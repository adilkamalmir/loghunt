import { expect, type Page } from '@playwright/test';
import { createCloudTestHarness } from '../integration/cloudHarness';

export async function attachGatewayBridge(page: Page) {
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

export async function signInNewClaimant(
  page: Page,
  bridge: Awaited<ReturnType<typeof attachGatewayBridge>>,
  email: string,
  password = 'ClaimantStrongPass123!',
) {
  await page.getByRole('button', { name: 'Sign In / Create Account' }).click();
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await page.locator('#auth-register-email').fill(email);
  await page.locator('#auth-register-password').fill(password);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create Cloud Account' }).click();
  await expect(page.getByLabel('Email Verification Token')).toBeVisible();

  const verifyMail = bridge.harness.mailer.sent
    .filter((m) => m.to === email.toLowerCase())
    .pop();
  expect(verifyMail).toBeDefined();
  const verifyToken = new URL(verifyMail!.actionUrl!).searchParams.get('verifyEmailToken')!;

  await page.getByLabel('Email Verification Token').fill(verifyToken);
  await page.getByRole('button', { name: 'Verify Email' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('You can now sign in');

  await page.locator('#auth-signin-email').fill(email);
  await page.locator('#auth-signin-password').fill(password);
  await page.getByRole('button', { name: 'Sign In with Email' }).click();
  await expect(page.getByText('Cloud Sync (Encrypted)')).toBeVisible();
}
