import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthModal } from '../../src/components/AuthModal';
import { ApiClientError, type AuthClient } from '../../src/storage/authClient';

function createMockAuthClient(overrides: Partial<AuthClient> = {}): AuthClient {
  return {
    login: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    resendVerificationEmail: vi.fn(),
    requestPasswordReset: vi.fn(),
    confirmPasswordReset: vi.fn(),
    changePassword: vi.fn(),
    getGoogleStartUrl: () => '/api/v1/auth/google/start',
    ...overrides,
  } as unknown as AuthClient;
}

describe('AuthModal', () => {
  it('omits magic-link tab and supports simple email/password sign-in', async () => {
    const user = userEvent.setup();
    const login = vi.fn().mockResolvedValue({ id: 'u1', roles: ['claimant'], emailVerified: true });
    const onAuthenticated = vi.fn();
    const onClose = vi.fn();

    render(
      <AuthModal
        open={true}
        auth={createMockAuthClient({ login })}
        onClose={onClose}
        onAuthenticated={onAuthenticated}
      />,
    );

    expect(screen.queryByRole('button', { name: /magic link/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), 'test@example.ca');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPassword123!');
    await user.click(screen.getByRole('button', { name: /sign in with email & password/i }));

    expect(login).toHaveBeenCalledWith({
      email: 'test@example.ca',
      password: 'StrongPassword123!',
    });
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers resend verification action when login is blocked for unverified email', async () => {
    const user = userEvent.setup();
    const login = vi
      .fn()
      .mockRejectedValue(
        new ApiClientError(
          'Please verify your email address before signing in.',
          403,
          'email_not_verified',
        ),
      );
    const resendVerificationEmail = vi.fn().mockResolvedValue({
      accepted: true,
      message: 'Verification link resent.',
    });

    render(
      <AuthModal
        open={true}
        auth={createMockAuthClient({ login, resendVerificationEmail })}
        onClose={vi.fn()}
        onAuthenticated={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText(/email address/i), 'pending@example.ca');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPassword123!');
    await user.click(screen.getByRole('button', { name: /sign in with email & password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/verify your email address/i);

    await user.click(screen.getByRole('button', { name: /resend verification email/i }));
    expect(resendVerificationEmail).toHaveBeenCalledWith('pending@example.ca');
    expect(await screen.findByRole('status')).toHaveTextContent(/verification link resent/i);
  });
});
