export interface GoogleIdentitySignUpResult {
  localId: string;
  email: string;
  idToken: string;
  emailVerified: boolean;
}

export interface GoogleIdentitySignInResult {
  localId: string;
  email: string;
  idToken: string;
  emailVerified: boolean;
}

export interface GoogleIdentityProvider {
  signUpWithEmail(email: string, password: string): Promise<GoogleIdentitySignUpResult>;
  sendVerificationEmail(idToken: string, continueUrl?: string): Promise<void>;
  confirmEmailVerification(oobCode: string): Promise<{ email: string; emailVerified: boolean }>;
  signInWithPassword(email: string, password: string): Promise<GoogleIdentitySignInResult>;
  updatePassword(idToken: string, newPassword: string): Promise<void>;
}

export class GoogleIdentityError extends Error {
  readonly code: string;

  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'GoogleIdentityError';
    this.code = code;
  }
}

const IDENTITY_TOOLKIT_BASE = 'https://identitytoolkit.googleapis.com/v1';

async function postIdentityToolkit<T>(
  endpoint: string,
  apiKey: string,
  body: Record<string, unknown>,
  fetchFn: typeof fetch,
): Promise<T> {
  const res = await fetchFn(`${IDENTITY_TOOLKIT_BASE}/${endpoint}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as Record<string, unknown> & {
    error?: { message?: string };
  };
  if (!res.ok) {
    const rawCode = data?.error?.message ?? 'IDENTITY_PLATFORM_ERROR';
    const normalizedCode = rawCode.split(':')[0].trim();
    throw new GoogleIdentityError(normalizedCode, rawCode);
  }
  return data as T;
}

export function createGoogleIdentityProvider(config: {
  apiKey: string;
  fetchFn?: typeof fetch;
}): GoogleIdentityProvider {
  const fetchFn = config.fetchFn ?? fetch;

  return {
    async signUpWithEmail(email: string, password: string): Promise<GoogleIdentitySignUpResult> {
      const res = await postIdentityToolkit<{
        localId: string;
        email: string;
        idToken: string;
      }>(
        'accounts:signUp',
        config.apiKey,
        { email, password, returnSecureToken: true },
        fetchFn,
      );
      return {
        localId: res.localId,
        email: res.email,
        idToken: res.idToken,
        emailVerified: false,
      };
    },

    async sendVerificationEmail(idToken: string, continueUrl?: string): Promise<void> {
      await postIdentityToolkit(
        'accounts:sendOobCode',
        config.apiKey,
        {
          requestType: 'VERIFY_EMAIL',
          idToken,
          ...(continueUrl ? { continueUrl, canHandleCodeInApp: false } : {}),
        },
        fetchFn,
      );
    },

    async confirmEmailVerification(
      oobCode: string,
    ): Promise<{ email: string; emailVerified: boolean }> {
      const res = await postIdentityToolkit<{
        email: string;
        emailVerified?: boolean;
      }>('accounts:update', config.apiKey, { oobCode }, fetchFn);
      return {
        email: res.email,
        emailVerified: res.emailVerified ?? true,
      };
    },

    async signInWithPassword(email: string, password: string): Promise<GoogleIdentitySignInResult> {
      const signIn = await postIdentityToolkit<{
        localId: string;
        email: string;
        idToken: string;
      }>(
        'accounts:signInWithPassword',
        config.apiKey,
        { email, password, returnSecureToken: true },
        fetchFn,
      );

      const lookup = await postIdentityToolkit<{
        users?: Array<{ email?: string; emailVerified?: boolean; localId?: string }>;
      }>('accounts:lookup', config.apiKey, { idToken: signIn.idToken }, fetchFn);

      const userInfo = lookup.users?.[0];
      return {
        localId: userInfo?.localId ?? signIn.localId,
        email: userInfo?.email ?? signIn.email,
        idToken: signIn.idToken,
        emailVerified: userInfo?.emailVerified === true,
      };
    },

    async updatePassword(idToken: string, newPassword: string): Promise<void> {
      await postIdentityToolkit(
        'accounts:update',
        config.apiKey,
        { idToken, password: newPassword, returnSecureToken: true },
        fetchFn,
      );
    },
  };
}
