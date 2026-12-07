export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = (
    (import.meta as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL ??
    (typeof process !== 'undefined' ? process.env?.VITE_API_BASE_URL : undefined) ??
    ''
  ).replace(/\/+$/, '');
  return `${base}${path}`;
}

export type UserRole = 'claimant' | 'admin';

export interface AuthSessionUser {
  id: string;
  roles: UserRole[];
  emailVerified?: boolean;
  consentPolicyVersion?: string;
  consentGrantedAt?: string | null;
}

export interface RedactedAdminUser {
  id: string;
  roles: UserRole[];
  status: string;
  createdAt: string;
}

export interface AuditEventRow {
  seq: number;
  id: string;
  eventType: string;
  actorId: string | null;
  actorRole: string;
  targetResource: string;
  outcome: 'allow' | 'deny';
  reasonCode: string;
  sourceService: string;
  correlationId: string;
  occurredAt: string;
  prevHash: string;
  eventHash: string;
}

export interface AuditVerifyResult {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq?: number;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = 'api_error') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export const CONSENT_POLICY_VERSION = '2026-01';
const CLOUD_MODE_FLAG_KEY = 'loghunt.cloudModeEnabled';

async function parseError(res: Response): Promise<ApiClientError> {
  try {
    const data = (await res.json()) as { error?: string; code?: string };
    return new ApiClientError(
      data.error ?? `Request failed (${res.status})`,
      res.status,
      data.code ?? 'api_error',
    );
  } catch {
    return new ApiClientError(`Request failed (${res.status})`, res.status, 'api_error');
  }
}

/**
 * Browser client for LogHunt v2 cloud authentication, account lifecycle, and admin APIs.
 * Keeps short-lived Ed25519 access tokens strictly in memory (never in Web Storage).
 */
export class AuthClient {
  private accessToken: string | null = null;
  private currentUser: AuthSessionUser | null = null;

  isCloudModeEnabled(): boolean {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    return window.localStorage.getItem(CLOUD_MODE_FLAG_KEY) === '1';
  }

  setCloudModeEnabled(enabled: boolean): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    if (enabled) {
      window.localStorage.setItem(CLOUD_MODE_FLAG_KEY, '1');
    } else {
      window.localStorage.removeItem(CLOUD_MODE_FLAG_KEY);
    }
  }

  getUser(): AuthSessionUser | null {
    return this.currentUser;
  }

  clearSession(): void {
    this.accessToken = null;
    this.currentUser = null;
    this.setCloudModeEnabled(false);
  }

  async register(input: {
    email: string;
    password: string;
    consentAccepted: boolean;
    consentPolicyVersion?: string;
  }): Promise<{ accepted?: boolean; autoVerified?: boolean; message?: string }> {
    const res = await fetch(apiUrl('/api/v1/auth/register'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        consentAccepted: input.consentAccepted,
        consentPolicyVersion: input.consentPolicyVersion ?? CONSENT_POLICY_VERSION,
      }),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { accepted?: boolean; autoVerified?: boolean; message?: string };
  }

  async verifyEmail(token: string): Promise<{ verified?: boolean; message?: string }> {
    const res = await fetch(apiUrl('/api/v1/auth/verify-email'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { message: string };
  }

  async login(input: { email: string; password: string }): Promise<AuthSessionUser> {
    const res = await fetch(apiUrl('/api/v1/auth/login'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    const data = (await res.json()) as { accessToken: string };
    this.accessToken = data.accessToken;
    const account = await this.getAccount();
    this.currentUser = account;
    this.setCloudModeEnabled(true);
    return account;
  }

  async requestPasswordReset(email: string): Promise<{ accepted?: boolean; message?: string }> {
    const res = await fetch(apiUrl('/api/v1/auth/password-reset/request'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { accepted?: boolean; message?: string };
  }

  async confirmPasswordReset(
    token: string,
    newPassword: string,
  ): Promise<{ reset?: boolean; message?: string }> {
    const res = await fetch(apiUrl('/api/v1/auth/password-reset/confirm'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { message: string };
  }

  async resendVerificationEmail(
    email: string,
    password?: string,
  ): Promise<{ accepted?: boolean; message?: string }> {
    const res = await fetch(apiUrl('/api/v1/auth/verify-email/resend'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email,
        ...(password ? { password } : {}),
      }),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { accepted?: boolean; message?: string };
  }

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ changed: boolean }> {
    const res = await this.authorizedFetch('/api/v1/auth/change-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { changed: boolean };
  }

  getGoogleStartUrl(): string {
    return apiUrl('/api/v1/auth/google/start');
  }

  async exchangeGoogleCode(code: string): Promise<AuthSessionUser> {
    const res = await fetch(apiUrl('/api/v1/auth/google/exchange'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    const data = (await res.json()) as { accessToken: string };
    this.accessToken = data.accessToken;
    const account = await this.getAccount();
    this.currentUser = account;
    this.setCloudModeEnabled(true);
    return account;
  }

  async refresh(): Promise<AuthSessionUser | null> {
    const res = await fetch(apiUrl('/api/v1/auth/refresh'), {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) {
      this.clearSession();
      return null;
    }
    const data = (await res.json()) as { accessToken: string };
    this.accessToken = data.accessToken;
    try {
      const account = await this.getAccount();
      this.currentUser = account;
      this.setCloudModeEnabled(true);
      return account;
    } catch {
      this.clearSession();
      return null;
    }
  }

  async authorizedFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const send = (token: string | null) => {
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('authorization', `Bearer ${token}`);
      }
      return fetch(apiUrl(url), {
        ...init,
        credentials: 'include',
        headers,
      });
    };

    let res = await send(this.accessToken);
    if (res.status === 401) {
      const refreshRes = await fetch(apiUrl('/api/v1/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
      });
      if (refreshRes.ok) {
        const data = (await refreshRes.json()) as { accessToken: string };
        this.accessToken = data.accessToken;
        res = await send(this.accessToken);
      } else {
        this.clearSession();
      }
    }
    return res;
  }

  async getAccount(): Promise<AuthSessionUser> {
    const res = await this.authorizedFetch('/api/v1/account');
    if (!res.ok) {
      throw await parseError(res);
    }
    const data = (await res.json()) as AuthSessionUser;
    this.currentUser = data;
    return data;
  }

  async logout(): Promise<void> {
    try {
      await this.authorizedFetch('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      this.clearSession();
    }
  }

  async logoutAll(): Promise<void> {
    try {
      await this.authorizedFetch('/api/v1/auth/logout-all', { method: 'POST' });
    } finally {
      this.clearSession();
    }
  }

  async deleteAccount(): Promise<void> {
    const res = await this.authorizedFetch('/api/v1/account', { method: 'DELETE' });
    if (!res.ok) {
      throw await parseError(res);
    }
    this.clearSession();
  }

  async listAdminUsers(limit = 50, offset = 0): Promise<{ users: RedactedAdminUser[]; total: number }> {
    const res = await this.authorizedFetch(`/api/v1/admin/users?limit=${limit}&offset=${offset}`);
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { users: RedactedAdminUser[]; total: number };
  }

  async updateAdminUserRoles(
    userId: string,
    roles: UserRole[],
  ): Promise<{ id: string; roles: UserRole[]; status: string; tokenVersion: number }> {
    const res = await this.authorizedFetch(`/api/v1/admin/users/${encodeURIComponent(userId)}/roles`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roles }),
    });
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { id: string; roles: UserRole[]; status: string; tokenVersion: number };
  }

  async listAuditEvents(options: {
    limit?: number;
    offset?: number;
    eventType?: string;
  } = {}): Promise<{ events: AuditEventRow[]; total: number }> {
    const params = new URLSearchParams();
    params.set('limit', String(options.limit ?? 50));
    params.set('offset', String(options.offset ?? 0));
    if (options.eventType) {
      params.set('eventType', options.eventType);
    }
    const res = await this.authorizedFetch(`/api/v1/admin/audit-events?${params.toString()}`);
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as { events: AuditEventRow[]; total: number };
  }

  async verifyAuditChain(): Promise<AuditVerifyResult> {
    const res = await this.authorizedFetch('/api/v1/admin/audit-events/verify');
    if (!res.ok) {
      throw await parseError(res);
    }
    return (await res.json()) as AuditVerifyResult;
  }
}

export const authClient = new AuthClient();
