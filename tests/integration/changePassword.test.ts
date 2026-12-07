import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from './cloudHarness';

describe('Authenticated Password Change', () => {
  it('allows authenticated user to change password, rejects wrong current or identical password, and enforces new password on login', async () => {
    const h = await createCloudTestHarness();
    const email = 'pw-change@example.ca';
    const initialPassword = 'InitialPassword123!';
    const updatedPassword = 'UpdatedPassword456!';

    const session = await h.registerAndLoginClaimant(email, initialPassword);

    // Unauthenticated request denied
    const unauth = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        currentPassword: initialPassword,
        newPassword: updatedPassword,
      }),
    });
    expect(unauth.statusCode).toBe(401);

    // Wrong current password rejected
    const wrongCurrent = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        currentPassword: 'WrongCurrentPassword!',
        newPassword: updatedPassword,
      }),
    });
    expect(wrongCurrent.statusCode).toBe(401);

    // Identical new password rejected
    const samePw = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        currentPassword: initialPassword,
        newPassword: initialPassword,
      }),
    });
    expect(samePw.statusCode).toBe(400);

    // Valid password change succeeds
    const changeRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        currentPassword: initialPassword,
        newPassword: updatedPassword,
      }),
    });
    expect(changeRes.statusCode).toBe(200);
    expect(JSON.parse(changeRes.body)).toEqual({ changed: true });

    // Old password is now rejected on login
    const oldLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password: initialPassword }),
    });
    expect(oldLogin.statusCode).toBe(401);

    // New password succeeds on login
    const newLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password: updatedPassword }),
    });
    expect(newLogin.statusCode).toBe(200);
  });
});
