import { describe, it, expect, vi, afterEach } from 'vitest';
import { AuthClient } from '../../src/storage/authClient';

describe('AuthClient.authorizedFetch URL resolution', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('resolves relative /api/... paths against VITE_API_BASE_URL', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'u1', roles: ['claimant'] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new AuthClient();
    await client.authorizedFetch('/api/v1/account');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.example.test/api/v1/account');
  });
});
