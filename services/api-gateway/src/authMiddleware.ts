import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  hasPermission,
  type PermissionAction,
  type TokenVerifier,
  type UserJwtClaims,
} from '@loghunt/contracts';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: UserJwtClaims;
    correlationId: string;
  }
}

export function createGatewayAuthGuard(
  verifier: TokenVerifier,
  requiredAction: PermissionAction,
  onDenied?: (req: FastifyRequest, reasonCode: string) => Promise<void>,
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      if (onDenied) await onDenied(request, 'missing_bearer_token');
      return reply.code(401).send({
        error: 'Authentication required.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    let claims: UserJwtClaims;
    try {
      claims = await verifier.verifyUserToken(token);
    } catch {
      if (onDenied) await onDenied(request, 'invalid_token');
      return reply.code(401).send({
        error: 'Invalid or expired session.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    if (!hasPermission(claims.roles, requiredAction)) {
      request.authUser = claims;
      if (onDenied) await onDenied(request, 'forbidden_role');
      return reply.code(403).send({
        error: 'You do not have permission to perform this action.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    request.authUser = claims;
  };
}
