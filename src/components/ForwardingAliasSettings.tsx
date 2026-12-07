import { useEffect, useState } from 'react';
import type { ForwardingAliasResponse } from '@loghunt/contracts';
import type { EmailForwardingClient } from '../storage/emailForwardingClient';

interface ForwardingAliasSettingsProps {
  client: EmailForwardingClient;
}

export function ForwardingAliasSettings({ client }: ForwardingAliasSettingsProps) {
  const [alias, setAlias] = useState<ForwardingAliasResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await client.getForwardingAlias();
        if (active) setAlias(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load forwarding alias.');
      }
    })();
    return () => {
      active = false;
    };
  }, [client]);

  const handleEnableOrRotate = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await client.enableOrRotateAlias();
      setAlias(updated);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update forwarding address.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setError(null);
    try {
      await client.disableAlias();
      setAlias({ enabled: false, forwardingAddress: null, createdAt: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disable forwarding address.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!alias?.forwardingAddress || !navigator.clipboard) return;
    await navigator.clipboard.writeText(alias.forwardingAddress);
    setCopied(true);
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-4">
      <h3 className="text-sm font-semibold text-slate-900">Email Confirmation Forwarding</h3>
      <p className="text-xs text-slate-600">
        Forward job application confirmation emails from your verified LogHunt account email to
        auto-log complete entries or stage incomplete ones for review. Raw emails are discarded
        immediately.
      </p>

      {error && (
        <p className="rounded bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{error}</p>
      )}

      {alias?.enabled && alias.forwardingAddress ? (
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={alias.forwardingAddress}
              aria-label="Your LogHunt forwarding address"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleEnableOrRotate}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Rotate Address
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDisable}
              className="flex-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-60"
            >
              Disable
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={handleEnableOrRotate}
          className="w-full rounded-lg bg-[#26374A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1c2a38] disabled:opacity-60"
        >
          {busy ? 'Generating...' : 'Enable Forwarding Address'}
        </button>
      )}
    </div>
  );
}
