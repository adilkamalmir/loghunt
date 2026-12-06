export interface ProxyResponse {
  status: number;
  headers: Record<string, string | string[]>;
  body: string;
}

export type DownstreamFetcher = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    signal: AbortSignal;
  },
) => Promise<ProxyResponse>;

export class CircuitOpenError extends Error {
  constructor(serviceName: string) {
    super(`Service ${serviceName} temporarily unavailable`);
    this.name = 'CircuitOpenError';
  }
}

export class ResilientServiceProxy {
  private failures = 0;
  private openedAt: number | null = null;

  constructor(
    private readonly serviceName: string,
    private readonly baseUrl: string,
    private readonly fetcher: DownstreamFetcher,
    private readonly options: {
      timeoutMs?: number;
      failureThreshold?: number;
      cooldownMs?: number;
    } = {},
  ) {}

  async forward(req: {
    method: string;
    path: string;
    headers: Record<string, string>;
    body?: string;
  }): Promise<ProxyResponse> {
    const threshold = this.options.failureThreshold ?? 5;
    const cooldownMs = this.options.cooldownMs ?? 15_000;
    const timeoutMs = this.options.timeoutMs ?? 5_000;

    if (this.openedAt !== null) {
      if (Date.now() - this.openedAt < cooldownMs) {
        throw new CircuitOpenError(this.serviceName);
      }
      this.openedAt = null;
      this.failures = 0;
    }

    const attempts = req.method === 'GET' ? 2 : 1;
    let lastErr: unknown;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await this.fetcher(`${this.baseUrl}${req.path}`, {
          method: req.method,
          headers: req.headers,
          body: req.body,
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.status >= 500 && attempt + 1 < attempts) {
          continue;
        }
        this.failures = 0;
        return res;
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }

    this.failures += 1;
    if (this.failures >= threshold) {
      this.openedAt = Date.now();
    }
    throw lastErr;
  }
}
