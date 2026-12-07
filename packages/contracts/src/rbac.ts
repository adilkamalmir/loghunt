import { z } from 'zod';

export const ROLE_NAMES = ['claimant', 'admin'] as const;
export type RoleName = (typeof ROLE_NAMES)[number];

export const ACCOUNT_STATUSES = ['pending_verification', 'active', 'disabled'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const AUTH_TOKEN_PURPOSES = [
  'email_verification',
  'password_reset',
  'magic_link',
  'oauth_exchange',
] as const;
export type AuthTokenPurpose = (typeof AUTH_TOKEN_PURPOSES)[number];

export const roleUpdateRequestSchema = z
  .object({
    roles: z.array(z.enum(ROLE_NAMES)).min(1),
  })
  .strict()
  .transform((d) => ({
    roles: Array.from(new Set(d.roles)) as RoleName[],
  }));

export const userJwtClaimsSchema = z.object({
  sub: z.string().uuid(),
  roles: z.array(z.enum(ROLE_NAMES)).min(1),
  sid: z.string().uuid(),
  ver: z.number().int().min(1),
  iss: z.string(),
  aud: z.string(),
});

export type UserJwtClaims = z.infer<typeof userJwtClaimsSchema>;

export const serviceJwtClaimsSchema = z.object({
  sub: z.string().min(1),
  aud: z.string().min(1),
  scope: z.string().min(1),
  iss: z.string(),
});

export type ServiceJwtClaims = z.infer<typeof serviceJwtClaimsSchema>;

export type PermissionAction =
  | 'entries:crud'
  | 'backup:crud'
  | 'account:self'
  | 'admin:users:read'
  | 'admin:users:roles'
  | 'admin:audit:read';

const ROLE_PERMISSIONS: Record<RoleName, ReadonlySet<PermissionAction>> = {
  claimant: new Set(['entries:crud', 'backup:crud', 'account:self']),
  // Privacy-restricted admin: explicitly NO entries:crud or backup:crud
  admin: new Set(['account:self', 'admin:users:read', 'admin:users:roles', 'admin:audit:read']),
};

export function hasPermission(roles: readonly RoleName[], action: PermissionAction): boolean {
  return roles.some((role) => ROLE_PERMISSIONS[role]?.has(action) ?? false);
}
