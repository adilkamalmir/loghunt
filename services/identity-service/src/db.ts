import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import type { AccountStatus, AuthTokenPurpose, RoleName } from '@loghunt/contracts';

export interface UserAccountRecord {
  id: string;
  email: string;
  emailVerified: boolean;
  passwordHash: string | null;
  googleSub: string | null;
  roles: RoleName[];
  status: AccountStatus;
  tokenVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentRecord {
  id: string;
  userId: string;
  policyVersion: string;
  scope: 'cloud_ei_storage';
  grantedAt: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface AuthTokenRecord {
  id: string;
  userId: string;
  purpose: AuthTokenPurpose;
  tokenHash: string;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
}

export interface ForwardingAliasRecord {
  id: string;
  userId: string;
  aliasToken: string;
  status: 'active' | 'revoked';
  createdAt: string;
  revokedAt: string | null;
}

export class LastAdminError extends Error {
  constructor() {
    super('Cannot remove or disable the last active administrator account.');
    this.name = 'LastAdminError';
  }
}

export interface IdentityRepo {
  findUserByEmail(email: string): Promise<UserAccountRecord | null>;
  findUserById(id: string): Promise<UserAccountRecord | null>;
  findUserByGoogleSub(googleSub: string): Promise<UserAccountRecord | null>;
  createUser(input: {
    id: string;
    email: string;
    emailVerified: boolean;
    passwordHash: string | null;
    googleSub: string | null;
    roles: RoleName[];
    status: AccountStatus;
    consent?: { policyVersion: string; scope: 'cloud_ei_storage' };
  }): Promise<UserAccountRecord>;
  markEmailVerified(userId: string): Promise<void>;
  linkGoogleSub(userId: string, googleSub: string): Promise<void>;
  updatePendingUserPassword(userId: string, passwordHash: string): Promise<void>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  updatePasswordAndBumpVersion(userId: string, passwordHash: string): Promise<void>;
  grantConsent(userId: string, policyVersion: string): Promise<ConsentRecord>;
  getLatestConsent(userId: string): Promise<ConsentRecord | null>;
  createSession(input: {
    id: string;
    userId: string;
    refreshTokenHash: string;
    expiresAt: string;
  }): Promise<SessionRecord>;
  findSessionByRefreshHash(refreshTokenHash: string): Promise<SessionRecord | null>;
  rotateSession(
    oldSessionId: string,
    newSession: { id: string; userId: string; refreshTokenHash: string; expiresAt: string },
  ): Promise<void>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<number>;
  createAuthToken(input: {
    userId: string;
    purpose: AuthTokenPurpose;
    tokenHash: string;
    expiresAt: string;
  }): Promise<AuthTokenRecord>;
  consumeAuthToken(purpose: AuthTokenPurpose, tokenHash: string): Promise<AuthTokenRecord | null>;
  listUsersRedacted(limit: number, offset: number): Promise<{
    users: Array<Pick<UserAccountRecord, 'id' | 'roles' | 'status' | 'createdAt'>>;
    total: number;
  }>;
  updateUserRoles(userId: string, roles: RoleName[]): Promise<UserAccountRecord | null>;
  deleteUser(userId: string): Promise<boolean>;
  ensureNotLastAdmin(userId: string): Promise<void>;
  getActiveForwardingAlias(userId: string): Promise<ForwardingAliasRecord | null>;
  rotateOrEnableForwardingAlias(userId: string, aliasToken: string): Promise<ForwardingAliasRecord>;
  revokeForwardingAlias(userId: string): Promise<boolean>;
  verifyForwardingAliasSender(aliasToken: string, senderEmail: string): Promise<{ userId: string } | null>;
}

export class InMemoryIdentityRepo implements IdentityRepo {
  private users = new Map<string, UserAccountRecord>();
  private consents = new Map<string, ConsentRecord[]>();
  private sessions = new Map<string, SessionRecord>();
  private tokens = new Map<string, AuthTokenRecord>();
  private aliases = new Map<string, ForwardingAliasRecord>();

  async findUserByEmail(email: string) {
    const norm = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === norm) return { ...u, roles: [...u.roles] };
    }
    return null;
  }

  async findUserById(id: string) {
    const u = this.users.get(id);
    return u ? { ...u, roles: [...u.roles] } : null;
  }

  async findUserByGoogleSub(googleSub: string) {
    for (const u of this.users.values()) {
      if (u.googleSub === googleSub) return { ...u, roles: [...u.roles] };
    }
    return null;
  }

  async createUser(input: Parameters<IdentityRepo['createUser']>[0]) {
    const now = new Date().toISOString();
    const record: UserAccountRecord = {
      id: input.id,
      email: input.email.trim().toLowerCase(),
      emailVerified: input.emailVerified,
      passwordHash: input.passwordHash,
      googleSub: input.googleSub,
      roles: [...input.roles],
      status: input.status,
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(record.id, record);
    if (input.consent) {
      await this.grantConsent(record.id, input.consent.policyVersion);
    }
    return { ...record, roles: [...record.roles] };
  }

  async markEmailVerified(userId: string) {
    const u = this.users.get(userId);
    if (!u) return;
    u.emailVerified = true;
    if (u.status === 'pending_verification') {
      u.status = 'active';
    }
    u.updatedAt = new Date().toISOString();
  }

  async linkGoogleSub(userId: string, googleSub: string) {
    const u = this.users.get(userId);
    if (!u) return;
    u.googleSub = googleSub;
    u.emailVerified = true;
    if (u.status === 'pending_verification') {
      u.passwordHash = null;
      u.status = 'active';
    }
    u.updatedAt = new Date().toISOString();
  }

  async updatePendingUserPassword(userId: string, passwordHash: string) {
    const u = this.users.get(userId);
    if (!u || u.status !== 'pending_verification') return;
    u.passwordHash = passwordHash;
    u.updatedAt = new Date().toISOString();
  }

  async updatePassword(userId: string, passwordHash: string) {
    const u = this.users.get(userId);
    if (!u) return;
    u.passwordHash = passwordHash;
    u.updatedAt = new Date().toISOString();
  }

  async updatePasswordAndBumpVersion(userId: string, passwordHash: string) {
    const u = this.users.get(userId);
    if (!u) return;
    u.passwordHash = passwordHash;
    u.tokenVersion += 1;
    u.updatedAt = new Date().toISOString();
    await this.revokeAllUserSessions(userId);
  }

  async grantConsent(userId: string, policyVersion: string) {
    const rec: ConsentRecord = {
      id: randomUUID(),
      userId,
      policyVersion,
      scope: 'cloud_ei_storage',
      grantedAt: new Date().toISOString(),
    };
    const list = this.consents.get(userId) ?? [];
    list.push(rec);
    this.consents.set(userId, list);
    return rec;
  }

  async getLatestConsent(userId: string) {
    const list = this.consents.get(userId) ?? [];
    return list.length > 0 ? list[list.length - 1] : null;
  }

  async createSession(input: Parameters<IdentityRepo['createSession']>[0]) {
    const rec: SessionRecord = {
      ...input,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.sessions.set(rec.id, rec);
    return rec;
  }

  async findSessionByRefreshHash(refreshTokenHash: string) {
    for (const s of this.sessions.values()) {
      if (s.refreshTokenHash === refreshTokenHash) return { ...s };
    }
    return null;
  }

  async rotateSession(
    oldSessionId: string,
    newSession: { id: string; userId: string; refreshTokenHash: string; expiresAt: string },
  ) {
    const old = this.sessions.get(oldSessionId);
    if (old) {
      old.revokedAt = new Date().toISOString();
    }
    await this.createSession(newSession);
  }

  async revokeSession(sessionId: string) {
    const s = this.sessions.get(sessionId);
    if (s && !s.revokedAt) {
      s.revokedAt = new Date().toISOString();
    }
  }

  async revokeAllUserSessions(userId: string) {
    const now = new Date().toISOString();
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt) {
        s.revokedAt = now;
      }
    }
    const u = this.users.get(userId);
    if (u) {
      u.tokenVersion += 1;
      u.updatedAt = now;
      return u.tokenVersion;
    }
    return 1;
  }

  async createAuthToken(input: Parameters<IdentityRepo['createAuthToken']>[0]) {
    const rec: AuthTokenRecord = {
      id: randomUUID(),
      ...input,
      consumedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.tokens.set(rec.id, rec);
    return rec;
  }

  async consumeAuthToken(purpose: AuthTokenPurpose, tokenHash: string) {
    const now = new Date().toISOString();
    for (const t of this.tokens.values()) {
      if (t.purpose === purpose && t.tokenHash === tokenHash) {
        if (t.consumedAt !== null || t.expiresAt <= now) {
          return null;
        }
        t.consumedAt = now;
        return { ...t };
      }
    }
    return null;
  }

  async listUsersRedacted(limit: number, offset: number) {
    const all = Array.from(this.users.values())
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((u) => ({
        id: u.id,
        roles: [...u.roles],
        status: u.status,
        createdAt: u.createdAt,
      }));
    return {
      users: all.slice(offset, offset + limit),
      total: all.length,
    };
  }

  private countActiveAdminsExcluding(excludeUserId: string): number {
    let count = 0;
    for (const u of this.users.values()) {
      if (u.id !== excludeUserId && u.status === 'active' && u.roles.includes('admin')) {
        count += 1;
      }
    }
    return count;
  }

  async ensureNotLastAdmin(userId: string) {
    const u = this.users.get(userId);
    if (!u) return;
    if (u.status === 'active' && u.roles.includes('admin')) {
      if (this.countActiveAdminsExcluding(userId) === 0) {
        throw new LastAdminError();
      }
    }
  }

  async updateUserRoles(userId: string, roles: RoleName[]) {
    const u = this.users.get(userId);
    if (!u) return null;
    if (u.roles.includes('admin') && !roles.includes('admin')) {
      if (this.countActiveAdminsExcluding(userId) === 0) {
        throw new LastAdminError();
      }
    }
    u.roles = [...roles];
    u.tokenVersion += 1;
    u.updatedAt = new Date().toISOString();
    return { ...u, roles: [...u.roles] };
  }

  async deleteUser(userId: string) {
    await this.ensureNotLastAdmin(userId);
    const existed = this.users.delete(userId);
    this.consents.delete(userId);
    for (const [sid, s] of this.sessions.entries()) {
      if (s.userId === userId) this.sessions.delete(sid);
    }
    for (const [tid, t] of this.tokens.entries()) {
      if (t.userId === userId) this.tokens.delete(tid);
    }
    for (const [aid, a] of this.aliases.entries()) {
      if (a.userId === userId) this.aliases.delete(aid);
    }
    return existed;
  }

  async getActiveForwardingAlias(userId: string) {
    for (const a of this.aliases.values()) {
      if (a.userId === userId && a.status === 'active') {
        return { ...a };
      }
    }
    return null;
  }

  async rotateOrEnableForwardingAlias(userId: string, aliasToken: string) {
    const now = new Date().toISOString();
    for (const a of this.aliases.values()) {
      if (a.userId === userId && a.status === 'active') {
        a.status = 'revoked';
        a.revokedAt = now;
      }
    }
    const rec: ForwardingAliasRecord = {
      id: randomUUID(),
      userId,
      aliasToken,
      status: 'active',
      createdAt: now,
      revokedAt: null,
    };
    this.aliases.set(rec.id, rec);
    return { ...rec };
  }

  async revokeForwardingAlias(userId: string) {
    const now = new Date().toISOString();
    let revoked = false;
    for (const a of this.aliases.values()) {
      if (a.userId === userId && a.status === 'active') {
        a.status = 'revoked';
        a.revokedAt = now;
        revoked = true;
      }
    }
    return revoked;
  }

  async verifyForwardingAliasSender(aliasToken: string, senderEmail: string) {
    const normSender = senderEmail.trim().toLowerCase();
    for (const a of this.aliases.values()) {
      if (a.aliasToken === aliasToken && a.status === 'active') {
        const user = this.users.get(a.userId);
        if (
          user &&
          user.status === 'active' &&
          user.emailVerified &&
          user.roles.includes('claimant') &&
          user.email === normSender
        ) {
          return { userId: user.id };
        }
        return null;
      }
    }
    return null;
  }
}

export class PgIdentityRepo implements IdentityRepo {
  constructor(private readonly pool: Pool) {}

  private mapUser(row: Record<string, unknown>): UserAccountRecord {
    return {
      id: String(row.id),
      email: String(row.email),
      emailVerified: Boolean(row.email_verified),
      passwordHash: row.password_hash ? String(row.password_hash) : null,
      googleSub: row.google_sub ? String(row.google_sub) : null,
      roles: (row.roles as RoleName[]) ?? ['claimant'],
      status: row.status as AccountStatus,
      tokenVersion: Number(row.token_version),
      createdAt: new Date(String(row.created_at)).toISOString(),
      updatedAt: new Date(String(row.updated_at)).toISOString(),
    };
  }

  async findUserByEmail(email: string) {
    const res = await this.pool.query('SELECT * FROM users WHERE email = $1', [
      email.trim().toLowerCase(),
    ]);
    return res.rows[0] ? this.mapUser(res.rows[0]) : null;
  }

  async findUserById(id: string) {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows[0] ? this.mapUser(res.rows[0]) : null;
  }

  async findUserByGoogleSub(googleSub: string) {
    const res = await this.pool.query('SELECT * FROM users WHERE google_sub = $1', [googleSub]);
    return res.rows[0] ? this.mapUser(res.rows[0]) : null;
  }

  async createUser(input: Parameters<IdentityRepo['createUser']>[0]) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `INSERT INTO users (id, email, email_verified, password_hash, google_sub, roles, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [
          input.id,
          input.email.trim().toLowerCase(),
          input.emailVerified,
          input.passwordHash,
          input.googleSub,
          input.roles,
          input.status,
        ],
      );
      if (input.consent) {
        await client.query(
          `INSERT INTO consent_records (id, user_id, policy_version, scope)
           VALUES ($1, $2, $3, $4)`,
          [randomUUID(), input.id, input.consent.policyVersion, input.consent.scope],
        );
      }
      await client.query('COMMIT');
      return this.mapUser(res.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async markEmailVerified(userId: string) {
    await this.pool.query(
      `UPDATE users SET email_verified = TRUE,
       status = CASE WHEN status = 'pending_verification' THEN 'active' ELSE status END,
       updated_at = NOW() WHERE id = $1`,
      [userId],
    );
  }

  async linkGoogleSub(userId: string, googleSub: string) {
    await this.pool.query(
      `UPDATE users SET google_sub = $2, email_verified = TRUE,
       password_hash = CASE WHEN status = 'pending_verification' THEN NULL ELSE password_hash END,
       status = CASE WHEN status = 'pending_verification' THEN 'active' ELSE status END,
       updated_at = NOW() WHERE id = $1`,
      [userId, googleSub],
    );
  }

  async updatePendingUserPassword(userId: string, passwordHash: string) {
    await this.pool.query(
      `UPDATE users SET password_hash = $2, updated_at = NOW()
       WHERE id = $1 AND status = 'pending_verification'`,
      [userId, passwordHash],
    );
  }

  async updatePassword(userId: string, passwordHash: string) {
    await this.pool.query(
      'UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1',
      [userId, passwordHash],
    );
  }

  async updatePasswordAndBumpVersion(userId: string, passwordHash: string) {
    await this.pool.query(
      'UPDATE users SET password_hash = $2, token_version = token_version + 1, updated_at = NOW() WHERE id = $1',
      [userId, passwordHash],
    );
    await this.revokeAllUserSessions(userId);
  }

  async grantConsent(userId: string, policyVersion: string) {
    const id = randomUUID();
    const res = await this.pool.query(
      `INSERT INTO consent_records (id, user_id, policy_version, scope)
       VALUES ($1, $2, $3, 'cloud_ei_storage') RETURNING *`,
      [id, userId, policyVersion],
    );
    const row = res.rows[0];
    return {
      id: String(row.id),
      userId: String(row.user_id),
      policyVersion: String(row.policy_version),
      scope: 'cloud_ei_storage' as const,
      grantedAt: new Date(String(row.granted_at)).toISOString(),
    };
  }

  async getLatestConsent(userId: string) {
    const res = await this.pool.query(
      'SELECT * FROM consent_records WHERE user_id = $1 ORDER BY granted_at DESC LIMIT 1',
      [userId],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      policyVersion: String(row.policy_version),
      scope: 'cloud_ei_storage' as const,
      grantedAt: new Date(String(row.granted_at)).toISOString(),
    };
  }

  async createSession(input: Parameters<IdentityRepo['createSession']>[0]) {
    const res = await this.pool.query(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [input.id, input.userId, input.refreshTokenHash, input.expiresAt],
    );
    const row = res.rows[0];
    return {
      id: String(row.id),
      userId: String(row.user_id),
      refreshTokenHash: String(row.refresh_token_hash),
      expiresAt: new Date(String(row.expires_at)).toISOString(),
      revokedAt: row.revoked_at ? new Date(String(row.revoked_at)).toISOString() : null,
      createdAt: new Date(String(row.created_at)).toISOString(),
    };
  }

  async findSessionByRefreshHash(refreshTokenHash: string) {
    const res = await this.pool.query('SELECT * FROM sessions WHERE refresh_token_hash = $1', [
      refreshTokenHash,
    ]);
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      refreshTokenHash: String(row.refresh_token_hash),
      expiresAt: new Date(String(row.expires_at)).toISOString(),
      revokedAt: row.revoked_at ? new Date(String(row.revoked_at)).toISOString() : null,
      createdAt: new Date(String(row.created_at)).toISOString(),
    };
  }

  async rotateSession(
    oldSessionId: string,
    newSession: { id: string; userId: string; refreshTokenHash: string; expiresAt: string },
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE sessions SET revoked_at = NOW() WHERE id = $1', [oldSessionId]);
      await client.query(
        `INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [newSession.id, newSession.userId, newSession.refreshTokenHash, newSession.expiresAt],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async revokeSession(sessionId: string) {
    await this.pool.query(
      'UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL',
      [sessionId],
    );
  }

  async revokeAllUserSessions(userId: string) {
    await this.pool.query(
      'UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
      [userId],
    );
    const res = await this.pool.query(
      'UPDATE users SET token_version = token_version + 1, updated_at = NOW() WHERE id = $1 RETURNING token_version',
      [userId],
    );
    return res.rows[0] ? Number(res.rows[0].token_version) : 1;
  }

  async createAuthToken(input: Parameters<IdentityRepo['createAuthToken']>[0]) {
    const id = randomUUID();
    const res = await this.pool.query(
      `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, input.userId, input.purpose, input.tokenHash, input.expiresAt],
    );
    const row = res.rows[0];
    return {
      id: String(row.id),
      userId: String(row.user_id),
      purpose: row.purpose as AuthTokenPurpose,
      tokenHash: String(row.token_hash),
      expiresAt: new Date(String(row.expires_at)).toISOString(),
      consumedAt: row.consumed_at ? new Date(String(row.consumed_at)).toISOString() : null,
      createdAt: new Date(String(row.created_at)).toISOString(),
    };
  }

  async consumeAuthToken(purpose: AuthTokenPurpose, tokenHash: string) {
    const res = await this.pool.query(
      `UPDATE auth_tokens
       SET consumed_at = NOW()
       WHERE purpose = $1 AND token_hash = $2 AND consumed_at IS NULL AND expires_at > NOW()
       RETURNING *`,
      [purpose, tokenHash],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      purpose: row.purpose as AuthTokenPurpose,
      tokenHash: String(row.token_hash),
      expiresAt: new Date(String(row.expires_at)).toISOString(),
      consumedAt: new Date(String(row.consumed_at)).toISOString(),
      createdAt: new Date(String(row.created_at)).toISOString(),
    };
  }

  async listUsersRedacted(limit: number, offset: number) {
    const [rowsRes, countRes] = await Promise.all([
      this.pool.query(
        'SELECT id, roles, status, created_at FROM users ORDER BY created_at ASC LIMIT $1 OFFSET $2',
        [limit, offset],
      ),
      this.pool.query('SELECT COUNT(*)::INT AS total FROM users'),
    ]);
    return {
      users: rowsRes.rows.map((r) => ({
        id: String(r.id),
        roles: r.roles as RoleName[],
        status: r.status as AccountStatus,
        createdAt: new Date(String(r.created_at)).toISOString(),
      })),
      total: Number(countRes.rows[0].total),
    };
  }

  async ensureNotLastAdmin(userId: string) {
    const res = await this.pool.query(
      `SELECT COUNT(*)::INT AS other_admins FROM users
       WHERE id <> $1 AND status = 'active' AND 'admin' = ANY(roles)`,
      [userId],
    );
    const userRes = await this.pool.query('SELECT roles, status FROM users WHERE id = $1', [userId]);
    const u = userRes.rows[0];
    if (u && u.status === 'active' && (u.roles as string[]).includes('admin')) {
      if (Number(res.rows[0].other_admins) === 0) {
        throw new LastAdminError();
      }
    }
  }

  async updateUserRoles(userId: string, roles: RoleName[]) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      if (!roles.includes('admin')) {
        const countRes = await client.query(
          `SELECT COUNT(*)::INT AS other_admins FROM users
           WHERE id <> $1 AND status = 'active' AND 'admin' = ANY(roles)`,
          [userId],
        );
        if (Number(countRes.rows[0].other_admins) === 0) {
          throw new LastAdminError();
        }
      }
      const res = await client.query(
        `UPDATE users SET roles = $2, token_version = token_version + 1, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [userId, roles],
      );
      await client.query('COMMIT');
      return res.rows[0] ? this.mapUser(res.rows[0]) : null;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteUser(userId: string) {
    await this.ensureNotLastAdmin(userId);
    const res = await this.pool.query('DELETE FROM users WHERE id = $1', [userId]);
    return (res.rowCount ?? 0) > 0;
  }

  private mapAlias(row: Record<string, unknown>): ForwardingAliasRecord {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      aliasToken: String(row.alias_token),
      status: row.status as 'active' | 'revoked',
      createdAt: new Date(String(row.created_at)).toISOString(),
      revokedAt: row.revoked_at ? new Date(String(row.revoked_at)).toISOString() : null,
    };
  }

  async getActiveForwardingAlias(userId: string) {
    const res = await this.pool.query(
      `SELECT * FROM forwarding_aliases WHERE user_id = $1 AND status = 'active' LIMIT 1`,
      [userId],
    );
    return res.rows[0] ? this.mapAlias(res.rows[0]) : null;
  }

  async rotateOrEnableForwardingAlias(userId: string, aliasToken: string) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE forwarding_aliases SET status = 'revoked', revoked_at = NOW()
         WHERE user_id = $1 AND status = 'active'`,
        [userId],
      );
      const res = await client.query(
        `INSERT INTO forwarding_aliases (id, user_id, alias_token, status)
         VALUES ($1, $2, $3, 'active') RETURNING *`,
        [randomUUID(), userId, aliasToken],
      );
      await client.query('COMMIT');
      return this.mapAlias(res.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async revokeForwardingAlias(userId: string) {
    const res = await this.pool.query(
      `UPDATE forwarding_aliases SET status = 'revoked', revoked_at = NOW()
       WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async verifyForwardingAliasSender(aliasToken: string, senderEmail: string) {
    const res = await this.pool.query(
      `SELECT u.id AS user_id
       FROM forwarding_aliases fa
       JOIN users u ON u.id = fa.user_id
       WHERE fa.alias_token = $1
         AND fa.status = 'active'
         AND u.status = 'active'
         AND u.email_verified = TRUE
         AND 'claimant' = ANY(u.roles)
         AND u.email = $2
       LIMIT 1`,
      [aliasToken, senderEmail.trim().toLowerCase()],
    );
    return res.rows[0] ? { userId: String(res.rows[0].user_id) } : null;
  }
}
