import { useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  type AuditEventRow,
  type AuditVerifyResult,
  type AuthClient,
  type RedactedAdminUser,
  type UserRole,
} from '../storage/authClient';

interface AdminPanelProps {
  auth: AuthClient;
  currentUserId: string;
}

export function AdminPanel({ auth, currentUserId }: AdminPanelProps) {
  const [users, setUsers] = useState<RedactedAdminUser[]>([]);
  const [events, setEvents] = useState<AuditEventRow[]>([]);
  const [verifyResult, setVerifyResult] = useState<AuditVerifyResult | null>(null);
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userRes, auditRes] = await Promise.all([
        auth.listAdminUsers(50, 0),
        auth.listAuditEvents({
          limit: 50,
          offset: 0,
          ...(eventTypeFilter ? { eventType: eventTypeFilter } : {}),
        }),
      ]);
      setUsers(userRes.users);
      setEvents(auditRes.events);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  }, [auth, eventTypeFilter]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleToggleRole = async (user: RedactedAdminUser, role: UserRole) => {
    setError(null);
    const hasRole = user.roles.includes(role);
    const nextRoles: UserRole[] = hasRole
      ? user.roles.filter((r) => r !== role)
      : [...user.roles, role];
    if (nextRoles.length === 0) {
      setError('Every user must keep at least one role.');
      return;
    }
    try {
      const updated = await auth.updateAdminUserRoles(user.id, nextRoles);
      setUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? { ...u, roles: updated.roles } : u)),
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update user roles.');
    }
  };

  const handleVerifyChain = async () => {
    setError(null);
    try {
      const result = await auth.verifyAuditChain();
      setVerifyResult(result);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to verify audit hash chain.');
    }
  };

  return (
    <section className="space-y-6" aria-label="Privacy-Restricted Admin Console">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          Privacy-Restricted Administrator Console
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Administrators manage role assignments and inspect tamper-evident, PII-free security audit
          events. Claimant job search logs and personal emails are strictly inaccessible (`403`).
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {error}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900">Redacted User Role Directory</h3>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="mt-3 text-xs text-slate-500">Loading directory...</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">User ID</th>
                  <th className="py-2 pr-3">Roles</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Manage Roles</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-800">
                      {u.id}
                      {u.id === currentUserId ? ' (you)' : ''}
                    </td>
                    <td className="py-2 pr-3">{u.roles.join(', ')}</td>
                    <td className="py-2 pr-3">{u.status}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u, 'claimant')}
                          className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {u.roles.includes('claimant') ? 'Remove claimant' : 'Grant claimant'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u, 'admin')}
                          className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {u.roles.includes('admin') ? 'Remove admin' : 'Grant admin'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              SHA-256 Hash-Chained Security Audit Trail
            </h3>
            <p className="text-xs text-slate-600">
              PII-free operational &amp; authorization events across services.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter audit event type"
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All event types</option>
              <option value="auth.login.succeeded">auth.login.succeeded</option>
              <option value="auth.login.failed">auth.login.failed</option>
              <option value="rbac.access.denied">rbac.access.denied</option>
              <option value="rbac.role.changed">rbac.role.changed</option>
              <option value="records.backup.imported">records.backup.imported</option>
              <option value="account.deleted">account.deleted</option>
            </select>
            <button
              type="button"
              onClick={() => void handleVerifyChain()}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Verify Hash Chain
            </button>
          </div>
        </div>

        {verifyResult && (
          <div
            role="status"
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              verifyResult.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {verifyResult.valid
              ? `Hash chain verified intact (${verifyResult.checkedCount} events checked).`
              : `Hash chain integrity failure at sequence #${verifyResult.brokenAtSeq}.`}
          </div>
        )}

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Event</th>
                <th className="py-2 pr-3">Outcome</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2">Reason</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-mono">{ev.seq}</td>
                  <td className="py-2 pr-3 font-medium text-slate-800">{ev.eventType}</td>
                  <td className="py-2 pr-3">{ev.outcome}</td>
                  <td className="py-2 pr-3">{ev.actorRole}</td>
                  <td className="py-2 pr-3 font-mono text-[11px]">{ev.targetResource}</td>
                  <td className="py-2">{ev.reasonCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
