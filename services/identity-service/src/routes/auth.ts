import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  CONSENT_POLICY_VERSION,
  containsSinPattern,
  resendVerificationSchema,
  SIN_PRIVACY_WARNING,
  type AuditEventInput,
} from '@loghunt/contracts';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
  type IdentityKeyring,
} from '../crypto';
import type { IdentityRepo } from '../db';
import { GoogleIdentityError, type GoogleIdentityProvider } from '../googleIdentity';
import { createPkcePair, type GoogleOidcProvider } from '../googleOidc';
import type { Mailer } from '../mailer';

export type AuditSink = (event: AuditEventInput) => Promise<void>;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254)
  .refine((v) => !containsSinPattern(v), { message: SIN_PRIVACY_WARNING });

const registerSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
    consentAccepted: z.literal(true, {
      message: 'Explicit privacy consent is required.',
    }),
    consentPolicyVersion: z.string().min(1).max(32),
  })
  .strict();

const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict();

const tokenOnlySchema = z
  .object({
    token: z.string().min(16).max(256),
  })
  .strict();

const passwordResetRequestSchema = z.object({ email: emailSchema }).strict();

const passwordResetConfirmSchema = z
  .object({
    token: z.string().min(16).max(256),
    newPassword: z.string().min(12, 'Password must be at least 12 characters.').max(128),
  })
  .strict();

const REFRESH_COOKIE_NAME = 'loghunt_refresh';
const OAUTH_STATE_COOKIE = 'loghunt_oauth_state';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function setRefreshCookie(reply: FastifyReply, rawToken: string, isProd: boolean) {
  reply.setCookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearRefreshCookie(reply: FastifyReply, isProd: boolean) {
  reply.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
}

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: {
    repo: IdentityRepo;
    keyring: IdentityKeyring;
    mailer: Mailer;
    emitAudit: AuditSink;
    appBaseUrl: string;
    isProd: boolean;
    emailVerificationRequired?: boolean;
    googleOidc?: GoogleOidcProvider;
    googleIdentity?: GoogleIdentityProvider;
  },
) {
  const {
    repo,
    keyring,
    mailer,
    emitAudit,
    appBaseUrl,
    isProd,
    emailVerificationRequired = true,
    googleOidc,
    googleIdentity,
  } = deps;

  async function issueSessionResponse(
    reply: FastifyReply,
    user: NonNullable<Awaited<ReturnType<IdentityRepo['findUserById']>>>,
  ) {
    const sessionId = randomUUID();
    const refresh = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    await repo.createSession({
      id: sessionId,
      userId: user.id,
      refreshTokenHash: refresh.hash,
      expiresAt,
    });

    const accessToken = await keyring.signUserAccessToken({
      sub: user.id,
      roles: user.roles,
      sid: sessionId,
      ver: user.tokenVersion,
    });

    const consent = await repo.getLatestConsent(user.id);
    setRefreshCookie(reply, refresh.raw, isProd);

    return {
      accessToken,
      expiresInSeconds: 600,
      user: {
        id: user.id,
        roles: user.roles,
        emailVerified: user.emailVerified,
        consentPolicyVersion: consent?.policyVersion ?? CONSENT_POLICY_VERSION,
      },
    };
  }

  app.get('/.well-known/jwks.json', async () => keyring.getPublicJwks());

  app.post('/v1/auth/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid registration payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const { email, password, consentPolicyVersion } = parsed.data;
    if (emailVerificationRequired && !mailer.configured && !googleIdentity) {
      return reply.code(503).send({
        error: 'Email delivery is not configured on this server.',
        code: 'email_not_configured',
        correlationId: request.correlationId,
      });
    }

    const existing = await repo.findUserByEmail(email);

    if (!existing) {
      const userId = randomUUID();
      const passwordHash = await hashPassword(password);
      const autoVerify = !emailVerificationRequired;

      if (!autoVerify && googleIdentity) {
        try {
          const gUser = await googleIdentity.signUpWithEmail(email, password);
          await googleIdentity.sendVerificationEmail(gUser.idToken, appBaseUrl);
        } catch (err) {
          if (err instanceof GoogleIdentityError && err.code === 'EMAIL_EXISTS') {
            return reply.code(202).send({
              accepted: true,
              autoVerified: false,
              message: 'If this email is eligible, a verification link has been sent.',
            });
          }
          return reply.code(503).send({
            error: 'Unable to send verification email right now. Please try again later.',
            code: 'email_delivery_failed',
            correlationId: request.correlationId,
          });
        }
      }

      await repo.createUser({
        id: userId,
        email,
        emailVerified: autoVerify,
        passwordHash,
        googleSub: null,
        roles: ['claimant'],
        status: autoVerify ? 'active' : 'pending_verification',
        consent: { policyVersion: consentPolicyVersion, scope: 'cloud_ei_storage' },
      });

      if (!autoVerify && !googleIdentity) {
        const token = generateOpaqueToken();
        await repo.createAuthToken({
          userId,
          purpose: 'email_verification',
          tokenHash: token.hash,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        });

        const verifyUrl = `${appBaseUrl}/?verifyEmailToken=${encodeURIComponent(token.raw)}`;
        try {
          await mailer.send({
            to: email,
            subject: 'Verify your LogHunt email address',
            text: `Verify your LogHunt account by visiting: ${verifyUrl}`,
            actionUrl: verifyUrl,
          });
        } catch {
          return reply.code(503).send({
            error: 'Unable to send verification email right now. Please try again later.',
            code: 'email_delivery_failed',
            correlationId: request.correlationId,
          });
        }
      }

      await emitAudit({
        eventType: 'account.registered',
        actorId: userId,
        actorRole: 'claimant',
        targetResource: `user:${userId}`,
        outcome: 'allow',
        reasonCode: 'ok',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      await emitAudit({
        eventType: 'account.consent.granted',
        actorId: userId,
        actorRole: 'claimant',
        targetResource: `consent:${consentPolicyVersion}`,
        outcome: 'allow',
        reasonCode: 'ok',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
    } else if (existing.status === 'pending_verification' && !existing.emailVerified) {
      const passwordHash = await hashPassword(password);
      await repo.updatePendingUserPassword(existing.id, passwordHash);

      if (emailVerificationRequired) {
        if (googleIdentity) {
          try {
            const gSignIn = await googleIdentity.signInWithPassword(existing.email, password);
            if (gSignIn.emailVerified) {
              await repo.markEmailVerified(existing.id);
            } else {
              await googleIdentity.sendVerificationEmail(gSignIn.idToken, appBaseUrl);
            }
          } catch (err) {
            if (
              err instanceof GoogleIdentityError &&
              (err.code === 'EMAIL_NOT_FOUND' || err.code === 'USER_NOT_FOUND')
            ) {
              try {
                const gUser = await googleIdentity.signUpWithEmail(existing.email, password);
                await googleIdentity.sendVerificationEmail(gUser.idToken, appBaseUrl);
              } catch {
                return reply.code(503).send({
                  error: 'Unable to send verification email right now. Please try again later.',
                  code: 'email_delivery_failed',
                  correlationId: request.correlationId,
                });
              }
            } else if (mailer.configured) {
              const token = generateOpaqueToken();
              await repo.createAuthToken({
                userId: existing.id,
                purpose: 'email_verification',
                tokenHash: token.hash,
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
              });
              const verifyUrl = `${appBaseUrl}/?verifyEmailToken=${encodeURIComponent(token.raw)}`;
              await mailer.send({
                to: existing.email,
                subject: 'Verify your LogHunt email address',
                text: `Verify your LogHunt account by visiting: ${verifyUrl}`,
                actionUrl: verifyUrl,
              });
            }
          }
        } else {
          const token = generateOpaqueToken();
          await repo.createAuthToken({
            userId: existing.id,
            purpose: 'email_verification',
            tokenHash: token.hash,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          });
          const verifyUrl = `${appBaseUrl}/?verifyEmailToken=${encodeURIComponent(token.raw)}`;
          try {
            await mailer.send({
              to: existing.email,
              subject: 'Verify your LogHunt email address',
              text: `Verify your LogHunt account by visiting: ${verifyUrl}`,
              actionUrl: verifyUrl,
            });
          } catch {
            return reply.code(503).send({
              error: 'Unable to send verification email right now. Please try again later.',
              code: 'email_delivery_failed',
              correlationId: request.correlationId,
            });
          }
        }

        await emitAudit({
          eventType: 'account.verification_resent',
          actorId: existing.id,
          actorRole: existing.roles.includes('admin') ? 'admin' : 'claimant',
          targetResource: `user:${existing.id}`,
          outcome: 'allow',
          reasonCode: 'reregister_unverified',
          sourceService: 'identity-service',
          correlationId: request.correlationId,
        });
      }
    }

    if (!emailVerificationRequired) {
      return reply.code(201).send({
        accepted: true,
        autoVerified: true,
        message: 'Account created. You can sign in now with your email and password.',
      });
    }

    return reply.code(202).send({
      accepted: true,
      autoVerified: false,
      message: 'If this email is eligible, a verification link has been sent.',
    });
  });

  app.post('/v1/auth/verify-email', async (request, reply) => {
    const parsed = tokenOnlySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid verification token.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    if (googleIdentity) {
      try {
        const verified = await googleIdentity.confirmEmailVerification(parsed.data.token);
        const user = await repo.findUserByEmail(verified.email);
        if (user) {
          await repo.markEmailVerified(user.id);
          return { verified: true };
        }
      } catch {
        // Fall through to local token verification if not a Google Identity oobCode
      }
    }

    const consumed = await repo.consumeAuthToken(
      'email_verification',
      hashOpaqueToken(parsed.data.token),
    );
    if (!consumed) {
      return reply.code(400).send({
        error: 'Verification link is invalid or expired.',
        code: 'invalid_token',
        correlationId: request.correlationId,
      });
    }
    await repo.markEmailVerified(consumed.userId);
    return { verified: true };
  });

  const resendCooldowns = new Map<string, number>();

  app.post('/v1/auth/verify-email/resend', async (request, reply) => {
    const parsed = resendVerificationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Enter a valid email address.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    if (!mailer.configured && !googleIdentity) {
      return reply.code(503).send({
        error: 'Email delivery is not configured on this server.',
        code: 'email_not_configured',
        correlationId: request.correlationId,
      });
    }

    const normalizedEmail = parsed.data.email;
    const now = Date.now();
    const lastSentAt = resendCooldowns.get(normalizedEmail) ?? 0;
    if (now - lastSentAt < 30_000) {
      return reply.code(429).send({
        error: 'Please wait a moment before requesting another verification email.',
        code: 'rate_limited',
        correlationId: request.correlationId,
      });
    }
    resendCooldowns.set(normalizedEmail, now);

    const existing = await repo.findUserByEmail(normalizedEmail);
    if (existing && existing.status === 'pending_verification' && !existing.emailVerified) {
      if (googleIdentity) {
        if (parsed.data.password) {
          try {
            const gSignIn = await googleIdentity.signInWithPassword(
              existing.email,
              parsed.data.password,
            );
            if (gSignIn.emailVerified) {
              await repo.markEmailVerified(existing.id);
            } else {
              await googleIdentity.sendVerificationEmail(gSignIn.idToken, appBaseUrl);
            }
          } catch {
            // Non-enumerating fallback
          }
        }
      } else {
        const token = generateOpaqueToken();
        await repo.createAuthToken({
          userId: existing.id,
          purpose: 'email_verification',
          tokenHash: token.hash,
          expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        });
        const verifyUrl = `${appBaseUrl}/?verifyEmailToken=${encodeURIComponent(token.raw)}`;
        try {
          await mailer.send({
            to: existing.email,
            subject: 'Verify your LogHunt email address',
            text: `Verify your LogHunt account by visiting: ${verifyUrl}`,
            actionUrl: verifyUrl,
          });
        } catch {
          return reply.code(503).send({
            error: 'Unable to send verification email right now. Please try again later.',
            code: 'email_delivery_failed',
            correlationId: request.correlationId,
          });
        }
      }
      await emitAudit({
        eventType: 'account.verification_resent',
        actorId: existing.id,
        actorRole: existing.roles.includes('admin') ? 'admin' : 'claimant',
        targetResource: `user:${existing.id}`,
        outcome: 'allow',
        reasonCode: 'ok',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
    }

    return reply.code(202).send({
      accepted: true,
      message: 'If this account is pending verification, a verification link has been sent.',
    });
  });

  app.post('/v1/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid login payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    let user = await repo.findUserByEmail(parsed.data.email);
    const passwordOk =
      user && user.passwordHash ? await verifyPassword(parsed.data.password, user.passwordHash) : false;

    if (user && passwordOk && user.status === 'pending_verification' && googleIdentity) {
      try {
        const gSignIn = await googleIdentity.signInWithPassword(
          parsed.data.email,
          parsed.data.password,
        );
        if (gSignIn.emailVerified) {
          await repo.markEmailVerified(user.id);
          user = await repo.findUserById(user.id);
        }
      } catch {
        // Keep pending_verification if lookup fails
      }
    }

    if (user && passwordOk && user.status === 'pending_verification') {
      await emitAudit({
        eventType: 'auth.login.failed',
        actorId: user.id,
        actorRole: 'anonymous',
        targetResource: 'auth:login',
        outcome: 'deny',
        reasonCode: 'email_not_verified',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return reply.code(403).send({
        error: 'Please verify your email address before signing in.',
        code: 'email_not_verified',
        correlationId: request.correlationId,
      });
    }

    if (!user || !passwordOk || user.status !== 'active') {
      await emitAudit({
        eventType: 'auth.login.failed',
        actorId: user ? user.id : 'anonymous',
        actorRole: 'anonymous',
        targetResource: 'auth:login',
        outcome: 'deny',
        reasonCode: 'invalid_credentials',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return reply.code(401).send({
        error: 'Invalid email or password.',
        code: 'invalid_credentials',
        correlationId: request.correlationId,
      });
    }

    await emitAudit({
      eventType: 'auth.login.succeeded',
      actorId: user.id,
      actorRole: user.roles.includes('admin') ? 'admin' : 'claimant',
      targetResource: `user:${user.id}`,
      outcome: 'allow',
      reasonCode: 'ok',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });

    return issueSessionResponse(reply, user);
  });

  app.post('/v1/auth/password-reset/request', async (request, reply) => {
    const parsed = passwordResetRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Enter a valid email address.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }
    if (!mailer.configured) {
      return reply.code(503).send({
        error: 'Email delivery is not configured on this server. Use Email & Password sign-in.',
        code: 'email_not_configured',
        correlationId: request.correlationId,
      });
    }
    const user = await repo.findUserByEmail(parsed.data.email);
    if (user && user.status === 'active') {
      const token = generateOpaqueToken();
      await repo.createAuthToken({
        userId: user.id,
        purpose: 'password_reset',
        tokenHash: token.hash,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      });
      const resetUrl = `${appBaseUrl}/?resetToken=${encodeURIComponent(token.raw)}`;
      try {
        await mailer.send({
          to: user.email,
          subject: 'Reset your LogHunt password',
          text: `Reset your password by visiting: ${resetUrl}`,
          actionUrl: resetUrl,
        });
      } catch {
        return reply.code(503).send({
          error: 'Unable to send password reset email right now.',
          code: 'email_delivery_failed',
          correlationId: request.correlationId,
        });
      }
    }
    return reply.code(202).send({
      accepted: true,
      message: 'If an account exists, password reset instructions have been sent.',
    });
  });

  app.post('/v1/auth/password-reset/confirm', async (request, reply) => {
    const parsed = passwordResetConfirmSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid password reset request.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }
    const consumed = await repo.consumeAuthToken(
      'password_reset',
      hashOpaqueToken(parsed.data.token),
    );
    if (!consumed) {
      return reply.code(400).send({
        error: 'Password reset link is invalid or expired.',
        code: 'invalid_token',
        correlationId: request.correlationId,
      });
    }
    const passwordHash = await hashPassword(parsed.data.newPassword);
    await repo.updatePasswordAndBumpVersion(consumed.userId, passwordHash);
    await emitAudit({
      eventType: 'session.revoked_all',
      actorId: consumed.userId,
      actorRole: 'claimant',
      targetResource: `user:${consumed.userId}`,
      outcome: 'allow',
      reasonCode: 'password_reset',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });
    return { reset: true };
  });

  function buildAppRedirect(params: Record<string, string>): string {
    const url = new URL(appBaseUrl);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
    return url.toString();
  }

  app.get('/v1/auth/google/start', async (_request, reply) => {
    if (!googleOidc) {
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'not_configured' }));
    }
    const state = generateOpaqueToken().raw;
    const { codeVerifier, codeChallenge } = createPkcePair();
    reply.setCookie(
      OAUTH_STATE_COOKIE,
      JSON.stringify({ state, codeVerifier }),
      {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        path: '/api/v1/auth/google',
        maxAge: 600,
      },
    );
    return reply.redirect(googleOidc.buildAuthorizationUrl({ state, codeChallenge }));
  });

  app.get('/v1/auth/google/callback', async (request, reply) => {
    if (!googleOidc) {
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'not_configured' }));
    }
    const query = request.query as {
      code?: string;
      state?: string;
      error?: string;
      consentAccepted?: string;
    };
    const cookieRaw = request.cookies?.[OAUTH_STATE_COOKIE];
    reply.clearCookie(OAUTH_STATE_COOKIE, { path: '/api/v1/auth/google' });

    if (query.error) {
      const reason = query.error === 'access_denied' ? 'cancelled' : 'oauth_failed';
      await emitAudit({
        eventType: 'auth.oauth.failed',
        actorId: 'anonymous',
        actorRole: 'anonymous',
        targetResource: 'auth:google',
        outcome: 'deny',
        reasonCode: reason,
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason }));
    }

    if (!cookieRaw || !query.code || !query.state) {
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'invalid_state' }));
    }
    let stored: { state: string; codeVerifier: string };
    try {
      stored = JSON.parse(cookieRaw);
    } catch {
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'invalid_state' }));
    }
    if (stored.state !== query.state) {
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'invalid_state' }));
    }

    let profile;
    try {
      profile = await googleOidc.exchangeCodeAndVerifyIdToken({
        code: query.code,
        codeVerifier: stored.codeVerifier,
      });
    } catch {
      await emitAudit({
        eventType: 'auth.oauth.failed',
        actorId: 'anonymous',
        actorRole: 'anonymous',
        targetResource: 'auth:google',
        outcome: 'deny',
        reasonCode: 'oauth_verification_failed',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'oauth_failed' }));
    }

    if (!profile.emailVerified) {
      await emitAudit({
        eventType: 'auth.oauth.failed',
        actorId: 'anonymous',
        actorRole: 'anonymous',
        targetResource: 'auth:google',
        outcome: 'deny',
        reasonCode: 'email_not_verified',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'email_not_verified' }));
    }

    let user = await repo.findUserByGoogleSub(profile.sub);
    if (!user) {
      const byEmail = await repo.findUserByEmail(profile.email);
      if (byEmail) {
        await repo.linkGoogleSub(byEmail.id, profile.sub);
        user = await repo.findUserById(byEmail.id);
      } else {
        user = await repo.createUser({
          id: randomUUID(),
          email: profile.email,
          emailVerified: true,
          passwordHash: null,
          googleSub: profile.sub,
          roles: ['claimant'],
          status: 'active',
          consent: {
            policyVersion: CONSENT_POLICY_VERSION,
            scope: 'cloud_ei_storage',
          },
        });
      }
    }

    if (!user || user.status !== 'active') {
      return reply.redirect(buildAppRedirect({ googleAuth: 'error', reason: 'account_disabled' }));
    }

    await emitAudit({
      eventType: 'auth.login.succeeded',
      actorId: user.id,
      actorRole: user.roles.includes('admin') ? 'admin' : 'claimant',
      targetResource: `user:${user.id}`,
      outcome: 'allow',
      reasonCode: 'google_oidc',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });

    const exchange = generateOpaqueToken();
    await repo.createAuthToken({
      userId: user.id,
      purpose: 'oauth_exchange',
      tokenHash: exchange.hash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });

    const refresh = generateOpaqueToken();
    const sessionId = randomUUID();
    await repo.createSession({
      id: sessionId,
      userId: user.id,
      refreshTokenHash: refresh.hash,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    });
    setRefreshCookie(reply, refresh.raw, isProd);

    return reply.redirect(buildAppRedirect({ googleAuth: 'success', code: exchange.raw }));
  });

  const googleExchangeSchema = z.object({
    code: z.string().trim().min(1, 'Exchange code is required.'),
  });

  app.post('/v1/auth/google/exchange', async (request, reply) => {
    const parsed = googleExchangeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Google sign-in session expired or is invalid. Please try again.',
        code: 'invalid_exchange_code',
        correlationId: request.correlationId,
      });
    }

    const consumed = await repo.consumeAuthToken(
      'oauth_exchange',
      hashOpaqueToken(parsed.data.code),
    );
    if (!consumed) {
      return reply.code(401).send({
        error: 'Google sign-in session expired or is invalid. Please try again.',
        code: 'invalid_exchange_code',
        correlationId: request.correlationId,
      });
    }

    const user = await repo.findUserById(consumed.userId);
    if (!user || user.status !== 'active') {
      return reply.code(403).send({
        error: 'Account is disabled.',
        code: 'account_disabled',
        correlationId: request.correlationId,
      });
    }

    return issueSessionResponse(reply, user);
  });

  app.post('/v1/auth/refresh', async (request, reply) => {
    const rawRefresh = request.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      return reply.code(401).send({
        error: 'Session expired.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    const session = await repo.findSessionByRefreshHash(hashOpaqueToken(rawRefresh));
    if (!session) {
      clearRefreshCookie(reply, isProd);
      return reply.code(401).send({
        error: 'Invalid session.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    if (session.revokedAt !== null) {
      // Refresh token reuse detected — revoke entire session family
      await repo.revokeAllUserSessions(session.userId);
      clearRefreshCookie(reply, isProd);
      await emitAudit({
        eventType: 'session.revoked_all',
        actorId: session.userId,
        actorRole: 'claimant',
        targetResource: `session:${session.id}`,
        outcome: 'deny',
        reasonCode: 'refresh_token_reuse_detected',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return reply.code(401).send({
        error: 'Session revoked due to security check.',
        code: 'session_revoked',
        correlationId: request.correlationId,
      });
    }

    if (session.expiresAt <= new Date().toISOString()) {
      clearRefreshCookie(reply, isProd);
      return reply.code(401).send({
        error: 'Session expired.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    const user = await repo.findUserById(session.userId);
    if (!user || user.status !== 'active') {
      clearRefreshCookie(reply, isProd);
      return reply.code(401).send({
        error: 'Account inactive.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    const nextSessionId = randomUUID();
    const nextRefresh = generateOpaqueToken();
    const nextExpiry = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    await repo.rotateSession(session.id, {
      id: nextSessionId,
      userId: user.id,
      refreshTokenHash: nextRefresh.hash,
      expiresAt: nextExpiry,
    });

    const accessToken = await keyring.signUserAccessToken({
      sub: user.id,
      roles: user.roles,
      sid: nextSessionId,
      ver: user.tokenVersion,
    });
    const consent = await repo.getLatestConsent(user.id);
    setRefreshCookie(reply, nextRefresh.raw, isProd);

    return {
      accessToken,
      expiresInSeconds: 600,
      user: {
        id: user.id,
        roles: user.roles,
        emailVerified: user.emailVerified,
        consentPolicyVersion: consent?.policyVersion ?? CONSENT_POLICY_VERSION,
      },
    };
  });
}
