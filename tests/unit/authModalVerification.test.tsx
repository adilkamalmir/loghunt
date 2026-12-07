import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AuthModal } from '../../src/components/AuthModal';
import { ApiClientError, type AuthClient } from '../../src/storage/authClient';

function makeAuthMock(verifyImpl: (token: string) => Promise<{ verified?: boolean; message?: string }>): AuthClient {
  return {
    verifyEmail: vi.fn(verifyImpl),
    getGoogleStartUrl: () => '/api/v1/auth/google/start',
  } as unknown as AuthClient;
}

describe('AuthModal URL email verification', () => {
  const originalHref = window.location.href;

  beforeEach(() => {
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    window.history.replaceState({}, '', originalHref);
    vi.restoreAllMocks();
  });

  it('auto-verifies verifyEmailToken query parameter on mount', async () => {
    window.history.replaceState({}, '', '/?verifyEmailToken=tok_123');
    const auth = makeAuthMock(async () => ({ verified: true, message: 'Email verified.' }));

    render(
      <AuthModal
        open={true}
        auth={auth}
        onClose={() => {}}
        onAuthenticated={async () => {}}
      />,
    );

    await waitFor(() => {
      expect(auth.verifyEmail).toHaveBeenCalledWith('tok_123');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/Email verified/i);
  });

  it('auto-verifies oobCode query parameter with mode=verifyEmail on mount', async () => {
    window.history.replaceState({}, '', '/?mode=verifyEmail&oobCode=oob_456');
    const auth = makeAuthMock(async () => ({ verified: true }));

    render(
      <AuthModal
        open={true}
        auth={auth}
        onClose={() => {}}
        onAuthenticated={async () => {}}
      />,
    );

    await waitFor(() => {
      expect(auth.verifyEmail).toHaveBeenCalledWith('oob_456');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/Email verified/i);
  });

  it('shows a clear error message when verification link is expired or invalid', async () => {
    window.history.replaceState({}, '', '/?verifyEmailToken=bad_tok');
    const auth = makeAuthMock(async () => {
      throw new ApiClientError(400, 'invalid_token', 'Verification link is invalid or expired.');
    });

    render(
      <AuthModal
        open={true}
        auth={auth}
        onClose={() => {}}
        onAuthenticated={async () => {}}
      />,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid or expired/i);
  });
});
