import { describe, expect, it } from 'vitest';
import type { GoogleOidcProvider } from '../../services/identity-service/src/googleOidc';
import { createCloudTestHarness } from './cloudHarness';

function makeFakeGoogleOidc(profile: {
  sub: string;
  email: string;
  emailVerified: boolean;
}): GoogleOidcProvider {
  return {
    buildAuthorizationUrl({ state }) {
      return `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}`;
    },
    async exchangeCodeAndVerifyIdToken() {
      return profile;
    },
  };
}

describe('Continue with Google OAuth redirect and exchange', () => {
  it('redirects to APP_BASE_URL with error reason when Google OIDC is not configured', async () => {
    const h = await createCloudTestHarness();
    const res = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/auth/google/start',
    });
    expect(res.statusCode).toBe(302);
    const location = new URL(res.headers.location as string);
    expect(location.searchParams.get('googleAuth')).toBe('error');
    expect(location.searchParams.get('reason')).toBe('not_configured');
  });

  it('redirects with cancelled reason when user denies consent on Google', async () => {
    const h = await createCloudTestHarness({
      googleOidc: makeFakeGoogleOidc({
        sub: 'google-sub-1',
        email: 'user@example.ca',
        emailVerified: true,
      }),
    });

    const startRes = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/auth/google/start',
    });
    expect(startRes.statusCode).toBe(302);
    const cookieHeader = Array.isArray(startRes.headers['set-cookie'])
      ? startRes.headers['set-cookie'][0]
      : startRes.headers['set-cookie'];

    const callbackRes = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/auth/google/callback?error=access_denied',
      headers: cookieHeader ? { cookie: cookieHeader.split(';')[0]! } : undefined,
    });
    expect(callbackRes.statusCode).toBe(302);
    const location = new URL(callbackRes.headers.location as string);
    expect(location.searchParams.get('googleAuth')).toBe('error');
    expect(location.searchParams.get('reason')).toBe('cancelled');
  });

  it('redirects with single-use exchange code on success and issues session once', async () => {
    const h = await createCloudTestHarness({
      googleOidc: makeFakeGoogleOidc({
        sub: 'google-sub-123',
        email: 'google-user@example.ca',
        emailVerified: true,
      }),
    });

    const startRes = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/auth/google/start',
    });
    expect(startRes.statusCode).toBe(302);
    const authUrl = new URL(startRes.headers.location as string);
    const state = authUrl.searchParams.get('state')!;
    const setCookie = Array.isArray(startRes.headers['set-cookie'])
      ? startRes.headers['set-cookie'][0]!
      : (startRes.headers['set-cookie'] as string);

    const callbackRes = await h.gatewayApp.inject({
      method: 'GET',
      url: `/api/v1/auth/google/callback?code=google_auth_code&state=${encodeURIComponent(state)}`,
      headers: { cookie: setCookie.split(';')[0]! },
    });
    expect(callbackRes.statusCode).toBe(302);
    const redirectUrl = new URL(callbackRes.headers.location as string);
    expect(redirectUrl.searchParams.get('googleAuth')).toBe('success');
    const exchangeCode = redirectUrl.searchParams.get('code')!;
    expect(exchangeCode).toBeTruthy();

    // Exchange code succeeds once
    const exchangeRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/google/exchange',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ code: exchangeCode }),
    });
    expect(exchangeRes.statusCode).toBe(200);
    const body = JSON.parse(exchangeRes.body);
    expect(body.accessToken).toBeTruthy();
    expect(body.user.emailVerified).toBe(true);

    // Replaying the same exchange code must fail
    const replayRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/google/exchange',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ code: exchangeCode }),
    });
    expect(replayRes.statusCode).toBe(401);
  });

  it('links an unverified local account via Google OIDC and clears its unverified password', async () => {
    const email = 'unverified-local@example.ca';
    const unverifiedPassword = 'OldUnverifiedPassword123!';
    const h = await createCloudTestHarness({
      googleOidc: makeFakeGoogleOidc({
        sub: 'google-sub-456',
        email,
        emailVerified: true,
      }),
    });

    await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password: unverifiedPassword,
        consentAccepted: true,
        consentPolicyVersion: '2026-12-v1',
      }),
    });

    const startRes = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/auth/google/start',
    });
    const state = new URL(startRes.headers.location as string).searchParams.get('state')!;
    const setCookie = Array.isArray(startRes.headers['set-cookie'])
      ? startRes.headers['set-cookie'][0]!
      : (startRes.headers['set-cookie'] as string);

    const callbackRes = await h.gatewayApp.inject({
      method: 'GET',
      url: `/api/v1/auth/google/callback?code=g_code&state=${encodeURIComponent(state)}`,
      headers: { cookie: setCookie.split(';')[0]! },
    });
    expect(callbackRes.statusCode).toBe(302);
    const exchangeCode = new URL(callbackRes.headers.location as string).searchParams.get('code')!;

    const exchangeRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/google/exchange',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ code: exchangeCode }),
    });
    expect(exchangeRes.statusCode).toBe(200);

    // Unverified local password must not grant access after Google claimed the account
    const loginRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password: unverifiedPassword }),
    });
    expect(loginRes.statusCode).toBe(401);
  });
});
