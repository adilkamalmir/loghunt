import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  changePasswordSchema,
  CONSENT_POLICY_VERSION,
  hasPermission,
  type AuditEventInput,
  type TokenVerifier,
  type UserJwtClaims,
} from '@loghunt/contracts';
import { hashPassword, verifyPassword } from '../crypto';
import { LastAdminError, type IdentityRepo } from '../db';
import { GoogleIdentityError, type GoogleIdentityProvider } from '../googleIdentity';
import { clearRefreshCookie } from './auth';

export function registerAccountRoutes(
  app: FastifyInstance,
  deps: {
    repo: IdentityRepo;
    verifier: TokenVerifier;
    emitAudit: (event: AuditEventInput) => Promise<void>;
    purgeUserRecords: (userId: string, correlationId: string) => Promise<void>;
    isProd: boolean;
    googleIdentity?: GoogleIdentityProvider;
  },
) {
  const { repo, verifier, emitAudit, purgeUserRecords, isProd, googleIdentity } = deps;

  const selfGuard = async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({
        error: 'Authentication required.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }
    let claims: UserJwtClaims;
    try {
      claims = await verifier.verifyUserToken(authHeader.slice('Bearer '.length).trim());
    } catch {
      return reply.code(401).send({
        error: 'Invalid or expired session.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    const user = await repo.findUserById(claims.sub);
    if (!user || user.status !== 'active' || user.tokenVersion > claims.ver) {
      return reply.code(401).send({
        error: 'Session has been revoked.',
        code: 'session_revoked',
        correlationId: request.correlationId,
      });
    }

    if (!hasPermission(claims.roles, 'account:self')) {
      return reply.code(403).send({
        error: 'Forbidden.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    request.authUser = claims;
  };

  app.post('/v1/auth/logout', { preHandler: selfGuard }, async (request, reply) => {
    const claims = request.authUser!;
    await repo.revokeSession(claims.sid);
    clearRefreshCookie(reply, isProd);
    await emitAudit({
      eventType: 'session.revoked',
      actorId: claims.sub,
      actorRole: claims.roles.includes('admin') ? 'admin' : 'claimant',
      targetResource: `session:${claims.sid}`,
      outcome: 'allow',
      reasonCode: 'user_logout',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });
    return reply.code(204).send();
  });

  app.post('/v1/auth/logout-all', { preHandler: selfGuard }, async (request, reply) => {
    const claims = request.authUser!;
    await repo.revokeAllUserSessions(claims.sub);
    clearRefreshCookie(reply, isProd);
    await emitAudit({
      eventType: 'session.revoked_all',
      actorId: claims.sub,
      actorRole: claims.roles.includes('admin') ? 'admin' : 'claimant',
      targetResource: `user:${claims.sub}`,
      outcome: 'allow',
      reasonCode: 'logout_all_devices',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });
    return reply.code(204).send();
  });

  app.post('/v1/auth/change-password', { preHandler: selfGuard }, async (request, reply) => {
    const claims = request.authUser!;
    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid password change payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const user = await repo.findUserById(claims.sub);
    if (!user || !user.passwordHash) {
      return reply.code(401).send({
        error: 'Current password verification is not available for this account.',
        code: 'invalid_credentials',
        correlationId: request.correlationId,
      });
    }

    const currentOk = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
    if (!currentOk) {
      return reply.code(401).send({
        error: 'Current password is incorrect.',
        code: 'invalid_credentials',
        correlationId: request.correlationId,
      });
    }

    if (googleIdentity) {
      try {
        const gSignIn = await googleIdentity.signInWithPassword(
          user.email,
          parsed.data.currentPassword,
        );
        await googleIdentity.updatePassword(gSignIn.idToken, parsed.data.newPassword);
      } catch (err) {
        if (!(err instanceof GoogleIdentityError && err.code === 'EMAIL_NOT_FOUND')) {
          return reply.code(502).send({
            error: 'Unable to update password with Google Identity Service right now.',
            code: 'identity_provider_error',
            correlationId: request.correlationId,
          });
        }
      }
    }

    const nextHash = await hashPassword(parsed.data.newPassword);
    await repo.updatePassword(user.id, nextHash);

    await emitAudit({
      eventType: 'account.password_changed',
      actorId: user.id,
      actorRole: user.roles.includes('admin') ? 'admin' : 'claimant',
      targetResource: `user:${user.id}`,
      outcome: 'allow',
      reasonCode: 'ok',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });

    return { changed: true };
  });

  app.get('/v1/account', { preHandler: selfGuard }, async (request) => {
    const claims = request.authUser!;
    const [user, consent] = await Promise.all([
      repo.findUserById(claims.sub),
      repo.getLatestConsent(claims.sub),
    ]);
    return {
      id: claims.sub,
      roles: user?.roles ?? claims.roles,
      emailVerified: user?.emailVerified ?? true,
      consentPolicyVersion: consent?.policyVersion ?? CONSENT_POLICY_VERSION,
      consentGrantedAt: consent?.grantedAt ?? null,
    };
  });

  app.delete('/v1/account', { preHandler: selfGuard }, async (request, reply) => {
    const claims = request.authUser!;
    try {
      await repo.ensureNotLastAdmin(claims.sub);
    } catch (err) {
      if (err instanceof LastAdminError) {
        return reply.code(409).send({
          error: err.message,
          code: 'last_admin_protected',
          correlationId: request.correlationId,
        });
      }
      throw err;
    }

    await purgeUserRecords(claims.sub, request.correlationId);
    await repo.deleteUser(claims.sub);
    clearRefreshCookie(reply, isProd);

    await emitAudit({
      eventType: 'account.deleted',
      actorId: claims.sub,
      actorRole: claims.roles.includes('admin') ? 'admin' : 'claimant',
      targetResource: `user:${claims.sub}`,
      outcome: 'allow',
      reasonCode: 'user_requested_deletion',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });

    return reply.code(204).send();
  });
}
