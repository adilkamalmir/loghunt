import { createHash, randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface GoogleUserProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
}

export interface GoogleOidcProvider {
  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string;
  exchangeCodeAndVerifyIdToken(params: {
    code: string;
    codeVerifier: string;
  }): Promise<GoogleUserProfile>;
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function createGoogleOidcProvider(config: {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): GoogleOidcProvider {
  const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

  return {
    buildAuthorizationUrl({ state, codeChallenge }) {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('redirect_uri', config.redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'openid email');
      url.searchParams.set('state', state);
      url.searchParams.set('code_challenge', codeChallenge);
      url.searchParams.set('code_challenge_method', 'S256');
      return url.toString();
    },

    async exchangeCodeAndVerifyIdToken({ code, codeVerifier }) {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          redirect_uri: config.redirectUri,
          grant_type: 'authorization_code',
          code,
          code_verifier: codeVerifier,
        }),
      });
      if (!tokenRes.ok) {
        throw new Error('Google token exchange failed');
      }
      const tokenJson = (await tokenRes.json()) as { id_token?: string };
      if (!tokenJson.id_token) {
        throw new Error('Missing id_token in Google response');
      }

      const { payload } = await jwtVerify(tokenJson.id_token, googleJwks, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: config.clientId,
      });

      const sub = typeof payload.sub === 'string' ? payload.sub : '';
      const email = typeof payload.email === 'string' ? payload.email : '';
      const emailVerified = payload.email_verified === true;
      if (!sub || !email) {
        throw new Error('Google ID token missing required claims');
      }
      return { sub, email, emailVerified };
    },
  };
}
