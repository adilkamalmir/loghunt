import type {
  ConfirmDraftRequest,
  ForwardingAliasResponse,
  JobSearchEntry,
  StagedEmailDraft,
} from '@loghunt/contracts';
import { ApiClientError, AuthClient, apiUrl } from './authClient';

async function readError(res: Response): Promise<ApiClientError> {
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

export class EmailForwardingClient {
  constructor(private readonly auth: AuthClient) {}

  async getForwardingAlias(): Promise<ForwardingAliasResponse> {
    const res = await this.auth.authorizedFetch(apiUrl('/api/v1/auth/forwarding-alias'));
    if (!res.ok) throw await readError(res);
    return (await res.json()) as ForwardingAliasResponse;
  }

  async enableOrRotateAlias(): Promise<ForwardingAliasResponse> {
    const res = await this.auth.authorizedFetch(apiUrl('/api/v1/auth/forwarding-alias'), {
      method: 'POST',
    });
    if (!res.ok) throw await readError(res);
    return (await res.json()) as ForwardingAliasResponse;
  }

  async disableAlias(): Promise<void> {
    const res = await this.auth.authorizedFetch(apiUrl('/api/v1/auth/forwarding-alias'), {
      method: 'DELETE',
    });
    if (!res.ok) throw await readError(res);
  }

  async listStagedDrafts(): Promise<StagedEmailDraft[]> {
    const res = await this.auth.authorizedFetch(apiUrl('/api/v1/records/email-drafts'));
    if (!res.ok) throw await readError(res);
    const data = (await res.json()) as { drafts: StagedEmailDraft[] };
    return data.drafts;
  }

  async confirmDraft(draftId: string, payload: ConfirmDraftRequest): Promise<JobSearchEntry> {
    const res = await this.auth.authorizedFetch(
      apiUrl(`/api/v1/records/email-drafts/${encodeURIComponent(draftId)}/confirm`),
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
    if (!res.ok) throw await readError(res);
    const data = (await res.json()) as { entry: JobSearchEntry };
    return data.entry;
  }

  async dismissDraft(draftId: string): Promise<void> {
    const res = await this.auth.authorizedFetch(
      apiUrl(`/api/v1/records/email-drafts/${encodeURIComponent(draftId)}`),
      { method: 'DELETE' },
    );
    if (!res.ok) throw await readError(res);
  }
}
